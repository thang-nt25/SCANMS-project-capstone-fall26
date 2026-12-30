import { useState } from 'react';
import { createPortal } from 'react-dom';
import { NotebookText, ReceiptText, ArrowRight, CalendarDays, Copy, ExternalLink, Image, Package, Store } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Link } from 'react-router-dom';
import type { Sponsorship } from '@/services/sponsorship.service';
import { handleProductImageError, handleStoreImageError } from '@/utils/image-fallback.utils';
import { SponsoredBannerPreview, sponsorshipMoney } from './SponsoredBookingForm';

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
});
const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh',
});

export function SponsoredReviewDetails({ booking, admin, children }: { booking: Sponsorship; admin: boolean; children: React.ReactNode }) {
  const [panel, setPanel] = useState<'note' | 'payment' | null>(null);
  const [copied, setCopied] = useState(false);
  if (!admin) return <>{children}</>;
  const { bannerImageUrl, product, store } = booking;
  const uploadedImage = bannerImageUrl?.startsWith('https://') ? bannerImageUrl : null;
  const destinations = product ? `/products/${encodeURIComponent(product.id)}` : `/shops/${encodeURIComponent(store.id)}`;
  return (
    <div className="sponsored-review-detail">
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <section aria-label="Nội dung banner" className="min-w-0 space-y-3">
        <h4 className="flex items-center gap-2 text-sm font-semibold"><Image size={16} className="text-[#795A2D]" aria-hidden="true" /> Xem trước banner</h4>
        <SponsoredBannerPreview headline={booking.headline} storefront={store} product={product} imageUrl={uploadedImage} large />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#7D715E]">
          {uploadedImage ? (
            <a href={uploadedImage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-[#795A2D] underline underline-offset-2">
              Xem ảnh gốc cửa hàng tải lên <ExternalLink size={13} aria-hidden="true" />
            </a>
          ) : <span>{product?.imageUrl ? 'Dùng ảnh sản phẩm' : 'Chưa có ảnh banner riêng'}</span>}
        </div>
      </section>
      <div className="min-w-0 divide-y divide-[#EAE4D7]">
        <section aria-label="Sản phẩm quảng bá" className="p-3.5">
          <h4 className="mb-2.5 flex items-center gap-2 text-sm font-semibold"><Package size={16} className="text-[#795A2D]" aria-hidden="true" /> Sản phẩm quảng bá</h4>
          <Link to={destinations} target="_blank" rel="noreferrer"
            className="flex min-w-0 items-center gap-3 rounded-lg bg-white py-2 text-[#231D15] hover:text-[#795A2D] focus-visible:outline-2 focus-visible:outline-[#795A2D]">
            <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-md bg-[#F3EFE6] text-[#795A2D]">
              {product ? <img src={product.imageUrl || '/assets/product-placeholder.svg'} onError={handleProductImageError} alt="" className="size-full object-contain" />
                : store.logoUrl ? <img src={store.logoUrl} onError={handleStoreImageError} alt="" className="size-full object-contain" />
                  : <Store size={19} aria-hidden="true" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block wrap-anywhere text-xs font-semibold leading-5">{product?.title || 'Quảng bá cả gian hàng'}</span>
            </span>
            <ExternalLink size={14} className="shrink-0 text-[#795A2D]" aria-hidden="true" />
          </Link>
        </section>
        <section aria-label="Lịch hiển thị" className="p-3.5">
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <h4 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays size={16} className="text-[#795A2D]" aria-hidden="true" /> Lịch hiển thị</h4>
            <span className="text-[11px] text-[#7D715E]">Giờ Việt Nam (GMT+7)</span>
          </div>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
            {([['Bắt đầu', booking.startsAt], ['Kết thúc', booking.endsAt]] as const).map(([label, date]) => (
              <div key={label} className="min-w-0 border-l border-[#EAE4D7] pl-3 first:border-0 first:pl-0">
                <dt className="text-[11px] text-[#7D715E]">{label}</dt>
                <dd>
                  <time dateTime={date} className="block text-[11px] tabular-nums text-[#655A49]">
                    <strong className="block text-base text-[#1A1612]">{timeFormat.format(new Date(date))}</strong>
                    {dateFormat.format(new Date(date))}
                  </time>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
    <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE4D7] pt-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-lg border border-[#EAE4D7] bg-white px-3 py-2 text-xs font-medium text-[#795A2D] hover:bg-[#FBF5EB]" onClick={() => setPanel('note')}>Ghi chú xét duyệt</button>
        <button type="button" className="rounded-lg border border-[#EAE4D7] bg-white px-3 py-2 text-xs font-medium text-[#795A2D] hover:bg-[#FBF5EB]" onClick={() => setPanel('payment')}>Chi tiết thanh toán</button>
      </div>
      {children}
    </footer>
    {panel && createPortal(<Modal isOpen stickyHeader maxWidth="2xl"
      className="placement-dialog" bodyClassName="p-4 sm:p-5"
      icon={panel === 'note' ? <NotebookText size={19}/> : <ReceiptText size={19}/>}
      title={panel === 'note' ? 'Ghi chú xét duyệt' : 'Chi tiết thanh toán'}
      onClose={() => { setPanel(null); setCopied(false); }}
      footer={<div className="placement-actions">
        <Link to={destinations} target="_blank" rel="noreferrer">{product ? 'Xem sản phẩm' : 'Xem cửa hàng'} <ExternalLink size={14}/></Link>
        <button type="button" onClick={() => { setCopied(false); setPanel(panel === 'note' ? 'payment' : 'note'); }}>
          {panel === 'note' ? 'Chi tiết thanh toán' : 'Ghi chú xét duyệt'} <ArrowRight size={15}/>
        </button>
      </div>}>
      <section className="lock-product">
        <div className="flex items-center gap-3">
          <div className="lock-thumbnail">
            <Store size={22} aria-hidden="true"/>
            {store.logoUrl && <img src={store.logoUrl} alt="" onError={handleStoreImageError}/>}
          </div>
          <div className="min-w-0"><h4>{booking.headline}</h4><p>{store.name}</p></div>
        </div>
        <dl>
          {([['Bắt đầu hiển thị',booking.startsAt],['Kết thúc hiển thị',booking.endsAt]] as const).map(([label,date]) =>
            <div key={label}><dt>{label}</dt><dd><time dateTime={date}>{timeFormat.format(new Date(date))} · {dateFormat.format(new Date(date))}</time></dd></div>
          )}
        </dl>
      </section>
      {panel === 'note' ? <section className="placement-notes">
        <h4>Nội dung xét duyệt</h4>
        {booking.reviewNote?.trim() ? <p>{booking.reviewNote}</p> :
          <div><NotebookText size={26} aria-hidden="true"/>Chưa có ghi chú xét duyệt.</div>}
      </section> : <div className="space-y-3 text-sm">
        <dl className="placement-payment">
          {[
            ['Phí đăng ký', booking.amount == null ? 'Chưa ghi nhận' : sponsorshipMoney(Number(booking.amount))],
            ['Đã nhận', booking.receivedAmount == null ? 'Chưa ghi nhận' : sponsorshipMoney(Number(booking.receivedAmount))],
            ['Thời điểm thanh toán', booking.paidAt ? new Date(booking.paidAt).toLocaleString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh' }) : 'Chưa ghi nhận'],
            ['Mã payOS', booking.payosOrderCode || 'Chưa ghi nhận'],
            ['Mã đối soát', booking.paymentReference || 'Chưa ghi nhận'],
          ].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {(booking.paymentReference || booking.payosOrderCode) && <button type="button" className="inline-flex items-center gap-2 rounded-lg border border-[#EAE4D7] px-3 py-2 text-[#795A2D]" onClick={async () => { try { await navigator.clipboard.writeText(booking.paymentReference || booking.payosOrderCode || ''); setCopied(true); } catch { setCopied(false); } }}><Copy size={14}/>{copied ? 'Đã sao chép' : 'Sao chép mã'}</button>}
        {booking.paymentIssue && <p className="rounded-lg bg-[#FBF5EB] p-3 text-[#795A2D]">{booking.paymentIssue}</p>}
        {booking.fundingType === 'PLATFORM_GRANT' && <p className="text-[#795A2D]">Gói miễn phí cũ — không đủ điều kiện hiển thị quảng cáo.</p>}
        {booking.paymentProofUrl?.startsWith('https://') && <a className="inline-flex items-center gap-2 text-[#795A2D] underline" href={booking.paymentProofUrl} target="_blank" rel="noreferrer">Xem chứng từ thanh toán<ExternalLink size={14}/></a>}
      </div>}
    </Modal>, document.body)}
    </div>
  );
}
