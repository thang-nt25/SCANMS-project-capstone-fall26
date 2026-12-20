import './partner-dossier.css';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, ExternalLink, FileImage, Contact, Share2 } from 'lucide-react';
import { kycService, type KycReviewEvent } from '../../services/kyc.service';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { handleAvatarImageError } from '../../utils/image-fallback.utils';

const labels = { VERIFIED: 'Đã xác minh', NEEDS_INFO: 'Yêu cầu bổ sung', REJECTED: 'Đã từ chối' };
const dateLabel = (value?: string) =>
  value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa ghi nhận';
const safeUrl = (value: unknown): string | undefined =>
  typeof value === 'string' && /^(https?:\/\/|\/(?!\/))/.test(value) ? value : undefined;
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : 'Chưa cung cấp');

export function KycReviewHistoryDetail({ event, onClose }: { event: KycReviewEvent; onClose: () => void }) {
  const [tab, setTab] = useState(0);
  const [preview, setPreview] = useState<{ label: string; url: string } | null>(null);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['kyc-review-detail', event.id],
    queryFn: () => kycService.getKolReviewDetail(event.id),
  });
  const profile = data?.profile;
  const avatarUrl = safeUrl(profile?.user?.avatarUrl) || safeUrl(profile?.avatarUrl);
  const metadata = profile?.socialLinksJson ?? {};
  const channels =
    Array.isArray(metadata.channels) && metadata.channels.length
      ? metadata.channels
      : profile?.user?.socialChannels?.length
        ? profile.user.socialChannels.map((channel) => ({
            platform: channel.platformName,
            channelName: channel.channelName,
            channelUrl: channel.channelUrl,
            followerCount: channel.followerCount,
          }))
        : metadata.channelName || metadata.channelUrl
          ? [
              {
                platform: metadata.platform,
                channelName: metadata.channelName,
                channelUrl: metadata.channelUrl,
                followerCount: metadata.followerCount,
              },
            ]
          : [];
  const images = [
    { label: 'CCCD · Mặt trước', url: safeUrl(metadata.frontCardUrl) },
    { label: 'CCCD · Mặt sau', url: safeUrl(metadata.backCardUrl) },
    { label: 'Ảnh quản trị kênh', url: safeUrl(metadata.channelProofUrl) },
  ];
  const fields = (items: [string, unknown][]) => (
    <dl className="kyc-review-facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{text(value)}</dd>
        </div>
      ))}
    </dl>
  );

  return createPortal(
    <>
      <Modal
        isOpen
        onClose={onClose}
        title="Chi tiết lượt thẩm định"
        icon={<ClipboardCheck size={21} />}
        maxWidth="4xl"
        bodyClassName="review-body"
        stickyHeader
        className="kyc-history-detail pd-dialog"
        footer={
          <div className="kyc-review-footer">
            <span>Thời gian theo giờ Việt Nam</span>
            <Button variant="outline" onClick={onClose}>
              Đóng
            </Button>
          </div>
        }
      >
        <div className="kyc-review-identity">
          {avatarUrl ? (
            <img src={avatarUrl} alt="Ảnh đại diện đối tác" onError={handleAvatarImageError} />
          ) : (
            <span className="kyc-review-avatar">{event.applicantName.slice(0, 1).toUpperCase()}</span>
          )}
          <div>
            <strong>{profile?.user?.fullName || event.applicantName}</strong>
            <span>{profile?.user?.email || 'Hồ sơ đối tác'}</span>
          </div>
          <span className="kyc-history-result" data-result={event.status}>
            {labels[event.status]}
          </span>
        </div>

        <nav aria-label="Chi tiết thẩm định" className="review-nav">
          {(
            [
              ['Kết quả', ClipboardCheck],
              ['Hồ sơ hiện tại', Contact],
              ['Kênh nội dung', Share2],
              ['Minh chứng', FileImage],
            ] as const
          ).map(([name, Icon], i) => (
            <button type="button" key={name} aria-pressed={i === tab} onClick={() => setTab(i)}>
              <Icon size={16} />
              {name}
            </button>
          ))}
        </nav>
        <div key={tab} className="review-pane">
          {tab === 0 ? (
            <section className="kyc-review-section">
              {fields([
                ['Tên ghi nhận khi xét duyệt', event.applicantName],
                ['Người xử lý', event.reviewerName || 'Chưa ghi nhận'],
                ['Thời điểm xét duyệt', dateLabel(event.reviewedAt)],
                ['Mã lượt thẩm định', event.id],
              ])}
              <div className="kyc-review-decision-note">
                <span>Lý do / ghi chú</span>
                <p>{event.note?.trim() || 'Không có ghi chú trong lượt thẩm định này.'}</p>
              </div>
            </section>
          ) : (
            <>
              <div className="kyc-review-current-heading">
                <p className="kyc-review-source">
                  Dữ liệu hiện tại có thể khác lúc xét duyệt
                  {profile?.updatedAt ? ` · Cập nhật ${dateLabel(profile.updatedAt)}` : ''}
                </p>
              </div>
              {isPending ? (
                <div className="kyc-review-empty">Đang tải hồ sơ và minh chứng…</div>
              ) : isError ? (
                <div className="kyc-review-empty">
                  Không tải được hồ sơ.
                  <Button variant="outline" onClick={() => void refetch()}>
                    Thử lại
                  </Button>
                </div>
              ) : !profile ? (
                <div className="kyc-review-empty">
                  Không tìm thấy hồ sơ liên kết với lượt thẩm định này. Kết quả và ghi chú gốc vẫn có trong
                  mục Kết quả.
                </div>
              ) : tab === 1 ? (
                <div className="kyc-review-profile-grid">
                  <section className="kyc-review-section">
                    <h4>Liên hệ & định danh</h4>
                    {fields([
                      ['Họ và tên', profile.user?.fullName],
                      ['Điện thoại', profile.user?.phoneNumber],
                      ['Email', profile.user?.email],
                      ['Số CCCD / CMND', profile.idCardNumber],
                      ['Mã số thuế', profile.taxCode],
                      ['Hạng hiện tại', profile.tier?.name || 'Chưa phân hạng'],
                    ])}
                  </section>
                  <section className="kyc-review-section">
                    <h4>Tài khoản nhận tiền</h4>
                    {fields([
                      ['Ngân hàng', profile.bankName],
                      ['Số tài khoản', profile.bankAccountNumber],
                      ['Chủ tài khoản', profile.bankAccountName],
                    ])}
                  </section>
                </div>
              ) : tab === 2 ? (
                <>
                  <section className="kyc-review-section">
                    <h4>Kênh nội dung</h4>
                    {channels.length ? (
                      channels.map((channel: any, index: number) => (
                        <div className="kyc-review-channel" key={index}>
                          <div>
                            <span>{text(channel.platform || channel.platformName)}</span>
                            <strong>{text(channel.channelName)}</strong>
                          </div>
                          <span>
                            {channel.followerCount != null && Number.isFinite(Number(channel.followerCount))
                              ? `${Number(channel.followerCount).toLocaleString('vi-VN')} người theo dõi`
                              : 'Chưa có số người theo dõi'}
                          </span>
                          {safeUrl(channel.channelUrl) && (
                            <a href={safeUrl(channel.channelUrl)} target="_blank" rel="noopener noreferrer">
                              Mở kênh <ExternalLink size={14} />
                            </a>
                          )}
                        </div>
                      ))
                    ) : (
                      <p>Chưa cung cấp kênh nội dung.</p>
                    )}
                  </section>
                  <section className="kyc-review-section">
                    <h4>Lĩnh vực & giới thiệu</h4>
                    {fields([
                      [
                        'Lĩnh vực hợp tác',
                        Array.isArray(metadata.specialtyCategories)
                          ? metadata.specialtyCategories.join(' · ')
                          : metadata.specialtyCategories,
                      ],
                      ['Giới thiệu', profile.bio],
                    ])}
                  </section>
                </>
              ) : (
                <div className="kyc-review-images">
                  {images.map((item) => (
                    <section key={item.label}>
                      <h4>{item.label}</h4>
                      {item.url ? (
                        <button
                          type="button"
                          onClick={() => setPreview({ label: item.label, url: item.url! })}
                          aria-label={`Xem ${item.label}`}
                        >
                          <img src={item.url} alt={item.label} />
                          <span>
                            <ExternalLink size={14} /> Xem ảnh đầy đủ
                          </span>
                        </button>
                      ) : (
                        <div className="kyc-review-image-missing">
                          <FileImage size={28} />
                          <span>Chưa có ảnh</span>
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
      {preview && (
        <Modal
          isOpen
          onClose={() => setPreview(null)}
          title={preview.label}
          subtitle="Minh chứng trong hồ sơ hiện tại"
          maxWidth="6xl"
          stickyHeader
          className="kyc-review-image-preview"
        >
          <img src={preview.url} alt={preview.label} />
        </Modal>
      )}
    </>,
    document.body,
  );
}
