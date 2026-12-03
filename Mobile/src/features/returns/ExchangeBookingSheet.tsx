import { useState } from "react";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption, ErrorNotice, Field } from "../../components/ui";
import { DetailLine, useCommand } from "../common/shared";
import { RegionPicker } from "../addresses/RegionPicker";
import type { Address } from "../customer/customer-contracts";
import { api } from "../../services/api";
import { money } from "../../types/contracts";

type Recipient = { name?: string; phone?: string; address?: string; provinceName?: string; districtName?: string; wardName?: string };
type Package = { weight: number; length: number; width: number; height: number };
export function ExchangeBookingSheet({ id, recipient, parcel, close }: { id: string; recipient?: Recipient | null; parcel?: Package | null; close(): void }) {
  const [name, setName] = useState(recipient?.name || ""), [phone, setPhone] = useState(recipient?.phone || ""), [address, setAddress] = useState(recipient?.address || "");
  const [region, setRegion] = useState<Partial<Address>>({ provinceName: recipient?.provinceName || "", districtName: recipient?.districtName || "", wardName: recipient?.wardName || "" });
  const [weight, setWeight] = useState(String(parcel?.weight || "")), [quote, setQuote] = useState<{ key: string; fee: number }>();
  const command = useCommand();
  const payload = () => z.object({ name: z.string().trim().min(1), phone: z.string().regex(/^\+?[0-9]{9,15}$/), address: z.string().trim().min(5), provinceName: z.string().min(1), districtName: z.string().min(1), wardName: z.string().min(1), weight: z.coerce.number().int().min(1).max(19999), length: z.number().int().min(1).max(200), width: z.number().int().min(1).max(200), height: z.number().int().min(1).max(200) }).parse({ name, phone, address, provinceName: region.provinceName, districtName: region.districtName, wardName: region.wardName, weight, length: parcel?.length, width: parcel?.width, height: parcel?.height });
  const validQuote = () => { try { return quote && quote.key === JSON.stringify(payload()); } catch { return false; } };
  return <BottomSheet title="Gửi hàng đổi qua GHN" close={close}>
    <Field label="Người nhận *" value={name} onChangeText={setName} />
    <Field label="Điện thoại *" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
    <RegionPicker value={region} onChange={setRegion} disabled={command.busy} />
    <Field label="Địa chỉ chi tiết *" value={address} onChangeText={setAddress} multiline />
    <Field label="Khối lượng sau đóng gói (g) *" value={weight} onChangeText={setWeight} keyboardType="numeric" />
    <Caption>Shop trả cước · KOL/Khách không trả thêm tiền hàng.</Caption>
    {(!parcel?.length || !parcel.width || !parcel.height) && <Caption>Chưa có quy cách đóng gói của sản phẩm. Bổ sung tại thông tin sản phẩm trước khi tạo vận đơn.</Caption>}
    <Button title="Tính cước GHN" secondary loading={command.busy} onPress={() => void command.run(async () => {
      const body = payload();
      const response = z.object({ amount: z.number().nonnegative() }).parse(await api.request(`/returns/${id}/exchange-quote`, { method: "POST", body }));
      setQuote({ key: JSON.stringify(body), fee: response.amount });
    })} />
    {validQuote() && <DetailLine label="Cước dự kiến" value={money(quote!.fee)} />}
    <ErrorNotice error={command.error} />
    <Button title="Tạo vận đơn hàng đổi" soft loading={command.busy} disabled={!validQuote()} onPress={() => {
      if (validQuote()) void command.execute(`/returns/${id}/exchange-booking`, "POST", payload(), close);
    }} />
  </BottomSheet>;
}
