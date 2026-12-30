import { BankLogo, PayoutStatement } from './PayoutStatement';
import { PayoutStatus, customerPayoutLabels, payoutIcons } from './PayoutStatus';
import { allPages, localDate, useFinanceExport, type ReportRange, type ExportSlot } from './finance-export';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, UserRound, ReceiptText, CheckCircle2, Copy, FileText, Loader2, XCircle } from 'lucide-react';
import { WithdrawalAction } from './WithdrawalAction';
import { customerWithdrawals, type CustomerWithdrawal, type WithdrawalPage } from '../../services/customer-withdrawals.service';
import { withdrawalButtonClass, withdrawalCode, withdrawalMoney } from './CustomerWithdrawals';
import { PayoutToolbar } from './PayoutToolbar';
import { findBankByQuery } from '../../config/banks.config';
import { Modal } from '../ui/Modal';
import { PayoutCompactSummary, PayoutProofField } from './PayoutCompactFields';
import { toast } from '../../utils/toast';

export default function AdminCustomerWithdrawals({ onChanged, active = true, range = {}, exportSlot }: { range?: ReportRange; exportSlot?: ExportSlot; onChanged?: () => void; active?: boolean } = {}) {
  const [data, setData] = useState<WithdrawalPage | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const requestVersion = useRef(0);
  const loadedScope = useRef('');
  useEffect(() => { const timer = setTimeout(() => { setPage(1); setQuery(search.trim()); }, 300); return () => clearTimeout(timer); }, [search]);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<CustomerWithdrawal | null>(null);
  const [selected, setSelected] = useState<CustomerWithdrawal | null>(null);
  const [action, setAction] = useState<'approve' | 'reject'>('approve');
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const { from, to } = range;
  useEffect(() => { setPage(1); }, [from, to]);
  useFinanceExport(exportSlot, active, loading || error || query !== search.trim() ? null : async () => {
    const rows = await allPages<CustomerWithdrawal>(page => customerWithdrawals.list(true, page, status, query, range));
    return { name: 'Rút tiền khách hàng', columns: ['Mã lệnh', 'Ngày gửi', 'Khách hàng', 'Ngân hàng', 'Cuối STK', 'Số tiền', 'Trạng thái', 'Mã giao dịch'],
      rows: rows.map(row => [withdrawalCode(row), localDate(row.createdAt), row.customer?.fullName, row.bankName,
        row.bankAccountNumber.slice(-4), Number(row.amount), customerPayoutLabels[row.status], row.bankRefCode]) };
  });
  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    const scope = JSON.stringify([page, status, query, from, to]);
    if (loadedScope.current !== scope) setData(null);
    setLoading(true);
    try {
      const next = await customerWithdrawals.list(true, page, status, query, { from, to });
      if (version === requestVersion.current) { loadedScope.current = scope; setData(next); setError(''); }
    } catch { if (version === requestVersion.current) setError('Không tải được yêu cầu rút tiền khách hàng.'); }
    finally { if (version === requestVersion.current) setLoading(false); }
  }, [page, status, query, from, to]);
  useEffect(() => {
    if (!active) return;
    void load();
    const refresh = () => {
      if (!lock.current && document.visibilityState === 'visible') void load();
    };
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      requestVersion.current++;
    };
  }, [load, active]);
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success('Đã sao chép đầy đủ'); }
    catch { toast.error('Không thể sao chép. Vui lòng chọn mã để sao chép thủ công.'); }
  };
  const open = (row: CustomerWithdrawal, next: 'approve' | 'reject') => {
    setDetail(null); setSelected(row); setAction(next); setFile(null); setReference(''); setNote('');
  };
  const claim = async (row: CustomerWithdrawal) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await customerWithdrawals.claim(row.id);
      setDetail({ ...row, status: 'PROCESSING', claimedByMe: true });
      onChanged?.();
      toast.success('Đã tiếp nhận yêu cầu. Chưa ghi nhận chuyển khoản.');
    } catch (err) {
      setDetail(null);
      toast.error(err instanceof Error ? err.message : 'Không thể tiếp nhận. Hãy kiểm tra lại trạng thái.');
    } finally {
      lock.current = false;
      setBusy(false);
      await load();
    }
  };
  const submit = async () => {
    if (!selected || lock.current) return;
    if (action === 'approve' && (!file || !reference.trim())) return;
    if (action === 'reject' && note.trim().length < 5) return;
    lock.current = true; setBusy(true);
    try {
      if (action === 'approve') await customerWithdrawals.approve(selected.id, file!, reference.trim().toUpperCase(), note.trim());
      else await customerWithdrawals.reject(selected.id, note.trim());
      setSelected(null); toast.success(action === 'approve' ? 'Đã ghi nhận chuyển khoản' : 'Đã từ chối và hoàn tiền về ví');
      onChanged?.();
      await load();
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Không xử lý được yêu cầu'); }
    finally { lock.current = false; setBusy(false); }
  };
  const proof = async (row: CustomerWithdrawal) => {
    const tab = window.open('about:blank', '_blank'); if (tab) tab.opener = null;
    try { const url = await customerWithdrawals.proof(row.id, true); if (tab) tab.location.href = url; }
    catch { tab?.close(); toast.error('Không tải được chứng từ'); }
  };
  const tabs = [
    { value: '', label: 'Tất cả trạng thái' },
    ...Object.entries(customerPayoutLabels).map(([value,label])=>({value,label})),
  ];
  const metrics = [
    { key: 'PENDING', label: customerPayoutLabels.PENDING, icon: payoutIcons.PENDING },
    { key: 'PROCESSING', label: customerPayoutLabels.PROCESSING, icon: payoutIcons.PROCESSING },
    { key: 'APPROVED', label: customerPayoutLabels.APPROVED, icon: payoutIcons.APPROVED },
    { key: 'REJECTED', label: customerPayoutLabels.REJECTED, icon: payoutIcons.REJECTED },
  ] as const;
  return <section className="finance-customer-workspace grid gap-5 text-[#1A1612]" aria-busy={loading}>
    <div className="kol-metrics customer-metrics" data-filtered={!!status}>
      {metrics.map(metric => {
        const total = data?.summary?.[metric.key];
        const Icon = metric.icon;
        const activeFilter = status === metric.key;
        return <article key={metric.key} data-selected={activeFilter}>
          <Icon aria-hidden="true"/><h3>{metric.label}</h3>
          <strong>{!data ? '—' : metric.key === 'REJECTED' ? (total?.count ?? 0).toLocaleString('vi-VN') : withdrawalMoney(total?.amount ?? '0')}</strong>
          <button type="button" className="customer-card-filter" aria-pressed={activeFilter} aria-label={metric.label}
            title={activeFilter ? 'Bỏ lọc trạng thái' : 'Xem yêu cầu theo trạng thái'}
            onClick={() => {
              setSearch(''); setQuery(''); setPage(1);
              setStatus(activeFilter ? '' : metric.key);
            }}/>
          <span className="customer-card-note">
            {!data ? 'Đang tải…' : metric.key === 'REJECTED' ? 'yêu cầu'
              : (total?.count ?? 0) + (metric.key === 'PENDING' ? ' yêu cầu cần duyệt' : ' yêu cầu')}
            <ArrowRight size={15} aria-hidden="true"/>
          </span>
        </article>;
      })}
    </div>
    <div className="finance-customer-table overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white">
      <PayoutToolbar
        title="Yêu cầu rút tiền"
        search={search} placeholder="Tìm tên khách, số tài khoản hoặc mã yêu cầu"
        onSearch={setSearch} status={{label:'Lọc trạng thái yêu cầu', value:status, options:tabs,
          onChange:value=>{setPage(1); setStatus(value);}}}/>
    {error ? <p role="alert">{error} <button onClick={() => void load()} className="underline">Thử lại</button></p> : loading && !data ? <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-[#7D715E]"><Loader2 size={18} className="animate-spin"/>Đang tải yêu cầu…</p> : !data?.items.length ? <p role="status" className="px-5 py-10 text-sm text-[#7D715E]">
      {status === 'PROCESSING' && !query ? 'Không có yêu cầu rút tiền đang xử lý trong kỳ đã chọn.' : 'Không có yêu cầu phù hợp với bộ lọc.'}
    </p> : <div className="overflow-x-auto border-t border-[#EAE4D7]">
      <table aria-label="Danh sách yêu cầu rút tiền của khách hàng" className="w-full min-w-[1120px] table-fixed border-collapse text-left text-sm">
        <thead className="bg-[#FAF8F5] text-[#7D715E]"><tr>
          <th scope="col" className="w-[15%] px-4 py-4 font-medium">Mã / Ngày</th>
          <th scope="col" className="w-[18%] px-4 py-4 font-medium">Khách hàng</th>
          <th scope="col" className="w-[21%] px-4 py-4 font-medium">Tài khoản thụ hưởng</th>
          <th scope="col" className="w-[13%] px-4 py-4 text-right font-medium">Số tiền rút</th>
          <th scope="col" className="w-[13%] px-4 py-4 font-medium">Trạng thái</th>
          <th scope="col" className="w-[20%] px-4 py-4 text-center font-medium">Thao tác</th>
        </tr></thead>
        <tbody>{data.items.map(row => {
          const created = new Date(row.createdAt);
          const bank = findBankByQuery(row.bankName);
          return <tr key={row.id} className="border-t border-[#EAE4D7] align-top transition-colors hover:bg-[#FAF8F5]/60">
            <td className="px-4 py-4"><div className="flex items-center gap-1"><span title={`RKH-${row.id.toUpperCase()}`} className="font-mono text-xs font-semibold">{withdrawalCode(row)}</span><button title="Sao chép mã yêu cầu đầy đủ" aria-label="Sao chép mã yêu cầu đầy đủ" onClick={() => void copy(`RKH-${row.id.toUpperCase()}`)} className="rounded p-1 text-[#7D715E] hover:bg-[#F3EFE6]"><Copy size={13}/></button></div><time dateTime={row.createdAt} className="mt-2 block whitespace-nowrap text-xs tabular-nums text-[#7D715E]">{created.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}{' · '}{created.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })}</time></td>
            <td><div className="withdraw-person"><UserRound size={17}/><div>
              <strong>{row.customer?.fullName || 'Khách mua hàng'}</strong>
              <small title={row.customer?.email}>{row.customer?.email || 'Chưa có email'}</small>
            </div></div></td>
            <td><div className="withdraw-person">
              <BankLogo bank={bank}/>
              <div><strong>{bank?.shortName || row.bankName} •••• {row.bankAccountNumber.slice(-4)}</strong>
                <small title={row.bankAccountName}>{row.bankAccountName}</small></div>
            </div></td>
            <td className="px-4 py-4 text-right"><strong className="whitespace-nowrap tabular-nums">{withdrawalMoney(row.amount)}</strong></td>
            <td className="px-4 py-4"><PayoutStatus status={row.status} customer/></td>
            <td><WithdrawalAction status={row.status} onClick={() => setDetail(row)}/></td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    </div>
    {!loading && !error && data && data.total > data.limit && <div className="flex items-center justify-end gap-3"><button disabled={page === 1} className={withdrawalButtonClass} onClick={() => setPage(page - 1)}>Trước</button><span className="text-sm">Trang {page} / {Math.ceil(data.total / data.limit)}</span><button disabled={page * data.limit >= data.total} className={withdrawalButtonClass} onClick={() => setPage(page + 1)}>Sau</button></div>}
    {detail && <Modal isOpen title="Yêu cầu rút tiền khách hàng" subtitle={withdrawalCode(detail)}
      icon={<ReceiptText size={19}/>} maxWidth="2xl" onClose={() => { if (!lock.current) setDetail(null); }} className="kol-statement customer-statement" stickyHeader
      footer={<>
        {detail.status === 'PENDING' || (detail.status === 'PROCESSING' && detail.claimedByMe) ? <div className="kol-statement-decisions">
          <button type="button" disabled={busy} className="kol-decline" onClick={() => open(detail,'reject')}><XCircle size={17}/>Từ chối</button>
          {detail.status === 'PENDING'
            ? <button type="button" disabled={busy} className="kol-approve" onClick={() => void claim(detail)}><payoutIcons.PROCESSING size={17}/>{busy ? 'Đang tiếp nhận…' : 'Tiếp nhận'}</button>
            : <button type="button" className="kol-approve" onClick={() => open(detail,'approve')}><CheckCircle2 size={17}/>Xác nhận chuyển khoản</button>}
        </div> : <div className="kol-statement-actions justify-end">
          <button type="button" onClick={() => setDetail(null)}>Đóng</button>
          {detail.hasProof && <button className="kol-statement-bill" onClick={() => void proof(detail)}><FileText size={15}/>Xem chứng từ</button>}
        </div>}
      </>}>
      <PayoutStatement customer avatar={detail.customer?.avatarUrl} name={detail.customer?.fullName || 'Khách mua hàng'} email={detail.customer?.email}
        item={{ ...detail, taxAmount: '0', netAmount: detail.amount, rejectedReason: detail.note,
          refundedAmount: detail.status === 'REJECTED' ? detail.amount : null }}/>
      {detail.status === 'PROCESSING' && <p role="status" className="mt-3 text-sm">{detail.claimedByMe ? 'Bạn đã tiếp nhận. Chỉ xác nhận sau khi chuyển khoản thành công.' : 'Nhân viên khác đang xử lý. Không chuyển khoản lại.'}</p>}
      {detail.status !== 'REJECTED' && detail.note && <p className="mt-3 mb-0 break-words text-sm">{detail.note}</p>}
    </Modal>}
    {selected && <Modal isOpen onClose={() => { if (!lock.current) setSelected(null); }} title={action === 'approve' ? 'Xác nhận chuyển khoản' : 'Từ chối yêu cầu'} className="payout-review-dialog finance-approval-modal" maxWidth="2xl" stickyHeader footer={
      <div className="payout-review-actions">
        <button disabled={busy} className="payout-secondary" onClick={() => setSelected(null)}>Hủy</button>
        <button disabled={busy || (action === 'approve' ? !file || !reference.trim() : note.trim().length < 5)} className="payout-primary" onClick={() => void submit()}>{busy && <Loader2 size={15} className="animate-spin"/>}{action === 'approve' ? 'Xác nhận' : 'Từ chối và hoàn tiền'}</button>
      </div>
    }>
      <div className="payout-review-content">
        <PayoutCompactSummary name={selected.customer?.fullName || 'Khách mua hàng'} code={withdrawalCode(selected)} amount={selected.amount} bankName={selected.bankName} accountNumber={selected.bankAccountNumber} accountName={selected.bankAccountName}/>
        {action === 'approve' ? <>
          <div className="compact-payout-fields">
            <label className="compact-payout-field">Mã giao dịch ngân hàng *<input value={reference} disabled={busy} placeholder="Nhập mã giao dịch trên chứng từ" maxLength={100} onChange={event => setReference(event.target.value)}/></label>
            <PayoutProofField file={file} disabled={busy} webp onChange={next => {
              if (next && (!next.size || next.size > 5 * 1024 * 1024)) { toast.error('Chứng từ phải từ 1 byte đến 5 MB'); setFile(null); }
              else if (next && !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(next.type)) { toast.error('Chọn ảnh hoặc PDF'); setFile(null); }
              else setFile(next);
            }}/>
          </div>
          <details className="compact-payout-note"><summary>+ Thêm ghi chú</summary><label className="compact-payout-field"><span className="sr-only">Ghi chú nội bộ</span><input disabled={busy} placeholder="Ghi chú nội bộ" maxLength={500} value={note} onChange={event => setNote(event.target.value)}/></label></details>
        </> : <label className="compact-payout-field">{selected.status === 'PROCESSING' && <span>Chỉ từ chối và hoàn tiền khi đã kiểm tra chưa chuyển khoản.</span>}Lý do từ chối *<textarea rows={2} disabled={busy} maxLength={500} value={note} onChange={event => setNote(event.target.value)}/></label>}
      </div>
    </Modal>}
  </section>;
}
