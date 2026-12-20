import { useEffect, useRef, useState } from 'react';
import { toast } from '@/utils/toast';
import { Modal } from '@/components/ui/Modal';
import { CustomSelect } from '@/components/ui/CustomSelect';
import { personnelService, type InternalStaffMember, type AdminStoreOption } from '@/services/personnel.service';

export type StaffDialogMode = 'profile' | 'role' | 'assignment' | 'status' | 'history';
const labels: Record<string, string> = { SHOP_MANAGER: 'Quản lý cửa hàng', SYSTEM_MANAGER: 'Vận hành hệ thống', SYSTEM_ADMIN: 'Quản trị hệ thống' };

export function StaffManagementDialog({ staff, mode, stores, colleagues, onClose, onSaved }: {
  staff: InternalStaffMember; mode: StaffDialogMode; stores: AdminStoreOption[]; colleagues: InternalStaffMember[];
  onClose: () => void; onSaved: () => Promise<void>;
}) {
  const [role, setRole] = useState(staff.role);
  const [storeId, setStoreId] = useState(staff.stores?.[0]?.id ?? '');
  const [successorId, setSuccessorId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<Awaited<ReturnType<typeof personnelService.staffHistory>>>([]);
  const editable = staff.role !== 'SYSTEM_ADMIN' && ['role', 'assignment', 'status'].includes(mode);
  useEffect(() => {
    if (mode !== 'history') return;
    let active = true;
    setBusy(true);
    personnelService.staffHistory(staff.id).then(rows => { if (active) setHistory(rows); })
      .catch(err => { if (active) setError(err.message || 'Không tải được lịch sử'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [mode, staff.id]);
  const titles = { profile: 'Hồ sơ nhân sự', role: 'Điều chỉnh vai trò', assignment: 'Phân công cửa hàng', status: staff.isActive ? 'Ngừng hoạt động nhân sự' : 'Kích hoạt nhân sự', history: 'Lịch sử thay đổi' };
  return <Modal isOpen onClose={() => { if (!busy) onClose(); }} title={titles[mode]} subtitle="Quản lý nhân sự nội bộ" stickyHeader maxWidth="3xl" className="directory-dialog staff-management-dialog" bodyClassName="p-4! sm:p-5!" footer={<div className="flex justify-end gap-2">
    <button disabled={busy} onClick={onClose} className="h-10 rounded-[4px]! border border-[#EAE4D7] px-4 text-sm">{editable ? 'Hủy' : 'Đóng'}</button>
    {editable && <button type="submit" form="staff-management" disabled={busy || reason.trim().length < 10} className="h-10 rounded-[4px]! bg-[#C59B58]! px-4 text-sm font-semibold disabled:opacity-50">{busy ? 'Đang lưu…' : 'Xác nhận thay đổi'}</button>}
  </div>}>
    {mode === 'profile' && staff.role !== 'SYSTEM_ADMIN' && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[4px]! border border-[#EEDFC6] bg-[#FBF5EB] p-3"><p className="m-0 max-w-sm text-xs leading-5 text-[#7D715E]">Gửi email thông báo bổ nhiệm và liên kết thiết lập mật khẩu dùng một lần, hiệu lực 24 giờ.</p><button type="button" disabled={busy || !staff.isActive} onClick={async()=>{
      if (saving.current) return; saving.current=true;setBusy(true);setError('');
      try { const result=await personnelService.resendStaffInvitation(staff.id);if(result.status!=='SENT')throw new Error('Chưa gửi được email. Vui lòng kiểm tra cấu hình gửi thư và thử lại.');toast.success('Đã gửi lại email bổ nhiệm.'); }
      catch(err:any){setError(err.response?.data?.message||err.message||'Chưa gửi được email');}
      finally{saving.current=false;setBusy(false);}
    }} className="inline-flex h-9 items-center justify-center rounded-[4px]! border border-[#EEDFC6] bg-white px-3 text-xs font-semibold text-[#805B27] disabled:opacity-50">{busy?'Đang gửi…':'Gửi lại email bổ nhiệm'}</button></div>}
    <div className="directory-identity"><span className="directory-avatar">{staff.fullName.charAt(0).toUpperCase()}</span><div className="min-w-0 flex-1"><strong className="block text-sm">{staff.fullName}</strong><p className="mt-1 break-all text-xs text-[#7D715E]">{staff.email}</p><p className="mt-1 text-xs text-[#7D715E]">{labels[staff.role]}</p></div><span className="directory-state"><i className={staff.isActive ? 'bg-[#059669]' : 'bg-[#7D715E]'} />{staff.isActive ? 'Hoạt động' : 'Ngừng hoạt động'}</span></div>
    {mode === 'profile' && <><dl className="directory-detail-grid"><div><dt>Điện thoại</dt><dd>{staff.phoneNumber || 'Chưa cập nhật'}</dd></div><div><dt>Phạm vi quản lý</dt><dd>{staff.role === 'SHOP_MANAGER' ? staff.stores?.map(s => s.name).join(', ') || 'Chưa phân công' : 'Toàn hệ thống'}</dd></div></dl>{staff.role === 'SYSTEM_ADMIN' && <p className="directory-note">Tài khoản được bảo vệ. Không thay đổi vai trò, ngừng hoạt động hoặc xóa tại đây.</p>}</>}
    {mode === 'history' && <div className="space-y-3">{busy ? <p>Đang tải…</p> : !error && !history.length ? <p className="text-sm text-[#7D715E]">Chưa ghi nhận thay đổi qua chức năng quản lý nhân sự này.</p> : history.map(row => <article key={row.id} className="rounded-[4px] border border-[#EAE4D7] p-3 text-sm"><p className="text-xs text-[#7D715E]">{new Date(row.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} · {row.user?.fullName || 'Quản trị viên'}</p><p className="mt-2">{labels[row.details.before?.role || '']} → {labels[row.details.after?.role || '']}</p><p className="mt-1">{row.details.before?.isActive ? 'Hoạt động' : 'Ngừng hoạt động'} → {row.details.after?.isActive ? 'Hoạt động' : 'Ngừng hoạt động'}</p><p className="mt-2 whitespace-pre-wrap">{row.details.reason}</p></article>)}</div>}
    {editable && <form id="staff-management" className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={async e => {
      e.preventDefault(); if (saving.current || busy || reason.trim().length < 10) return;
      saving.current = true;
      setBusy(true); setError('');
      try {
        await personnelService.manageStaff(staff.id, {
          expectedRole: staff.role, reason: reason.trim(),
          ...(mode === 'status' ? { isActive: !staff.isActive } : { role, ...(role === 'SHOP_MANAGER' ? { storeId } : {}) }),
          ...(successorId ? { successorId } : {}),
        });
        await onSaved(); toast.success('Đã cập nhật nhân sự'); onClose();
      } catch (err: any) { setError(err.message || 'Không cập nhật được nhân sự'); }
      finally { saving.current = false; setBusy(false); }
    }}>
      {mode === 'role' && <div><label htmlFor="staff-new-role" className="directory-label">Vai trò mới</label><CustomSelect id="staff-new-role" value={role} disabled={busy} onChange={value => setRole(value as typeof role)} allowClear={false} options={[{value:'SHOP_MANAGER',label:'Quản lý cửa hàng'},{value:'SYSTEM_MANAGER',label:'Vận hành hệ thống'}]} /></div>}
      {mode !== 'status' && role === 'SHOP_MANAGER' && <div><label htmlFor="staff-new-store" className="directory-label">Cửa hàng phụ trách *</label><CustomSelect id="staff-new-store" required value={storeId} disabled={busy} onChange={setStoreId} placeholder="Chọn cửa hàng" allowClear={false} options={stores.filter(s => !s.isDeleted).map(s => ({value:s.id,label:s.name}))} /></div>}
      {staff.role === 'SHOP_MANAGER' && <div className="sm:col-span-2"><label htmlFor="staff-successor" className="directory-label">Quản lý tiếp nhận bàn giao</label><CustomSelect id="staff-successor" value={successorId} disabled={busy} onChange={setSuccessorId} placeholder="Chọn quản lý tiếp nhận khi cần bàn giao" options={colleagues.filter(s => s.id !== staff.id && s.role === 'SHOP_MANAGER' && s.isActive).map(s => ({value:s.id,label:`${s.fullName} · ${s.email}`}))} /><p className="mt-1.5 text-xs leading-5 text-[#7D715E]">Cần chọn khi điều chuyển hoặc ngừng hoạt động người đang đứng tên quản lý cửa hàng.</p></div>}
      <label className="block text-sm sm:col-span-2">Lý do thay đổi *<textarea required minLength={10} maxLength={1000} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} className="mt-1.5 h-20 min-h-20 w-full rounded-[4px]! border border-[#EAE4D7] p-3 text-sm" placeholder="Lý do và nội dung bàn giao (ít nhất 10 ký tự)…" /></label>
      <p className="directory-note sm:col-span-2">Thay đổi được ghi vào lịch sử. Nhân sự nội bộ không chuyển thành khách hàng.</p>
    </form>}
    {error && <p role="alert" className="mt-3 text-sm text-[#DC2626]">{error}</p>}
  </Modal>;
}
