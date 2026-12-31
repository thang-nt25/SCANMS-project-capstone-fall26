import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowLeftRight,
  Circle,
  Undo2,
  Landmark,
  Layers,
  CreditCard,
  ClipboardList,
  ChevronDown,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Loader2,
} from 'lucide-react';
import {
  customerWithdrawals,
  type CustomerWithdrawal,
  type WithdrawalPage,
} from '../../services/customer-withdrawals.service';
import { BankSelectTrigger } from '../bank/BankSelectTrigger';
import TopUpAmountInput from './TopUpAmountInput';
import { WalletPagination } from './WalletPagination';
import { toast } from '../../utils/toast';
import { findBankByQuery, VIETNAM_BANKS } from '../../config/banks.config';

export const withdrawalMoney = (value: string | number) => `${Number(value).toLocaleString('vi-VN')} đ`;
export const withdrawalCode = (row: CustomerWithdrawal) => `RKH-${row.id.slice(0, 8).toUpperCase()}`;
export const withdrawalStatus = {
  PENDING: 'Chờ duyệt',
  PROCESSING: 'Đang xử lý',
  APPROVED: 'Đã chuyển khoản',
  REJECTED: 'Đã từ chối',
};
function WithdrawalBadge({ status }: { status: CustomerWithdrawal['status'] }) {
  const Icon = { PENDING: Clock, PROCESSING: ArrowLeftRight, APPROVED: CheckCircle2, REJECTED: Undo2 }[status];
  return (
    <mark className="cw-withdraw-status" data-state={status}>
      <Icon aria-hidden="true" />
      {status === 'REJECTED' ? 'Đã hoàn tiền' : withdrawalStatus[status]}
    </mark>
  );
}
export const withdrawalInputClass =
  'w-full min-h-12 rounded-xl border border-[#EAE4D7] bg-white px-3 py-2.5 text-sm text-[#1A1612] outline-none focus:border-[#C59B58] focus:ring-2 focus:ring-[#FBF5EB]';
