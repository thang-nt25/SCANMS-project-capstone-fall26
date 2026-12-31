import { WalletPagination } from '../../components/wallet/WalletPagination';
import { menuReads } from './customer-menu-reads';
import React, { useCallback, useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Wallet,
  Eye,
  EyeOff,
  Download,
  Upload,
  Clock,
  ClipboardList,
  Check,
  ReceiptText,
  Package,
  CircleCheck,
  Undo2,
  ShoppingCart,
  ArrowRight,
} from 'lucide-react';
import {
  walletService,
  type WalletSummary,
  type LedgerEntry,
  type LedgerHistory,
} from '../../services/wallet.service';
import CustomerWithdrawals, { CustomerWithdrawalHistory } from '../../components/wallet/CustomerWithdrawals';
import { WalletCopy } from '../../components/wallet/CustomerWithdrawals';
import { Link } from 'react-router-dom';
import CustomerPayosTopUp from './CustomerPayosTopUp';
import { customerWithdrawals } from '../../services/customer-withdrawals.service';

import { formatMoney } from '@/utils/marketplace.utils';
import { toast } from '../../utils/toast';
import { customerLedgerReference } from '../../utils/customer-ledger-reference';

// Share a short-lived read between pointer intent and tab mount, within this wallet only.
function useWarmRead<T>(read: () => Promise<T>) {
  const slot = useRef<{ until: number; result: Promise<T> } | null>(null);
  const clear = useCallback(() => { slot.current = null; }, []);
  const load = useCallback(() => {
    if (slot.current && slot.current.until > Date.now()) return slot.current.result;
    const result = read();
    slot.current = { until: Date.now() + 10000, result };
    void result.catch(() => {
      if (slot.current?.result === result) clear();
    });
    return result;
  }, [read, clear]);
  return [load, clear] as const;
}

const firstWithdrawals = () => customerWithdrawals.list(false, 1, '', '', {}, 5);

