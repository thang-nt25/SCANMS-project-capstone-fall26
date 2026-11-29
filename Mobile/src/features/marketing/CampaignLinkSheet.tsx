import { useEffect, useState } from "react";
import { z } from "zod";
import { Button, Caption, ErrorNotice, Field } from "../../components/ui";
import { Sheet, useCommand, useResource } from "../common/shared";
import { SelectField } from "../common/SelectField";
import { MarketingProductPicker } from "./MarketingProductPicker";
import { createLinkInput, linkChannels } from "./referral-link-input";
const EligibleProducts = z.array(z.object({
  id: z.string(), title: z.string(), imageUrl: z.string().nullish(),
  price: z.union([z.string(), z.number()]), estimatedCommissionRate: z.number().nullish(),
  store: z.object({ id: z.string(), name: z.string() }),
}));

export function CampaignLinkSheet({ storeId, initialProductId, close, created }: {
  storeId?: string; initialProductId?: string; close(): void; created(): void;
}) {
  const command = useCommand();
  const [productId, setProductId] = useState(initialProductId || "");
  const [label, setLabel] = useState("");
  const [channel, setChannel] = useState<z.infer<typeof createLinkInput>["channel"]>("TIKTOK");
  const [utmSource, setUtmSource] = useState(""), [utmMedium, setUtmMedium] = useState("");
  const [utmCampaign, setUtmCampaign] = useState(""), [utmContent, setUtmContent] = useState("");
  const [createError, setCreateError] = useState("");
  const [productPage, setProductPage] = useState(1);
  const [moreProducts, setMoreProducts] = useState<z.infer<typeof EligibleProducts>>([]);
  const eligible = useResource("eligible-link-products", `/collaborator/referral-links/products?page=${productPage}&limit=100${storeId ? `&storeId=${storeId}` : ""}`, EligibleProducts);
  useEffect(() => {
    if (!eligible.data) return;
    setMoreProducts(current => productPage === 1 ? eligible.data : [...current.filter(item => !eligible.data.some(next => next.id === item.id)), ...eligible.data]);
  }, [eligible.data, productPage]);
  return (
      <Sheet title="Link riêng cho chiến dịch" close={() => { if (!command.busy) close(); }}>
        <Caption>Link và QR tiêu chuẩn đã được cấp sẵn khi hợp tác. Chỉ tạo link riêng khi cần theo dõi một chiến dịch hoặc kênh cụ thể.</Caption>
        <MarketingProductPicker products={moreProducts} value={productId} onChange={setProductId} disabled={command.busy} loading={eligible.isLoading} error={eligible.error} onRefresh={() => void eligible.refetch()} />
        {eligible.data?.length === 100 && <Button title="Xem thêm sản phẩm" secondary disabled={eligible.isFetching} onPress={() => setProductPage(page => page + 1)} />}
        <Field label="Nhãn gợi nhớ *" value={label} onChangeText={setLabel} editable={!command.busy} maxLength={150} placeholder="Ví dụ: Review TikTok tháng 11" />
        <SelectField compact label="Kênh quảng bá" value={channel} options={linkChannels} onChange={value => setChannel(value as typeof channel)} disabled={command.busy} />
        <Field label="Nguồn UTM" value={utmSource} onChangeText={setUtmSource} editable={!command.busy} maxLength={100} />
        <Field label="Định dạng UTM" value={utmMedium} onChangeText={setUtmMedium} editable={!command.busy} maxLength={100} />
        <Field label="Chiến dịch UTM" value={utmCampaign} onChangeText={setUtmCampaign} editable={!command.busy} maxLength={100} />
        <Field label="Vị trí nội dung UTM" value={utmContent} onChangeText={setUtmContent} editable={!command.busy} maxLength={100} />
        <ErrorNotice error={createError || eligible.error || command.error} />
        <Button title="Tạo link" loading={command.busy} onPress={() => {
          const parsed = createLinkInput.safeParse({ productId, label, channel, utmSource, utmMedium, utmCampaign, utmContent });
          if (!parsed.success) { setCreateError(parsed.error.issues[0]?.message || "Kiểm tra thông tin link."); return; }
          setCreateError("");
          void command.execute("/collaborator/referral-links", "POST", parsed.data, () => { created(); close(); });
        }} />
      </Sheet>
  );
}
