import { z } from "zod";
import { isSandboxPayout } from "./gateway-contract";

export const PDF_MIME = "application/pdf";
export const MAX_CERTIFICATE_BYTES = 5 * 1024 * 1024;
export const Certificate = z.object({
  issuer: z.string(),
  certificateNumber: z.string(),
  issuedAt: z.string(),
});

export function isPdfHeader(bytes: Uint8Array) {
  return [37, 80, 68, 70, 45].every((byte, index) => bytes[index] === byte);
}

export function vietnamIssuedAt(value: string) {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== iso
  )
    return null;
  return `${iso}T00:00:00+07:00`;
}

export function canAccessTaxCertificate(payout: {
  taxAmount: string | number;
  transferProvider?: string | null;
  bankRefCode?: string | null;
}) {
  return Number(payout.taxAmount) > 0 && !isSandboxPayout(payout);
}

export const financeDate = (value?: string | null) =>
  value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleDateString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
      })
    : "Chưa ghi nhận";
