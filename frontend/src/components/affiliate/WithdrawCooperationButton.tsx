import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, Undo2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import api from '../../services/api';
import { toast } from '../../utils/toast';

export function WithdrawCooperationButton({ id, mode, onChanged, className = '' }: {
  id: string; mode: 'shop' | 'kol'; onChanged?: () => void | Promise<void>; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const label = mode === 'shop' ? 'Thu hồi lời mời' : 'Rút yêu cầu';
  const withdraw = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      await api.patch(`/store-collaborators/${id}/withdraw`, {});
      setOpen(false);
      toast.success(mode === 'shop' ? 'Đã thu hồi lời mời hợp tác.' : 'Đã rút yêu cầu hợp tác.');
      window.dispatchEvent(new Event('scanms_cooperation_changed'));
      await onChanged?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Không thể thu hồi. Vui lòng thử lại.');
      await onChanged?.();
    } finally { locked.current = false; setBusy(false); }
  };
  return <>
    <button type="button" className={`cooperation-withdraw-button ${className}`} onClick={event => {
      (event.currentTarget.closest('[popover]') as HTMLElement | null)?.hidePopover();
      setOpen(true);
    }}><Undo2 size={14} aria-hidden="true"/>{label}</button>
    {createPortal(<Modal isOpen={open} onClose={() => { if (!busy) setOpen(false); }} title={`${label} hợp tác?`} subtitle="Xác nhận thay đổi lời mời đang chờ phản hồi" icon={<Undo2 size={20}/>} stickyHeader maxWidth="md" className="cooperation-withdraw-dialog" bodyClassName="cooperation-withdraw-body" footer={<div className="cooperation-withdraw-actions">
      <button type="button" disabled={busy} onClick={() => setOpen(false)}>Giữ nguyên</button>
      <button type="button" disabled={busy} onClick={() => void withdraw()}><Undo2 size={15} aria-hidden="true"/>{busy ? 'Đang xử lý…' : label}</button>
    </div>}>
      <p className="cooperation-withdraw-description">{mode === 'shop' ? 'CTV sẽ không thể chấp nhận lời mời này sau khi bạn thu hồi.' : 'Cửa hàng sẽ không thể duyệt yêu cầu này sau khi bạn rút lại.'}</p>
      <div className="cooperation-withdraw-note"><MessageSquare size={17} aria-hidden="true"/><div><strong>Lịch sử trò chuyện được giữ nguyên</strong><p>Hai bên vẫn có thể nhắn tin và gửi lời mời mới sau đó.</p></div></div>
    </Modal>, document.body)}
  </>;
}
