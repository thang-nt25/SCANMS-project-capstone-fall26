import { FilterMenu as ProductFilter } from '../../components/common/FilterMenu';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, History } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { authService } from '../../services/auth.service';
import api from '../../services/api';
import { productReportReasons } from '../../services/product-reports.service';
import { toast } from '../../utils/toast';
import { monthOf } from './moderation-catalog';
import type { ModerationProduct } from './ProductModerationPage';

const actions = { CORRECT: 'Yêu cầu chỉnh sửa', HIDE: 'Tạm ngừng hiển thị', DONE: 'Xác nhận đã xử lý' };
export type AlertData = {
  alertVersion: string;
  alerts: string[];
  reports: { id: string; reason: keyof typeof productReportReasons }[];
  alertHistory: { action: keyof typeof actions; note: string; at: string; by: string | null }[];
};

export function AlertControls({
  alertsOnly,
  products,
  month,
  choose,
  failed,
  loading,
  openProduct,
  refresh,
}: {
  alertsOnly: boolean;
  products: ModerationProduct[];
  month: string;
  choose: (m: string) => void;
  failed: boolean;
  loading: boolean;
  openProduct: (p: ModerationProduct) => void;
  refresh: () => void;
}) {
  const [, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState(false);
  const [target, setTarget] = useState<{ p: ModerationProduct; action: keyof typeof actions } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const admin = authService.getCurrentUser()?.role === 'SYSTEM_ADMIN';
  const months = [...new Set([...products.map(monthOf), month].filter(Boolean))].sort().reverse();
  const scoped = products.filter((p) => !month || monthOf(p) === month);
  const unavailable = failed || scoped.some((p) => !Array.isArray(p.alerts) || !Array.isArray(p.reports));
  const active = scoped.filter((p) => p.alerts?.length || p.reports?.length);
  const logs = scoped
    .flatMap((p) => (p.alertHistory || []).map((event) => ({ p, event })))
    .sort((a, b) => Date.parse(b.event.at) - Date.parse(a.event.at));
  const close = () => {
    if (!busy) {
      setOpen(false);
      setTarget(null);
      setNote('');
    }
  };
  async function submit() {
    if (!target || busy) return;
    setBusy(true);
    try {
      await api.patch('/products/' + target.p.id + '/alert', {
        action: target.action,
        note: note.trim(),
        version: target.p.alertVersion,
      });
      toast.success('Đã ghi nhận xử lý cảnh báo.');
      setTarget(null);
      setNote('');
      setHistory(true);
      refresh();
    } catch {
      toast.error('Không thể xử lý cảnh báo. Vui lòng kiểm tra lại hồ sơ.');
      refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {!alertsOnly && (
        <ProductFilter
          calendar
          label="Thời gian gửi sản phẩm"
          value={month}
          onChange={choose}
          options={[
            ['', 'Tất cả thời gian'],
            ...months.map((m): [string, string] => [m, 'Tháng ' + m.slice(5) + '/' + m.slice(0, 4)]),
          ]}
        />
      )}
      <button
        className="pm-alert"
        onClick={() => {
          setHistory(false);
          setOpen(true);
        }}
      >
        <AlertTriangle size={17} />
        Cảnh báo vi phạm <b>{loading || unavailable ? '—' : active.length}</b>
      </button>
      <Modal
        isOpen={open}
        onClose={close}
        title="Cảnh báo vi phạm"
        subtitle={
          month
            ? 'Sản phẩm gửi tháng ' + month.slice(5) + '/' + month.slice(0, 4)
            : 'Sản phẩm gửi trong tất cả thời gian'
        }
        icon={<AlertTriangle />}
        maxWidth="2xl"
      >
        <div className="pm-alerts">
          {target ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <strong>
                {actions[target.action]} · {target.p.title}
              </strong>
              <p>
                {target.action === 'DONE'
                  ? 'Đóng cảnh báo tự động cho phiên bản này. Phản ánh của khách vẫn cần xử lý riêng.'
                  : target.action === 'HIDE'
                    ? 'Sản phẩm sẽ ngừng hiển thị và cửa hàng sẽ nhận thông báo.'
                    : 'Cửa hàng sẽ nhận được nội dung yêu cầu bên dưới.'}
              </p>
              <textarea
                aria-label="Lý do xử lý"
                placeholder="Nhập lý do xử lý…"
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setTarget(null);
                  setNote('');
                }}
              >
                Quay lại
              </button>
              <button disabled={busy || note.trim().length < 3}>{busy ? 'Đang lưu…' : 'Xác nhận'}</button>
            </form>
          ) : (
            <>
              <button onClick={() => setHistory(!history)}>
                <History size={15} />
                {history ? 'Danh sách cảnh báo' : 'Lịch sử xử lý'}
              </button>
              {loading ? (
                <p>Đang tải…</p>
              ) : unavailable ? (
                <p role="alert">
                  Chưa tải được dữ liệu cảnh báo. <button onClick={refresh}>Thử lại</button>
                </p>
              ) : history ? (
                logs.length ? (
                  logs.map(({ p, event }, i) => (
                    <article key={i}>
                      <strong>
                        {p.title} · {actions[event.action]}
                      </strong>
                      <small>
                        {event.by} ·{' '}
                        {new Date(event.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                      </small>
                      <p>{event.note}</p>
                    </article>
                  ))
                ) : (
                  <p>Chưa có lịch sử xử lý cảnh báo.</p>
                )
              ) : active.length ? (
                active.map((p) => (
                  <article key={p.id}>
                    <strong>{p.title}</strong>
                    <small>
                      {p.sku} · {p.store?.name}
                    </small>
                    {p.alerts.map((a, i) => (
                      <p key={i}>{a}</p>
                    ))}
                    {p.reports.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          close();
                          setParams({ tab: 'reports', report: r.id });
                        }}
                      >
                        Xem phản ánh · {productReportReasons[r.reason]}
                      </button>
                    ))}
                    <div>
                      <button
                        onClick={() => {
                          close();
                          openProduct(p);
                        }}
                      >
                        Xem hồ sơ
                      </button>
                      {admin &&
                        p.alerts.length > 0 &&
                        (Object.keys(actions) as (keyof typeof actions)[]).map((action) =>
                          action === 'HIDE' && (!p.isActive || p.moderationStatus !== 'APPROVED') ? null : (
                            <button key={action} onClick={() => setTarget({ p, action })}>
                              {actions[action]}
                            </button>
                          ),
                        )}
                    </div>
                  </article>
                ))
              ) : (
                <p>Không có sản phẩm cần kiểm tra trong kỳ.</p>
              )}
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
