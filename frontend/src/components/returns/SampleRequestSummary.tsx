import { CalendarClock, MapPin, Package, Truck, Video } from 'lucide-react';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';

const date = (value?: string) => {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Chưa ghi nhận';
  const parsed = new Date(value);
  return `${parsed.toLocaleTimeString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh', hour:'2-digit', minute:'2-digit' })} · ${parsed.toLocaleDateString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh', day:'2-digit', month:'2-digit', year:'numeric' })}`;
};
const safeLink = (value?: string) => { try { const url = new URL(value || ''); return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined; } catch { return undefined; } };

export function SampleRequestSummary({ request, storeName, statusLabel, deadline }: {
  request: any; storeName: string; statusLabel: string; deadline?: string | null;
}) {
  const channelName = request.socialChannelNameSnapshot || request.socialChannel?.channelName;
  const channelUrl = safeLink(request.socialChannelUrlSnapshot || request.socialChannel?.channelUrl);
  const platform = request.socialPlatformSnapshot || request.socialChannel?.platformName;
  const channel = [platform, channelName ? `@${channelName.replace(/^@/, '')}` : null].filter(Boolean).join(' · ') || 'Chưa ghi nhận';
  const followers = request.socialFollowerSnapshot ?? request.socialChannel?.followerCount;
  const image = request.productVariant?.imageUrl || request.product?.imageUrl;
  const price = Number(request.productVariant?.price ?? request.product?.price);
  return <div className="sample-detail-summary">
    <section className="sample-detail-product">
      <img src={getSafeProductImageUrl(image)} onError={handleProductImageError} alt={request.product?.title || 'Sản phẩm mẫu'} />
      <div><span className="sample-detail-store">{request.product?.store?.name || storeName}</span>
        <h3>{request.product?.title || 'Sản phẩm mẫu'}</h3>
        {request.productVariant?.name && <p>Phân loại: {request.productVariant.name}</p>}
        <p>{request.productVariant?.sku || request.product?.sku ? `SKU: ${request.productVariant?.sku || request.product?.sku}` : 'Sản phẩm mẫu'}
          {Number.isFinite(price) && <span> · Giá bán hiện tại: <strong>{price.toLocaleString('vi-VN')} ₫</strong></span>}</p>
      </div>
      <span className="sample-detail-status">{statusLabel}</span>
    </section>
    <div className="sample-detail-facts">
      <div><span><Package size={14}/>Mã yêu cầu</span><strong title={request.id}>#{String(request.id).slice(0,8).toUpperCase()}</strong></div>
      <div><span><CalendarClock size={14}/>Ngày gửi</span><strong>{date(request.createdAt)}</strong></div>
      <div><span><Video size={14}/>Hạn nộp video</span><strong>{deadline ? date(deadline) : '14 ngày từ khi nhận hàng'}</strong></div>
    </div>
    <div className="sample-detail-columns">
      <section><h4><Video size={16}/>Nội dung đánh giá</h4><dl>
        <div><dt>Kênh đăng</dt><dd>{channelUrl ? <a href={channelUrl} target="_blank" rel="noreferrer">{channel} ↗</a> : channel}</dd></div>
        {followers != null && <div><dt>Người theo dõi lúc đăng ký</dt><dd>{Number(followers).toLocaleString('vi-VN')}</dd></div>}
        <div><dt>Định dạng</dt><dd>{request.contentType || 'Chưa ghi nhận'}</dd></div>
        {request.expectedVideoAt && <div><dt>Dự kiến đăng</dt><dd>{date(request.expectedVideoAt)}</dd></div>}
        <div><dt>Cam kết</dt><dd>{request.acceptedTermsAt ? `Đã xác nhận · ${date(request.acceptedTermsAt)}` : 'Chưa ghi nhận thời điểm xác nhận'}</dd></div>
      </dl></section>
      <section><h4><MapPin size={16}/>Thông tin nhận hàng</h4><dl>
        <div><dt>Người nhận</dt><dd>{request.recipientName || 'Chưa ghi nhận'}</dd></div>
        <div><dt>Điện thoại</dt><dd>{request.recipientPhone || 'Chưa ghi nhận'}</dd></div>
        <div><dt>Địa chỉ</dt><dd>{request.shippingAddress || 'Chưa ghi nhận'}</dd></div>
      </dl></section>
    </div>
    <section className="sample-detail-shipping"><h4><Truck size={16}/>Vận chuyển</h4><dl>
      <div><dt>Đơn vị giao</dt><dd>{request.carrier || 'Chưa bàn giao vận chuyển'}</dd></div>
      <div><dt>Mã vận đơn</dt><dd>{request.trackingNumber || 'Chưa có vận đơn'}</dd></div>
      <div><dt>Ngày nhận hàng</dt><dd>{date(request.receivedAt)}</dd></div>
    </dl></section>
    {request.appealReason && <section><h4>Giải trình / Khiếu nại</h4><p className="sample-detail-reason">{request.appealReason}</p></section>}
  </div>;
}
