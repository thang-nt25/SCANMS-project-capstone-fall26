import { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Clock, Coins, FileText, Package, Pencil, Plus, Search, ShoppingBag, SlidersHorizontal, Store } from 'lucide-react';
import type { CostRow, OperationReports } from '../../services/finance-operations.service';
import './cost-table.css';

const typeLabel = { ORDER: 'Đơn hàng', SAMPLE: 'Mẫu thử' };
const status = (r: CostRow) => r.amount === null ? 'Cần bổ sung' : 'Đã ghi nhận';
const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫';
const size = 10;
const initial = { query: '', store: '', state: '', page: 1 };

export function useCostTable(report: OperationReports['costs'] | null, month: string) {
  const rows = report?.items ?? [];
  const [selected, select] = useState<CostRow | null>(null);
  const [filters, setFilters] = useState({ ...initial, month });
  if (filters.month !== month) {
    setFilters({ ...initial, month });
    select(null);
  }
  const { query, store, state } = filters;
  const stores = useMemo(() => {
    const names = new Map(report?.stores?.map(s => [s.id, s.name]));
    for (const row of report?.items ?? []) names.set(row.storeId, row.storeName);
    const counts = new Map<string, number>();
    for (const name of names.values()) counts.set(name, (counts.get(name) ?? 0) + 1);
    for (const [id, name] of names) {
      if (counts.get(name)! > 1) names.set(id, name + ' · ' + id.slice(0, 8).toUpperCase());
    }
    return new Map([...names].sort((a,b) => a[1].localeCompare(b[1], 'vi')));
  }, [report]);
  const summaryRows = store ? rows.filter(row => row.storeId === store) : rows;
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter(r => (!store || r.storeId === store)
      && (!state || status(r) === state) && (r.code.toLowerCase().includes(term) || r.subjectId.toLowerCase().includes(term)));
  }, [rows, query, store, state]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const page = Math.min(filters.page, pages);
  const start = (page - 1) * size;
  const update = (change: Partial<typeof initial>) => setFilters({ ...filters, page: 1, ...change });
  const exportRows = async () => ({
    name: 'Chi phí và giá vốn',
    columns: ['Mã đơn / mẫu', 'Nhãn hàng', 'Loại', 'Giá vốn thực tế', 'Trạng thái', 'Căn cứ kế toán', 'ID'],
    rows: filtered.map(r => [r.code, stores.get(r.storeId), typeLabel[r.subjectType], r.amount === null ? null : Number(r.amount), status(r), r.evidence, r.subjectId]),
  });
  return { selected, select, summaryRows, stores, filters, update, pages, page, total: filtered.length, items: filtered.slice(start, start + size), exportRows };
}

export function CostMetrics({ rows }: { rows?: CostRow[] }) {
  let total = 0, samples = 0, missing = 0, sampleCount = 0, recordedSamples = 0;
  for (const row of rows ?? []) {
    if (row.subjectType === 'SAMPLE') sampleCount++;
    if (row.amount === null) { missing++; continue; }
    const cents = Math.round(Number(row.amount) * 100);
    total += cents;
    if (row.subjectType === 'SAMPLE') { samples += cents; recordedSamples++; }
  }
  const count = rows?.length ?? 0;
  const orderCount = count - sampleCount;
  const recordedOrders = count - missing - recordedSamples;
  return <section className="kol-metrics" aria-label="Tổng hợp giá vốn trong tháng">
    {[
      { label: 'Tổng giá vốn', value: money(total / 100), icon: Coins, note: count ? 'Đã ghi nhận ' + (count - missing) + '/' + count + ' khoản' : 'Không có đơn hoặc mẫu trong kỳ' },
      { label: 'Giá vốn đơn hàng', value: money((total - samples) / 100), icon: ShoppingBag, note: orderCount ? 'Đã ghi nhận ' + recordedOrders + '/' + orderCount + ' đơn' : 'Không có đơn hàng trong kỳ' },
      { label: 'Giá vốn mẫu thử', value: money(samples / 100), icon: Package, note: sampleCount ? 'Đã ghi nhận ' + recordedSamples + '/' + sampleCount + ' mẫu thử' : 'Không có mẫu thử trong kỳ' },
      { label: 'Khoản cần bổ sung', value: missing + ' khoản', icon: FileText, note: missing ? 'Chưa ghi nhận giá vốn' : 'Không có khoản còn thiếu' },
    ].map(({ label, value, icon: Icon, note }) => <article key={label}>
      <Icon aria-hidden="true"/><h3>{label}</h3><strong>{rows ? value : '—'}</strong><span>{rows ? note : "Đang tải…"}</span>
    </article>)}
  </section>;
}

