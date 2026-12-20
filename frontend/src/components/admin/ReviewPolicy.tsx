import { useState } from 'react';
import { toast } from '@/utils/toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings, History, FileText, UserPlus, Workflow, LockKeyhole, Save } from 'lucide-react';
import { PLATFORM_CONFIG } from '../common/channel-platforms';
import { Modal } from '../ui/Modal';
import { policyHistory, savePolicy, type ReviewRules } from '../../services/kyc.service';

const sections = ['Điều kiện đăng ký', 'Hồ sơ bắt buộc', 'Quy trình xét duyệt', 'Lịch sử cấu hình'];
const icons = [UserPlus, FileText, Workflow, History];
const labels = {
  age: 'Độ tuổi tối thiểu',
  phone: 'Yêu cầu số điện thoại liên hệ',
  followers: 'Người theo dõi tối thiểu',
  channels: 'Số kênh tối thiểu',
  platforms: 'Nền tảng được chấp nhận',
  proof: 'Minh chứng kênh chính',
  bank: 'Tài khoản ngân hàng khi đăng ký',
  reminders: 'Nhắc khi quá hạn duyệt hoặc bổ sung',
  hours: 'Thời hạn thẩm định (giờ)',
  supplement: 'Cho phép yêu cầu bổ sung',
  supplementDays: 'Thời hạn bổ sung (ngày)',
  retry: 'Cho phép đăng ký lại',
  retryDays: 'Chờ sau khi từ chối (ngày)',
};
type Key = keyof typeof labels;
const format = (v: ReviewRules[Key]) =>
  Array.isArray(v) ? [...v].sort().join(', ') : typeof v === 'boolean' ? (v ? 'Bật' : 'Tắt') : Number.isNaN(v) ? 'Chưa nhập' : v;
