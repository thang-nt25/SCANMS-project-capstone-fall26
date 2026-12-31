import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { useSearchParams } from 'react-router-dom';
import {
  Landmark,
  Box,
  Scan,
  ArrowRight,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { walletService, type PayosWalletTopUp } from '../../services/wallet.service';
import { VIETNAM_BANKS } from '../../config/banks.config';
import { formatMoney } from '../../utils/marketplace.utils';
import { toast } from '../../utils/toast';
import TopUpAmountInput from '../../components/wallet/TopUpAmountInput';

const OPEN = ['CREATING', 'PENDING', 'UNDERPAID', 'PROCESSING'];
const AMOUNTS = [100000, 200000, 500000, 1000000, 2000000, 5000000];
const LABELS: Record<PayosWalletTopUp['status'], string> = {
  CREATING: 'Đang kiểm tra giao dịch',
  PENDING: 'Chờ thanh toán',
  PROCESSING: 'Đang xử lý',
  UNDERPAID: 'Chưa nhận đủ số tiền',
  PAID: 'Đã nạp tiền vào ví',
  CANCELLED: 'Giao dịch đã hủy',
  EXPIRED: 'Mã thanh toán đã hết hạn',
  FAILED: 'Giao dịch không thành công',
};

export default function CustomerPayosTopUp({
  availability: checkAvailability,
  onPaid,
  demo,
  busy,
  onDemo,
}: {
  demo: boolean | null;
  availability: typeof walletService.payosAvailability;
  busy: boolean;
  onDemo: (amount: number) => Promise<void>;
  onPaid: () => Promise<void>;
}) {
  const [, setSearchParams] = useSearchParams();
  const [amount, setAmount] = useState('500000');
  const [request, setRequest] = useState<PayosWalletTopUp | null>(null);
  const [qrImage, setQrImage] = useState('');
  const [available, setAvailable] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [creating, setCreating] = useState(false);
  const [checking, setChecking] = useState(false);
  const [changingAmount, setChangingAmount] = useState(false);
  const [error, setError] = useState('');

  const checkingRef = useRef(false);
  const poll = useRef({ after: 0, failures: 0 });
  const requestRef = useRef<PayosWalletTopUp | null>(null);
  const paidRef = useRef<string | null>(null);
  const onPaidRef = useRef(onPaid);
  const mounted = useRef(false);
  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  const updateRequest = (next: PayosWalletTopUp | null) => {
    if (next?.id !== requestRef.current?.id) poll.current = { after: 0, failures: 0 };
    requestRef.current = next;
    setRequest(next);
    if (next) setAmount(String(next.amount));
  };

  useEffect(() => {
    let active = true;
    mounted.current = true;
    const restore = async () => {
      try {
        const availability = await checkAvailability();
        if (!active) return;
        setAvailable(availability.available);
        if (!availability.available) return;
        const id = new URLSearchParams(window.location.search).get('topup');
        const saved = id
          ? await walletService.payosTopUpStatus(id).catch(async (error) => {
              // Only restore the same payment, never substitute a newer pending QR.
              const pending = await walletService.pendingPayosTopUp();
              if (pending?.id !== id) throw error;
              if (active) setError('Chưa xác minh được thanh toán. Hệ thống sẽ tự kiểm tra lại.');
              return pending;
            })
          : await walletService.pendingPayosTopUp();
        if (active) {
          updateRequest(saved);
          if (id) poll.current.after = Date.now() + 8000;
          if (saved?.status === 'PAID') {
            paidRef.current = saved.id;
            void onPaidRef.current();
          }
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Không thể tải giao dịch payOS.');
      } finally {
        if (active) setReady(true);
      }
    };
    void restore();
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [checkAvailability]);

  useEffect(() => {
    let active = true;
    setQrImage('');
    if (request?.qrCode && OPEN.includes(request.status)) {
      void QRCode.toDataURL(request.qrCode, { width: 320, margin: 2, errorCorrectionLevel: 'M' })
        .then((image) => {
          if (active) setQrImage(image);
        })
        .catch(() => {
          if (active) setError('Không hiển thị được QR. Bạn có thể mở trang thanh toán payOS.');
        });
    }
    return () => {
      active = false;
    };
  }, [request?.qrCode, request?.status]);

  const checkPayment = async (notify = false) => {
    const current = requestRef.current;
    if (!current || checkingRef.current || !OPEN.includes(current.status)) return;
    if (!notify && (document.hidden || !navigator.onLine || Date.now() < poll.current.after)) return;
    checkingRef.current = true;
    setChecking(true);
    try {
      const next = await walletService.payosTopUpStatus(current.id);
      if (!mounted.current || requestRef.current?.id !== current.id) return;
      updateRequest(next);
      poll.current = { after: Date.now() + 7000, failures: 0 };
      setError('');
      if (next.status === 'PAID' && paidRef.current !== next.id) {
        paidRef.current = next.id;
        toast.success(`Đã nạp ${formatMoney(next.amount)} vào ví qua payOS.`);
        await onPaidRef.current();
      } else if (notify && OPEN.includes(next.status)) {
        toast.info(LABELS[next.status]);
      }
    } catch {
      if (!mounted.current || requestRef.current?.id !== current.id) return;
      const failures = poll.current.failures + 1;
      const delay = Math.min(60000, 15000 * 2 ** Math.min(2, failures - 1));
      poll.current = { after: Date.now() + delay, failures };
      setError(
        'Chưa xác minh được thanh toán. Hệ thống sẽ tự kiểm tra lại. Nếu đã chuyển tiền, bạn không cần chuyển lại.',
      );
    } finally {
      checkingRef.current = false;
      if (mounted.current) setChecking(false);
    }
  };

  useEffect(() => {
    if (!request || !OPEN.includes(request.status)) return;
    void checkPayment();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkPayment();
    }, 8000);
    const checkOnFocus = () => {
      void checkPayment();
    };
    window.addEventListener('focus', checkOnFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', checkOnFocus);
    };
  }, [request?.id, request?.status]);

  const createPayment = async () => {
    const value = Number(amount);
    if (!Number.isSafeInteger(value) || value < 10000 || value > 50000000) {
      setError('Nhập số tiền từ 10.000 đến 50.000.000 ₫, không có phần thập phân.');
      return;
    }
    setCreating(true);
    setError('');
    try {
      const result = await walletService.createPayosTopUp(value);
      if (mounted.current) {
        updateRequest(result);
        // The create response already contains the QR. Wait for the first polling tick.
        if (result.qrCode && result.status === 'PENDING') poll.current.after = Date.now() + 7000;
        setSearchParams(
          (previous) => {
            previous.set('topup', result.id);
            return previous;
          },
          { replace: true },
        );
        if (result.status === 'PAID' && paidRef.current !== result.id) {
          paidRef.current = result.id;
          await onPaidRef.current();
        }
      }
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : 'Không tạo được mã payOS.');
    } finally {
      if (mounted.current) setCreating(false);
    }
  };

  const changeAmount = async () => {
    const current = requestRef.current;
    if (!current || checkingRef.current) return;
    checkingRef.current = true;
    setChangingAmount(true);
    window.requestAnimationFrame(() => document.getElementById('cw-payos-amount')?.focus());
    setError('');
    try {
      const result = await walletService.cancelPayosTopUp(current.id);
      if (!mounted.current || requestRef.current?.id !== current.id) return;
      if (result.status === 'PAID') {
        updateRequest(result);
        if (paidRef.current !== result.id) {
          paidRef.current = result.id;
          toast.success(`Đã nạp ${formatMoney(result.amount)} vào ví qua payOS.`);
          await onPaidRef.current();
        }
      } else if (['CANCELLED', 'EXPIRED', 'FAILED'].includes(result.status)) {
        updateRequest(null);
        setQrImage('');

        setSearchParams(
          (previous) => {
            previous.delete('topup');
            return previous;
          },
          { replace: true },
        );

      } else {
        setAmount(String(current.amount));
        setError('Mã hiện tại chưa được hủy. Vui lòng thử lại.');
      }
    } catch (err) {
      if (mounted.current) setAmount(String(current.amount));
      if (mounted.current)
        setError(err instanceof Error ? err.message : 'Không đổi được số tiền. Vui lòng thử lại.');
    } finally {
      checkingRef.current = false;
      if (mounted.current) setChangingAmount(false);
    }
  };

  const copyValue = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Đã sao chép.');
    } catch {
      toast.error('Không sao chép được. Vui lòng chọn và sao chép thủ công.');
    }
  };
  const open = Boolean(request && OPEN.includes(request.status));
  const bank = VIETNAM_BANKS.find((b) => b.bin === request?.bin);
  const safeCheckout = request?.checkoutUrl?.startsWith('https://pay.payos.vn/') ? request.checkoutUrl : null;

  const [sandbox, setSandbox] = useState(false);
  const [testAmount, setTestAmount] = useState('500000');
  const test = demo === true && sandbox && !open;
  const value = test ? testAmount : amount;
  const update = test ? setTestAmount : setAmount;
  const locked = test ? busy : !ready || creating || (open && !changingAmount);
  return (
    <>
      <div className="cw-panel cw-form">
        <h3>
          <Landmark />
          Nạp tiền vào ví
        </h3>
        <div>
          Chọn phương thức nạp tiền
          <div className="cw-method">
            {demo !== false && (
              <button
                aria-busy={demo === null}
                disabled={demo !== true || open || creating || busy || !ready}
                aria-pressed={test}
                onClick={() => setSandbox(true)}
              >
                <Box />
                Sandbox
              </button>
            )}
            <button disabled={busy} aria-pressed={!test} onClick={() => setSandbox(false)}>
              <Landmark />
              Ngân hàng (payOS)
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="cw-payos-amount">Số tiền nạp</label>
          <label className="cw-money">
            <TopUpAmountInput
              id="cw-payos-amount"
              value={value}
              disabled={locked}
              onAmountChange={update}
              placeholder="Tối thiểu 10.000"
            />
            {value && '₫'}
          </label>
        </div>
        <div className="cw-presets">
          {AMOUNTS.map((n) => (
            <button
              key={n}
              disabled={locked}
              aria-pressed={Number(value) === n}
              onClick={() => update(String(n))}
            >
              {formatMoney(n)}
            </button>
          ))}
        </div>
        {test ? (
          <button className="cw-primary" disabled={busy} onClick={() => void onDemo(Number(value))}>
            Nạp tiền thử nghiệm <ArrowRight />
          </button>
        ) : (
          <button
            className="cw-primary"
            disabled={!ready || creating || changingAmount || checking || available !== true}
            onClick={() => void (open ? changeAmount() : createPayment())}
          >
            <span role="status">
              {!ready
                ? 'Đang kiểm tra payOS…'
                : changingAmount
                  ? 'Đang hủy mã cũ…'
                  : creating
                    ? 'Đang tạo mã...'
                    : open
                      ? 'Đổi số tiền nạp'
                      : 'Tạo mã nạp tiền'}
            </span>
            {!creating && !changingAmount && <ArrowRight />}
          </button>
        )}
      </div>

      <div className="cw-panel cw-payment">
        <h3>
          {open ? <Scan /> : <ClipboardList />}
          {test ? 'Sandbox' : open ? 'Thanh toán QR' : 'Mã thanh toán'}
          {open && <span>payOS</span>}
        </h3>
        {test ? (
          <div className="cw-empty">
            <Box />
            Nạp tiền thử nghiệm<small>Chỉ sử dụng trong môi trường phát triển.</small>
          </div>
        ) : (
          <>
            {error && (
              <p
                className="m-0 p-[10px_12px] border border-[#EAE4D7] rounded-[8px] bg-[#FAF8F5] text-[#DC2626] text-[12px] leading-[1.5]"
                role="alert"
              >
                {error}
              </p>
            )}
            {ready && available === false ? (
              <p className="m-0 text-[12px] text-[#7D715E]">
                Thanh toán payOS hiện chưa sẵn sàng. Vui lòng thử lại sau.
              </p>
            ) : (
              <>
                {request && !open && (
                  <div
                    className="flex items-center flex-wrap gap-[7px] p-[10px_12px] rounded-[8px] bg-[#FBF5EB] border border-[#EEDFC6] text-[#7D715E] text-[12px]"
                    role="status"
                    data-status={request.status}
                  >
                    <ShieldCheck size={15} className="text-[#B88E4F]" />
                    <strong className="font-[550] text-[#1A1612]">{LABELS[request.status]}</strong>
                    <span className="ml-auto font-[600] text-[#1A1612]">{formatMoney(request.amount)}</span>
                  </div>
                )}

                {(changingAmount || (creating && !open)) && (
                  <div className="cw-wait" role="status">
                    <Scan />
                    <strong>{changingAmount ? 'Chọn số tiền mới' : 'Đang tạo mã QR'}</strong>
                    <small>{changingAmount ? 'Bạn có thể nhập số tiền mới ngay khi payOS đang hủy mã cũ.' : formatMoney(Number(amount))}</small>
                    <div aria-hidden="true" />
                  </div>
                )}
                {!open && !creating && (
                  <div className="cw-empty">
                    <Scan strokeWidth={1} />
                    Tạo mã để thanh toán
                    <small>
                      Nhấn “Tạo mã nạp tiền” để tạo mã thanh toán, sau đó quét mã hoặc mở trong ứng dụng ngân
                      hàng để hoàn tất nạp tiền vào ví.
                    </small>
                  </div>
                )}

                {open && !changingAmount && request && (
                  <>
                    <div className="cw-qr">
                      <div className="cw-code">
                        {qrImage ? (
                          <img src={qrImage} alt="Mã QR nạp tiền payOS" />
                        ) : (
                          <>
                            <QrCode />
                            Đang chuẩn bị mã QR
                          </>
                        )}
                      </div>
                      <div className="cw-qr-info">
                        <span role="status" data-status={request.status}>
                          <Clock />
                          {LABELS[request.status]}
                        </span>
                        <strong>{formatMoney(request.amount)}</strong>
                        <small>
                          Hết hạn lúc{' '}
                          {new Date(request.expiresAt).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Asia/Ho_Chi_Minh',
                          })}
                        </small>
                        <button disabled={checking || changingAmount} onClick={() => void checkPayment(true)}>
                          <RefreshCw className={checking ? 'animate-spin' : ''} />
                          Kiểm tra thanh toán
                        </button>
                        {request.status === 'CREATING' && error && (
                          <button disabled={creating || checking} onClick={() => void createPayment()}>
                            Thử tạo lại mã
                          </button>
                        )}
                      </div>
                    </div>
                    <h4>
                      <Landmark />
                      Thông tin chuyển khoản
                    </h4>
                    <dl>
                      {(
                        [
                          ['Ngân hàng', bank?.shortName || request.bin, false],
                          ['Số tài khoản', request.accountNumber, true],
                          ['Chủ tài khoản', request.accountName, false],
                          ['Nội dung', request.description, true],
                        ] as const
                      ).map(([label, text, canCopy]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>
                            {text || 'Đang cập nhật'}
                            {canCopy && text && (
                              <button
                                disabled={changingAmount}
                                aria-label={'Sao chép ' + label.toLowerCase()}
                                onClick={() => void copyValue(text)}
                              >
                                <Copy />
                              </button>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <div className="cw-pay-foot">
                      <span>
                        <ShieldCheck />
                        Tự cập nhật sau xác nhận
                      </span>
                      {safeCheckout && !changingAmount && (
                        <a href={safeCheckout} target="_blank" rel="noopener noreferrer">
                          Mở payOS
                          <ExternalLink />
                        </a>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
