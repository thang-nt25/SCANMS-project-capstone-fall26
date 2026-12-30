import './ledger-detail.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock3, CircleCheck, CircleAlert, ArrowRight, ChevronLeft, ChevronRight, Check, FileText, BookOpen, Copy } from 'lucide-react';
import { financeOperationScope } from '../../services/finance-operations.service';
import api from '../../services/api';
import { Modal } from '../ui/Modal';
import { CustomSelect } from '../ui/CustomSelect';
import { PayoutEvidenceDialog } from './PayoutEvidenceDialog';

export const accountLabels: Record<string, string> = {
  CUSTOMER_REFUND_CLEARING: 'Đối ứng hoàn tiền',
  SALES_CLEARING: 'Đối ứng bán hàng',
  CUSTOMER_WITHDRAWAL_RESERVED: 'Tiền giữ rút của khách',
  AFFILIATE_MARKETING_EXPENSE: 'Chi phí tiếp thị',
  PARTNER_EARNINGS_PAYABLE: 'Thu nhập khả dụng', AFFILIATE_ESCROW: 'Thu nhập bảo chứng',
  CUSTOMER_FUNDS: 'Tiền mua hàng', PAYOUT_RESERVED: 'Tiền giữ chi trả CTV',
  CORPORATE_BANK: 'Chi trả CTV và khách hàng', PIT_TAX_PAYABLE: 'Doanh thu phí vận hành', OPERATING_FEE_REVENUE: 'Doanh thu phí vận hành', SANDBOX_OPERATING_FEE: 'Phí thử nghiệm',
  BIDV_SANDBOX_BANK: 'Chi trả thử nghiệm cũ', SANDBOX_PIT_PAYABLE: 'Phí thử nghiệm cũ',
};
export type Reconciliation = { yearMonth?: string; balanced: boolean; items: { account: string; walletAmount: string; bookAmount: string; difference: string }[] };
type EvidenceRow = { id: string; referenceId: string | null; referenceType: string; createdAt: string; amount: string; signedAmount?: string; debitAccount?: string; creditAccount?: string; status?: string; payout?: { processedAt: string | null; createdAt: string; status: string } | null };
type Details = { yearMonth: string; account: string; page: number; book: EvidenceRow[]; source: EvidenceRow[]; bookCount: number; sourceCount: number; hasMore: boolean };
const ROWS_PER_VIEW = 4;
const money = (value: string) => `${Number(value).toLocaleString('vi-VN')} ₫`;
const date = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const referenceLabels: Record<string, string> = { PAYOUT_REQUEST: 'Rút tiền CTV', PAYOUT_SANDBOX: 'Chi trả thử nghiệm cũ', CUSTOMER_WITHDRAWAL: 'Rút tiền khách hàng', COMMISSION: 'Thù lao', MONTHLY_BONUS: 'Thưởng tháng', ORDER_PAYMENT: 'Thanh toán đơn', ORDER_REFUND: 'Hoàn tiền đơn', WALLET_RECONCILIATION: 'Điều chỉnh ví', TOPUP_PAYOS: 'Nạp ví', TOPUP_DEMO: 'Nạp ví thử nghiệm' };

function PayoutTimes({ payout }: { payout: NonNullable<EvidenceRow['payout']> }) {
  const [visible, setVisible] = useState(false);
  return <>
    <button type="button" className="ledger-time-toggle" aria-label="Thời gian tạo và xử lý lệnh"
      aria-expanded={visible} title="Thời gian tạo và xử lý lệnh"
      onClick={() => setVisible(value => !value)} onBlur={() => setVisible(false)}
      onKeyDown={event => {
        if (visible && event.key === 'Escape') {
          event.stopPropagation();
          setVisible(false);
        }
      }}>
      <Clock3 size={14}/>
    </button>
    {visible && <dl className="ledger-times">
      <div><dt>Tạo lệnh</dt><dd>{date(payout.createdAt)}</dd></div>
      <div><dt>Xử lý</dt><dd>{payout.processedAt ? date(payout.processedAt) : 'Chưa xử lý'}</dd></div>
    </dl>}
  </>;
}

function createDetailReader(month: string, scope: string) {
  const cache = new Map<string, { data: Details; expires: number }>();
  const pending = new Map<string, Promise<Details>>();
  function peek(account: string, page: number) {
    const hit = cache.get(account + ':' + page);
    return hit && hit.expires > Date.now() ? hit.data : null;
  }
  function read(account: string, page: number) {
    const key = account + ':' + page;
    const cached = peek(account, page);
    if (cached) return Promise.resolve(cached);
    const loading = pending.get(key);
    if (loading) return loading;
    const request = api.get('/admin/payouts/ledger-reconciliation/details', {
      params: { yearMonth: month, account, page }, headers: { 'x-skip-cache': 'true' },
    }).then(response => {
      const data: Details = response.data?.data ?? response.data;
      if (scope !== financeOperationScope() || data.yearMonth !== month || data.account !== account || data.page !== page) {
        throw new Error('Dữ liệu đối soát không còn phù hợp.');
      }
      if (cache.size >= 16) cache.delete(cache.keys().next().value!);
      cache.set(key, { data, expires: Date.now() + 10000 });
      return data;
    }).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  }
  return { read, peek };
}

