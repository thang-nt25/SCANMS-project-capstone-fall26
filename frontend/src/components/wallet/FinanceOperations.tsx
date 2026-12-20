import { FeeCertificateDialog } from './FeeCertificateDialog';
import { useFinanceExport, type ExportSlot } from './finance-export';
import { useCallback, useEffect, useRef, useState } from "react";
import { CostFilters, CostTable, CostMetrics, useCostTable } from './CostTable';
import { FinanceCostDialog } from './FinanceCostDialog';
import api from "../../services/api";
import { VietnamMonthPicker } from '../ui/VietnamMonthPicker';
import { PayoutEvidenceDialog } from './PayoutEvidenceDialog';
import { LedgerReconciliation, accountLabels } from './LedgerReconciliation';
import { ArrowRight, AlertCircle, ChevronDown, Upload, UserRound, ReceiptText, BookOpen, Wallet, Coins, Landmark } from 'lucide-react';
import { cachedFinanceOperation, financeOperationScope, loadFinanceOperation, type OperatingFeeRow, type OperationReports, type OperationSection } from '../../services/finance-operations.service';

import { handleAvatarImageError } from '../../utils/image-fallback.utils';

const input =
  "rounded-lg border border-[#EAE4D7] bg-white p-2 text-sm text-[#1A1612]";
const button = `${input} bg-[#FBF5EB] hover:bg-[#F3EFE6] disabled:opacity-50`;
function useOperationReport<K extends OperationSection>(section: K, month: string, active: boolean) {
  const scope = JSON.stringify([financeOperationScope(), month]);
  const request = useRef({ version: 0 });
  const [state, setState] = useState<{ scope: string; data: OperationReports[K] | null; loading: boolean; error: string }>(() => ({
    scope, data: cachedFinanceOperation(section, month)?.data ?? null, loading: false, error: '',
  }));
  const refresh = useCallback(async (force = false) => {
    const requestId = ++request.current.version;
    const cached = force ? null : cachedFinanceOperation(section, month);
    setState(previous => ({ scope, data: cached?.data ?? (previous.scope === scope ? previous.data : null), loading: !cached, error: '' }));
    try {
      const next = await loadFinanceOperation(section, month, force);
      if (requestId === request.current.version) setState({ scope, data: next, loading: false, error: '' });
    } catch (error) {
      if (requestId === request.current.version) setState(previous => ({ ...previous, loading: false, error: error instanceof Error ? error.message : 'Không tải được dữ liệu kỳ đã chọn.' }));
    }
  }, [section, month, scope]);
  useEffect(() => {
    if (!active) return;
    // Both resources load independently, so changing the visible tab never cancels useful work.
    void refresh();
    const lifecycle = request.current;
    const onFocus = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', onFocus);
    return () => { lifecycle.version++; window.removeEventListener('focus', onFocus); };
  }, [active, refresh]);
  return { ...(state.scope === scope ? state : { data: null, loading: active, error: '' }), refresh };
}

function OperationLoading() {
  return <div className="finance-operation-loading" role="status" aria-label="Đang tải dữ liệu kỳ đã chọn">
    <span className="sr-only">Đang tải dữ liệu kỳ đã chọn…</span>
    <div className="finance-operation-loading-totals"><i/><i/><i/></div>
    <div className="finance-operation-loading-table"><i/><i/><i/><i/></div>
  </div>;
}

