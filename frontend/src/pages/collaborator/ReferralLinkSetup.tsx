import { referralChannels } from './referralChannels';
import { RotateCcw, Link2, ChartNoAxesColumn } from 'lucide-react';
import { Select } from '../../components/ui/Select';
import type { EligibleProduct } from '../../services/referral-links.service';
import { getSafeProductImageUrl, handleProductImageError } from '../../utils/marketplace.utils';

interface Props {
  product: EligibleProduct; deal: boolean; channel: string; label: string;
  onChannel: (value: string) => void; onLabel: (value: string) => void; onChangeProduct: () => void;
  campaign: string; content: string;
  onCampaign: (value: string) => void; onContent: (value: string) => void;
}
export function ReferralLinkSetup(props: Props) {
  const { product } = props;
  return <div className="kol-link-setup">
    <section className="kol-link-setup-product" aria-label="Sản phẩm đã chọn">
      <img src={getSafeProductImageUrl(product.imageUrl)} onError={handleProductImageError} alt={product.title} />
      <div><strong>{product.title}</strong><p>{product.store.name} · <span>{Number(product.price).toLocaleString('vi-VN')} đ</span></p></div>
      <div className="kol-link-setup-product-actions"><span>{props.deal ? 'Deal' : 'Thù lao'} {product.estimatedCommissionRate}%</span><button type="button" onClick={props.onChangeProduct}><RotateCcw size={13} />Đổi sản phẩm</button></div>
    </section>
    <section className="kol-link-setup-fields" aria-labelledby="link-settings-title">
      <h4 id="link-settings-title"><Link2 size={18}/>Thông tin liên kết</h4>
      <div className="kol-link-setup-main">
        <div className="link-name-field">
          <label htmlFor="kol-link-name">Tên liên kết <span>*</span></label>
          <small>{props.label.length}/150</small>
          <input id="kol-link-name" title={props.label} value={props.label} onChange={e => props.onLabel(e.target.value)}
            maxLength={150} placeholder="Ví dụ: Review áo chạy bộ" required />
        </div>
        <div>
          <label htmlFor="link-channel">Kênh chia sẻ <span>*</span></label>
          <Select id="link-channel" aria-label="Kênh chia sẻ" portal matchTriggerWidth searchable={false}
            menuClassName="link-settings-menu" value={props.channel} onChange={e => props.onChannel(e.target.value)}
            placeholder="Chọn kênh chia sẻ" className="w-full" required
            options={Object.entries(referralChannels).map(([value, label]) => ({value, label}))}/>
        </div>
      </div>
    </section>
    <section className="kol-link-setup-fields" aria-labelledby="link-tracking-title">
      <h4 id="link-tracking-title"><ChartNoAxesColumn size={18}/>Theo dõi hiệu quả <small>Tùy chọn</small></h4>
      <div className="kol-link-setup-main">
        <div>
          <label htmlFor="link-campaign">Tên chiến dịch</label>
          <input id="link-campaign" placeholder="Ví dụ: Bộ sưu tập hè" maxLength={100}
            value={props.campaign} onChange={e => props.onCampaign(e.target.value)} />
        </div>
        <div>
          <label htmlFor="link-placement">Vị trí đặt link</label>
          <Select id="link-placement" aria-label="Vị trí đặt link" value={props.content}
            portal matchTriggerWidth searchable={false} className="w-full" menuClassName="link-settings-menu"
            onChange={e => props.onContent(e.target.value)}>
            <option value="">Không chỉ định</option>
            <option value="bio">Tiểu sử (Bio)</option>
            <option value="post">Bài đăng</option>
            <option value="video">Mô tả video</option>
            <option value="livestream">Livestream</option>
            <option value="comment">Bình luận</option>
            <option value="message">Tin nhắn</option>
            <option value="other">Khác</option>
          </Select>
        </div>
      </div>
      <p className="link-setup-note">Để so sánh lượt nhấp, hãy tạo liên kết riêng cho từng vị trí đặt link.</p>
    </section>
  </div>;
}
