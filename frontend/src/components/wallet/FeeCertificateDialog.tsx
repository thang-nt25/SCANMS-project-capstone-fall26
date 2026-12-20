import { useId, useState } from 'react';
import { AlertCircle, ChevronDown, CloudUpload, FileText, LoaderCircle, Paperclip, UserRound, X } from 'lucide-react';
import type { OperatingFeeRow } from '../../services/finance-operations.service';
import { handleAvatarImageError } from '../../utils/image-fallback.utils';
import { Modal } from '../ui/Modal';
import { IssueDatePicker } from './IssueDatePicker';
import './fee-certificate.css';

type Props = {
  rows: OperatingFeeRow[];
  initialId: string;
  busy: boolean;
  refreshing: boolean;
  onClose: () => void;
  onAttach: (id: string, body: FormData) => Promise<void>;
};

const money = (value: string) => Number(value).toLocaleString('vi-VN') + ' ₫';

export function FeeCertificateDialog({ rows, initialId, busy, refreshing, onClose, onAttach }: Props) {
  const formId = useId();
  const [selected, setSelected] = useState(initialId);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const eligible = rows.filter(item => Number(item.taxAmount) > 0);
  const row = eligible.find(item => item.id === selected);
  const avatar = row?.collaborator.avatarUrl?.trim() || row?.collaborator.collaboratorProfile?.avatarUrl?.trim();

  function chooseFile(files: FileList | null) {
    const pdf = files?.[0];
    if (!pdf || busy) return;
    setFile(null);
    if (files.length !== 1 || !/\.pdf$/i.test(pdf.name) || !pdf.size) {
      setError('Vui lòng chọn một tệp PDF có nội dung.');
    } else if (pdf.size > 5 * 1024 * 1024) {
      setError('Tệp vượt quá 5 MB. Vui lòng chọn tệp nhỏ hơn.');
    } else {
      setError('');
      setFile(pdf);
    }
  }

  return (
    <Modal isOpen stickyHeader className="finance-certificate-dialog" maxWidth="3xl"
      title="Chứng từ phí vận hành" icon={<FileText size={19}/>}
      onClose={() => { if (!busy) onClose(); }}
      footer={<div className="certificate-actions">
        <button type="button" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="submit" form={formId} disabled={busy || refreshing || !row || !file}>
          {busy ? <LoaderCircle className="animate-spin" size={16}/> : <Paperclip size={16}/>}
          {busy ? 'Đang đính kèm…' : 'Đính kèm chứng từ'}
        </button>
      </div>}
    >
      <form id={formId} onSubmit={async event => {
        event.preventDefault();
        if (!file || !row || busy || refreshing) return;
        const body = new FormData(event.currentTarget);
        if (!body.get('issuedAt')) {
          setError('Vui lòng chọn ngày phát hành.');
          return;
        }
        body.set('file', file);
        setError('');
        try {
          await onAttach(row.id, body);
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : 'Không thể đính kèm chứng từ. Vui lòng thử lại.');
        }
      }}>
        <fieldset disabled={busy}>
          <div className="certificate-payment">
            {avatar ? <img src={avatar} alt="" onError={handleAvatarImageError}/> : <UserRound size={21}/>}
            <div>
              <strong>{row?.collaborator.fullName ?? 'Chọn khoản chi'}</strong>
              {row && <small>Mã lệnh {row.id.slice(0, 8).toUpperCase()} · Trước phí {money(row.amount)}</small>}
            </div>
            <div className="certificate-fee">
              <small>Phí vận hành</small>
              <strong>{row ? money(row.taxAmount) : '—'}</strong>
            </div>
            <ChevronDown size={17}/>
            <select aria-label="Chọn khoản chi" value={row?.id ?? ''} required onChange={event => {
              setSelected(event.target.value);
              setFile(null);
              setError('');
            }}>
              {!row && <option value="">Chọn khoản chi</option>}
              {eligible.map(item => <option key={item.id} value={item.id}>
                {item.collaborator.fullName} · {item.id.slice(0, 8).toUpperCase()} · {money(item.amount)}
              </option>)}
            </select>
          </div>
          <div className="certificate-fields" key={selected}>
            <label>Đơn vị phát hành
              <input name="issuer" required pattern=".*\S.*" maxLength={150} placeholder="Nhập tên đơn vị phát hành"/>
            </label>
            <label>Số chứng từ
              <input name="certificateNumber" required pattern=".*\S.*" maxLength={100} placeholder="Nhập số chứng từ"/>
            </label>
            <IssueDatePicker onChange={() => setError('')}/>
          </div>
          <div className="certificate-upload">
            <span>Tệp chứng từ</span>
            {file ? <div className="certificate-file">
              <FileText size={22}/>
              <div><strong>{file.name}</strong><small>PDF · {Math.ceil(file.size / 1024).toLocaleString('vi-VN')} KB</small></div>
              <button type="button" aria-label="Gỡ tệp" onClick={() => { setFile(null); setError(''); }}><X size={18}/></button>
            </div> : <label className="certificate-drop" data-dragging={dragging}
              onDragOver={event => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={event => { event.preventDefault(); setDragging(false); chooseFile(event.dataTransfer.files); }}>
              <CloudUpload size={24}/>
              <div><strong>Kéo thả tệp PDF vào đây</strong><small>1 tệp · Tối đa 5 MB</small></div>
              <span>Chọn tệp</span>
              <input aria-label="Chọn tệp PDF" type="file" accept=".pdf,application/pdf" onChange={event => {
                chooseFile(event.currentTarget.files);
                event.currentTarget.value = '';
              }}/>
            </label>}
          </div>
        </fieldset>
        {error && <p role="alert"><AlertCircle size={16}/>{error}</p>}
      </form>
    </Modal>
  );
}
