type TaxRow = {
  id: string; amount: string | number; taxAmount: string | number; netAmount: string | number;
  bankRefCode?: string | null;
  collaborator: { fullName: string; collaboratorProfile?: { taxCode?: string | null } | null };
};
export function taxCsv(items: TaxRow[]) {
  const cell = (value: unknown) => {
    const text = String(value ?? "");
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return "\uFEFF" + [
    ["Mã chi trả", "Đối tác", "Mã số thuế", "Thu nhập gộp", "Thuế khấu trừ", "Thực nhận", "Mã ngân hàng"],
    ...items.map(row => [row.id, row.collaborator.fullName, row.collaborator.collaboratorProfile?.taxCode,
      row.amount, row.taxAmount, row.netAmount, row.bankRefCode]),
  ].map(row => row.map(cell).join(",")).join("\r\n");
}
