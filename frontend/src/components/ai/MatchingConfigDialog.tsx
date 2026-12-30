import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Settings2, RotateCcw, Save } from 'lucide-react';
import { Modal } from '../ui/Modal';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { activePerformanceAxes, matchingAxes, matchingPresets } from './matching-settings';
import { fmtScore } from './ScoreExplanation';
import './matching-config.css';

type FormulaParams = {
  halfLifeDays: number;
  priorClicks: number;
  fallbackConversion: number;
  conversionScale: number;
  priceSigma: number;
  smoothingOrders: number;
  specialtyShare: number;
  industryWeightCap: number;
  coldStartNeutralTrust: number;
  minOrdersForPerformance: number;
  useEntropyWeights: boolean;
  usePureTopsis: boolean;
};

const defaultFormula: FormulaParams = {
  halfLifeDays: 45,
  priorClicks: 20,
  fallbackConversion: 0.05,
  conversionScale: 0.05,
  priceSigma: 0.7,
  smoothingOrders: 5,
  specialtyShare: 0.5,
  industryWeightCap: 1.0,
  coldStartNeutralTrust: 50,
  minOrdersForPerformance: 5,
  useEntropyWeights: false,
  usePureTopsis: false,
};

const formulaFields: Array<{
  key: keyof Omit<FormulaParams, 'useEntropyWeights' | 'usePureTopsis' | 'coldStartNeutralTrust' | 'minOrdersForPerformance' | 'fallbackConversion' | 'conversionScale' | 'industryWeightCap'>;
  label: string;
  hint: string;
  step: number;
  min: number;
  max: number;
}> = [
  { key: 'halfLifeDays', label: 'Chu kỳ suy giảm doanh số (ngày)', hint: 'Mặc định 45 ngày (~3 chu kỳ đối soát 14 ngày); Gia dụng 90–120 ngày', step: 1, min: 7, max: 365 },
  { key: 'priorClicks', label: 'Tùy chỉnh số mẫu làm mượt chuyển đổi', hint: 'Mặc định tự tính theo dữ liệu thực tế từ hệ thống', step: 1, min: 2, max: 500 },
  { key: 'priceSigma', label: 'Độ rộng khớp giá dự phòng', hint: 'Dùng khi ngành chưa đủ 5 đơn để tự tính độ lệch giá', step: 0.05, min: 0.15, max: 3 },
  { key: 'smoothingOrders', label: 'Số đơn trung vị dự phòng', hint: 'Dùng khi hệ thống chưa đủ 3 CTV có đơn để tự lấy trung vị', step: 1, min: 1, max: 50 },
  { key: 'specialtyShare', label: 'Tỷ trọng chuyên môn và khớp chữ', hint: 'Mặc định 0,5 (cân bằng 50/50 giữa ngành đăng ký và khớp nội dung)', step: 0.05, min: 0, max: 1 },
];

type Config = {
  performance: number[][];
  potential: number[][];
  bands: number[][];
  formula?: Partial<FormulaParams>;
  byStore?: Record<string, Partial<Omit<Config, 'byStore'>>>;
};
export type Policy = { revision: number; config: Config; defaults: Config };
type Version = { revision: number; config: Config; previous: Config | null; editor: string | null; createdAt: string };
const url = '/ai/matching-config';

export async function readPolicy<T = Policy>(path = ''): Promise<T> {
  const res: any = await api.get(url + path, { headers: { 'x-skip-cache': '1' } });
  return res.data?.data ?? res.data ?? res;
}

export function toBands(rows: number[][]): [number, number][] {
  return rows.map(([end, max], i) => {
    const [start, min] = rows[i - 1] ?? [0, 0];
    return [end, (end - start) / (max - min)];
  });
}

function normalizePerformanceRow([sem, conv, price, soc = 0, trust = 0]: number[]) {
  const baseSem = Math.max(0, Math.round(sem + soc));
  if (soc === 0 && trust === 0 && baseSem + conv + price === 100) {
    return [baseSem, conv, price, 0, 0];
  }
  const activeSum = baseSem + conv + price;
  if (activeSum <= 0) return [40, 45, 15, 0, 0];
  const nSem = Math.round((baseSem / activeSum) * 100);
  const nConv = Math.round((conv / activeSum) * 100);
  const nPrice = 100 - nSem - nConv;
  return [nSem, nConv, nPrice, 0, 0];
}

