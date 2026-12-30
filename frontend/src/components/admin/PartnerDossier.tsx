import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Info,
  UserRoundCheck,
  Eye,
  EyeOff,
  ShieldCheck,
  History,
  Clock,
  Copy,
  Check,
  FileText,
  Share2,
  Landmark,
  ClipboardCheck,
  Maximize2,
  ExternalLink,
  CircleX,
  CircleCheck,
  FilePlus2,
  ArrowLeft,
  Globe,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { PLATFORM_CONFIG } from '../common/channel-platforms';
import { DirectoryAvatar } from './DirectoryControls';
import { BankLogo } from '../wallet/PayoutStatement';
import { findBankByQuery } from '../../config/banks.config';
import { kycService, type ReviewRules, type KycReviewEvent } from '../../services/kyc.service';
import { kycReviewItems } from '../../utils/kyc-review-items';
import './partner-dossier.css';

type Decision = KycReviewEvent['status'];
type Channel = {
  platform: string;
  channelName: string;
  channelUrl: string;
  followerCount?: number;
  channelProofUrl?: string;
  isPrimary?: boolean;
};
type Dossier = {
  id: string;
  fullName: string;
  avatarUrl?: string;
  email: string;
  phone: string;
  submitted?: string;
  createdAt: string;
  reviewStatus: Decision | 'PENDING_APPROVAL';
  kycLabel: string;
  reviewedAt?: string;
  rejectionReason?: string;
  birthDate?: string;
  idCardNumber: string;
  idCardCheck: string;
  taxCode: string;
  frontCardUrl?: string;
  backCardUrl?: string;
  channelsList: Channel[];
  bio?: string;
  specialtyCategories: string[];
  contentStyles: string[];
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  bankCheck: string;
  bankCheckLabel: string;
  tierName: string;
  tierBonus?: number;
  rules?: ReviewRules;
  deadline?: number;
  suggestedReviewItems: string[];
};
const tabs = [
  ['Thông tin định danh', FileText],
  ['Kênh truyền thông', Share2],
  ['Ngân hàng', Landmark],
  ['Kiểm tra hồ sơ', ClipboardCheck],
] as const;
const results = { VERIFIED: 'Đã phê duyệt', REJECTED: 'Đã từ chối', NEEDS_INFO: 'Yêu cầu bổ sung' };
const stamp = (v?: string | number) =>
  v
    ? new Date(v).toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : 'Chưa ghi nhận';

function Checks({ p }: { p: Dossier }) {
  const r = p.rules;
  const channels = p.channelsList;
  const primary = channels.find((c) => c.isPrimary) || channels[0];
  const submitted = p.submitted
    ? new Date(p.submitted).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
    : '';
  const dob = p.birthDate;
  const age =
    dob && submitted
      ? Number(submitted.slice(0, 4)) - Number(dob.slice(0, 4)) - Number(submitted.slice(5) < dob.slice(5))
      : null;
  const total = channels.reduce((n, c) => n + Number(c.followerCount ?? 0), 0);
  const rows: [string, boolean | null][] = [
    ['Số CCCD hợp lệ và có ảnh hai mặt', p.idCardCheck === 'valid' && !!p.frontCardUrl && !!p.backCardUrl],
    ['Có liên kết kênh chính', !!primary?.channelUrl],
    [
      'Tên chủ tài khoản trùng khớp',
      p.bankCheck === 'matched' ? true : p.bankCheck === 'mismatch' || r?.bank ? false : null,
    ],
  ];
  if (r?.age) {
    rows.unshift(['Đủ ' + r.age + ' tuổi khi nộp', age === null ? null : age >= r.age]);
    rows.push(
      [
        'Tối thiểu ' + r.channels + ' kênh thuộc nền tảng cho phép',
        new Set(channels.map((c) => c.platform)).size >= r.channels &&
          channels.every((c) => r.platforms.includes(c.platform)),
      ],
      [
        'Tổng lượt theo dõi · ' + total.toLocaleString('vi-VN') + ' / ' + r.followers.toLocaleString('vi-VN'),
        channels.some((c) => c.followerCount == null) ? null : total >= r.followers,
      ],
    );
    if (r.bank) rows.push(['Đủ thông tin ngân hàng', p.bankCheck !== 'missing']);
  }
  if (r?.phone) rows.push(['Có số điện thoại liên hệ', !!p.phone?.trim()]);
  if (r?.proof || !r?.age)
    rows.push(['Có ảnh minh chứng kênh chính', primary?.channelProofUrl ? true : r?.proof ? false : null]);
  return (
    <>
      <p className="pd-guidance">
        <Info size={16} />
        <span>
          <strong>{r ? 'Theo tiêu chí lúc nộp' : 'Chưa có cấu hình riêng'}</strong>
          Kiểm tra thủ công ảnh và số liệu đã khai.
        </span>
      </p>
      {rows.map(([label, ok]) => (
        <div key={label} className="pd-check">
          {label}
          <b data-ok={String(ok)}>
            {ok === null ? (
              'Chưa đủ dữ liệu'
            ) : ok ? (
              <>
                <CircleCheck size={15} />
                Đạt
              </>
            ) : (
              <>
                <CircleX size={15} />
                Chưa đạt
              </>
            )}
          </b>
        </div>
      ))}
      {!!p.deadline && <p>Hạn xử lý · {stamp(p.deadline)}</p>}
    </>
  );
}

