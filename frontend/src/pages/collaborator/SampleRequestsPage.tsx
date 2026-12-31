import { ToolkitMenu } from './ToolkitMenu';
import { ToolkitMetrics } from './ToolkitLayout';
import { Calendar, Layers, CirclePlay, Boxes, AlarmClock, BadgeCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CircleX,
  Copy,
  ExternalLink,
  Search,
  Truck,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '@/services/api';
import { useWorkspaceResource } from '@/hooks/useWorkspaceResource';
import {
  WorkspaceState,
  workspaceButton,
  workspaceInput,
} from '@/components/ui/FeatureWorkspace';
import { useSandboxSampleState, type SandboxSampleState } from '@/components/shipping/useSandboxSampleState';
import { SandboxSampleReceipt } from '@/components/shipping/SandboxSampleReceipt';
import type { SampleRequest } from '@/types/samples.types';
import './toolkit-tables.css';
import {
  canSubmitSampleVideo,
  SAMPLE_STATUS_LABELS,
  sampleDeadline,
  sampleNeedsAttention,
  sampleSandboxCode,
  withSampleSandboxState,
  sampleShopLink,
} from '@/utils/sample-workspace';

function SandboxStateBridge({ code, onState }: { code: string; onState: (code: string, state: SandboxSampleState | null) => void }) {
  const { state } = useSandboxSampleState(code);
  useEffect(() => onState(code, state), [code, state, onState]);
  return null;
}

const date = (value?: string | number | null, showTime = true) =>
    value == null || !Number.isFinite(new Date(value).getTime())
    ? 'Chưa cập nhật'
    : <><strong>{new Date(value).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'})}</strong>
      {showTime && <small>{new Date(value).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})}</small>}</>;
type Action = 'video' | 'issue' | 'cancel';
const PAGE_SIZE = 10;

