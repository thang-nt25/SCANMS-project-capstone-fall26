import { useState } from "react";
import { View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Icon } from "../../components/commerce";
import { Button, Caption, ErrorNotice, Field, Loading, Title } from "../../components/ui";
import { colors } from "../../theme/tokens";
import type { Cooperation } from "../../types/contracts";
import { useCommand, useResource } from "../common/shared";
import {
  canTerminateCooperation,
  TerminationEligibilitySchema,
  terminationChecks,
} from "./cooperation-policy";

export function TerminationSheet({ item, partnerName, close }: {
  item: Cooperation;
  partnerName: string;
  close(): void;
}) {
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const command = useCommand();
  const target = `/store-collaborators/${item.id}`;
  const storeQuery = `?storeId=${encodeURIComponent(item.storeId)}`;
  const eligibility = useResource(
    "cooperation-termination", `${target}/termination-eligibility${storeQuery}`, TerminationEligibilitySchema,
  );
  const allowed = !eligibility.isFetching && !eligibility.isError && canTerminateCooperation(eligibility.data);
  const cleanReason = reason.trim();
  const refresh = () => {
    setConfirming(false);
    command.clearError();
    void eligibility.refetch();
  };

  return (
    <BottomSheet title="Chấm dứt hợp tác" close={() => { if (!command.busy) close(); }}>
      <Title>{partnerName}</Title>
      {eligibility.isLoading && <Loading />}
      <ErrorNotice error={eligibility.error} retry={refresh} />
      {eligibility.data && (
        <>
          {Object.entries(terminationChecks).map(([key, label]) => {
            const blocker = eligibility.data.blockers.find((row) => row.key === key);
            return (
              <View key={key} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                <Icon name={blocker ? "clock" : "check-circle"} size={17} color={colors.strong} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Caption>{label}</Caption>
                  <Caption>{blocker?.detail ?? "Đã đủ điều kiện"}</Caption>
                </View>
              </View>
            );
          })}
          {eligibility.data.status !== "APPROVED" && <Caption>Hai bên hiện không ở trạng thái Đang hợp tác.</Caption>}
          {canTerminateCooperation(eligibility.data) && (
            <>
              <Field label="Lý do (tùy chọn, từ 5 đến 500 ký tự)" value={reason}
                onChangeText={(value) => { command.clearError(); setReason(value); setConfirming(false); }}
                maxLength={500} multiline editable={!command.busy} />
              {confirming && <Caption>Sau khi chấm dứt, hai bên cần kết nối lại để tạo thỏa thuận mới hoặc xin hàng mẫu.</Caption>}
              <Button title={confirming ? "Xác nhận chấm dứt" : "Tiếp tục"}
                loading={command.busy} disabled={!allowed || (cleanReason.length > 0 && cleanReason.length < 5)}
                onPress={() => {
                  if (!confirming) { setConfirming(true); return; }
                  setConfirming(false);
                  void command.execute(`${target}/terminate${storeQuery}`, "POST", { reason: cleanReason || undefined }, close);
                }} />
            </>
          )}
          <Button title="Kiểm tra lại" secondary disabled={command.busy || eligibility.isFetching} onPress={refresh} />
        </>
      )}
      <ErrorNotice error={command.error} />
    </BottomSheet>
  );
}
