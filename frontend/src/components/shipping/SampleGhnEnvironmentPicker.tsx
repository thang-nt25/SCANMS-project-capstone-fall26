import { useState } from 'react';
import { Check, CheckCircle2, Eye, EyeOff, CreditCard, FlaskConical, Loader2, Truck } from 'lucide-react';
import api from '../../services/api';
import { SandboxSampleReceipt } from './SandboxSampleReceipt';
import { sandboxSampleStatusLabel, useSandboxSampleState } from './useSandboxSampleState';
export { useSandboxSampleState, sandboxSampleStatusLabel };

export interface SampleWaybillCharge { environment?: string; trackingNumber: string; amount?: string | number | null }

function SandboxShippingPayment({ code, amount, role, showReceipt }: { showReceipt: boolean; code: string; amount?: string | number | null; role: 'shop' | 'kol' }) {
  const { state, setState, error: trackingError } = useSandboxSampleState(code);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const payment = state?.shippingPayment;
  const paid = payment?.status === 'PAID_SIMULATED';
  if (code.startsWith('SIM-')) amount = state?.simulatedFee;
  const fee = paid ? payment.amount : (typeof amount === 'number' || typeof amount === 'string' && amount.trim() !== '') ? Number(amount) : NaN;
  const knownFee = Number.isFinite(fee) && fee >= 0;
  const [visibleReference, setVisibleReference] = useState<string | null>(null);
  const revealed = Boolean(payment?.reference && visibleReference === payment.reference);
  async function pay() {
    if (busy || paid) return;
    setBusy(true); setError('');
    try {
      const response: any = await api.post(`/shipping/ghn/sandbox-sample/${encodeURIComponent(code)}/pay-shipping`, {});
      setState(response?.data?.data || response?.data || response);
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.message || 'Chưa lưu được thanh toán thử. Vui lòng thử lại.';
      setError(Array.isArray(message) ? message.join(' ') : String(message));
    } finally { setBusy(false); }
  }
  return <div aria-label="Phí vận chuyển hàng mẫu" className="sample-freight mt-3 border-t border-[#EAE4D7] pt-3 text-[#7D715E] [&_dl]:m-0">
    {role === 'kol' ? <div className="sample-freight-kol-summary"><Truck size={16} aria-hidden="true"/><strong>Cửa hàng chịu phí · CTV trả 0đ</strong><span>{code.startsWith('SIM-') ? 'Mô phỏng' : 'GHN thử nghiệm'}</span></div> : <div className="sample-freight__row flex flex-wrap items-center gap-x-5 gap-y-3.5 rounded-[10px] bg-[#FAF8F5] px-3.5 py-3 [@media(max-width:480px)]:gap-2.5 [@media(max-width:480px)]:p-[11px]">
      <dl className="sample-freight__amounts grid min-w-[230px] flex-1 grid-cols-2 gap-3 [&>div]:min-w-0 [&>div+div]:border-l [&>div+div]:border-[#EAE4D7] [&>div+div]:pl-4 [&_dt]:text-[10px] [&_dt]:leading-[1.5] [&_dd]:mx-0 [&_dd]:mb-0 [&_dd]:mt-[3px] [&_dd]:text-[15px] [&_dd]:font-bold [&_dd]:leading-[1.4] [&_dd]:text-[#231D15] [&_dd]:tabular-nums [&_dd>span]:text-[11px] [&_dd>span]:font-medium [@media(max-width:480px)]:basis-full [@media(max-width:480px)]:min-w-0 [@media(max-width:480px)]:[&_dt]:text-[9px] [@media(max-width:480px)]:[&_dd]:text-[14px] [&_dd[class*='unknown']]:text-[11px] [&_dd[class*='unknown']]:font-medium">
        <div><dt>Cửa hàng chịu 100% phí vận chuyển</dt><dd className={!knownFee ? 'sample-freight__unknown' : undefined}>{role === 'shop' ? knownFee ? <>{fee.toLocaleString('vi-VN')} <span>đ</span></> : code.startsWith('SIM-') ? 'Đang tải cước' : 'Chờ GHN xác nhận cước' : 'Cửa hàng thanh toán'}</dd></div>
        <div><dt>Thu hộ từ CTV</dt><dd>0 <span>đ</span></dd></div>
      </dl>
      {role === 'shop' && !paid && <button type="button" onClick={() => void pay()} disabled={busy || !state || Boolean(trackingError) || !knownFee} className="sample-freight__pay inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-[7px] whitespace-nowrap rounded-[9px] border border-[#EEDFC6] bg-[#FBF5EB] px-[13px] py-[9px] text-[11px] font-semibold leading-[1.4] text-[#231D15] transition-[background,border-color] duration-150 ease-[ease] hover:border-[#C59B58] hover:bg-[#F3EFE6] [&>svg]:text-[#8C6B32] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#B88E4F] disabled:cursor-default disabled:opacity-50 [@media(max-width:480px)]:w-full">{busy ? <Loader2 size={15} className="animate-spin" /> : <CreditCard size={15} />}{busy ? 'Đang lưu…' : 'Thanh toán cước thử'}</button>}
      {paid && <p role="status" className="sample-freight__paid m-0 flex max-w-[170px] items-center gap-1.5 text-[10px] font-semibold leading-[1.5] text-[#795A2D] [&>svg]:shrink-0 [@media(max-width:480px)]:max-w-none"><CheckCircle2 size={15} />Cửa hàng đã thanh toán cước mô phỏng</p>}
    </div>}
    {showReceipt && (paid || role !== 'shop') && <section className={`sample-freight__receipt sample-freight-details sample-freight-always-visible rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2.5 ${role === 'shop' ? 'mt-1! pt-1!' : 'mt-2'}`}>
      <h5>Chi tiết cước thử nghiệm</h5>
      <div className="sample-freight-details-content">
      {paid && <div className="sample-freight__reference flex flex-wrap items-start justify-between gap-3 text-[10px] leading-relaxed">
        <div className={`sample-freight__confirmation min-w-0 ${revealed ? "w-full" : "flex-1"}`}>
          <span className="block text-[9px] text-[#7D715E]">Mã xác nhận cước mô phỏng</span>
          {role === 'shop' && payment.reference ? (
            <button type="button" aria-pressed={revealed} aria-label={revealed ? 'Ẩn mã xác nhận cước' : 'Hiện mã xác nhận cước'}
              onClick={() => setVisibleReference(revealed ? null : payment.reference)}
              onBlur={() => setVisibleReference(null)}
              className="mt-0.5 flex max-w-full cursor-pointer items-center gap-1.5 text-[#231D15] hover:text-[#90682F]">
              <code className="min-w-0 overflow-x-auto whitespace-nowrap">
                {revealed ? payment.reference : payment.reference.length > 14 ? payment.reference.slice(0,8) + '...' + payment.reference.slice(-4) : '...'}
              </code>
              {revealed ? <EyeOff size={14} className="shrink-0"/> : <Eye size={14} className="shrink-0"/>}
            </button>
          ) : <code className="block mt-0.5 text-[#1A1612] [overflow-wrap:anywhere]">{payment.reference}</code>}
        </div>
        <div className="sample-freight__timestamp">
          <span className="block text-[9px] text-[#7D715E]">Thời gian thanh toán</span>
          <time className="block mt-0.5 tabular-nums text-[#7D715E]" dateTime={payment.paidAt}>{new Date(payment.paidAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</time>
        </div>
      </div>}
      {role === 'kol' && <p className="sample-freight__note mt-2 mb-0 mx-0 flex items-start gap-1.5 text-[10px] leading-relaxed [&>svg]:mt-px [&>svg]:shrink-0 [&>svg]:text-[#8C6B32]"><FlaskConical size={13} aria-hidden="true" /><span>{paid ? 'Cửa hàng đã xác nhận thanh toán mô phỏng. Không phát sinh thanh toán thật.' : 'Chưa có xác nhận thanh toán mô phỏng. CTV không phải trả tiền hàng hoặc phí vận chuyển.'}</span></p>}
      </div>
    </section>}
    {error && <p role="alert" className="sample-freight__error mt-2 mb-0 mx-0 text-[11px] leading-[1.5] text-[#DC2626]">{error}</p>}
  </div>;
}

export function SampleSandboxStatus({ charges, withIcon = false }: { charges?: SampleWaybillCharge[]; withIcon?: boolean }) {
  const code = charges?.find(charge => charge.environment === 'TEST')?.trackingNumber;
  return code ? <SandboxStatusText key={code} code={code} withIcon={withIcon} /> : null;
}

function SandboxStatusText({ code, withIcon }: { code: string; withIcon: boolean }) {
  const { state, error } = useSandboxSampleState(code);
  const Icon = !error && state?.status === 'COMPLETED' ? Check : Truck;
  return <>{withIcon && <Icon size={12} aria-hidden="true" />}<span data-sandbox-status={code} data-sample-stage={error || !state ? 'UNKNOWN' : state.status} className={state?.status === 'OVERDUE' && !state.videoUrl ? 'text-[#DC2626]' : undefined}>
    {error ? 'Chưa cập nhật trạng thái' : sandboxSampleStatusLabel(state)}
  </span></>;
}

export function isSandboxShipment(sample: {
  status: string;
  trackingNumber?: string | null;
  trackingCode?: string | null;
  shippingCharges?: SampleWaybillCharge[];
}) {
  return sample.status === 'APPROVED' && !sample.trackingNumber && !sample.trackingCode &&
    Boolean(sample.shippingCharges?.some(charge => charge.environment === 'TEST'));
}

export function sampleDisplayStatus(sample: Parameters<typeof isSandboxShipment>[0], state?: { status?: string; videoUrl?: string | null; receivedAt?: string | null } | null) {
  if (!isSandboxShipment(sample)) return sample.status;
  if (state?.status && ['COMPLETED', 'REVISION_REQUIRED', 'OVERDUE'].includes(state.status)) return state.status;
  return state?.videoUrl ? 'VIDEO_SUBMITTED' : state?.receivedAt ? 'RECEIVED' : 'SHIPPED';
}

export function SampleSandboxWaybills({ charges, role = 'kol', productId, productTitle, sampleRequestId, compact = false }: {
  charges?: SampleWaybillCharge[];
  primary?: boolean;
  role?: 'shop' | 'kol';
  productId?: string;
  productTitle?: string;
  sampleRequestId?: string;
  compact?: boolean;
}) {
  const tests = charges?.filter(charge => charge.environment === 'TEST') || [];
  if (!tests.length) return null;
  const code = tests[0].trackingNumber;

  return <section className={`sample-waybill mt-3 min-w-0 rounded-xl border border-[#EAE4D7] bg-white ${role === 'kol' ? 'sample-waybill-kol-full' : ''} ${compact ? 'sample-waybill-compact' : ''}`} aria-label="Vận đơn mẫu GHN thử nghiệm">
    <div className="sample-waybill-heading flex items-center justify-between gap-3 px-3.5 pb-1.5 pt-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FBF5EB] text-[#B88E4F]"><Truck size={18} aria-hidden="true" /></span>
        <div className="min-w-0">
          <div className="sample-waybill-carrier flex items-center gap-2"><h4 className="m-0 text-xs font-bold text-[#231D15]">{code.startsWith('SIM-') ? 'Mô phỏng nội bộ SCANMS' : 'Giao Hàng Nhanh'}</h4><span className="text-[10px] font-medium text-[#8C6B32]">Thử nghiệm</span></div>
          <code className="mt-0.5 block break-all text-[11px] font-semibold tracking-wide text-[#7D715E]">{code}</code>
        </div>
      </div>
    </div>
    <div key={`waybill-content-v2-${code}`} className="sample-waybill-body px-3.5 pb-3">
      <div className="sample-waybill-journey-slot">
        <SandboxSampleReceipt code={code} role={role} productId={productId} productTitle={productTitle} sampleRequestId={sampleRequestId} expanded hideStatusSummary={compact} hideTestingControls={compact} />
      </div>
      <div className="sample-waybill-payment-slot">
        <SandboxShippingPayment code={code} amount={tests[0].amount} role={role} showReceipt={compact || role === 'kol'} />
      </div>
    </div>
  </section>;
}