export const withdrawalButtonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-2.5 text-sm font-semibold text-[#1A1612] disabled:opacity-50 disabled:cursor-not-allowed';

const historyDate = (value: string) =>
  new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

export function WalletCopy({ code }: { code: string }) {
  return (
    <button
      className="cw-copy"
      aria-label={'Sao chép ' + code}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          toast.success('Đã sao chép mã');
        } catch {
          toast.error('Không sao chép được mã');
        }
      }}
    >
      {code}
      <Copy />
    </button>
  );
}
const mask = (n: string) => '•••• ' + n.slice(-4);
export function WithdrawalDetails({ row }: { row: CustomerWithdrawal }) {
  return (
    <div className="grid gap-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="font-mono text-xs">{withdrawalCode(row)}</strong>
        <span
          className={`rounded-lg border px-2.5 py-1 text-xs ${row.status === 'REJECTED' ? 'border-red-200 text-red-700' : 'border-[#EEDFC6] bg-[#FBF5EB] text-[#8F682E]'}`}
        >
          {withdrawalStatus[row.status]}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[#7D715E]">Số tiền rút</span>
        <strong className="text-xl tabular-nums">{withdrawalMoney(row.amount)}</strong>
      </div>
      <p className="m-0 break-words text-[#7D715E]">
        {row.bankName} · {row.bankAccountNumber}
      </p>
      <p className="m-0 text-xs">{row.bankAccountName}</p>
      <time className="text-xs text-[#7D715E]">
        {new Date(row.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
      </time>
      {row.bankRefCode && (
        <p className="m-0 break-all text-xs text-[#7D715E]">Tham chiếu: {row.bankRefCode}</p>
      )}
      {row.status === 'REJECTED' && row.note && (
        <p className="m-0 text-sm text-red-700">{row.note} · Đã hoàn tiền về ví.</p>
      )}
    </div>
  );
}

export default function CustomerWithdrawals({
  balance,
  onChanged,
  onSubmitted,
}: {
  balance: number;
  onChanged: () => Promise<void>;
  onSubmitted?: (withdrawal: CustomerWithdrawal) => void;
}) {
  const [bankName, setBankName] = useState('');
  const [account, setAccount] = useState('');
  const [holder, setHolder] = useState('');
  const [amount, setAmount] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const retry = useRef<{ payload: string; key: string } | null>(null);
  const wholeBalance = Math.floor(balance);
  const valid =
    Number.isSafeInteger(Number(amount)) &&
    Number(amount) >= 200000 &&
    Number(amount) <= balance &&
    /^\d{6,30}$/.test(account) &&
    holder.trim().length >= 2 &&
    bankName &&
    confirmed;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    const input = {
      amount: Number(amount),
      bankName,
      bankAccountNumber: account,
      bankAccountName: holder.trim().toUpperCase(),
    };
    const payload = JSON.stringify(input);
    if (retry.current?.payload !== payload) retry.current = { payload, key: crypto.randomUUID() };
    try {
      const withdrawal = await customerWithdrawals.create({ ...input, requestKey: retry.current.key });
      retry.current = null;
      setAmount('');
      setConfirmed(false);
      toast.success('Đã gửi yêu cầu. Tiền được giữ để chờ duyệt.');
      await Promise.allSettled([onChanged()]);
      onSubmitted?.(withdrawal);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không gửi được yêu cầu');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const [editing, edit] = useState(false);
  const money = withdrawalMoney(amount || 0);
  return (
    <>
      <form onSubmit={submit} className="cw-panel cw-form cw-withdraw">
        <h3>
          <Landmark />
          Rút về ngân hàng
        </h3>
        <BankSelectTrigger
          spacious
          label="Ngân hàng nhận tiền"
          value={bankName}
          onChange={(name, bank) => setBankName(bank?.name || name)}
          placeholder="Chọn ngân hàng nhận tiền"
          disabled={busy}
        />
        <div className="cw-account grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">
            Số tài khoản
            <input
              required
              inputMode="numeric"
              autoComplete="off"
              placeholder="VD: 0123456789"
              maxLength={30}
              onFocus={() => edit(true)}
              onBlur={() => edit(false)}
              value={editing || !account ? account : mask(account)}
              onChange={(e) => setAccount(e.target.value.replace(/\D/g, ''))}
              className={withdrawalInputClass}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Chủ tài khoản
            <input
              required
              placeholder="VD: NGUYEN VAN A"
              maxLength={150}
              value={holder}
              onChange={(e) => setHolder(e.target.value)}
              className={`${withdrawalInputClass} uppercase placeholder:normal-case placeholder:text-xs`}
            />
          </label>
        </div>
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="customer-withdrawal-amount" className="text-sm font-medium">
              Số tiền rút
            </label>
            <button
              type="button"
              disabled={busy || !Number.isSafeInteger(wholeBalance) || wholeBalance < 200000}
              onClick={() => setAmount(String(wholeBalance))}
              className="min-h-7 rounded border border-[#EEDFC6] bg-[#FBF5EB] px-2 text-[11px] font-medium text-[#805B27] hover:border-[#C59B58] disabled:opacity-50"
            >
              Rút toàn bộ
            </button>
          </div>

          <label className="cw-money">
            <TopUpAmountInput
              id="customer-withdrawal-amount"
              required
              autoComplete="off"
              value={amount}
              onAmountChange={setAmount}
              onPaste={(event) => {
                const pasted = event.clipboardData.getData('text').trim();
                if (!/^(?:\d+|\d{1,3}(?:[. \u00a0\u202f]\d{3})+)(?:\s*(?:₫|đ|VND))?$/i.test(pasted)) {
                  event.preventDefault();
                  toast.error('Vui lòng nhập số tiền rút bằng đồng, không có phần lẻ.');
                }
              }}
              placeholder="Từ 200.000"

              className="min-w-0"
            />
            {amount && '₫'}
          </label>
          <small id="customer-withdrawal-currency">
            {Number(amount) > balance ? 'Vượt quá số dư khả dụng' : 'Tối thiểu 200.000 ₫'}
          </small>
        </div>
        <label className="cw-confirm">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> Tôi
          xác nhận đúng tài khoản nhận tiền và số tiền rút.
        </label>
        <button className="cw-primary" disabled={!valid || busy}>
          Gửi yêu cầu rút tiền {busy ? <Loader2 className="animate-spin" /> : <ArrowRight />}
        </button>
      </form>
      <div className="cw-panel cw-cost">
        <h3>
          <ClipboardList />
          Chi tiết giao dịch
        </h3>
        <div className="cw-line">
          Số tiền rút<b>{Number(amount) > 0 ? '−' : ''}{money}</b>
        </div>
        <div className="cw-line">
          Phí giao dịch<b>0 ₫</b>
        </div>
        <div className="cw-line cw-total">
          Thực nhận<b>{money}</b>
        </div>
        <h3>
          <Layers />
          Quy trình xử lý
        </h3>
        <div className="cw-steps">
          <div>
            <i>
              <Clock />
            </i>
            <span>
              Gửi yêu cầu<small>Số tiền được giữ lại, tạm thời không dùng mua hàng.</small>
            </span>
          </div>
          <div>
            <i>
              <CheckCircle2 />
            </i>
            <span>
              Xác nhận chuyển khoản<small>Manager/Admin duyệt sau khi chuyển tiền thủ công.</small>
            </span>
          </div>
          <div>
            <i>
              <CreditCard />
            </i>
            <span>
              Nhận tiền<small>Tiền được chuyển về tài khoản ngân hàng của bạn.</small>
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
export function CustomerWithdrawalHistory({
  firstPage,
  refreshKey,
  targetId,
  clearTarget,
}: {
  refreshKey: number;
  firstPage: () => Promise<WithdrawalPage>;
  targetId?: string;
  clearTarget: () => void;
}) {
  const [status, setStatus] = useState('');
  const [chosen, choose] = useState(targetId);
  const [history, setHistory] = useState<WithdrawalPage | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true;
    // Keep existing rows visible during background status refreshes.
    const request = !targetId && page === 1 && !status
      ? firstPage()
      : customerWithdrawals.list(false, targetId ? 1 : page, status, targetId || '', {}, 5);
    void request
      .then((result) => {
        if (active) {
          setHistory(result);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('Chưa tải được yêu cầu rút tiền. Vui lòng thử lại.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, page, refreshKey, retryKey, targetId, firstPage]);
  const viewProof = async (id: string) => {
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    try {
      const url = await customerWithdrawals.proof(id);
      if (tab) tab.location.href = url;
      else toast.info('Cho phép mở tab mới để xem chứng từ.');
    } catch {
      tab?.close();
      toast.error('Không tải được chứng từ');
    }
  };

  const rows = history?.items || [];
  const row = rows.find((r) => r.id === chosen) || rows[0];
  const bank = row && (findBankByQuery(row.bankName) || VIETNAM_BANKS.find((b) => b.name === row.bankName));
  const rejected = row?.status === 'REJECTED';
  const done = rejected || row?.status === 'APPROVED';
  return (
    <>
      <div className="cw-panel cw-book cw-withdraw-book">
        <div className="cw-request-header">
          <h3>
            <ClipboardList />
            Danh sách yêu cầu
          </h3>
          {targetId ? (
            <button className="cw-link" onClick={clearTarget}>
              Xem tất cả yêu cầu <ArrowRight />
            </button>
          ) : (
            <div className="cw-filter">
              {status === 'REJECTED'
                ? 'Đã hoàn tiền'
                : withdrawalStatus[status as keyof typeof withdrawalStatus] || 'Tất cả trạng thái'}
              <select
                aria-label="Trạng thái yêu cầu"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                  setLoading(true);
                  setHistory(null);
                }}
              >
                <option value="">Tất cả trạng thái</option>
                {Object.entries(withdrawalStatus).map(([k, v]) => (
                  <option value={k} key={k}>
                    {k === 'REJECTED' ? 'Đã hoàn tiền' : v}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          )}
        </div>
        {error && <button onClick={() => setRetryKey((n) => n + 1)}>{error} Thử lại</button>}
        <div className="cw-request-columns">
          <span>Mã yêu cầu</span><span>Trạng thái</span><span>Số tiền</span>
        </div>
        <div className="cw-list cw-requests">
          {rows.map((r) => (
            <button key={r.id} aria-pressed={row === r} onClick={() => choose(r.id)}>
              <span>
                {withdrawalCode(r)}
                <small>{historyDate(r.createdAt).split(' ').pop()}</small>
              </span>
              <WithdrawalBadge status={r.status} />
              <b>{withdrawalMoney(r.amount)}</b>
            </button>
          ))}
          {!rows.length && !error && (loading ? 'Đang tải…' : 'Chưa có yêu cầu rút tiền')}
        </div>
        {!targetId && history && (
          <WalletPagination
            label="Phân trang yêu cầu rút tiền"
            page={history.page}
            pages={Math.max(1, Math.ceil(history.total / history.limit))}
            pending={loading && page !== history.page ? page : null}
            loading={false}
            onChange={(next) => {
              setPage(next);
              setLoading(true);
            }}
          />
        )}
      </div>
      <div className="cw-panel cw-request">
        <div className="cw-request-header">
          <h3>
            <ClipboardList />
            Chi tiết yêu cầu
          </h3>
          {row && <WithdrawalBadge status={row.status} />}
        </div>
        {row && (
          <>
            <div className="cw-line">
              Mã yêu cầu
              <WalletCopy code={withdrawalCode(row)} />
            </div>
            <div className="cw-line">
              Số tiền rút<b>{withdrawalMoney(row.amount)}</b>
            </div>
            <div className="cw-line">
              Thời gian tạo<b>{historyDate(row.createdAt)}</b>
            </div>
            <div className="cw-line">
              Ngân hàng nhận tiền
              <b>
                {bank && (
                  <img
                    src={bank.logo}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.hidden = true;
                    }}
                  />
                )}
                {bank?.shortName || row.bankName}
              </b>
            </div>
            <div className="cw-line">
              Số tài khoản<b>{mask(row.bankAccountNumber)}</b>
            </div>
            <div className="cw-line">
              Chủ tài khoản<b>{row.bankAccountName}</b>
            </div>
            <h3>
              <Layers />
              Tiến trình
            </h3>
            <div className="cw-steps" data-state={row.status}>
              <div>
                <i><CheckCircle2 /></i>
                Đã gửi
              </div>
              <div aria-current={!done ? 'step' : undefined}>
                <i>{done ? <CheckCircle2 /> : row.status === 'PENDING' ? <Clock /> : <ArrowLeftRight />}</i>
                {row.status === 'PENDING' ? 'Chờ duyệt' : done ? 'Đã xử lý' : 'Đang xử lý'}
              </div>
              <div className={done ? '' : 'cw-future'}>
                <i>{!done ? <Circle /> : rejected ? <Undo2 /> : <CheckCircle2 />}</i>
                {rejected ? 'Đã hoàn tiền' : 'Hoàn tất'}
              </div>
            </div>
            {!done && (
              <p className="cw-progress-note" role="status">
                {row.status === 'PENDING'
                  ? 'Yêu cầu đang chờ duyệt. Số tiền rút được tạm giữ trong ví.'
                  : 'Nhân viên đang xử lý yêu cầu. Giao dịch chưa được xác nhận hoàn tất.'}
              </p>
            )}
            {row.bankRefCode && (
              <div className="cw-line">
                Mã giao dịch
                <WalletCopy code={row.bankRefCode} />
              </div>
            )}
            {rejected && <p className="cw-progress-note">Yêu cầu bị từ chối. Tiền đã được hoàn về ví. {row.note}</p>}
            {(row.processedAt || row.hasProof) && (
              <div className="cw-proof-row">
                {row.processedAt && <small>Đã xử lý lúc {historyDate(row.processedAt)}</small>}
                {row.hasProof && (
                  <button className="cw-link" onClick={() => viewProof(row.id)}>
                    <FileText />
                    Xem chứng từ
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