export function policyPresets(config: Config, cold = false) {
  return matchingPresets.map((goal, i) => {
    if (cold) {
      return {
        ...goal,
        weights: { semantic: 100, conversion: 0, priceFit: 0, social: 0, trust: 0 },
      };
    }
    const [semantic, conversion, priceFit] = normalizePerformanceRow(
      config.performance[i] ?? [40, 45, 15, 0, 0],
    );
    return {
      ...goal,
      weights: { semantic, conversion, priceFit, social: 0, trust: 0 },
    };
  });
}

const tabs = { performance: 'Trọng số chiến dịch', history: 'Lịch sử' };
const fmt = (value: number) => fmtScore(value, 4);
const total = (row: number[]) => row.reduce((a, b) => a + b, 0);

function changes(before: Config, after: Config) {
  return after.performance.flatMap((row, i) =>
    row.flatMap((n, j) => {
      const old = before.performance[i]?.[j];
      if (n === old) return [];
      const field = `${matchingPresets[i].label} · ${matchingAxes[j].label}`;
      return [`${field} · ${old == null ? '—' : fmt(old)}% → ${fmt(n)}%`];
    }),
  );
}

function formulaDiff(before: Config, after: Config) {
  const b = { ...defaultFormula, ...(before.formula ?? {}) };
  const a = { ...defaultFormula, ...(after.formula ?? {}) };
  const lines: string[] = [];
  for (const f of formulaFields) if (b[f.key] !== a[f.key]) lines.push(`${f.label} · ${b[f.key]} → ${a[f.key]}`);
  if (b.useEntropyWeights !== a.useEntropyWeights)
    lines.push(`Trọng số tự động · ${b.useEntropyWeights ? 'Bật' : 'Tắt'} → ${a.useEntropyWeights ? 'Bật' : 'Tắt'}`);
  return lines;
}

function policyChanges(before: Config, after: Config) {
  const lines = [...changes(before, after), ...formulaDiff(before, after)];
  for (const id of new Set([...Object.keys(before.byStore ?? {}), ...Object.keys(after.byStore ?? {})])) {
    const previous = before.byStore?.[id],
      next = after.byStore?.[id];
    if (JSON.stringify(previous) === JSON.stringify(next)) continue;
    const overrides = [
      ...changes({ ...before, ...previous }, { ...after, ...next }),
      ...formulaDiff(
        { ...before, formula: { ...before.formula, ...previous?.formula } },
        { ...after, formula: { ...after.formula, ...next?.formula } },
      ),
    ];
    lines.push(...(overrides.length ? overrides : ['Thay đổi cấu hình riêng']).map((line) => 'Cửa hàng ' + id + ' · ' + line));
  }
  return lines;
}

