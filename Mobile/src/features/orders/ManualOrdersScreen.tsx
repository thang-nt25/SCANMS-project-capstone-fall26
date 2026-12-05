import { FilterTabs, SectionTitle as Title } from "../../components/RecordList";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Text } from "react-native";
import { randomUUID } from "expo-crypto";
import { z } from "zod";
import {
  Badge,
  Button,
  Caption,
  Card,
  ErrorNotice,
  Field,
  Screen,
} from "../../components/ui";
import { ProductSchema } from "../../types/contracts";
import { api } from "../../services/api";
import { shareExport, XLSX_MIME } from "../../services/exports";
import {
  QueryState,
  required,
  useActor,
  useCommand,
  useResource,
} from "../common/shared";
import { SelectField } from "../common/SelectField";
import { validateInput } from "../../utils/validate-input";
import { manualOrderSkuOptions } from "./manual-order-options";
import { RegionPicker } from "../addresses/RegionPicker";
import type { Address } from "../customer/customer-contracts";
import { money } from "../../types/contracts";
import { DetailLine } from "../common/shared";
const Input = z.object({
  storeId: z.string().uuid(),
  requestId: z.string().uuid(),
  customerName: required.max(150),
  customerPhone: required.max(20).regex(/^\+?\d{9,15}$/),
  shippingAddress: required.min(10).max(1000),
  items: z
    .array(
      z.object({
        sku: required.max(100),
        quantity: z.number().int().positive().max(2147483647),
      }),
    )
    .min(1)
    .max(100),
});
const ImportResult = z.object({
  summary: z.object({
    importedOrders: z.number(),
    skippedOrders: z.number(),
    errorRows: z.number(),
  }),
  errors: z.array(
    z.object({
      row: z.number(),
      message: z.string(),
      orderCode: z.string().optional(),
    }),
  ),
});
export function ManualOrdersScreen() {
  const [mode, setMode] = useState("manual");
  const { user, reviewer, store } = useActor(),
    command = useCommand(),
    [storeId, setStoreId] = useState(store?.id || "");
  const allStores = useResource(
    "manual-stores",
    "/stores/all-admin",
    z.array(z.object({ id: z.string(), name: z.string() })),
    reviewer,
  );
  const products = useResource(
    "manual-products",
    `/products?storeId=${storeId}&page=1&limit=100`,
    z.object({ items: z.array(ProductSchema) }),
    Boolean(storeId) && mode === "manual",
  );
  const [requestId, setRequestId] = useState(() => randomUUID()),
    [customerName, setName] = useState(""),
    [customerPhone, setPhone] = useState(""),
    [address, setAddress] = useState("");
  const [selectedSku, setSelectedSku] = useState(""),
    [quantity, setQuantity] = useState("1"),
    [lines, setLines] = useState<
      { productId: string; sku: string; title: string; quantity: number }[]
    >([]);
  const [imported, setImported] = useState<z.infer<typeof ImportResult> | null>(
      null,
    ),
    [created, setCreated] = useState("");
  const [region, setRegion] = useState<Partial<Address>>({}), [email, setEmail] = useState(""), [note, setNote] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const fullAddress = [address.trim(), region.wardName, region.districtName, region.provinceName].filter(Boolean).join(", ");
  const ready = !!storeId && !!region.wardCode && address.trim().length >= 5 && lines.length > 0;
  const shipping = useQuery({
    queryKey: [user.id, "manual-shipping-quote", storeId, fullAddress, lines],
    queryFn: async ({ signal }) => z.object({ totalFee: z.number().finite().nonnegative() }).parse(await api.request("/shipping/ghn/quote-address", {
      method: "POST", body: { storeId, address: fullAddress, items: lines.map(line => ({ productId: line.productId, quantity: line.quantity })) }, signal, timeout: 25000,
    })), enabled: mode === "manual" && ready, retry: false,
  });
  const voucher = useQuery({
    queryKey: [user.id, "manual-discount-quote", storeId, customerPhone, discountCode.trim(), lines],
    queryFn: async ({ signal }) => z.object({ code: z.string(), discountAmount: z.number().finite().nonnegative(), message: z.string().optional() }).parse(await api.request("/orders/manual/discount", {
      method: "POST", body: { storeId, customerPhone, discountCode: discountCode.trim(), items: lines.map(({ sku, quantity }) => ({ sku, quantity })) }, signal,
    })), enabled: false, retry: false,
  });
  return (
    <Screen scroll compact>
      <FilterTabs
        label="Nhập đơn hàng"
        value={mode}
        options={[
          { value: "manual", label: "Tạo đơn" },
          { value: "excel", label: "Import Excel" },
        ]}
        onChange={setMode}
      />
      <Caption>Chọn gian hàng rồi nhập đơn hoặc tải danh sách Excel.</Caption>
      {reviewer ? (
        <SelectField
          label="Gian hàng"
          disabled={command.busy}
          value={storeId}
          options={(allStores.data || []).map((item) => ({
            value: item.id,
            label: item.name,
          }))}
          onChange={(id) => {
            setStoreId(id);
            setLines([]);
            setSelectedSku("");
            setRequestId(randomUUID());
          }}
        />
      ) : (
        <Caption>{store?.name}</Caption>
      )}
      <QueryState
        loading={
          (mode === "manual" && products.isLoading) || allStores.isLoading
        }
        error={(mode === "manual" && products.error) || allStores.error}
        retry={() => {
          if (mode === "manual" && storeId) void products.refetch();
          if (reviewer) void allStores.refetch();
        }}
      />
      <ErrorNotice error={command.error} />
      {mode === "manual" && (
        <>
          <Field
            label="Tên khách hàng"
            value={customerName}
            onChangeText={setName}
            editable={!command.busy}
          />
          <Field
            label="Số điện thoại khách"
            value={customerPhone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            editable={!command.busy}
          />
          <Field
            label="Địa chỉ đầy đủ"
            value={address}
            onChangeText={setAddress}
            multiline
            editable={!command.busy}
          />
          <RegionPicker value={region} onChange={setRegion} disabled={command.busy} />
          <Field label="Email khách · Không bắt buộc" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
          <SelectField
            label="Sản phẩm / phân loại"
            value={selectedSku}
            options={manualOrderSkuOptions(products.data?.items || [])}
            onChange={setSelectedSku}
            disabled={command.busy}
          />
          <Field
            label="Số lượng"
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="number-pad"
            editable={!command.busy}
          />
          <Button
            title="Thêm vào đơn"
            secondary
            loading={command.busy}
            disabled={!selectedSku}
            onPress={() =>
              void command.run(async () => {
                const qty = validateInput(
                    z.coerce.number().int().min(1).max(999),
                    quantity,
                  ),
                  product = products.data!.items.find(item => item.sku === selectedSku || item.variants?.some(variant => variant.sku === selectedSku));
                if (!product) throw new Error("Không tìm thấy SKU đã chọn trong gian hàng.");
                const variant = product.variants?.find(item => item.sku === selectedSku);
                const available = variant?.stockQuantity ?? product.stockQuantity;
                if (available !== undefined && qty > available) throw new Error(`SKU chỉ còn ${available} sản phẩm trong kho.`);
                setLines((old) => [
                  ...old.filter((item) => item.sku !== selectedSku),
                  {
                    productId: product.id,
                    sku: selectedSku,
                    title: variant ? `${product.title} · ${variant.name}` : product.title,
                    quantity: qty,
                  },
                ]);
              })
            }
          />
          {lines.map((line) => (
            <Card key={line.sku}>
              <Text>
                {line.title} × {line.quantity}
              </Text>
              <Button
                title="Bỏ dòng"
                secondary
                disabled={command.busy}
                onPress={() =>
                  setLines((old) =>
                    old.filter((item) => item.sku !== line.sku),
                  )
                }
              />
            </Card>
          ))}
          <Field label="Mã ưu đãi KOL · Không bắt buộc" value={discountCode} onChangeText={setDiscountCode} autoCapitalize="characters" maxLength={20} />
          {!!discountCode.trim() && <Button title="Kiểm tra mã ưu đãi" secondary loading={voucher.isFetching} disabled={!lines.length || !customerPhone.trim()} onPress={() => void voucher.refetch()} />}
          <ErrorNotice error={voucher.error || shipping.error} retry={() => void shipping.refetch()} />
          {voucher.data && <DetailLine label={`Giảm giá · ${voucher.data.code}`} value={money(voucher.data.discountAmount)} />}
          {shipping.data && <DetailLine label="Cước GHN dự kiến" value={money(shipping.data.totalFee)} />}
          {shipping.isFetching && <Caption>Đang tính cước GHN…</Caption>}
          <Field label="Ghi chú · Không bắt buộc" value={note} onChangeText={setNote} multiline maxLength={1000} />
          {created && <Badge>Đã tạo đơn {created}</Badge>}
          <Button
            title="Tạo đơn thủ công"
            loading={command.busy}
            disabled={!ready || !shipping.data || shipping.isFetching}
            onPress={() =>
              void command.run(async () => {
                const body = validateInput(Input, {
                  storeId,
                  requestId,
                  customerName,
                  customerPhone,
                  shippingAddress: address,
                  items: lines.map(({ sku, quantity: count }) => ({
                    sku,
                    quantity: count,
                  })),
                });
                if (!shipping.data || !ready) throw new Error("Chọn đủ khu vực và chờ báo phí GHN.");
                const customerEmail = email.trim() ? z.email("Email khách không hợp lệ.").parse(email.trim()) : undefined;
                if (discountCode.trim() && (!voucher.data || voucher.isFetching)) throw new Error("Kiểm tra lại mã ưu đãi sau khi đổi thông tin đơn.");
                const completeBody = { ...body,
                  customer: { name: customerName.trim(), phone: customerPhone.trim(), email: customerEmail, address: address.trim(), province: region.provinceName, district: region.districtName, ward: region.wardName },
                  shippingAddress: fullAddress, shippingFee: shipping.data.totalFee, paymentMethod: "MANUAL",
                  ...(voucher.data && discountCode.trim() ? { discountCode: voucher.data.code, discountAmount: voucher.data.discountAmount } : {}), note: note.trim() || undefined,
                };
                const response = z
                  .object({ order: z.object({ externalOrderSn: z.string() }) })
                  .parse(
                    await api.request("/orders/manual", {
                      method: "POST",
                      body: completeBody,
                      timeout: 60000,
                    }),
                  );
                setCreated(response.order.externalOrderSn);
                setLines([]);
                setRequestId(randomUUID());
              })
            }
          />
        </>
      )}
      {mode === "excel" && (
        <>
          <Title>Import Excel</Title>
          <Button
            title="Tải file mẫu Excel"
            secondary
            loading={command.busy}
            onPress={() =>
              void command.run(() =>
                shareExport(
                  "/orders/import-excel/template",
                  "SCANMS-Orders-Template.xlsx",
                  XLSX_MIME,
                ),
              )
            }
          />
          <Button
            title="Chọn file Excel & import"
            secondary
            loading={command.busy}
            disabled={!storeId}
            onPress={() =>
              void command.run(async () => {
                const DocumentPicker = await import("expo-document-picker");
                const selected = await DocumentPicker.getDocumentAsync({
                  type: [XLSX_MIME],
                  copyToCacheDirectory: true,
                  multiple: false,
                });
                if (selected.canceled) return;
                const file = selected.assets[0];
                if (
                  !file.size ||
                  file.size > 5 * 1024 * 1024 ||
                  !/\.xlsx$/i.test(file.name)
                )
                  throw new Error("Chọn file .xlsx tối đa 5 MB.");
                const data = new FormData();
                data.append("storeId", storeId);
                const { File } = await import("expo-file-system");
                data.append("file", new File(file.uri), file.name);
                setImported(
                  ImportResult.parse(
                    await api.request("/orders/import-excel", {
                      method: "POST",
                      body: data,
                      timeout: 120000,
                    }),
                  ),
                );
              })
            }
          />
          {imported && (
            <>
              <Badge>
                Đã nhập {imported.summary.importedOrders} · Bỏ qua{" "}
                {imported.summary.skippedOrders} · Dòng lỗi{" "}
                {imported.summary.errorRows}
              </Badge>
              {imported.errors.map((item, index) => (
                <Caption key={`${item.row}-${index}`}>
                  Dòng {item.row}
                  {item.orderCode ? ` · ${item.orderCode}` : ""}: {item.message}
                </Caption>
              ))}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
