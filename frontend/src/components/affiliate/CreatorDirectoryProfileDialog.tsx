import { CheckCircle2, ExternalLink, Mail, Phone, Users } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { handleAvatarImageError } from '../../utils/image-fallback.utils';
import { normalizePartnerTier } from '../../utils/partner-tier';

export interface DirectoryCreator {
  id: string;
  fullName: string;
  email?: string;
  phoneNumber?: string;
  avatarUrl?: string | null;
  collaboratorJoinedAt?: string | null;
  collaboratorProfile?: {
    tier?: unknown;
    kycStatus?: string;
    totalFollowers?: number;
    totalOrdersReferred?: number;
    totalOrders?: number;
  } | null;
  socialChannels?: { id?: string; platformName?: string; channelName?: string; channelUrl?: string; followerCount?: number }[];
}

export function CreatorDirectoryProfileDialog({ creator, onClose }: { creator: DirectoryCreator; onClose: () => void }) {
  const profile = creator.collaboratorProfile;
  const tier = normalizePartnerTier(profile?.tier);
  const tierLabel = tier ? { BRONZE: 'Đồng', SILVER: 'Bạc', GOLD: 'Vàng', DIAMOND: 'Kim cương' }[tier] : 'Chưa xếp hạng';
  const seen = new Set<string>();
  const channels = (creator.socialChannels || []).filter(channel => {
    const key = `${channel.platformName?.toUpperCase() || ''}:${channel.channelUrl?.trim().replace(/\/$/, '') || channel.channelName?.trim().toLowerCase() || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return <Modal isOpen onClose={onClose} maxWidth="lg" stickyHeader overlayClassName="z-[120]" className="creator-profile-dialog"
    title={<span className="creator-profile-identity">
      {creator.avatarUrl ? <img src={creator.avatarUrl} alt="" onError={handleAvatarImageError} /> : <span className="creator-profile-avatar"><Users size={20} /></span>}
      <span><strong>{creator.fullName}</strong><span className="creator-profile-tier">{tier ? `Hạng ${tierLabel}` : tierLabel}</span></span>
    </span>}
    footer={<button type="button" className="creator-profile-back" onClick={onClose}>Quay lại danh sách</button>}>
    <div className="creator-profile-meta">
      <span>{profile?.kycStatus === 'VERIFIED' ? <><CheckCircle2 size={14} className="text-[#059669]" /> Đã xác minh danh tính</> : 'Chưa xác minh danh tính'}</span>
      {creator.collaboratorJoinedAt && <span>Tham gia {new Date(creator.collaboratorJoinedAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>}
    </div>
    <dl className="creator-profile-contact">
      <div><dt><Mail size={14} /> Email</dt><dd>{creator.email || 'Chưa cập nhật'}</dd></div>
      <div><dt><Phone size={14} /> Điện thoại</dt><dd>{creator.phoneNumber || 'Chưa cập nhật'}</dd></div>
    </dl>
    <dl className="creator-profile-metrics">
      <div><dt>Người theo dõi</dt><dd>{Number(profile?.totalFollowers || 0).toLocaleString('vi-VN')}</dd></div>
      <div><dt>Đơn giới thiệu</dt><dd>{Number(profile?.totalOrdersReferred ?? profile?.totalOrders ?? 0).toLocaleString('vi-VN')} <small>đơn</small></dd></div>
    </dl>
    <section className="creator-profile-channels" aria-label="Kênh mạng xã hội">
      <h4>Kênh liên kết <span>{channels.length}</span></h4>
      <div className="creator-profile-channel-list">
        {channels.map((channel, index) => {
          const content = <><span><small>{channel.platformName || 'Kênh khác'}</small><strong>{channel.channelName || 'Chưa cập nhật tên kênh'}</strong></span><span className="creator-profile-channel-followers">{Number(channel.followerCount || 0).toLocaleString('vi-VN')} <small>theo dõi</small></span></>;
          return channel.channelUrl && /^https?:\/\//i.test(channel.channelUrl) ? <a key={channel.id || index} href={channel.channelUrl} target="_blank" rel="noopener noreferrer" aria-label={`Xem kênh ${channel.platformName} của ${creator.fullName}`}>{content}<ExternalLink size={14} /></a> : <div key={channel.id || index}>{content}</div>;
        })}
        {!channels.length && <p>Chưa liên kết kênh mạng xã hội.</p>}
      </div>
    </section>
  </Modal>;
}