export const CustomerWalletTab: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const targetWithdrawalId = searchParams.get('withdrawalId') || undefined;

  const [availability] = useWarmRead(walletService.payosAvailability);
  const [firstPage, clearFirstPage] = useWarmRead(firstWithdrawals);
  const [tab, showTab] = React.useOptimistic(targetWithdrawalId ? 'withdrawals' : searchParams.get('history') || 'topup');
  const warm = (key: string) => {
    if (key === tab) return;
    if (key === 'withdrawals') void firstPage();
    if (key === 'topup') void availability();
  };
  const selectTab = (key: string, id?: string) => React.startTransition(() => {
    if (key === tab && id === targetWithdrawalId) return;
    if (!id && !targetWithdrawalId) showTab(key);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('history', key);
      if (id) next.set('withdrawalId', id);
      else next.delete('withdrawalId');
      return next;
    }, { preventScrollReset: true });
  });
  const [hidden, hide] = useState(false);
  const [withdrawalRefresh, setWithdrawalRefresh] = useState(0);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [ledger, setLedger] = useState<LedgerHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const currentPage = useRef(1);
  const walletRequest = useRef(0);
  const [topUpLoading, setTopUpLoading] = useState(false);
  const [demoAvailable, setDemoAvailable] = useState<boolean | null>(import.meta.env.DEV ? null : false);

  useEffect(() => {
    // Demo credit is a local development tool, never a hosted wallet action.
    if (!import.meta.env.DEV) return;
    let active = true;
    void walletService
      .demoTopUpAvailability()
      .then((result) => {
        if (active) setDemoAvailable(result.available === true);
      })
      .catch(() => {
        if (active) setDemoAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const [pending, setPending] = useState<number | null>(null);
  const sequence = useRef(0);
  const cache = useRef(new Map<number, Promise<LedgerHistory>>());
  const readPage = useCallback((n: number) => {
    const map = cache.current;
    const saved = map.get(n);
    if (saved) return saved;
    const result = (n === 1 ? menuReads.ledger() : walletService.getMyLedger(n, true, { limit: 5 })).catch(error => {
      map.delete(n);
      throw error;
    });
    map.set(n, result);
    return result;
  }, []);

  const fetchWalletData = useCallback(async (background = false) => {
    const request = ++walletRequest.current;
    const version = sequence.current;
    cache.current = new Map();
    try {
      if (!background) setLoading(true);
      const [, ledgerData] = await Promise.all([
        menuReads.wallet().then(data => {
          if (request === walletRequest.current) setWallet(data);
        }),
        readPage(currentPage.current),
      ]);
      if (request !== walletRequest.current) return;
      if (version === sequence.current && ledgerData.page === currentPage.current) setLedger(ledgerData);
    } catch (err: any) {
      if (request === walletRequest.current)
        toast.error(err?.response?.data?.message || 'Không thể tải thông tin ví');
    } finally {
      if (request === walletRequest.current) setLoading(false);
    }
  }, [readPage]);

  const changeTransactionPage = async (nextPage: number) => {
    const version = ++sequence.current;
    setPending(nextPage);
    try {
      const data = await readPage(nextPage);
      if (version !== sequence.current) return;
      currentPage.current = nextPage;
      select('');
      setLedger(data);
    } catch {
      if (version === sequence.current) toast.error('Không tải được trang giao dịch. Vui lòng thử lại.');
    } finally {
      if (version === sequence.current) setPending(null);
    }
  };

  useEffect(() => {
    fetchWalletData();
  }, [fetchWalletData]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') {
        void fetchWalletData(true);
        clearFirstPage();
        setWithdrawalRefresh((value) => value + 1);
      }
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, [fetchWalletData, clearFirstPage]);

  const handleTopUp = async (amount: number) => {
    if (!import.meta.env.DEV || !demoAvailable || topUpLoading) return;
    if (!amount || amount < 10000) {
      toast.error('Số tiền nạp tối thiểu là 10.000 ₫');
      return;
    }
    try {
      setTopUpLoading(true);
      await walletService.topUpDemo(amount);
      toast.success(`Nạp thành công ${formatMoney(amount)} vào Ví SCANMS!`);
      await fetchWalletData();
    } catch (err: any) {
      if (err?.response?.status === 403) {
        setDemoAvailable(false);
      }
      toast.error(err?.response?.data?.message || 'Không thể nạp tiền thử nghiệm');
    } finally {
      setTopUpLoading(false);
    }
  };

  function label(entry: LedgerEntry) {
    const positive = Number(entry.amount) > 0;
    const status = entry.referenceDetails?.withdrawalStatus;
    switch (entry.referenceType) {
      case 'CUSTOMER_WITHDRAWAL':
      case 'CUSTOMER_WITHDRAWAL_REFUND':
        return positive
          ? 'Hoàn tiền lệnh rút'
          : status === 'APPROVED'
            ? 'Rút tiền thành công'
            : status === 'REJECTED'
              ? 'Yêu cầu rút bị từ chối'
              : status === 'PROCESSING'
                ? 'Đang xử lý rút tiền'
                : 'Giữ tiền chờ rút';
      case 'TOPUP_PAYOS':
        return 'Nạp tiền qua payOS';
      case 'TOPUP_DEMO':
        return 'Nạp tiền thử nghiệm';
      case 'ORDER_REFUND':
        return 'Hoàn tiền đổi trả';
      case 'ORDER_PAYMENT':
        return 'Thanh toán đơn hàng';
      case 'WALLET_RECLASSIFICATION':
        return positive ? 'Điều chỉnh số dư (+)' : 'Điều chỉnh số dư (-)';
      default:
        return positive ? 'Cộng tiền vào ví' : 'Trừ tiền từ ví';
    }
  }

  const [selected, select] = useState('');
  const entries = ledger?.entries || [];
  const item = entries.find((e) => e.id === selected) || entries[0];
  const ref = item && customerLedgerReference(item);
  const signed = (e: LedgerEntry) =>
    (Number(e.amount) > 0 ? '+' : '−') + formatMoney(Math.abs(Number(e.amount)));
  const day = (e: LedgerEntry) =>
    new Date(e.createdAt).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    });
  const time = (e: LedgerEntry) =>
    new Date(e.createdAt).toLocaleTimeString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });

  const page = ledger?.page ?? 1;
  const pages = Math.max(1, Math.ceil((ledger?.total ?? 0) / 5));
  useEffect(() => {
    if (tab !== 'transactions' || !ledger) return;
    for (const n of [page + 1, page - 1]) {
      if (n >= 1 && n <= pages) void readPage(n).catch(() => {});
    }
  }, [tab, ledger, page, pages, readPage]);
  function entryIcon(e: LedgerEntry) {
    switch (e.referenceType) {
      case 'CUSTOMER_WITHDRAWAL_REFUND':
        return <Undo2 />;
      case 'ORDER_REFUND':
        return <Package />;
      case 'ORDER_PAYMENT':
        return <ShoppingCart />;
      default:
        return Number(e.amount) > 0 ? <Download /> : <Upload />;
    }
  }
  const withdrawal =
    item?.referenceType === 'CUSTOMER_WITHDRAWAL' ? item.referenceDetails?.withdrawalStatus : undefined;
  const status =
    withdrawal === 'PENDING'
      ? 'Chờ duyệt'
      : withdrawal === 'PROCESSING'
        ? 'Đang xử lý'
        : withdrawal === 'REJECTED'
          ? 'Đã từ chối'
          : 'Thành công';
  const tabs = [
    ['topup', 'Nạp tiền', Download],
    ['withdraw', 'Rút tiền', Upload],
    ['transactions', 'Giao dịch', Clock],
    ['withdrawals', 'Yêu cầu rút tiền', ClipboardList],
  ] as const;
  const title = (tabs.find(([key]) => key === tab) ?? tabs[0])[1];
  return (
    <div className="cw">
      <div className="cw-shell">
        <div className="cw-head">
          <h2>
            <Wallet />
            {title}
          </h2>
          <div>
            Số dư khả dụng
            <strong>
              {hidden ? '••••••' : wallet ? formatMoney(Number(wallet.shoppingBalance)) : '—'}
              <button aria-label={hidden ? 'Hiện số dư' : 'Ẩn số dư'} onClick={() => hide(!hidden)}>
                {hidden ? <EyeOff /> : <Eye />}
              </button>
            </strong>
          </div>
          <span>
            {wallet ? (
              <>
                <Check />
                Đang hoạt động
              </>
            ) : loading ? (
              'Đang tải…'
            ) : (
              'Chưa tải được ví'
            )}
          </span>
        </div>
        <div className="cw-tabs" role="tablist">
          {tabs.map(([key, title, Icon]) => (
            <button key={key} role="tab" aria-selected={tab === key} onPointerEnter={() => warm(key)}
              onFocus={() => warm(key)} onClick={() => selectTab(key)}>
              <Icon />
              {title}
            </button>
          ))}
        </div>
        <div className="cw-grid" role="tabpanel">
          {tab === 'withdraw' ? (
            <CustomerWithdrawals
              balance={Number(wallet?.shoppingBalance || 0)}
              onChanged={fetchWalletData}
              onSubmitted={(w) => { clearFirstPage(); selectTab('withdrawals', w.id); }}
            />
          ) : tab === 'withdrawals' ? (
            <CustomerWithdrawalHistory
              key={targetWithdrawalId}
              refreshKey={withdrawalRefresh}
              firstPage={firstPage}
              targetId={targetWithdrawalId}
              clearTarget={() => selectTab('withdrawals')}
            />
          ) : tab === 'transactions' ? (
            <>
              <section className="cw-book">
                <h3>
                  <ClipboardList />
                  Lịch sử giao dịch <small>{ledger && ledger.total + ' giao dịch'}</small>
                </h3>
                <table aria-label="Lịch sử giao dịch" aria-busy={loading}>
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Giao dịch</th>
                      <th>Số tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => (
                      <tr key={e.id} data-active={item === e} onClick={() => select(e.id)}>
                        <td>
                          {day(e)}
                          <small>{time(e)}</small>
                        </td>
                        <td>
                          <button aria-pressed={e === item} data-kind={e.referenceType}>
                            {entryIcon(e)}
                            {label(e)}
                          </button>
                        </td>
                        <td data-debit={Number(e.amount) < 0}>{signed(e)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!entries.length && <p>{loading ? 'Đang tải…' : 'Chưa có giao dịch'}</p>}
                <WalletPagination page={page} pages={pages} pending={pending} loading={loading}
                  label="Phân trang giao dịch" onChange={changeTransactionPage} />
              </section>
              <section className="cw-detail cw-receipt">
                <h3>
                  <ReceiptText />
                  Chi tiết giao dịch
                </h3>
                {item && (
                  <>
                    <div className="cw-receipt-summary" aria-live="polite">
                      <div>
                        <b>{label(item)}</b>
                        <span>
                          {status === 'Thành công' ? <CircleCheck color="#059669" /> : <Clock />}
                          {status}
                        </span>
                      </div>
                      <strong data-debit={Number(item.amount) < 0}>{signed(item)}</strong>
                    </div>
                    <dl>
                      <div>
                        <dt>Thời gian</dt>
                        <dd>
                          {time(item)} · {day(item)}
                        </dd>
                      </div>
                      <div>
                        <dt>Mã tham chiếu</dt>
                        <dd>
                          <WalletCopy code={ref?.code || item.referenceId || item.id} />
                        </dd>
                      </div>
                      <div>
                        <dt>Số dư trước</dt>
                        <dd>{formatMoney(Number(item.balanceBefore))}</dd>
                      </div>
                      <div>
                        <dt>Số dư sau</dt>
                        <dd>{formatMoney(Number(item.balanceAfter))}</dd>
                      </div>
                    </dl>
                    {ref?.label === 'Lệnh rút' && item.referenceId && (
                      <button
                        className="cw-receipt-action"
                        onClick={() => selectTab('withdrawals', item.referenceId!)}
                      >
                        Xem yêu cầu rút tiền <ArrowRight />
                      </button>
                    )}
                    {ref?.label === 'Đơn hàng' && item.referenceDetails?.orderId && (
                      <Link
                        className="cw-receipt-action"
                        to={'/customer/orders?orderId=' + encodeURIComponent(item.referenceDetails.orderId)}
                      >
                        Xem đơn hàng <ArrowRight />
                      </Link>
                    )}
                  </>
                )}
              </section>
            </>
          ) : (
            <CustomerPayosTopUp
              availability={availability}
              onPaid={fetchWalletData}
              demo={demoAvailable}
              busy={topUpLoading}
              onDemo={handleTopUp}
            />
          )}
        </div>
      </div>
    </div>
  );
};
