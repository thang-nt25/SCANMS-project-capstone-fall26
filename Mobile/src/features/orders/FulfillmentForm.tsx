import { useState } from "react";
import { View } from "react-native";
import { z } from "zod";
import { api } from "../../services/api";
import {
  Button,
  Caption,
  Card,
  ErrorNotice,
  Field,
  Title,
} from "../../components/ui";
import { useOperation } from "../../hooks/useOperation";
import { validateInput } from "../../utils/validate-input";
import type { Order } from "../../types/contracts";
import { confirmAction } from "../common/shared";
import { useSuccessToast } from "../../components/SuccessToast";
import { fulfillmentStage, type GhnEnvironment } from "./fulfillment-policy";
const Input = z.object({
  trackingNumber: z
    .string()
    .trim()
    .min(5)
    .max(50)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/),
  carrierName: z.string().trim().min(1).max(80),
  note: z.string().trim().max(500),
});
export function FulfillmentForm({
  order,
  refresh,
}: {
  order: Order;
  refresh(): Promise<unknown>;
}) {
  const operation = useOperation(),
    [trackingNumber, setTrackingNumber] = useState(""),
    [carrierName, setCarrierName] = useState(""),
    [note, setNote] = useState("");
  const [showManual, setShowManual] = useState(false);
  const success = useSuccessToast();
  const stage = fulfillmentStage(order);
  if (!stage) return null;
  const confirm = () =>
    void operation.run(async () => {
      const response = await api.request(`/orders/${order.id}/confirm`, { method: "POST" });
      z.object({ success: z.literal(true), shopConfirmedAt: z.string().min(1) }).parse(response);
      await refresh();
      success("Đã xác nhận đơn hàng");
    });
  const submit = () =>
    operation.run(async () => {
      const input = validateInput(Input, { trackingNumber, carrierName, note });
      await api.request(`/orders/${order.id}/fulfillment`, {
        method: "PATCH",
        body: { ...input, status: "SHIPPING" },
      });
    }, refresh);
  const create = (environment: GhnEnvironment) =>
    void operation.run(async () => {
      try {
        const result = await api.request(
          `/shipping/ghn/create-order/${order.id}`,
          {
            method: "POST",
            body: { environment, note: note.trim() },
            timeout: 65000,
          },
        );
        const { trackingNumber } = z
          .object({ trackingNumber: z.string().min(1) })
          .parse(result);
        success(
          `Đã tạo vận đơn ${environment === "LIVE" ? "GHN" : "thử nghiệm"} · ${trackingNumber}`,
        );
      } finally {
        // A lost response can still leave a valid waybill on the server.
        await refresh();
      }
    });
  return (
    <Card style={{ marginHorizontal: 0 }}>
      <Title>Bàn giao vận chuyển</Title>
      {stage === "confirm" ? (
        <>
          <Caption>Xác nhận đơn để chuẩn bị hàng và tạo vận đơn.</Caption>
          <Button
            title="Xác nhận đơn hàng"
            loading={operation.busy}
            soft
            onPress={confirm}
          />
        </>
      ) : (
        <>
          <Field
            label="Ghi chú giao hàng · Tùy chọn"
            value={note}
            onChangeText={setNote}
            maxLength={500}
            editable={!operation.busy}
          />
          {stage === "create" && (
            <View style={{ gap: 8 }}>
              <Button
                title="Tạo vận đơn GHN thật"
                soft
                loading={operation.busy}
                onPress={() =>
                  confirmAction(
                    "Tạo vận đơn GHN thật?",
                    `Đơn ${order.externalOrderSn} sẽ được gửi sang GHN để giao hàng.`,
                    () => create("LIVE"),
                  )
                }
              />
              <Button
                title="GHN thử nghiệm"
                secondary
                disabled={operation.busy}
                onPress={() => create("TEST")}
              />
            </View>
          )}
          <Button
            title={showManual ? "Ẩn nhập mã vận đơn" : "Nhập mã vận đơn có sẵn"}
            secondary
            disabled={operation.busy}
            onPress={() => setShowManual(!showManual)}
          />
          {showManual && (
            <>
              <Field
                label="Đơn vị vận chuyển"
                value={carrierName}
                onChangeText={setCarrierName}
                maxLength={80}
                editable={!operation.busy}
              />
              <Field
                label="Mã vận đơn"
                value={trackingNumber}
                onChangeText={setTrackingNumber}
                maxLength={50}
                editable={!operation.busy}
                autoCapitalize="characters"
              />
              <Button
                title="Lưu mã và xác nhận đã gửi"
                loading={operation.busy}
                onPress={() => void submit()}
              />
            </>
          )}
        </>
      )}
      <ErrorNotice error={operation.error} />
    </Card>
  );
}