export function CostFilters({ table }: { table: ReturnType<typeof useCostTable> }) {
  const { filters, update, stores } = table;
  return <div className="cost-filters">
      <label><Search size={16}/><input aria-label="Tìm mã đơn hàng, mẫu thử" type="search" placeholder="Tìm mã đơn hàng, mẫu thử…" value={filters.query} onChange={e => update({ query: e.target.value })}/></label>
      <label><Store size={16} aria-hidden="true"/><select aria-label="Nhãn hàng" value={filters.store} onChange={e => update({ store: e.target.value })}>
        <option value="">Tất cả nhãn hàng</option>
        {[...stores].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select><ChevronDown size={16}/></label>
      <label><SlidersHorizontal size={16} aria-hidden="true"/><select aria-label="Trạng thái giá vốn" value={filters.state} onChange={e => update({ state: e.target.value })}>
        <option value="">Tất cả trạng thái</option><option>Cần bổ sung</option><option>Đã ghi nhận</option>
      </select><ChevronDown size={16}/></label>
    </div>;
}

export function CostTable({ table }: { table: ReturnType<typeof useCostTable> }) {
  const { filters, update, stores, items, total, page, pages, select } = table;
  const first = Math.max(1, Math.min(page - 2, pages - 4));
  const numbers = Array.from(new Set([1, ...Array.from({ length: Math.min(5, pages) }, (_, i) => first + i), pages]));
  return <section className="cost-list" aria-label="Danh sách giá vốn">
    <div className="cost-scroll">
      <table>
        <thead><tr>{['Mã đơn / mẫu','Nhãn hàng','Loại','Giá vốn thực tế','Trạng thái','Thao tác'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{items.map(row => {
          const missing = row.amount === null;
          return <tr key={row.subjectType + row.subjectId}>
            <td title={row.subjectId}>{row.code}</td><td>{stores.get(row.storeId)}</td><td>{typeLabel[row.subjectType]}</td>
            <td>{missing ? '—' : money(Number(row.amount))}</td>
            <td><span className="payout-state" data-status={missing ? "PENDING" : "APPROVED"}><span>{missing ? <Clock size={15} color="#D97706"/> : <CircleCheck size={15} color="#059669"/>}</span>{status(row)}</span></td>
            <td><button className="kol-view" type="button" onClick={() => select(row)}>{missing ? <Plus size={15}/> : <Pencil size={14}/>}{missing ? 'Bổ sung' : 'Chỉnh sửa'}</button></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    {!total && <p role="status">{filters.query || filters.state ? 'Không có khoản phù hợp với bộ lọc.' : 'Kỳ này chưa có đơn hàng hoặc mẫu thử đủ điều kiện.'}</p>}
    {!!total && <footer>
      <nav aria-label="Phân trang giá vốn">
        <button type="button" aria-label="Trang trước" disabled={page === 1} onClick={() => update({ page: page - 1 })}><ChevronLeft size={16}/></button>
        {numbers.map((n,i) => <span key={n}>{n - numbers[i-1] > 1 && '…'}<button type="button" aria-current={n === page ? 'page' : undefined} onClick={() => update({ page: n })}>{n}</button></span>)}
        <button type="button" aria-label="Trang sau" disabled={page === pages} onClick={() => update({ page: page + 1 })}><ChevronRight size={16}/></button>
      </nav>
    </footer>}
  </section>;
}
