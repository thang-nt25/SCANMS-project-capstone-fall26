import { z } from "zod";

const proofUrls = z.string()
  .transform(value => value.split(/[\n,]/).map(url => url.trim()).filter(Boolean))
  .pipe(z.array(z.string().url()).max(10));

export const ShopDisputeResponseSchema = z.object({
  storeResponse: z.string().trim().min(1, "Nhập nội dung giải trình.").max(5000),
  storeProofImages: proofUrls,
});