const stamp = (s: string) => new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
function changes(a: ReviewRules, b: ReviewRules) {
  return (Object.keys(labels) as Key[])
    .filter((k) => format(a[k]) !== format(b[k]))
    .map((k) => (
      <p key={k}>
        {labels[k]} · {format(a[k])} → <strong>{format(b[k])}</strong>
      </p>
    ));
}
export function ReviewPolicy({ admin, close }: { admin: boolean; close: () => void }) {
  const [tab, setTab] = useState(0),
    [draft, setDraft] = useState<ReviewRules>(),
    [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState(''),
    [starts, setStarts] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const { data, isError, refetch } = useQuery({
    queryKey: ['kyc-policy-history'],
    queryFn: policyHistory,
    refetchOnWindowFocus: false,
  });
  const initial = data?.active;
  const baseline =
    initial?.version === 'original' && admin
      ? { ...initial, age: 18, hours: 48, supplementDays: 7 }
      : initial;
  const rules = draft ?? baseline;
  const edits = baseline && draft ? changes(baseline, draft) : [];
  const latest = data?.history[0];
  const pending = latest && initial?.version !== latest.rules.version;
  function edit(patch: Partial<ReviewRules>) {
    if (rules) setDraft({ ...rules, ...patch });
  }
  function field(key: Exclude<Key, 'platforms'>, min = 0, max = 2147483647) {
    if (!rules) return null;
    const value = rules[key];
    return (
      <label className="kp-row">
        {labels[key]}
        {typeof value === 'boolean' ? (
          <input
            type="checkbox"
            role="switch"
            checked={value}
            onChange={(e) => {
              const checked = e.target.checked;
              const control = e.currentTarget;
              if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                const tint = checked ? '#F6E4C4' : '#EAE4D7';
                const sweep = `linear-gradient(90deg, transparent 30%, ${tint} 50%, transparent 70%)`;
                control.closest('label')?.animate(
                  {
                    backgroundImage: [sweep, sweep],
                    backgroundPosition: ['0% 0', '100% 0'],
                  },
                  { duration: 720, easing: 'ease-out' },
                );
                control.animate(
                  [
                    { scale: '0.94 0.94' },
                    { scale: '1.1 1.08', boxShadow: `0 0 0 5px ${tint}`, offset: 0.42 },
                    { scale: '1 1', boxShadow: `0 0 0 11px ${tint}00` },
                  ],
                  { duration: 480, easing: 'ease-out' },
                );
              }
              edit({ [key]: checked });
              toast.info(`${checked ? 'Đã bật' : 'Đã tắt'} “${labels[key]}”`, {
                id: 'review-policy-switch',
                description: initial?.[key] === checked ? 'Đã trở về thiết lập ban đầu.' : 'Thay đổi chưa được lưu.',
                duration: 2200,
              });
            }}
          />
        ) : (
          <input
            type="number"
            min={min}
            max={max}
            required
            value={value || value === 0 ? value : ''}
            onChange={(e) => edit({ [key]: e.target.valueAsNumber })}
          />
        )}
      </label>
    );
  }
  async function apply() {
    if (!rules || busy || !admin) return;
    if (confirm && reason.trim().length < 10) {
      setError('Nhập lý do ít nhất 10 ký tự.');
      return;
    }
    if (!confirm) {
      if (
        Object.values(rules).some(Number.isNaN) ||
        !rules.age ||
        !rules.hours ||
        !rules.supplementDays ||
        rules.channels > rules.platforms.length
      ) {
        setError('Kiểm tra tuổi, thời hạn và số nền tảng được chọn.');
        return;
      }
      setError('');
      setConfirm(true);
      return;
    }
    setBusy(true);
    try {
      const saved = await savePolicy(rules, reason.trim(), starts ? new Date(starts + '+07:00').toISOString() : undefined);
      client.setQueryData(['kyc-policy-history'], saved);
      toast.success(starts ? 'Đã lên lịch áp dụng cấu hình xét duyệt.' : 'Đã lưu cấu hình xét duyệt.', {
        id: 'review-policy-switch',
      });
      close();
    } catch (e: any) {
      setError(String(e.response?.data?.message || e.message || 'Không thể lưu cấu hình.'));
      setBusy(false);
    }
  }
  return (
    <Modal
      isOpen
      onClose={() => !busy && close()}
      maxWidth="4xl"
      stickyHeader
      className="kp-dialog"
      bodyClassName="kp-body"
      icon={<Settings size={20} />}
      title={admin ? 'Cấu hình xét duyệt' : 'Tiêu chí xét duyệt'}
      subtitle="Hồ sơ KOL và cộng tác viên"
      footer={
        <div className="kr-actions">
          <button disabled={busy} onClick={() => (confirm ? setConfirm(false) : close())}>
            {confirm ? 'Quay lại' : 'Đóng'}
          </button>
          {admin && data && (tab !== 3 || edits.length > 0 || confirm) && (
            <button
              className="kr-primary"
              form="policy-settings"
              disabled={busy || !rules || !initial || !changes(initial, rules).length}
            >
              <Save size={16} />
              {confirm ? 'Xác nhận áp dụng' : 'Lưu cấu hình'}
            </button>
          )}
        </div>
      }
    >
      {!data ? (
        isError ? (
          <button onClick={() => refetch()}>Không tải được cấu hình · Thử lại</button>
        ) : (
          'Đang tải…'
        )
      ) : (
        <form
          id="policy-settings"
          className="kp-layout"
          onSubmit={(e) => {
            e.preventDefault();
            void apply();
          }}
        >
          <aside>
            {sections.map((label, i) => {
              const Icon = icons[i];
              return (
                <button
                  type="button"
                  key={label}
                  disabled={confirm}
                  aria-pressed={tab === i}
                  onClick={() => setTab(i)}
                >
                  <Icon size={17} />
                  {label}
                </button>
              );
            })}
          </aside>
          <div className="min-w-0" key={confirm ? 'confirm' : tab}>
            <h3>{confirm ? 'Xác nhận thay đổi' : sections[tab]}</h3>
            {!confirm && error && (
              <p role="alert" className="text-red-600">
                {error}
              </p>
            )}
            {pending && (
              <div className="kp-info">
                Đã hẹn áp dụng {stamp(latest.starts)}. Lưu phiên bản mới sẽ thay thế lịch này.
              </div>
            )}
            {confirm && initial && rules ? (
              <div className="space-y-3">
                {changes(initial, rules)}
                <label>
                  Lý do điều chỉnh
                  <textarea
                    required
                    minLength={10}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <label>
                  Áp dụng ngay hoặc chọn giờ Việt Nam
                  <input type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} />
                </label>
                {error && (
                  <p role="alert" className="text-red-600">
                    {error}
                  </p>
                )}
              </div>
            ) : tab === 3 ? (
              <>
                {edits.length > 0 && (
                  <div className="kp-info space-y-2">
                    <strong>Chưa lưu · {edits.length} thay đổi</strong>
                    {edits}
                    <p>Chọn “Lưu cấu hình” rồi xác nhận để ghi vào lịch sử.</p>
                  </div>
                )}
                {edits.length === 0 && !data.history.length && (
                  <div className="kp-empty">
                    <History size={30} />
                    <strong>Chưa có phiên bản đã lưu</strong>
                    <p>Các phiên bản cấu hình sẽ xuất hiện tại đây sau khi lưu.</p>
                  </div>
                )}
                {data.history.map((h, i) => {
                  const before = data.history
                    .slice(i + 1)
                    .find((old) => Date.parse(old.starts) <= Date.parse(h.createdAt))?.rules;
                  return (
                    <details key={h.rules.version} className="py-3 border-b border-[#EAE4D7]">
                      <summary>
                        {h.author || 'Admin'} · {stamp(h.createdAt)} ·{' '}
                        {h.rules.version === initial?.version
                          ? 'Đang áp dụng'
                          : pending && i === 0
                            ? 'Đã lên lịch'
                            : 'Bản cũ'}
                      </summary>
                      <p>Hiệu lực dự kiến {stamp(h.starts)}</p>
                      <p className="break-words">{h.reason}</p>
                      {before
                        ? changes(before, h.rules)
                        : (Object.keys(labels) as Key[]).map((k) => (
                            <p key={k}>
                              {labels[k]} · {format(h.rules[k])}
                            </p>
                          ))}
                    </details>
                  );
                })}
              </>
            ) : (
              rules && (
                <fieldset disabled={!admin}>
                  {tab === 0 && (
                    <>
                      <div className="kp-limits">
                        {field('age', 18, 100)}
                        {field('followers')}
                        {field('channels', 1, 5)}
                      </div>
                      <div className="kp-row">
                        Email tài khoản <small>Xác thực khi đăng ký tài khoản</small>
                      </div>
                      {field('phone')}
                      <div className="kp-row">
                        Xác minh danh tính (eKYC)
                        <span>
                          <LockKeyhole size={15} /> Bắt buộc
                        </span>
                      </div>

                      <div className="kp-platform-title">
                        <strong>{labels.platforms}</strong>
                        <small>
                          {rules.platforms.length}/{data.platforms.length} đã chọn
                        </small>
                      </div>
                      <div className="kp-platforms">
                        {data.platforms.map((p) => (
                          <label key={p}>
                            <input
                              type="checkbox"
                              checked={rules.platforms.includes(p)}
                              onChange={(e) =>
                                edit({
                                  platforms: e.target.checked
                                    ? [...rules.platforms, p]
                                    : rules.platforms.filter((v) => v !== p),
                                })
                              }
                            />{' '}
                            {PLATFORM_CONFIG[p as keyof typeof PLATFORM_CONFIG]?.label ?? p}
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                  {tab === 1 && (
                    <>
                      <div className="kp-row">
                        CCCD hai mặt{' '}
                        <span>
                          <LockKeyhole size={15} /> Bắt buộc
                        </span>
                      </div>
                      {field('proof')}
                      {field('bank')}
                    </>
                  )}
                  {tab === 2 && (
                    <>
                      {field('hours', 1, 8760)}
                      {field('reminders')}
                      {field('supplement')}
                      {rules.supplement && field('supplementDays', 1, 365)}
                      {field('retry')}
                      {rules.retry && field('retryDays', 0, 365)}
                    </>
                  )}
                  <div className="kp-info">
                    Chỉ áp dụng cho hồ sơ mới. Hồ sơ cần bổ sung giữ tiêu chí lúc nộp.
                  </div>
                </fieldset>
              )
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