export function MatchingConfigDialog({ initial, onClose, onSave }: { initial: Policy; onClose: () => void; onSave: (data: Policy) => void }) {
  const normalizeDraft = (cfg: Config): Config => ({
    ...cfg,
    performance: cfg.performance.map(normalizePerformanceRow),
    potential: cfg.potential.map(() => [100, 0, 0]),
    byStore: cfg.byStore
      ? Object.fromEntries(
          Object.entries(cfg.byStore).map(([id, storeCfg]) => [
            id,
            {
              ...storeCfg,
              ...(storeCfg.performance ? { performance: storeCfg.performance.map(normalizePerformanceRow) } : {}),
              ...(storeCfg.potential ? { potential: storeCfg.potential.map(() => [100, 0, 0]) } : {}),
            },
          ]),
        )
      : undefined,
    formula: { ...defaultFormula, ...(cfg.formula ?? {}), usePureTopsis: false, useEntropyWeights: false },
  });
  const [original] = useState(() => ({
    ...initial,
    config: normalizeDraft(initial.config),
    defaults: normalizeDraft(initial.defaults),
  }));
  const [draft, setDraft] = useState<Config>(() => original.config);
  const [tab, setTab] = useState<keyof typeof tabs>('performance');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const history = useQuery({
    queryKey: ['matching-history', initial.revision],
    queryFn: () => readPolicy<Version[]>('/history'),
    enabled: tab === 'history',
    retry: false,
  });
  const axes = activePerformanceAxes;
  const diff = policyChanges(original.config, draft);
  const invalidPerformance = draft.performance.some((row) => total(row) !== 100 || row.some((n) => !Number.isInteger(n) || n < 0 || n > 100));
  const message = invalidPerformance ? 'Mỗi mục tiêu cần tổng trọng số 3 tiêu chí bằng đúng 100%.' : '';

  function input(i: number, j: number, label: string) {
    const value = draft.performance[i][j];
    return (
      <input
        type="number"
        aria-label={label}
        min={0}
        max={100}
        value={Number.isFinite(value) ? value : ''}
        onChange={(event) => {
          const next = event.target.valueAsNumber;
          setError('');
          setDraft({
            ...draft,
            performance: draft.performance.map((row, r) => (r === i ? row.map((n, k) => (k === j ? next : n)) : row)),
          });
        }}
      />
    );
  }

  async function save() {
    if (saving || invalidPerformance || !diff.length) return;
    setSaving(true);
    try {
      const res: any = await api.post(url, { revision: original.revision, config: draft });
      onSave({ ...original, ...(res.data?.data ?? res.data ?? res) });
      toast.success('Đã lưu cấu hình đề xuất CTV.');
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Chưa lưu được cấu hình.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      stickyHeader
      maxWidth="4xl"
      className="match-policy-dialog"
      icon={<Settings2 size={18} />}
      belowHeader={
        <nav aria-label="Cấu hình đối sánh">
          {(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => (
            <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
              {tabs[key]}
            </button>
          ))}
        </nav>
      }
      title="Cấu hình gợi ý CTV"
      subtitle="Mô hình 3 trục thống nhất (sự cố vận hành hiển thị cảnh báo)"
      onClose={() => {
        if (!saving) onClose();
      }}
      footer={
        <div className="mp-actions">
          <button
            disabled={saving}
            onClick={() => {
              setDraft(normalizeDraft({ ...original.defaults, byStore: draft.byStore }));
              setError('');
              setTab('performance');
            }}
          >
            <RotateCcw size={15} />
            Khôi phục mặc định
          </button>
          <button disabled={saving || invalidPerformance || !diff.length} onClick={save}>
            <Save size={15} />
            {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
          </button>
        </div>
      }
    >
      <fieldset key={tab} disabled={saving}>
        {tab === 'history' ? (
          <div className="mp-history">
            {!history.data?.length ? (
              <div className="mp-empty" role="status">
                <History size={28} aria-hidden="true" />
                <strong>{history.isLoading ? 'Đang tải lịch sử…' : history.isError ? 'Không tải được lịch sử.' : 'Chưa có thay đổi nào'}</strong>
                {history.isSuccess && <span>Các lần lưu cấu hình sẽ xuất hiện tại đây.</span>}
              </div>
            ) : (
              <>
                <p>50 phiên bản gần nhất · Giờ Việt Nam</p>
                {history.data.map((item) => (
                  <details key={item.revision}>
                    <summary>
                      #{item.revision} · {item.editor || 'Quản trị viên'} ·{' '}
                      {new Date(item.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </summary>
                    {policyChanges(item.previous ?? original.defaults, item.config).map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </details>
                ))}
              </>
            )}
          </div>
        ) : (
          <>
            <p>Áp dụng thống nhất cho mọi CTV (Người theo dõi và Hạng nội bộ chỉ dùng để lọc phụ trợ). Mỗi cột cần tổng đúng 100%.</p>
            <div className="mp-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Tiêu chí</th>
                    {matchingPresets.map((g) => (
                      <th key={g.id}>{g.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {axes.map((axis) => {
                    const j = matchingAxes.findIndex((a) => a.key === axis.key);
                    return (
                      <tr key={axis.key}>
                        <th>{axis.label}</th>
                        {matchingPresets.map((g, i) => (
                          <td key={g.id}>{input(i, j, g.label + ' · ' + axis.label)} %</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th>Tổng</th>
                    {draft.performance.map((row, i) => (
                      <td key={i} data-invalid={total(row) !== 100}>
                        {Number.isFinite(total(row)) ? total(row) + '%' : '—'}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </fieldset>
      {message || error ? (
        <p role="alert">{message || error}</p>
      ) : (
        diff.length > 0 && (
          <details>
            <summary>{diff.length} thay đổi chưa lưu</summary>
            {diff.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </details>
        )
      )}
    </Modal>
  );
}