export default function SampleRequestsPage({ embedded = false, onSubmitVideo }: { embedded?: boolean; onSubmitVideo?: () => void } = {}) {
  const [params] = useSearchParams();
  const storeId = params.get("storeId");
  const { data, loading, error, refresh } = useWorkspaceResource<
    SampleRequest[]
  > (storeId ? `/sample-requests/my?storeId=${encodeURIComponent(storeId)}` : "/sample-requests/my");
  const [sandboxStates, setSandboxStates] = useState<Record<string, SandboxSampleState | null>>({});
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const onSandboxState = useCallback((code: string, state: SandboxSampleState | null) => {
    setSandboxStates(previous => previous[code] === state ? previous : { ...previous, [code]: state });
  }, []);
  const requests = useMemo(() => (data || []).map(item => withSampleSandboxState(item, sandboxStates[sampleSandboxCode(item) || ''])), [data, sandboxStates]);
  const [search, setSearch] = useState('');
  const [deadlineFilter, setDeadlineFilter] = useState('all');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [action, setAction] = useState<Action>('video');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const lock = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = requests.find((item) => item.id === selectedId);
  const freeVideoAction = onSubmitVideo && (
    <button type="button" onClick={onSubmitVideo}><Video/>Nộp video tự do</button>
  );
  const visible = useMemo(
    () =>
      requests
        .filter(
          (item) =>
            (status === 'ALL' || item.status === status) &&
            `${item.product.title} ${item.product.store.name} ${item.trackingNumber || ''} ${item.shippingCharges?.filter(charge => charge.environment === 'TEST').map(charge => charge.trackingNumber).join(' ') || ''}`
              .toLocaleLowerCase('vi-VN')
              .includes(search.trim().toLocaleLowerCase('vi-VN')),
        )
        .filter(item => {
          if (deadlineFilter === 'all') return true;
          const due = sampleDeadline(item);
          if (due == null || item.status === 'COMPLETED') return false;
          return deadlineFilter === 'late' ? due < now : due >= now && due <= now + 3 * 86400000;
        })
        .sort(
          (a, b) =>
            Number(sampleNeedsAttention(b, now)) - Number(sampleNeedsAttention(a, now)) ||
            (sampleDeadline(a) ?? Infinity) - (sampleDeadline(b) ?? Infinity),
        ),
    [requests, status, search, now, deadlineFilter],
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;

  function open(item: SampleRequest, next: Action) {
    setSelectedId(item.id);
    setAction(next);
    setTitle(item.videoTitle || `Review ${item.product.title}`);
    setUrl(item.videoUrl || '');
    setReason('');
    setActionError('');
    dialog.current?.showModal();
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || lock.current) return;
    lock.current = true;
    setBusy(true);
    setActionError('');
    try {
      if (action === 'video')
        await api.post(`/sample-requests/${selected.id}/video`, {
          title: title.trim(),
          videoUrl: url.trim(),
        });
      if (action === 'issue')
        await api.patch(`/sample-requests/${selected.id}/delivery-issue`, {
          reason: reason.trim(),
        });
      if (action === 'cancel')
        await api.patch(`/sample-requests/${selected.id}/cancel`, {});
      dialog.current?.close();
      toast.success('Đã cập nhật yêu cầu mẫu.');
      refresh();
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : 'Không thể cập nhật. Vui lòng thử lại.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <main className={`samples-page kol-samples-workspace ${embedded ? 'is-embedded' : ''}`}>
      {(data || []).map(item => {
        const code = sampleSandboxCode(item);
        return code ? <SandboxStateBridge key={code} code={code} onState={onSandboxState} /> : null;
      })}
      <ToolkitMetrics label="Thống kê hàng mẫu" items={[
        ['Tổng yêu cầu', data ? requests.length : '—', Boxes, 'Tất cả hàng mẫu'],
        ['Đang giao', data ? requests.filter(item => item.status === 'SHIPPED').length : '—', Truck, 'Đang vận chuyển'],
        ['Cần chú ý', data ? requests.filter(item => sampleNeedsAttention(item, now)).length : '—', AlarmClock, 'Cần bạn xử lý'],
        ['Hoàn thành', data ? requests.filter(item => item.status === 'COMPLETED').length : '—', BadgeCheck, 'Đã hoàn tất yêu cầu'],
      ]}/>
      <div className="tm-panel">
        <section className="tm-tools tm-sample-tools" aria-label="Bộ lọc yêu cầu">
          <label><Search/><input aria-label="Tìm sản phẩm, cửa hàng, mã vận đơn" placeholder="Tìm sản phẩm, cửa hàng, mã vận đơn..." value={search} onChange={event=>{setSearch(event.target.value);setPage(1)}}/></label>
          <label><Layers/><select aria-label="Trạng thái yêu cầu"
          value={status}
          onChange={(event) => { setStatus(event.target.value); setPage(1); }}
        >
          <option value="ALL">Tất cả trạng thái</option>
          {Object.entries(SAMPLE_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select></label>
        <label><Calendar/><select aria-label="Hạn nộp video" value={deadlineFilter} onChange={e=>{setDeadlineFilter(e.target.value); setPage(1)}}>
          <option value="all">Tất cả hạn nộp</option>
          <option value="soon">Còn tối đa 3 ngày</option>
          <option value="late">Đã quá hạn</option>
        </select></label>
        {!visible.length && onSubmitVideo && (
          <div className="tm-samples"><div className="tm-actions">
            <ToolkitMenu label="Thao tác video">{freeVideoAction}</ToolkitMenu>
          </div></div>
        )}
      </section>
      {error && (
        <WorkspaceState
          error
          title="Không tải được yêu cầu"
          description={error}
          action="Thử lại"
          onAction={refresh}
        />
      )}
      {loading && !data ? (
        <WorkspaceState
          title="Đang tải yêu cầu…"
          description="Đang đồng bộ trạng thái từ các gian hàng."
        />
      ) : !error && visible.length === 0 ? (
        <WorkspaceState
          title="Không có yêu cầu phù hợp"
          description="Bỏ bộ lọc hoặc mở Hợp tác & Nhận mẫu Shop để gửi yêu cầu đầu tiên."
          action="Xóa bộ lọc"
          onAction={() => {
            setSearch('');
            setDeadlineFilter('all');
            setStatus('ALL');
            setPage(1);
          }}
        />
      ) : (
        <div className="tm-samples">
          <div className="tm-row tm-head" aria-hidden="true"><span>Sản phẩm</span><span>Ngày yêu cầu</span><span>Hạn nộp video</span><span>Trạng thái</span><span>Thao tác</span></div>
          {visible.slice(start, start + PAGE_SIZE).map((item) => {
            const deadline = sampleDeadline(item);
            const needsAttention = sampleNeedsAttention(item, now);
            const notice = !canSubmitSampleVideo(item.status) ? '' :
              item.status === 'OVERDUE' || (deadline !== null && deadline < now) ? 'Quá hạn nộp video' :
              deadline !== null && deadline <= now + 3 * 86400000 ? 'Còn tối đa 3 ngày để nộp video' : '';
            const original = data?.find(request => request.id === item.id);
            const sandboxCode = original ? sampleSandboxCode(original) : null;
            return (
              <article
                key={item.id}
                className="tm-row">
                <div className="tm-product"><img src={getSafeProductImageUrl(item.product.imageUrl)} alt="" onError={handleProductImageError}/>
                  <div><strong title={item.product.title}>{item.product.title}</strong><small>{item.product.store.name}</small>
                    {sandboxCode && <small>Sandbox</small>}</div>
                </div>
                <div data-label="Ngày yêu cầu">{date(item.createdAt, false)}</div>
                <div data-label="Hạn nộp video" className={needsAttention?'text-red-600':''}>
                  {item.revisionDeadlineAt && <small>Hạn sửa video</small>}
                  {['CANCELLED', 'REJECTED'].includes(item.status) ? 'Không áp dụng'
                        : deadline === null && ['PENDING', 'APPROVED', 'SHIPPED', 'DELIVERY_ISSUE'].includes(item.status)
                        ? 'Tính sau khi giao thành công' : date(deadline)}

                  </div>

                <div className="tm-shipping">
                  <span data-state={item.status} className="tm-status">{SAMPLE_STATUS_LABELS[item.status]}</span>
                {item.status !== 'COMPLETED' && (item.trackingNumber ? (
                  <div title={item.carrier || undefined} className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#7D715E]">
                    <Truck size={15} />
                    <span>

                      <strong className="text-[#1A1612]">
                        {item.trackingNumber}
                      </strong>
                    </span>
                    <button
                      className="rounded-lg p-2 hover:bg-[#F3EFE6]"
                      aria-label="Sao chép mã vận đơn"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(item.trackingNumber!)
                          .then(() => toast.success('Đã sao chép mã vận đơn.'))
                          .catch(() =>
                            toast.error(
                              'Không sao chép được. Hãy chọn mã để sao chép thủ công.',
                            ),
                          )
                      }
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                ) : <span className="kol-samples-no-tracking">Chưa có vận đơn</span>)}
                {(item.videoRejectionReason || item.rejectedReason) && (
                  <p className="mt-3 rounded-xl border border-[#EEDFC6] p-3 text-xs leading-5 text-[#7D715E]">
                    Phản hồi: {item.videoRejectionReason || item.rejectedReason}
                  </p>
                )}
                </div>
                <div className="tm-actions" data-attention={Boolean(notice)} title={notice || undefined}>
                  <ToolkitMenu label={`Thao tác · ${item.product.title}${notice ? ' · ' + notice : ''}`}>
                  <Link to={sampleShopLink(item)}><ExternalLink size={14} />Xem chi tiết</Link>
                  {!sandboxCode && canSubmitSampleVideo(item.status) && (
                    <button
                      type="button"
                      onClick={() => open(item, 'video')}
                    >
                      <Video/> {item.status === 'REVISION_REQUIRED'
                        ? 'Nộp video chỉnh sửa'
                        : 'Nộp video hàng mẫu'}
                    </button>
                  )}
                  {!sandboxCode && item.status === 'SHIPPED' && (
                    <button
                      type="button"
                      onClick={() => open(item, 'issue')}
                    >
                      <Truck/>Báo sự cố giao hàng
                    </button>
                  )}
                  {item.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => open(item, 'cancel')}
                    >
                      <CircleX/>Hủy yêu cầu
                    </button>
                  )}
                  {!sandboxCode && item.videoUrl && /^https:\/\//i.test(item.videoUrl) && (
                    <a
                      href={item.videoUrl}
                      title="Xem video"
                      aria-label={`Xem video của ${item.product.title}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <CirclePlay/>Xem video
                    </a>
                  )}
                  {freeVideoAction}
                  </ToolkitMenu>
                </div>
                {sandboxCode && <div className="samples-sandbox-receipt"><SandboxSampleReceipt code={sandboxCode} role="kol" productId={item.productId} productTitle={item.product.title} sampleRequestId={item.id} expanded hideStatusSummary /></div>}
              </article>
            );
          })}
          {pageCount > 1 && (
            <nav aria-label="Phân trang yêu cầu hàng mẫu" className="flex items-center justify-end gap-3 border-t border-[#EAE4D7] bg-[#FAF8F5] px-4 py-3 text-xs text-[#7D715E]">
              <button type="button" className={workspaceButton} disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trước</button>
              <span aria-current="page" aria-live="polite" className="tabular-nums">Trang {currentPage} / {pageCount}</span>
              <button type="button" className={workspaceButton} disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Sau</button>
            </nav>
          )}
        </div>
      )}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="sample-action-title"
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[#EAE4D7] bg-white p-6 text-[#1A1612] shadow-xl backdrop:bg-black/40"
      >
        <form onSubmit={submit} className="space-y-4">
          <h2 id="sample-action-title" className="m-0 text-lg font-bold">
            {action === 'video'
              ? 'Nộp video review'
              : action === 'issue'
                ? 'Báo sự cố giao hàng'
                : 'Hủy yêu cầu mẫu?'}
          </h2>
          <p className="text-xs leading-5 text-[#7D715E]">
            {selected?.product.title} · {selected?.product.store.name}
          </p>
          {action === 'video' && (
            <>
              <label className="block text-xs">
                Tiêu đề video
                <input
                  autoFocus
                  required
                  maxLength={255}
                  className={`${workspaceInput} mt-2`}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>
              <label className="block text-xs">
                Liên kết video công khai
                <input
                  required
                  type="url"
                  pattern="https://.*"
                  maxLength={2000}
                  placeholder="https://…"
                  className={`${workspaceInput} mt-2`}
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </label>
              <p className="text-xs text-[#7D715E]">
                Dùng HTTPS trên nền tảng đã cam kết. Shop kiểm duyệt trước khi
                nghiệm thu.
              </p>
            </>
          )}
          {action === 'issue' && (
            <label className="block text-xs">
              Mô tả sự cố
              <textarea
                autoFocus
                required
                minLength={3}
                maxLength={500}
                rows={4}
                className={`${workspaceInput} mt-2 py-3`}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          )}
          {action === 'cancel' && (
            <p className="text-xs text-[#7D715E]">
              Chỉ yêu cầu đang chờ duyệt mới có thể hủy. Bạn có thể xin mẫu lại
              khi đủ điều kiện.
            </p>
          )}
          {actionError && (
            <p role="alert" className="text-xs text-[#DC2626]">
              {actionError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              className={workspaceButton}
              onClick={() => dialog.current?.close()}
            >
              Đóng
            </button>
            <button
              disabled={
                busy ||
                (action === 'issue' && !reason.trim()) ||
                (action === 'video' && !title.trim())
              }
              className={`${workspaceButton} !bg-[#C59B58]`}
            >
              {busy ? 'Đang gửi…' : 'Xác nhận'}
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
