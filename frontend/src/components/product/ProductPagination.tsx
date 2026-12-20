export function ProductPagination({ page, total, pageSize, onChange, noun }: {
  page: number; total: number; pageSize: number; onChange: (page: number) => void; noun: string;
}) {
  if (!total) return null;
  const pages = Math.ceil(total / pageSize);
  return <div className="product-pagination">
    <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} / {total} {noun}</span>
    {pages > 1 && <nav aria-label={`Phân trang ${noun}`}>
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Trước</button>
      <span aria-live="polite">{page} / {pages}</span>
      <button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Sau</button>
    </nav>}
  </div>;
}
