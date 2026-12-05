import { CreditCard, Fingerprint, LockKeyhole, Loader2, Send, Radio } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { findBankByQuery } from '../../config/banks.config';
import type { ApplyKolData } from '../../services/kyc.service';

export function PartnerSubmitConfirmation({ isOpen, busy, onClose, onConfirm, platform, channelName, followers, form }: {
  isOpen: boolean; busy: boolean; onClose: () => void; onConfirm: () => void;
  platform: string; channelName: string; followers: number; form: ApplyKolData;
}) {
  const bank = findBankByQuery(form.bankName || '');
  return <Modal isOpen={isOpen} onClose={() => { if (!busy) onClose(); }} maxWidth="2xl" stickyHeader
    title="Xác nhận gửi hồ sơ" subtitle="Kiểm tra thông tin trước khi gửi xét duyệt."
    icon={<Send size={21} />} className="partner-submit-confirmation" bodyClassName="partner-submit-body"
    footer={<div className="partner-submit-actions">
      <button type="button" disabled={busy} onClick={onClose}>Kiểm tra lại</button>
      <button type="button" disabled={busy} onClick={onConfirm} className="partner-submit-primary">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        {busy ? 'Đang gửi…' : 'Xác nhận gửi duyệt'}
      </button>
    </div>}>
    <div className="partner-submit-notice"><LockKeyhole size={18} aria-hidden="true" /><p><strong>Hồ sơ tạm khóa sau khi gửi.</strong><span>Bạn có thể sửa khi nhận phản hồi hoặc yêu cầu bổ sung.</span></p></div>
    <section className="partner-submit-section">
      <h4><Radio size={17} />Kênh sáng tạo</h4>
      <dl className="partner-submit-channel"><div><dt>Kênh chính</dt><dd>{channelName || 'Chưa cung cấp'}<small>{platform}</small></dd></div><div><dt>Người theo dõi</dt><dd className="tabular-nums">{followers.toLocaleString('vi-VN')}</dd></div></dl>
    </section>
    <section className="partner-submit-section">
      <h4><Fingerprint size={17} />Định danh & nhận tiền</h4>
      <dl className="partner-submit-details">
        <div><dt>Số CCCD</dt><dd className="tabular-nums">{form.idCardNumber}</dd></div>
        <div><dt>Ảnh định danh</dt><dd>{form.frontCardUrl && form.backCardUrl ? 'Đủ mặt trước & mặt sau' : 'Chưa đủ hai mặt'}</dd></div>
        <div><dt>Ngân hàng</dt><dd>{bank?.shortName || form.bankName || 'Bổ sung khi rút tiền'}</dd></div>
        {form.bankName && <><div><dt>Số tài khoản</dt><dd className="tabular-nums">{form.bankAccountNumber || 'Chưa cung cấp'}</dd></div><div><dt>Chủ tài khoản</dt><dd>{form.bankAccountName || 'Chưa cung cấp'}</dd></div></>}
      </dl>
      {form.bankName && <p className="partner-submit-bank"><CreditCard size={15} />{bank?.name || form.bankName}</p>}
    </section>
  </Modal>;
}
