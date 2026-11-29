import { useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import * as Linking from "expo-linking";
import * as Clipboard from "expo-clipboard";
import {
  Button,
  Caption,
  Card,
  ErrorNotice,
  Field,
  Badge,
} from "../../components/ui";
import { Icon, SectionHeading } from "../../components/commerce";
import { BottomSheet } from "../../components/BottomSheet";
import { useOperation } from "../../hooks/useOperation";
import { colors } from "../../theme/tokens";
import { money } from "../../types/contracts";
import { QueryState } from "../common/shared";
import { validateInput } from "../../utils/validate-input";
import {
  TopUpAmountInput,
  isOpenTopUp,
  safePayosCheckout,
  topUpStatusLabels,
} from "./wallet-contracts";
import { useWalletTopUp } from "./useWalletTopUp";
import { paymentQrImage } from "./payment-qr";

export function WalletTopUpPanel() {
  const topup = useWalletTopUp();
  const [value, setValue] = useState("100000");
  const [copied, setCopied] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const local = useOperation();
  const request = topup.request,
    open = Boolean(request && isOpenTopUp(request.status));
  const checkout = safePayosCheckout(request?.checkoutUrl || null);
  const qr = useMemo(() => {
    if (!open || !request?.qrCode) return null;
    try {
      return paymentQrImage(request.qrCode);
    } catch {
      return null;
    }
  }, [open, request?.qrCode]);
  const busy =
    topup.operation.busy ||
    topup.status.isFetching ||
    topup.pending.isFetching ||
    local.busy;
  const inputAmount = () => validateInput(TopUpAmountInput, value);
  return (
    <Card>
      <SectionHeading
        title="Nạp tiền vào ví"
        subtitle="Chuyển khoản qua payOS"
      />
      <QueryState
        loading={topup.availability.isLoading || topup.pending.isLoading}
        error={topup.availability.error || topup.pending.error}
        retry={() => void topup.reload()}
      />
      <ErrorNotice error={topup.operation.error || local.error} />
      {request ? (
        <View style={{ gap: 12 }}>
          <Badge>{topUpStatusLabels[request.status]}</Badge>
          <Text style={styles.amount}>{money(request.amount)}</Text>
          <Caption>Mã giao dịch: {request.orderCode}</Caption>
          {open && (
            <>
              {qr && (
                <Image
                  accessibilityLabel="Mã QR nạp ví payOS"
                  source={{ uri: qr }}
                  resizeMode="contain"
                  style={styles.qr}
                />
              )}
              {request.accountName && (
                <Text style={styles.detail}>
                  Chủ tài khoản: {request.accountName}
                </Text>
              )}
              {request.accountNumber && (
                <Text selectable style={styles.detail}>
                  Số tài khoản: {request.accountNumber}
                </Text>
              )}
              {request.description && (
                <>
                  <Text selectable style={styles.detail}>
                    Nội dung: {request.description}
                  </Text>
                  <Button
                    title={
                      copied
                        ? "Đã sao chép nội dung"
                        : "Sao chép nội dung chuyển khoản"
                    }
                    secondary
                    disabled={local.busy}
                    onPress={() =>
                      void local.run(async () => {
                        await Clipboard.setStringAsync(request.description!);
                        setCopied(true);
                      })
                    }
                  />
                </>
              )}
              <Caption>
                Hạn thanh toán:{" "}
                {new Date(request.expiresAt).toLocaleString("vi-VN")}. Quét QR
                hoặc mở payOS để xem ngân hàng và thông tin chuyển khoản.
              </Caption>
              {checkout && (
                <Button
                  title="Mở trang thanh toán payOS"
                  disabled={local.busy}
                  onPress={() =>
                    void local.run(() => Linking.openURL(checkout))
                  }
                />
              )}
              <Caption>
                Ví chỉ được cộng khi máy chủ xác nhận đã nhận đủ tiền. Quay lại
                app để kiểm tra kết quả.
              </Caption>
              <ErrorNotice error={topup.status.error} />
              <Button
                title="Kiểm tra thanh toán"
                secondary
                loading={topup.status.isFetching}
                disabled={topup.operation.busy}
                onPress={() => void topup.status.refetch()}
              />
              <Button
                title="Hủy mã để đổi số tiền"
                secondary
                disabled={busy}
                onPress={() => setConfirmCancel(true)}
              />
            </>
          )}
          {!open && (
            <>
              <Caption>
                {request.status === "PAID"
                  ? "Số dư và lịch sử ví đã được yêu cầu tải lại từ máy chủ."
                  : "Không chuyển tiền vào mã thanh toán đã kết thúc."}
              </Caption>
              <Button
                title="Tạo lần nạp mới"
                secondary
                onPress={() => {
                  setCopied(false);
                  topup.reset();
                }}
              />
            </>
          )}
        </View>
      ) : (
        topup.availability.data &&
        !topup.pending.error && (
          <View style={{ gap: 13 }}>
            <View style={styles.presets}>
              {[100000, 200000, 500000, 1000000].map((amount) => (
                <Pressable
                  key={amount}
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => setValue(String(amount))}
                  style={[
                    styles.preset,
                    value === String(amount) && styles.selected,
                  ]}
                >
                  <Text style={styles.presetText}>{money(amount)}</Text>
                </Pressable>
              ))}
            </View>
            <Field
              label="Số tiền nạp (VNĐ)"
              keyboardType="number-pad"
              value={value}
              onChangeText={setValue}
              maxLength={8}
              editable={!busy}
            />
            <Caption>Từ 10.000 đến 50.000.000 đ, nhập số nguyên.</Caption>
            {topup.recoveryRequired && (
              <>
                <Caption>
                  Kết quả yêu cầu trước chưa chắc chắn. Kiểm tra giao dịch đang
                  chờ trước khi gửi lại.
                </Caption>
                <Button
                  title="Tải lại giao dịch"
                  secondary
                  onPress={() => void topup.reload()}
                  disabled={busy}
                />
              </>
            )}
            <Button
              title="Tạo mã nạp payOS"
              loading={topup.operation.busy}
              disabled={busy || topup.recoveryRequired || !topup.availability.data.available}
              onPress={() => void local.run(async () => { await topup.create(inputAmount()); })}
            />
            {!topup.availability.data.available && (
              <Caption>
                payOS chưa sẵn sàng trên máy chủ. Vui lòng thử lại sau.
              </Caption>
            )}
          </View>
        )
      )}
      {confirmCancel && (
        <BottomSheet
          title="Hủy mã nạp tiền"
          close={() => setConfirmCancel(false)}
        >
          <Caption>
            Máy chủ sẽ kiểm tra trước khi hủy. Nếu đã nhận tiền, kết quả thanh toán sẽ được giữ lại.
          </Caption>
          <Button
            title="Xác nhận hủy mã"
            onPress={() => {
              setConfirmCancel(false);
              void topup.cancel();
            }}
          />
          <Button
            title="Quay lại"
            secondary
            onPress={() => setConfirmCancel(false)}
          />
        </BottomSheet>
      )}
      <View style={styles.secure}>
        <Icon name="shield" size={13} color={colors.strong} />
        <Text style={styles.secureText}>
          Giao dịch được xác nhận tại SCANMS
        </Text>
      </View>
    </Card>
  );
}
const styles = StyleSheet.create({
  amount: { fontSize: 24, fontWeight: "700", color: colors.strong },
  detail: { fontSize: 12, color: colors.ink, lineHeight: 18 },
  qr: {
    width: 230,
    height: 230,
    maxWidth: "100%",
    alignSelf: "center",
    backgroundColor: colors.white,
  },
  selected: { backgroundColor: colors.soft, borderColor: colors.brand },
  presets: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  preset: {
    width: "48%",
    padding: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
  },
  presetText: { color: colors.ink, fontSize: 12 },
  secure: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingTop: 13,
  },
  secureText: { color: colors.muted, fontSize: 10 },
});
