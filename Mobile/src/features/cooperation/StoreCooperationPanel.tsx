import { useState } from "react";
import { View } from "react-native";
import { Button, Caption, ErrorNotice, Field, Loading } from "../../components/ui";
import { useMobileNavigation } from "../../navigation/router";
import type { Product } from "../../types/contracts";
import { useCommand } from "../common/shared";
import { canRequestCooperation, canRespondToCooperation, cooperationLabel } from "./cooperation-policy";
import { useCooperations } from "./useCooperations";

export function StoreCooperationPanel({ storeId, product }: { storeId: string; product?: Product }) {
  const [note, setNote] = useState("");
  const cooperation = useCooperations();
  const command = useCommand();
  const navigation = useMobileNavigation();
  const relation = cooperation.data?.find((item) => item.storeId === storeId);

  if (cooperation.isPending) return <Loading />;
  if (cooperation.isError) return <ErrorNotice error={cooperation.error} retry={() => void cooperation.refetch()} />;

  const incoming = relation && canRespondToCooperation(relation, false);
  const respond = (accept: boolean) => {
    if (!incoming) return;
    void command.execute(`/store-collaborators/${relation.id}/${accept ? "accept" : "reject"}`);
  };

  return (
    <View style={{ gap: 10 }}>
      <Caption>{incoming ? "Shop đã gửi lời mời hợp tác" : cooperationLabel(relation?.status, relation?.requestedByKol)}</Caption>
      {incoming && <>
        <Button title="Chấp nhận lời mời" loading={command.busy} onPress={() => respond(true)} />
        <Button title="Từ chối lời mời" secondary disabled={command.busy} onPress={() => respond(false)} />
      </>}
      {canRequestCooperation(relation?.status) && <>
        <Field label="Lời nhắn gửi Shop (tùy chọn)" value={note} maxLength={255} multiline editable={!command.busy}
          onChangeText={(value) => { command.clearError(); setNote(value); }} />
        <Button title={relation ? "Đề nghị hợp tác lại" : "Gửi yêu cầu hợp tác"} secondary loading={command.busy}
          onPress={() => void command.execute("/store-collaborators/request", "POST",
            { storeId, note: note.trim() || undefined }, () => setNote(""))} />
      </>}
      {relation?.status === "APPROVED" && product && <>
        <Button title="Xin sản phẩm mẫu" secondary onPress={() => navigation.navigate("Business", {
          feature: "samples", productId: product.id,
        })} />
        <Button title="Đề xuất thỏa thuận VIP" secondary onPress={() => navigation.navigate("DealEditor", { product })} />
      </>}
      <ErrorNotice error={command.error} />
    </View>
  );
}