export function PartnerDossier({
  profile: p,
  initialSection,
  onReview,
  onClose,
  busy,
}: {
  profile: Dossier;
  initialSection: string | null;
  onReview: (
    status: Decision,
    reason?: string,
    items?: string[],
    channelRubric?: {
      ownerAndFollowerMatched: boolean;
      avgViews?: number;
      engagementTier: 'HIGH' | 'HEALTHY' | 'LOW' | 'UNKNOWN';
      growthClean: boolean;
    },
  ) => void;
  onClose: () => void;
  busy: boolean;
}) {
  const [tab, setTab] = useState(initialSection === 'bank' ? 2 : initialSection === 'channel' ? 1 : 0);
  const [history, setHistory] = useState(false);
  const [preview, setPreview] = useState('');
  const [previewRotation, setPreviewRotation] = useState(0);
  const [mode, setMode] = useState<Decision | null>(null);
  const [items, setItems] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [rubricOwner, setRubricOwner] = useState(true);
  const [rubricGrowth, setRubricGrowth] = useState(true);
  const [rubricTier, setRubricTier] = useState<'HIGH' | 'HEALTHY' | 'LOW' | 'UNKNOWN'>('HEALTHY');
  const [rubricAvgViews, setRubricAvgViews] = useState('');
  const [revealed, setRevealed] = useState('');
  const [copied, setCopied] = useState('');
  const pending = p.reviewStatus === 'PENDING_APPROVAL';
  const events = useQuery({
    queryKey: ['kyc-review-history'],
    queryFn: kycService.getKolReviewHistory,
    enabled: history || !pending,
  });
  const entries = events.data?.filter((e) => e.profileId === p.id) ?? [];
  const latest = entries[0]?.status === p.reviewStatus ? entries[0] : undefined;
  const code = p.id.slice(0, 8).toUpperCase();
  const start = (action: Decision) => {
    setNote('');
    setItems(action === 'NEEDS_INFO' ? p.suggestedReviewItems : []);
    setMode(action);
  };
  const close = () => {
    if (!busy) {
      if (preview) { setPreview(''); setPreviewRotation(0); }
      else if (mode) setMode(null);
      else onClose();
    }
  };
  function copy(value: string, label: string) {
    return (
      <button
        type="button"
        aria-label={'Sao chép ' + label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(label);
          } catch {
            setCopied('error');
          }
          setTimeout(() => setCopied(''), 1800);
        }}
      >
        {copied === label ? <Check size={15} /> : <Copy size={15} />}
      </button>
    );
  }
  function field(label: string, value?: string, mask = false) {
    const valid = value && !['Chưa cung cấp', 'Chưa khai báo'].includes(value);
    return (
      <div>
        <small>{label}</small>
        <b>
          {valid && mask && revealed !== label
            ? value.length > 7
              ? value.slice(0, 3) + '••••' + value.slice(-3)
              : '••••' + value.slice(-2)
            : value || 'Chưa cung cấp'}
          {valid && mask && (
            <>
              <button
                aria-label={(revealed === label ? 'Ẩn ' : 'Hiện ') + label}
                onClick={() => setRevealed(revealed === label ? '' : label)}
              >
                {revealed === label ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
              {copy(value, label)}
            </>
          )}
        </b>
      </div>
    );
  }
  function picture(label: string, url?: string) {
    return (
      <div>
        <small>{label}</small>
        {url ? (
          <button className="pd-photo" aria-label={'Phóng to ' + label} onClick={() => setPreview(url)}>
            <img src={url} alt={label} />
            <Maximize2 size={16} />
          </button>
        ) : (
          <div className="pd-photo">Chưa có ảnh</div>
        )}
      </div>
    );
  }
  const status = pending ? (
    <Clock size={16} />
  ) : p.reviewStatus === 'VERIFIED' ? (
    <CircleCheck size={16} />
  ) : p.reviewStatus === 'REJECTED' ? (
    <CircleX size={16} />
  ) : (
    <FilePlus2 size={16} />
  );
  const footer = (
    <div className="pd-actions">
      {!pending && !history && (
        <div className="pd-review-meta">
          <UserRoundCheck size={17} />
          {events.isError ? (
            <button onClick={() => events.refetch()}>Tải lại lịch sử</button>
          ) : (
            <span>{events.isPending ? 'Đang tải…' : latest?.reviewerName ? 'Người xử lý · ' + latest.reviewerName : 'Chưa ghi nhận người xử lý'}</span>
          )}
          <time><Clock size={14} />{stamp(latest?.reviewedAt || p.reviewedAt)}</time>
        </div>
      )}
      {mode && <button className="pd-back" disabled={busy} onClick={close}>Quay lại</button>}
      {pending &&
        !history &&
        (mode ? (
          <button
            className={mode === 'REJECTED' ? 'pd-danger' : 'pd-primary'}
            disabled={busy || (mode !== 'VERIFIED' && note.trim().length < 10)}
            onClick={() =>
              onReview(
                mode,
                note.trim() || undefined,
                items,
                mode === 'VERIFIED'
                  ? {
                      ownerAndFollowerMatched: rubricOwner,
                      growthClean: rubricGrowth,
                      engagementTier: rubricTier,
                      ...(rubricAvgViews.trim() !== '' && Number.isFinite(Number(rubricAvgViews))
                        ? { avgViews: Math.max(0, Math.round(Number(rubricAvgViews))) }
                        : {}),
                    }
                  : undefined,
              )
            }
          >
            {busy
              ? 'Đang xử lý…'
              : mode === 'NEEDS_INFO'
                ? 'Gửi yêu cầu'
                : mode === 'REJECTED'
                  ? 'Xác nhận từ chối'
                  : 'Xác nhận phê duyệt'}
          </button>
        ) : (
          <>
            <button className="pd-danger" onClick={() => start('REJECTED')}>
              <CircleX size={16} />
              Từ chối
            </button>
            {p.rules?.supplement !== false && (
              <button className="pd-soft" onClick={() => start('NEEDS_INFO')}>
                <FilePlus2 size={16} />
                Yêu cầu bổ sung
              </button>
            )}
            <button className="pd-primary" onClick={() => start('VERIFIED')}>
              <CircleCheck size={16} />
              Phê duyệt
            </button>
          </>
        ))}
    </div>
  );
  return (
    <Modal
      isOpen
      stickyHeader
      onClose={close}
      maxWidth="4xl"
      className="pd-dialog"
      bodyClassName="pd-body"
      icon={<ShieldCheck size={20} />}
      title={pending ? 'Thẩm định hồ sơ đối tác' : 'Chi tiết hồ sơ đối tác'}
      footer={!history && footer}
      belowHeader={
        <>
          {!mode && (
            <button
              className="pd-history"
              aria-label={history ? 'Quay lại hồ sơ' : 'Lịch sử xét duyệt'}
              onClick={() => setHistory(!history)}
            >
              {history ? (
                <>
                  <ArrowLeft size={16} />
                  Quay lại hồ sơ
                </>
              ) : (
                <>
                  <History size={16} />
                  Lịch sử xét duyệt
                </>
              )}
            </button>
          )}
          <div className="pd-person">
            <DirectoryAvatar name={p.fullName} url={p.avatarUrl} />
            <div>
              <strong>{p.fullName}</strong>
              <small>
                {p.email} · {p.phone || 'Chưa có số điện thoại'}
              </small>
            </div>
            <div>
              <b>
                HS-{code}
                {copy(p.id, 'mã hồ sơ')}
              </b>
              <small>Nộp {p.createdAt}</small>
            </div>
            <b data-status={p.reviewStatus}>
              {status}
              {p.kycLabel}
            </b>
          </div>
          {!history && !mode && (
            <div role="tablist" aria-label="Thông tin hồ sơ" className="pd-tabs">
              {tabs.map(([title, Icon], i) => (
                <button
                  key={title}
                  role="tab"
                  aria-selected={i === tab}
                  onClick={() => {
                    setTab(i);
                    setRevealed('');
                  }}
                >
                  <Icon size={16} />
                  {title}
                </button>
              ))}
            </div>
          )}
          {copied === 'error' && (
            <span role="alert">Không thể sao chép. Kiểm tra quyền truy cập bộ nhớ tạm.</span>
          )}
        </>
      }
    >
      <div key={mode || String(history) + tab} className="pd-content">
        {history ? (
          <>
            <div className="pd-log-heading">
              <h4>Lịch sử xét duyệt</h4>
              {!!entries.length && <small>{entries.length} lần xử lý · Giờ Việt Nam</small>}
            </div>
            {events.isPending ? (
              'Đang tải…'
            ) : events.isError ? (
              <button onClick={() => events.refetch()}>Tải lại lịch sử</button>
            ) : entries.length === 0 ? (
              'Chưa có lịch sử cho hồ sơ này.'
            ) : (
              <ol className="pd-timeline">
                {entries.map((e) => {
                  const Icon = e.status === 'VERIFIED' ? CircleCheck : e.status === 'REJECTED' ? CircleX : FilePlus2;
                  return (
                    <li key={e.id} data-result={e.status}>
                      <Icon size={21} aria-hidden />
                      <div className="pd-log-heading">
                        <strong>{results[e.status]}</strong>
                        <time dateTime={e.reviewedAt}>
                          <Clock size={14} />
                          {new Date(e.reviewedAt).toLocaleString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'short',
                          })}
                        </time>
                      </div>
                      <div className="pd-reviewer">
                        <UserRoundCheck size={15} />
                        {e.reviewerName || 'Chưa ghi nhận người xử lý'}
                      </div>
                      {e.note?.trim() && (
                        <p>
                          <strong>{e.status === 'REJECTED' ? 'Lý do từ chối' : e.status === 'NEEDS_INFO' ? 'Nội dung cần bổ sung' : 'Ghi chú'}</strong>
                          {e.note}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        ) : mode ? (
          <>
            <h4>
              {mode === 'VERIFIED'
                ? 'Xác nhận phê duyệt hồ sơ của ' + p.fullName + '?'
                : mode === 'NEEDS_INFO'
                  ? 'Chọn thông tin cần bổ sung'
                  : 'Từ chối hồ sơ'}
            </h4>
            {mode === 'VERIFIED' ? (
              <>
                <Checks p={p} />
                <section className="mt-3 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB]/70 p-3 space-y-2 text-xs">
                  <strong className="block text-[#1A1612]">
                    Rubric thẩm định kênh MXH (4 tiêu chí — mô phỏng AQS thủ công)
                  </strong>
                  <label className="flex items-center gap-2 text-[#1A1612]">
                    <input
                      type="checkbox"
                      checked={rubricOwner}
                      onChange={(e) => setRubricOwner(e.target.checked)}
                    />
                    1. Chính chủ &amp; số người theo dõi khớp ảnh Studio
                  </label>
                  <label className="flex items-center gap-2 text-[#1A1612]">
                    <input
                      type="checkbox"
                      checked={rubricGrowth}
                      onChange={(e) => setRubricGrowth(e.target.checked)}
                    />
                    2. Tăng trưởng tự nhiên, không nghi ngờ chỉnh sửa ảnh
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <label className="flex flex-col gap-1 text-[#7D715E]">
                      <span>3. Mức tương tác (ER ước lượng)</span>
                      <select
                        value={rubricTier}
                        onChange={(e) => setRubricTier(e.target.value as 'HIGH' | 'HEALTHY' | 'LOW' | 'UNKNOWN')}
                        className="rounded border border-[#EAE4D7] bg-white px-2 py-1 text-xs text-[#1A1612]"
                      >
                        <option value="HIGH">Cao — Rất tốt (+5 tin cậy)</option>
                        <option value="HEALTHY">Ổn định — Lành mạnh (+2 tin cậy)</option>
                        <option value="LOW">Thấp (-5 tin cậy)</option>
                        <option value="UNKNOWN">Chưa rõ — Chưa đủ ảnh (0)</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-[#7D715E]">
                      <span>4. Lượt xem TB 10 bài (tùy chọn)</span>
                      <input
                        type="number"
                        min={0}
                        placeholder="VD: 12000"
                        value={rubricAvgViews}
                        onChange={(e) => setRubricAvgViews(e.target.value)}
                        className="rounded border border-[#EAE4D7] bg-white px-2 py-1 text-xs text-[#1A1612] tabular-nums"
                      />
                    </label>
                  </div>
                </section>
              </>
            ) : (
              <>
                <div className="pd-options">
                  {kycReviewItems.map(({ label }) => (
                    <label key={label}>
                      <input
                        type="checkbox"
                        checked={items.includes(label)}
                        onChange={(e) =>
                          setItems(e.target.checked ? [...items, label] : items.filter((x) => x !== label))
                        }
                      />{' '}
                      {label}
                    </label>
                  ))}
                </div>
                <label>
                  {mode === 'REJECTED' ? 'Lý do từ chối' : 'Ghi chú cho đối tác'} · Tối thiểu 10 ký tự
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
                </label>
              </>
            )}
          </>
        ) : (
          <>
            {!pending && (latest?.note || p.rejectionReason) && (
              <details className="pd-note pd-reason" open={p.reviewStatus !== 'VERIFIED'}>
                <summary>{p.reviewStatus === 'VERIFIED' ? 'Ghi chú xét duyệt' : 'Lý do xử lý'}</summary>
                {latest?.note || p.rejectionReason}
              </details>
            )}
            {tab === 0 && (
              <>
                <div className="pd-fields">
                  {field('Họ và tên', p.fullName)}
                  {field('Ngày sinh', p.birthDate?.split('-').reverse().join('/'))}
                  {field('Số CCCD', p.idCardNumber, true)}
                  {field('Mã số thuế', p.taxCode, true)}
                </div>
                <div className="pd-images">
                  {picture('CCCD mặt trước', p.frontCardUrl)}
                  {picture('CCCD mặt sau', p.backCardUrl)}
                </div>
              </>
            )}
            {tab === 1 && (
              <>
                {!p.channelsList.length && <p>Chưa có kênh truyền thông.</p>}
                {p.channelsList.map((c, i) => {
                  const platform = PLATFORM_CONFIG[c.platform];
                  const Icon = platform?.icon || Globe;
                  return (
                    <article className="pd-channel" key={i}>
                      <div>
                        <b>
                          <Icon className="size-5" />
                          {platform?.label || c.platform} {c.isPrimary ? '· Kênh chính' : ''}
                        </b>
                        {field('Tên kênh', c.channelName)}
                        {field(
                          'Người theo dõi',
                          c.followerCount == null
                            ? undefined
                            : Number(c.followerCount).toLocaleString('vi-VN'),
                        )}
                        {/^https?:\/\//i.test(c.channelUrl) && (
                          <a href={c.channelUrl} target="_blank" rel="noopener noreferrer">
                            Truy cập kênh <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                      {picture('Minh chứng sở hữu kênh', c.channelProofUrl)}
                    </article>
                  );
                })}
                {field('Giới thiệu', p.bio)}
                <div className="pd-fields">
                  {field('Lĩnh vực hoạt động', p.specialtyCategories.join(' · '))}
                  {field('Phong cách nội dung', p.contentStyles.join(' · '))}
                </div>
              </>
            )}
            {tab === 2 && (
              <>
                <div className="pd-bank">
                  <BankLogo bank={findBankByQuery(p.bankName)} />
                  <strong>{p.bankName}</strong>
                </div>
                <div className="pd-fields">
                  {field('Số tài khoản', p.accountNumber, true)}
                  {field('Chủ tài khoản', p.accountHolder)}
                </div>
                <p className="pd-note">{p.bankCheckLabel}</p>
                <h4>Hạng và thù lao</h4>
                <div className="pd-fields">
                  {field(p.reviewStatus === 'VERIFIED' ? 'Hạng hiện tại' : 'Hạng khởi điểm', p.tierName)}
                  {field(
                    'Thù lao tiêu chuẩn',
                    'Theo ngành hàng và hạng đối tác' +
                      (p.tierBonus != null ? ' (+' + Number(p.tierBonus) + '%)' : ''),
                  )}
                </div>
              </>
            )}
            {tab === 3 && <Checks p={p} />}
          </>
        )}
      </div>
      {preview && (
        <div
          className="pd-preview fixed inset-0 z-[120] flex flex-col items-center justify-center gap-4 bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ảnh hồ sơ phóng to"
          onClick={(e) => { if (e.target === e.currentTarget) { setPreview(''); setPreviewRotation(0); } }}
        >
          <img
            src={preview}
            alt="Ảnh hồ sơ phóng to"
            style={{ transform: `rotate(${previewRotation}deg)` }}
            className="max-h-[78vh] max-w-[90vw] rounded-lg object-contain transition-transform"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewRotation((r) => (r + 90) % 360)}
              className="rounded-lg border border-white/30 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
            >
              Xoay 90°
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => { setPreview(''); setPreviewRotation(0); }}
              className="rounded-lg border border-white/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1612] hover:bg-[#FAF8F5] cursor-pointer"
            >
              Đóng ảnh ×
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
