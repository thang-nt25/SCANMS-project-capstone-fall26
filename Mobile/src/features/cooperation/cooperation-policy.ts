import { z } from "zod";
import type { Cooperation } from "../../types/contracts";

export function canRequestCooperation(status?: string) {
  return status === undefined || status === "REJECTED" || status === "TERMINATED";
}

export function canRespondToCooperation(
  relation: Pick<Cooperation, "status" | "requestedByKol">,
  shop: boolean,
) {
  return relation.status === "PENDING" && relation.requestedByKol === shop;
}

export function cooperationLabel(status?: string, requestedByKol?: boolean) {
  switch (status) {
    case "APPROVED": return "Đang hợp tác";
    case "PENDING": return requestedByKol ? "Chờ Shop duyệt" : "Chờ KOL phản hồi";
    case "REJECTED": return "Đã từ chối";
    case "TERMINATED": return "Đã chấm dứt hợp tác";
    case "BLOCKED": return "Đã khóa hợp tác";
    default: return "Chưa hợp tác";
  }
}

export const terminationChecks = {
  DEAL: "Thỏa thuận độc quyền",
  KPI: "Thù lao KPI chờ đối soát",
  VOUCHER: "Mã ưu đãi KOL",
  SAMPLE: "Hàng mẫu & video review",
} as const;

export const TerminationEligibilitySchema = z.object({
  status: z.string(),
  canTerminate: z.boolean(),
  blockers: z.array(z.object({
    key: z.enum(["DEAL", "KPI", "VOUCHER", "SAMPLE"]),
    detail: z.string(),
  })),
});

export function canTerminateCooperation(data?: z.infer<typeof TerminationEligibilitySchema>) {
  return data?.status === "APPROVED" && data.canTerminate && data.blockers.length === 0;
}