function OperationError({ error, retry }: { error: string; retry: () => void }) {
  return <div className="finance-operation-error" role="alert"><AlertCircle size={17}/><span>{error}</span><button type="button" onClick={retry}>Thử lại</button></div>;
}
export function FinanceOperations({ active = true, reportMonth, exportSlot, onBusy }: { active?: boolean; reportMonth?: string; exportSlot?: ExportSlot; onBusy?: (busy: boolean) => void } = {}) {
  const [section, setSection] = useState<OperationSection>('tax');
  const [certificateId, setCertificateId] = useState("");
  const [localMonth, setMonth] = useState(
    new Date()
      .toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" })
      .slice(0, 7),
  );
  const month = reportMonth ?? localMonth;
  const taxReport = useOperationReport('tax', month, active);
  const ledgerReport = useOperationReport('ledger', month, active);
  const costReport = useOperationReport('costs', month, active && section === 'costs');
  const costs = useCostTable(costReport.data, month);
  const report = taxReport.data;
  const reportLoading = taxReport.loading;
  const ledger = ledgerReport.data;
  const mismatches = ledger?.items.filter(row => Number(row.difference) !== 0).length ?? 0;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [issuePayoutId, setIssuePayoutId] = useState<string | null>(null);
  const [showTaxIssues, setShowTaxIssues] = useState(false);
  const missingTaxRows: OperatingFeeRow[] = []; // Tax IDs do not gate operating-fee reconciliation.
  useEffect(() => { setCertificateId(''); setMessage(''); setIssuePayoutId(null); setShowTaxIssues(false); }, [month]);
  useEffect(() => { onBusy?.(busy); }, [busy, onBusy]);
  useFinanceExport(exportSlot, active, busy ? null : section === 'costs'
    ? costReport.loading || costReport.error || !costReport.data ? null : costs.exportRows
    : section === 'tax'
    ? !report || reportLoading ? null : async () => ({
        name: 'Phí vận hành', columns: ['Mã chi trả', 'Đối tác', 'Mã số thuế', 'Thu nhập gộp', 'Phí vận hành', 'Thực nhận', 'Mã ngân hàng'],
        rows: report.items.map(row => [row.id, row.collaborator.fullName, row.collaborator.collaboratorProfile?.taxCode,
          Number(row.amount), Number(row.taxAmount), Number(row.netAmount), row.bankRefCode]),
      })
    : !ledger || ledgerReport.loading ? null : async () => ({
        name: 'Đối soát sổ cái', columns: ['Tài khoản', 'Số tiền nguồn', 'Sổ cái', 'Chênh lệch'],
        rows: ledger.items.map(row => [accountLabels[row.account] || row.account, Number(row.walletAmount), Number(row.bookAmount), Number(row.difference)]),
      }));
  const selectedReport = section === 'costs' ? costReport : section === 'tax' ? taxReport : ledgerReport;
  function selectSection(next: OperationSection) {
    if (section === next) return;
    setMessage('');
    setSection(next);
    if (next === 'costs') return;
    void (next === 'tax' ? taxReport : ledgerReport).refresh();
  }
  function exportCsv() {
    if (!report?.items.length) return;
    // Neutralize formula prefixes when opening the exported file in a spreadsheet.
    const cell = (value: unknown) =>
      `"${String(value ?? "")
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""')}"`;
    const rows = [
      [
        "Mã chi trả",
        "Đối tác",
        "Mã số thuế",
        "Thu nhập gộp",
        "Phí vận hành",
        "Thực nhận",
        "Mã ngân hàng",
      ],
      ...report.items.map((r) => [
        r.id,
        r.collaborator.fullName,
        r.collaborator.collaboratorProfile?.taxCode,
        r.amount,
        r.taxAmount,
        r.netAmount,
        r.bankRefCode,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ["\uFEFF", rows.map((row) => row.map(cell).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `SCANMS-phi-van-hanh-${report.yearMonth}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="finance-operations space-y-5 rounded-2xl border border-[#EAE4D7] bg-white p-5 text-[#1A1612]" aria-busy={selectedReport.loading}>
      {issuePayoutId && <PayoutEvidenceDialog id={issuePayoutId} focusCode="TAX_ID" onClose={() => setIssuePayoutId(null)}/>}
      {section === 'costs' ? <CostMetrics rows={costReport.data ? costs.summaryRows : undefined}/> : <section className="kol-metrics" aria-label="Tổng hợp chi trả KOL">
        {[
          { label: 'Tổng chi trả', value: report?.gross, icon: Wallet, note: 'Trước khi trừ phí' },
          { label: 'Phí vận hành', value: report?.tax, icon: Coins, note: 'Khấu trừ từ khoản chi trả' },
          { label: 'KOL thực nhận', value: report?.net, icon: Landmark, note: 'Sau khi trừ phí' },
        ].map(({ label, value, icon: Icon, note }) => <article key={label}>
          <Icon aria-hidden="true"/>
          <h3>{label}</h3>
          <strong>{value == null ? '—' : Number(value).toLocaleString('vi-VN') + ' ₫'}</strong>
          <span>{note}</span>
        </article>)}
        <article>
          <ReceiptText aria-hidden="true"/>
          <h3>Số khoản chi trả</h3>
          <strong>{report ? report.items.length.toLocaleString('vi-VN') : '—'}</strong>
          <span>Đã giải ngân trong kỳ</span>
        </article>
      </section>}
      {message && <p role="status" className="text-sm text-[#7D715E]">{message}</p>}
      <div className="fee-report">
        <div className={section === 'costs' ? 'fee-report-title cost-toolbar' : 'fee-report-title'}>
          <div className="ledger-heading">
            <h3>{section === 'tax' ? 'Doanh thu phí vận hành' : section === 'costs' ? 'Chi phí & giá vốn' : 'Sổ cái'}</h3>
            {section === 'ledger' && ledger && mismatches > 0 && !ledgerReport.error &&
              <span>{mismatches}/{ledger.items.length} tài khoản chênh lệch</span>}
          </div>
          {section === 'costs' && <CostFilters table={costs}/>}
          <div className="finance-operation-actions">
        {!reportMonth && <><VietnamMonthPicker compact value={month} max={new Date().toLocaleDateString('sv-SE', {timeZone:'Asia/Ho_Chi_Minh'}).slice(0,7)} label="Kỳ chi trả" disabled={busy} onChange={setMonth}/>
        <button type="button" className={button} style={{ visibility: section === 'tax' ? 'visible' : 'hidden' }} aria-hidden={section !== 'tax'} tabIndex={section === 'tax' ? 0 : -1} disabled={section !== 'tax' || busy || reportLoading || !report?.items.length} onClick={exportCsv} title={!report?.items.length ? 'Kỳ này chưa có khoản chi trả thực tế để xuất' : 'Tải báo cáo theo kỳ đã chọn'}>Xuất CSV</button></>}
            <label className="fee-selector">
              {section === 'tax' ? <ReceiptText size={16}/> : section === 'costs' ? <Coins size={16}/> : <BookOpen size={16}/>}
              <select aria-label="Nghiệp vụ đối soát" value={section} disabled={busy} onChange={event => {
                const next = event.target.value;
                if (next === 'costs' || next === 'tax' || next === 'ledger') selectSection(next);
              }}>
                <option value="tax">Doanh thu phí vận hành</option>
                <option value="ledger">Sổ cái</option>
                <option value="costs">Chi phí &amp; giá vốn</option>
              </select>
              <ChevronDown size={16}/>
            </label>
          </div>
        </div>
      {section === 'costs' && <div aria-busy={costReport.loading}>
        {costReport.error && <OperationError error={costReport.error} retry={() => void costReport.refresh(true)}/>}
        {!costReport.error && (costReport.data ? <CostTable table={costs}/> : <OperationLoading/>)}
      </div>}
      <div className="finance-operation-panels" style={section === 'costs' ? { display: 'none' } : undefined}>
      <div id="finance-operation-panel-ledger" className="finance-operation-panel" role="region" aria-label="Sổ cái" aria-hidden={section !== 'ledger'} inert={section !== 'ledger'} aria-busy={ledgerReport.loading}>
        {ledgerReport.error && <OperationError error={ledgerReport.error} retry={() => { void ledgerReport.refresh(true); }}/>}
        {ledgerReport.loading && ledger && <div className="finance-operation-refresh" role="progressbar" aria-label="Đang cập nhật sổ cái"/>}
        {!ledger && !ledgerReport.error && <OperationLoading/>}
        {ledger && <LedgerReconciliation report={ledger} month={month} active={active && section === 'ledger'}/>}
      </div>
      <div id="finance-operation-panel-tax" className="finance-operation-panel" role="region" aria-label="Doanh thu phí vận hành" aria-hidden={section !== 'tax'} inert={section !== 'tax'} aria-busy={reportLoading}>
      {taxReport.error && <OperationError error={taxReport.error} retry={() => { void taxReport.refresh(true); }}/>}
      {reportLoading && report && <div className="finance-operation-refresh" role="progressbar" aria-label="Đang cập nhật doanh thu phí vận hành"/>}
      {!report && !taxReport.error && <OperationLoading/>}
      {report && (
        <div className="finance-tax-result text-sm">
          {missingTaxRows.length > 0 && <div className="finance-tax-issues">
            <button type="button" className="finance-tax-issue-trigger" aria-expanded={missingTaxRows.length > 1 ? showTaxIssues : undefined} onClick={() => missingTaxRows.length === 1 ? setIssuePayoutId(missingTaxRows[0].id) : setShowTaxIssues(value => !value)}>
              <AlertCircle size={17}/><span>{missingTaxRows.length} khoản chi có chứng từ cần bổ sung</span><span className="finance-tax-issue-action">Xem hồ sơ <ArrowRight size={15}/></span>
            </button>
            {showTaxIssues && missingTaxRows.length > 1 && <div className="finance-tax-issue-list">{missingTaxRows.map(row => <button type="button" key={row.id} onClick={() => setIssuePayoutId(row.id)}><span>{row.collaborator.fullName}<small>Lệnh {row.id.slice(0, 8).toUpperCase()} · {Number(row.amount).toLocaleString('vi-VN')} ₫</small></span><ArrowRight size={16}/></button>)}</div>}
          </div>}
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead><tr><th>KOL</th><th>Mã lệnh</th><th>Trước phí</th><th>Phí hệ thống</th><th>Thực nhận</th><th>Chứng từ</th></tr></thead>
              <tbody>{report.items.map(row => {
                const avatar = row.collaborator.avatarUrl?.trim() || row.collaborator.collaboratorProfile?.avatarUrl?.trim();
                return <tr key={row.id} className="border-t border-[#EAE4D7]">
                  <td><div className="fee-person">
                    {avatar ? <img src={avatar} alt="" onError={handleAvatarImageError}/> : <UserRound size={17}/>}
                    <strong>{row.collaborator.fullName}</strong>
                  </div></td>
                  <td title={row.id}>{row.id.slice(0,8).toUpperCase()}</td>
                  <td>{Number(row.amount).toLocaleString('vi-VN')} ₫</td>
                  <td>{Number(row.taxAmount).toLocaleString('vi-VN')} ₫</td>
                  <td><strong>{Number(row.netAmount).toLocaleString('vi-VN')} ₫</strong></td>
                  <td>{Number(row.taxAmount) > 0 && <button type="button" className={button} disabled={busy} onClick={() => { setMessage(''); setCertificateId(row.id); }}><Upload size={14}/>Đính kèm PDF</button>}</td>
                </tr>;
              })}</tbody>
            </table>
            {!report.items.length && <p className="p-3 text-sm text-[#7D715E]">Chưa có khoản chi trả trong kỳ.</p>}
          </div>
          <p className="finance-tax-caption">
            Theo ngày hoàn tất chuyển khoản, giờ Việt Nam.
          </p>
        </div>
      )}
      </div>
      </div>
      </div>
      {section === 'costs' && costs.selected && <FinanceCostDialog row={costs.selected} busy={busy} setBusy={setBusy}
        onClose={() => costs.select(null)} onSaved={() => {
          costs.select(null);
          setMessage('Đã lưu giá vốn cho ' + costs.selected?.code + '.');
          void costReport.refresh(true);
        }}/>}
      {certificateId && report && <FeeCertificateDialog
        rows={report.items}
        initialId={certificateId}
        busy={busy}
        refreshing={reportLoading}
        onClose={() => setCertificateId('')}
        onAttach={async (id, body) => {
          setBusy(true);
          try {
            await api.post(`/admin/payouts/${id}/fee-certificate`, body, {
              headers: { "Content-Type": "multipart/form-data" },
            });
            setMessage("Đã đính kèm chứng từ. KOL có thể tải PDF tại ví của mình.");
            setCertificateId('');
          } finally {
            setBusy(false);
          }
        }}
      />}
    </section>
  );
}