export function LedgerReconciliation({ report, month, active = true }: { report: Reconciliation; month: string; active?: boolean }) {
  const differences = report.items.filter(row => Number(row.difference) !== 0);
  const [account, setAccount] = useState<string | null>(null);
  // An API page can contain different numbers of source and book rows.
  const [previousSizes, setPreviousSizes] = useState<number[]>([]);
  const [view, setView] = useState(0);
  const page = previousSizes.length + 1;
  const scope = financeOperationScope();
  const reader = useMemo(() => createDetailReader(month, scope), [month, scope, report]);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [result, setResult] = useState<{
    reader: typeof reader; account: string; page: number; data: Details | null;
  } | null>(null);
  const current = result?.reader === reader && result.account === account && result.page === page ? result : null;
  const details = current?.data ?? (account ? reader.peek(account, page) : null);
  const error = current && !details ? 'Không tải được chứng từ đối soát.' : '';
  function preview(value: string) {
    clearTimeout(previewTimer.current);
    if (value === account) return;
    previewTimer.current = setTimeout(() => {
      void reader.read(value, 1).catch(() => { /* Retry on selection. */ });
    }, 90);
  }
  useEffect(() => () => clearTimeout(previewTimer.current), [reader, account, active]);
  const [retry, setRetry] = useState(0);
  const [payoutId, setPayoutId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  useEffect(() => { setAccount(null); setPreviousSizes([]); setView(0); setPayoutId(null); }, [month]);
  useEffect(() => { if (!active) { setAccount(null); setPayoutId(null); } }, [active]);
  useEffect(() => {
    if (!active || !account) return;
    let live = true;
    const finish = (data: Details | null) => {
      if (live) setResult({ reader, account, page, data });
    };
    reader.read(account, page).then(finish, () => finish(null));
    return () => { live = false; };
  }, [account, reader, page, retry, active]);
  const open = (value: string) => {
    setResult(null);
    setPreviousSizes([]);
    setView(0);
    setAccount(value);
  };
  const views = details ? Math.max(1, Math.ceil(Math.max(details.source.length, details.book.length) / ROWS_PER_VIEW)) : 1;
  const currentView = Math.min(view, views - 1);
  const offset = currentView * ROWS_PER_VIEW;
  const pageNumber = previousSizes.reduce((sum, size) => sum + size, 0) + currentView + 1;
  function move(forward: boolean) {
    if (!details) return;
    if (forward && currentView === views - 1) {
      setPreviousSizes([...previousSizes, views]);
      setView(0);
    } else if (!forward && currentView === 0) {
      setPreviousSizes(previousSizes.slice(0, -1));
      setView(previousSizes[previousSizes.length - 1] - 1);
    } else {
      setView(currentView + (forward ? 1 : -1));
    }
  }
  const selected = report.items.find(row => row.account === account);
  return <div className="reconciliation-panel">
    <div className="reconciliation-table-scroll">
      <table className="reconciliation-table" aria-label="Đối chiếu số liệu nghiệp vụ và sổ cái">
        <thead><tr>
          <th>Tài khoản</th><th>Nghiệp vụ</th><th>Sổ cái</th><th>Chênh lệch</th><th>Trạng thái</th><th>Chi tiết</th>
        </tr></thead>
        <tbody>
          {report.items.map(row => {
            const label = accountLabels[row.account] ?? row.account;
            const matched = Number(row.difference) === 0;
            return <tr key={row.account} data-matched={matched}>
              <td><button type="button" onClick={() => open(row.account)}>{label}</button></td>
              <td>{money(row.walletAmount)}</td>
              <td>{money(row.bookAmount)}</td>
              <td><button type="button" onClick={() => open(row.account)}>{money(row.difference)}</button></td>
              <td><span className="ledger-match">
                {matched ? <><CircleCheck size={15}/>Đã khớp</> : <><CircleAlert size={15}/>Cần kiểm tra</>}
              </span></td>
              <td><button className="ledger-view" type="button" aria-label={`Xem phát sinh ${label}`} onClick={() => open(row.account)}>
                Xem <ChevronRight size={15}/>
              </button></td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <div className="reconciliation-footer">
      <p className="reconciliation-caption">{report.items.length
        ? 'Theo ngày ghi nhận, giờ Việt Nam. Các tài khoản thử nghiệm được đối chiếu riêng.'
        : 'Chưa có tài khoản để đối chiếu trong kỳ này.'}</p>
      {differences.length > 0 && <button type="button" className="reconciliation-open-button"
        onClick={() => open(differences[0].account)}>Kiểm tra chênh lệch <ArrowRight size={16}/></button>}
    </div>
    {account && <Modal isOpen stickyHeader maxWidth="4xl" className="reconciliation-dialog ledger-detail"
      title="Chi tiết đối soát" icon={<BookOpen size={19}/>}
      subtitle={`Tháng ${month.split('-').reverse().join('/')} · Giờ Việt Nam`}
      onClose={() => setAccount(null)}
      belowHeader={<div className="reconciliation-account-picker"><label className="sr-only" htmlFor="reconciliation-account">Tài khoản đối soát</label><CustomSelect id="reconciliation-account" value={account} onChange={value => { if (value && value !== account) open(value); }} options={report.items.map(row => ({ value: row.account, label: accountLabels[row.account] ?? row.account }))} placeholder="Chọn tài khoản" compact searchable allowClear={false} onOptionIntent={preview}/></div>}
      footer={<div className="reconciliation-pagination">
        <span aria-live="polite">Trang {pageNumber}{page === 1 && details && !details.hasMore ? ` / ${views}` : ''}</span>
        <button type="button" disabled={pageNumber === 1 || !details} onClick={() => move(false)}><ChevronLeft size={15}/>Trước</button>
        <button type="button" disabled={!details || (!details.hasMore && currentView === views - 1)} onClick={() => move(true)}>Sau<ChevronRight size={15}/></button>
      </div>}>
      <div className="reconciliation-detail">
        {selected && <dl className="reconciliation-detail-totals">{[['Nghiệp vụ', selected.walletAmount], ['Sổ cái', selected.bookAmount], ['Chênh lệch', selected.difference]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl>}
        {error ? <p role="alert">{error} <button type="button" onClick={() => { setResult(null); setRetry(value => value + 1); }}>Thử lại</button></p> : !details ? (
          <div className="ledger-loading" role="status" aria-label="Đang tải phát sinh">
            {['Chứng từ nghiệp vụ', 'Bút toán sổ cái'].map(title => <section key={title}>
              <h4>{title}</h4>
              {Array.from({ length: ROWS_PER_VIEW }, (_, i) => <div key={i}/>)}
            </section>)}
          </div>
        ) : <div className="reconciliation-evidence-columns" data-paged={page > 1 || views > 1 || details.hasMore}>
          {([{ title: 'Chứng từ nghiệp vụ', rows: details.source, count: details.sourceCount, book: false }, { title: 'Bút toán sổ cái', rows: details.book, count: details.bookCount, book: true }]).map(group => <section key={group.title}><h4>{group.book ? <BookOpen size={17}/> : <FileText size={17}/>} {group.title}<span>{group.count}</span></h4>
            {group.rows.length <= offset && <p className="reconciliation-empty">Không có phát sinh trên trang này.</p>}
            {group.rows.slice(offset, offset + ROWS_PER_VIEW).map(row => <article key={row.id} className="reconciliation-evidence-row">
              <div className="ledger-row-title">
                <strong>{referenceLabels[row.referenceType] ?? row.referenceType}</strong>
                {row.referenceId && ['PAYOUT_REQUEST', 'PAYOUT_SANDBOX'].includes(row.referenceType) &&
                  <button type="button" className="ledger-payout-link" onClick={() => setPayoutId(row.referenceId)}>
                    Xem hồ sơ <ChevronRight size={13}/>
                  </button>}
                <b>{money(row.signedAmount ?? row.amount)}</b>
              </div>
              <div className="reconciliation-reference">
                <time dateTime={row.createdAt}>{date(row.createdAt).replace(' ', ' · ')}</time>
                {row.payout && <PayoutTimes payout={row.payout}/>}
                <span className="sr-only">Mã tham chiếu</span>
                <code title={row.referenceId ?? row.id}>{(row.referenceId ?? row.id).slice(0, 8)}…{(row.referenceId ?? row.id).slice(-4)}</code>
                <button type="button" aria-label="Sao chép mã tham chiếu" title={copiedId === row.id ? 'Đã sao chép' : 'Sao chép mã đầy đủ'} onClick={async () => { try { await navigator.clipboard.writeText(row.referenceId ?? row.id); setCopiedId(row.id); } catch { setCopiedId(null); } }}>{copiedId === row.id ? <Check size={14}/> : <Copy size={14}/>}</button>
              </div>
              {group.book && <dl className="reconciliation-posting"><div><dt>Nợ</dt><dd>{accountLabels[row.debitAccount!] ?? row.debitAccount}</dd></div><div><dt>Có</dt><dd>{accountLabels[row.creditAccount!] ?? row.creditAccount}</dd></div></dl>}
            </article>)}
          </section>)}
        </div>}
      </div>
    </Modal>}
    {payoutId && <PayoutEvidenceDialog id={payoutId} onClose={() => setPayoutId(null)}/>}
  </div>;
}
