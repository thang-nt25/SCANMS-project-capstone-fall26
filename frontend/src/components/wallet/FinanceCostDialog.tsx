import { useEffect, useId, useState } from 'react';
import { CircleCheck, CloudUpload, Copy, Download, Info, ReceiptText, Store, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import api from '../../services/api';
import type { CostRow } from '../../services/finance-operations.service';
import { getSafeProductImageUrl, handleProductImageError } from '../../utils/marketplace.utils';
import './fee-certificate.css';
import './finance-cost.css';

type Props = { row: CostRow; busy: boolean; setBusy: (value: boolean) => void; onClose: () => void; onSaved: () => void };
type Detail = {
  date: string | null; version: string; amount: string | null; evidence: string;
  attachment: { entryId: string; name: string } | null;
  items: { id: string; title: string; variant: string; imageUrl: string | null; quantity: number; unitCost: string | null }[];
};
const money = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' ₫';
function parsePrice(raw: string) {
  const text = raw.trim().replace(/[\s₫]/g, '');
  const normalized = (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text) ? text.replaceAll('.', '') : text).replace(',', '.');
  return /^\d{1,13}(\.\d{1,2})?$/.test(normalized) ? normalized : '';
}
const fresh = { 'x-skip-cache': 'true' };

export function FinanceCostDialog({ row, busy, setBusy, onClose, onSaved }: Props) {
  const formId = useId();
  const { subjectId, subjectType, storeId } = row;
  const url = '/stores/' + storeId + '/finance-costs';
  const [detail, setDetail] = useState<Detail>();
  const [prices, setPrices] = useState<string[]>([]);
  const [evidence, setEvidence] = useState('');
  const [file, setFile] = useState<File>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [help, setHelp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [focus, setFocus] = useState(-1);
  const [fileError, setFileError] = useState('');
  useEffect(() => {
    let live = true;
    setError('');
    api.get(url + '/' + subjectType + '/' + subjectId, { headers: fresh }).then(response => {
      if (!live) return;
      const data: Detail = response.data?.data ?? response.data ?? response;
      if (!data.items?.length) throw new Error();
      setPrices(data.items.map(item => item.unitCost === null ? '' : String(Number(item.unitCost))));
      setEvidence(data.evidence);
      setDetail(data);
    }).catch(() => { if (live) setError('Không tải được sản phẩm của khoản này.'); });
    return () => { live = false; };
  }, [url, subjectType, subjectId, revision]);

  const editing = (detail ? detail.amount : row.amount) !== null;
  const lines = detail?.items.map(({ id, quantity }, i) => ({ id, quantity, unitCost: parsePrice(prices[i]) })) ?? [];
  const amounts = lines.map(line => line.unitCost
    ? Math.round(Number(line.unitCost) * 100) * line.quantity : null);
  const total = amounts.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const complete = !!detail && !amounts.includes(null);
  const tooLarge = total > 999999999999999;
  const changed = detail && (file || evidence.trim() !== detail.evidence.trim() ||
    detail.items.some((item, i) => item.unitCost === null || Number(item.unitCost) !== Number(lines[i].unitCost)));
  const ready = !busy && !fileError && complete && !tooLarge && !!evidence.trim() && !!changed;

  function choose(files: FileList | null) {
    if (busy || !files?.length) return;
    const next = files[0];
    if (files.length !== 1 || !['application/pdf','image/jpeg','image/png'].includes(next.type) || !next.size || next.size > 5242880) {
      setFileError('Chọn một tệp PDF, JPG hoặc PNG tối đa 5 MB.');
      return;
    }
    setFileError('');
    setFile(next);
    setError('');
  }

  async function download() {
    if (!detail?.attachment) return;
    try {
      const blob = await api.get<Blob, Blob>('/admin/payouts/finance-costs/' + detail.attachment.entryId + '/file', { responseType: 'blob', headers: fresh });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'chung-tu-' + row.code + (blob.type === 'application/pdf' ? '.pdf' : blob.type === 'image/png' ? '.png' : '.jpg');
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch { setError('Không tải được chứng từ.'); }
  }

  return <Modal isOpen stickyHeader maxWidth="4xl" className="finance-certificate-dialog finance-cost-entry"
    title={<span className="cost-heading">{editing ? 'Chỉnh sửa giá vốn' : 'Bổ sung giá vốn'}
      <button type="button" aria-label="Hướng dẫn nhập giá vốn" aria-expanded={help} onClick={() => setHelp(!help)}><Info size={18}/></button></span>}
    icon={<ReceiptText size={19}/>} onClose={() => { if (!busy) onClose(); }}
    footer={<div className="certificate-actions">
      <button type="button" disabled={busy} onClick={onClose}>Hủy</button>
      <button type="submit" form={formId} disabled={!ready}><CircleCheck size={17}/>{busy ? 'Đang lưu…' : editing ? 'Cập nhật giá vốn' : 'Xác nhận giá vốn'}</button>
    </div>}>
    {help && <p className="cost-help">Nhập giá vốn cho một đơn vị mỗi sản phẩm. Hệ thống nhân với số lượng và cộng các dòng. Ghi số chứng từ hoặc nội dung đối chiếu trước khi xác nhận.</p>}
    {!detail && !error && <p role="status">Đang tải chi tiết sản phẩm…</p>}
    {detail && <form id={formId} onSubmit={async event => {
      event.preventDefault();
      if (!ready) return;
      setBusy(true);
      setError('');
      const body = new FormData();
      body.set('subjectId', subjectId);
      body.set('subjectType', subjectType);
      body.set('amount', (total / 100).toFixed(2));
      body.set('version', detail.version);
      body.set('lines', JSON.stringify(lines));
      body.set('evidence', evidence.trim());
      if (file) body.set('file', file);
      try {
        await api.post(url, body, { headers: { 'Content-Type': 'multipart/form-data' } });
        onSaved();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Không thể ghi nhận giá vốn.');
      } finally { setBusy(false); }
    }}>
      <fieldset disabled={busy}>
        <div className="cost-summary">
          <div><Store size={22}/><div><small>Nhãn hàng</small><strong>{row.storeName}</strong></div></div>
          <div><small>{subjectType === 'ORDER' ? 'Mã đơn hàng' : 'Mã mẫu thử'}</small>
            <strong>{row.code} <button type="button" aria-label="Sao chép mã" onClick={async () => {
              try { await navigator.clipboard.writeText(row.code); setCopied(true); }
              catch { setError('Không thể sao chép mã.'); }
            }}>{copied ? <CircleCheck size={15}/> : <Copy size={15}/>}</button></strong></div>
          <div><small>{subjectType === 'ORDER' ? 'Ngày hoàn tất' : 'Ngày tính giá vốn'}</small>
            <strong>{detail.date ? new Date(detail.date).toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric', timeZone:'Asia/Ho_Chi_Minh' }) : '—'}</strong></div>
        </div>
        <div className="cost-lines">
          <table>
            <thead><tr><th>Sản phẩm</th><th>SL</th><th>Giá vốn / đơn vị</th><th>Thành tiền</th></tr></thead>
            <tbody>{detail.items.map((item, i) => <tr key={item.id}>
              <td><div className="cost-product"><img alt="" src={getSafeProductImageUrl(item.imageUrl, item.title)} onError={handleProductImageError}/>
                <div><strong>{item.title}</strong><small>{item.variant}</small></div></div></td>
              <td>{item.quantity}</td>
              <td><label><input aria-label={'Giá vốn đơn vị ' + item.title} required inputMode="decimal" placeholder="Nhập giá vốn"
                aria-invalid={!!prices[i] && !lines[i].unitCost}
                value={focus === i || !lines[i].unitCost ? prices[i] : Number(lines[i].unitCost).toLocaleString('vi-VN')}
                onFocus={() => setFocus(i)} onBlur={() => setFocus(-1)}
                onChange={e => {
                  const value = e.target.value;
                  setPrices(prices.map((price, index) => i === index ? value : price));
                }}/><span>₫</span></label></td>
              <td>{amounts[i] === null ? '—' : money(amounts[i] / 100)}</td>
            </tr>)}</tbody>
          </table>
          <div className="cost-sum"><div>Tổng giá vốn{editing && <small>Đã ghi nhận {money(Number(detail.amount))}</small>}</div>
            <strong>{complete ? money(total / 100) : '—'}</strong></div>
        </div>
        <div className="cost-notes">
          <label><span>Căn cứ kế toán <b>*</b></span>
            <textarea required maxLength={500} value={evidence} onChange={event => setEvidence(event.target.value)} placeholder="Số chứng từ hoặc nội dung đối chiếu"/>
          </label>
          <div><span>Chứng từ đính kèm <em>(Tùy chọn)</em></span>
            {file ? <div className="cost-chosen"><span>{file.name}</span><button type="button" aria-label="Bỏ tệp đã chọn" onClick={() => setFile(undefined)}><X size={17}/></button></div> :
              <label className="cost-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files); }}>
                <CloudUpload size={22}/>{detail.attachment ? 'Chọn tệp thay thế' : 'Chọn tệp hoặc kéo thả'}
                <small>PDF, JPG, PNG · Tối đa 5 MB</small>
                <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={e => { choose(e.target.files); e.target.value = ''; }}/>
              </label>}
            {detail.attachment && <button className="cost-download" type="button" onClick={download}><Download size={15}/>{detail.attachment.name}</button>}
          </div>
        </div>
      </fieldset>
    </form>}
    {fileError && <p role="alert">{fileError}<button type="button" onClick={() => setFileError('')}>Bỏ qua</button></p>}
    {focus < 0 && lines.some((line, i) => prices[i] && !line.unitCost) && <p role="alert">Nhập số tiền không âm, tối đa 13 chữ số và 2 chữ số thập phân.</p>}
    {(error || tooLarge) && <p role="alert">{error || 'Tổng giá vốn vượt giới hạn.'}
      {!detail && <button type="button" onClick={() => setRevision(v => v + 1)}>Thử lại</button>}</p>}
  </Modal>;
}
