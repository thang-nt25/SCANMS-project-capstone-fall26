import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, ShieldCheck, Users, X } from 'lucide-react';
import { adminAccountsService, type AccountRole, type ManagedAccount } from '../../services/admin-accounts.service';
import { toast } from '../../utils/toast';
import { CustomSelect } from '../../components/ui/CustomSelect';

const money = (value?: string | null) => Number(value || 0).toLocaleString('vi-VN') + ' ₫';
const date = (value: string) => new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const surface = 'rounded-2xl border border-[#EAE4D7] bg-white';

export default function AdminAccountsPage() {
  const queryClient = useQueryClient();
  const [role, setRole] = useState<AccountRole>('COLLABORATOR');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<ManagedAccount | null>(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const list = useQuery({
    queryKey: ['admin-accounts', role, search, status, page],
    queryFn: () => adminAccountsService.list({ role, search, status, page, pageSize: 20 }),
  });
  const detail = useQuery({
    queryKey: ['admin-account', selectedId],
    queryFn: () => adminAccountsService.detail(selectedId!),
    enabled: Boolean(selectedId),
  });
  const statusMutation = useMutation({
    mutationFn: () => adminAccountsService.setStatus(pendingAction!.id, !pendingAction!.isActive, reason.trim()),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-account', pendingAction?.id] }),
      ]);
      toast.success(pendingAction?.isActive ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản');
      setPendingAction(null);
      setReason('');
    },
    onError: (error: any) => toast.error(error?.response?.data?.message || 'Không thể cập nhật trạng thái tài khoản'),
  });
  const totalPages = Math.max(1, Math.ceil((list.data?.total || 0) / 20));

  return <main className="w-full min-w-0 space-y-6 text-[#1A1612]">
    <header>
      <h1 className="text-xl font-bold leading-7 sm:text-2xl">Tài khoản KOL & Khách hàng</h1>
      <p className="mt-1 text-[13px] text-[#7D715E]">Tra cứu tài khoản, xem hoạt động và quản lý quyền truy cập.</p>
    </header>

    <section className={`${surface} overflow-hidden rounded-xl`} aria-label="Bộ lọc tài khoản">
      <div className="grid grid-cols-2 gap-2.5 p-3" role="tablist" aria-label="Loại tài khoản">
        {([{ value: 'COLLABORATOR', label: 'KOL / Cộng tác viên', icon: ShieldCheck }, { value: 'CUSTOMER', label: 'Khách hàng', icon: Users }] as const).map(tab => <button key={tab.value} type="button" role="tab" aria-selected={role === tab.value}
          onClick={() => { setRole(tab.value); setPage(1); setSelectedId(null); }}
          className={`flex h-[60px] min-w-0 items-center justify-center gap-2 rounded-[10px] border px-2 text-center text-[13px] font-medium sm:px-4 ${role === tab.value ? 'border-[#EEDFC6] bg-[#FBF5EB] font-semibold text-[#8F682E]' : 'border-[#EAE4D7] bg-white text-[#655A49]'}`}>
          <tab.icon size={17} className="shrink-0" /><span className="leading-4">{tab.label}</span></button>)}
      </div>
      <div className="flex flex-col gap-3 border-t border-[#EAE4D7] p-3 sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7D715E]" size={18} />
          <span className="sr-only">Tìm tài khoản</span>
          <input value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="Tìm tên, email, số điện thoại…" className="h-[42px] w-full rounded-lg border border-[#EAE4D7] bg-white pl-10 pr-3 text-[13px] outline-none focus:border-[#C59B58]" />
        </label>
        <div className="w-full sm:w-48 sm:shrink-0">
          <label htmlFor="account-status-filter" className="sr-only">Lọc trạng thái</label>
          <CustomSelect id="account-status-filter" value={status} onChange={value => { setStatus(value as typeof status); setPage(1); }} compact options={[
            { value: 'ALL', label: 'Tất cả trạng thái' }, { value: 'ACTIVE', label: 'Hoạt động' }, { value: 'LOCKED', label: 'Đã khóa' },
          ]} />
        </div>
      </div>
    </section>

    <section className={`${surface} overflow-hidden rounded-xl`} aria-label="Danh sách tài khoản">
      <div className="flex items-center justify-between gap-2 border-b border-[#EAE4D7] px-4 py-3 text-[13px]">
        <strong>{role === 'COLLABORATOR' ? 'KOL / Cộng tác viên' : 'Khách hàng'}</strong>
        <span className="text-[#7D715E]">{list.data?.total?.toLocaleString('vi-VN') ?? '—'} tài khoản</span>
      </div>
      {list.isPending ? <p className="p-8 text-center text-sm text-[#7D715E]">Đang tải tài khoản…</p>
        : list.isError ? <div className="p-8 text-center text-sm">Không tải được tài khoản. <button className="text-[#B88E4F] underline" onClick={() => void list.refetch()}>Thử lại</button></div>
        : !list.data?.items.length ? <p className="p-8 text-center text-sm text-[#7D715E]">Không có tài khoản phù hợp.</p>
        : <>
          <div className="divide-y divide-[#EAE4D7] md:hidden">{list.data.items.map(account => <article key={account.id} className="space-y-3 p-4 text-[13px]">
            <div className="flex min-w-0 items-start gap-3"><span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#EEDFC6] bg-[#F3EFE6] text-xs font-semibold text-[#8F682E]">{account.fullName.charAt(0).toUpperCase()}</span><div className="min-w-0 flex-1"><strong className="block break-words leading-5">{account.fullName}</strong><span className="block break-all text-xs leading-5 text-[#7D715E]">{account.email}</span><span className="text-xs text-[#7D715E]">{account.phoneNumber || 'Chưa có số điện thoại'}</span></div></div>
            <div className="grid grid-cols-2 gap-3 text-xs"><div><span className="block text-[#7D715E]">Trạng thái</span><span>{account.isActive ? 'Hoạt động' : 'Đã khóa'}</span></div><div><span className="block text-[#7D715E]">{role === 'COLLABORATOR' ? 'eKYC / Bậc' : 'Đơn hàng'}</span><span>{role === 'COLLABORATOR' ? `${account.collaboratorProfile?.kycStatus || 'Chưa có hồ sơ'} · ${account.collaboratorProfile?.tier?.name || 'Chưa phân bậc'}` : `${account._count.customerOrders} đơn`}</span></div></div>
            <div className="flex items-center justify-between gap-3 border-t border-[#EAE4D7] pt-3"><span className="text-xs tabular-nums text-[#7D715E]">{date(account.createdAt)}</span><div className="flex gap-2"><button className="min-h-9 rounded-lg border border-[#EAE4D7] px-3" onClick={() => setSelectedId(account.id)}>Chi tiết</button><button className="min-h-9 rounded-lg border border-[#EAE4D7] px-3" onClick={() => { setPendingAction(account); setReason(''); }}>{account.isActive ? 'Khóa' : 'Mở khóa'}</button></div></div>
          </article>)}</div>
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[900px] table-fixed border-collapse text-left text-[13px]">
            <colgroup><col style={{ width: '31%' }} /><col style={{ width: '16%' }} /><col style={{ width: '20%' }} /><col style={{ width: '15%' }} /><col style={{ width: '18%' }} /></colgroup>
            <thead className="bg-[#FAF8F5] text-xs font-medium text-[#7D715E]"><tr className="border-b border-[#EAE4D7]"><th className="h-11 px-4 font-medium">Tài khoản</th><th className="h-11 px-4 font-medium">Trạng thái</th><th className="h-11 px-4 font-medium">{role === 'COLLABORATOR' ? 'eKYC / Bậc' : 'Đơn hàng'}</th><th className="h-11 px-4 font-medium">Ngày tạo</th><th className="h-11 px-4 text-right font-medium">Thao tác</th></tr></thead>
            <tbody className="divide-y divide-[#EAE4D7]">{list.data.items.map(account => <tr key={account.id} className="h-[72px] hover:bg-[#FAF8F5]">
              <td className="px-4 py-3"><strong className="block truncate leading-5" title={account.fullName}>{account.fullName}</strong><span className="block truncate text-xs leading-5 text-[#7D715E]" title={account.email}>{account.email}</span><span className="text-xs text-[#7D715E]">{account.phoneNumber || 'Chưa có số điện thoại'}</span></td>
              <td className="px-4 py-3"><span className="inline-flex items-center gap-1.5 text-xs text-[#655A49]"><span aria-hidden="true" className={`size-1.5 rounded-full ${account.isActive ? 'bg-[#059669]' : 'bg-[#DC2626]'}`} />{account.isActive ? 'Hoạt động' : 'Đã khóa'}</span></td>
              <td className="px-4 py-3 text-[#655A49]">{role === 'COLLABORATOR' ? <>{account.collaboratorProfile?.kycStatus || 'Chưa có hồ sơ'}<span className="block text-xs">{account.collaboratorProfile?.tier?.name || 'Chưa phân bậc'}</span></> : `${account._count.customerOrders.toLocaleString('vi-VN')} đơn`}</td>
              <td className="px-4 py-3 tabular-nums text-[#655A49]">{date(account.createdAt)}</td>
              <td className="px-4 py-3 text-right"><div className="flex justify-end gap-2"><button className="h-8 rounded-lg border border-[#EAE4D7] px-3 hover:bg-[#FBF5EB]" onClick={() => setSelectedId(account.id)}>Chi tiết</button><button className="h-8 rounded-lg border border-[#EAE4D7] px-3 hover:bg-[#FBF5EB]" onClick={() => { setPendingAction(account); setReason(''); }}>{account.isActive ? 'Khóa' : 'Mở khóa'}</button></div></td>
            </tr>)}</tbody>
          </table></div>
        </>}
      <div className="flex items-center justify-end gap-3 border-t border-[#EAE4D7] px-4 py-3 text-sm">
        <span>Trang {page} / {totalPages}</span><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-[#EAE4D7] px-3 py-1.5 disabled:opacity-40">Trước</button><button disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="rounded-lg border border-[#EAE4D7] px-3 py-1.5 disabled:opacity-40">Sau</button>
      </div>
    </section>

    {selectedId && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedId(null); }}>
      <section role="dialog" aria-modal="true" aria-label="Chi tiết tài khoản" className={`${surface} max-h-[90vh] w-full max-w-lg overflow-y-auto p-5 shadow-xl`}>
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Chi tiết tài khoản</h2><button aria-label="Đóng" onClick={() => setSelectedId(null)}><X size={20} /></button></div>
        {detail.isPending ? <p className="py-8 text-sm">Đang tải…</p> : detail.isError ? <p className="py-8 text-sm">Không tải được chi tiết.</p> : detail.data && <div className="mt-5 space-y-3 text-sm">
          <p><span className="text-[#7D715E]">Họ tên:</span> <strong>{detail.data.fullName}</strong></p>
          <p className="break-all"><span className="text-[#7D715E]">Email:</span> {detail.data.email}</p>
          <p><span className="text-[#7D715E]">Điện thoại:</span> {detail.data.phoneNumber || 'Chưa có'}</p>
          <p><span className="text-[#7D715E]">Trạng thái:</span> {detail.data.isActive ? 'Hoạt động' : 'Đã khóa'}</p>
          <p><span className="text-[#7D715E]">Ngày tạo:</span> {date(detail.data.createdAt)}</p>
          <p><span className="text-[#7D715E]">Đơn mua hàng:</span> {detail.data._count.customerOrders.toLocaleString('vi-VN')}</p>
          {detail.data.role === 'COLLABORATOR' && <div className="space-y-2 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-4">
            <p>eKYC: {detail.data.collaboratorProfile?.kycStatus || 'Chưa có hồ sơ'} · Bậc: {detail.data.collaboratorProfile?.tier?.name || 'Chưa phân bậc'}</p>
            <p>Đơn giới thiệu: {detail.data.collaboratorProfile?.totalOrdersReferred ?? 0} · Thù lao đã ghi nhận: {money(detail.data.collaboratorProfile?.totalEarnedCommission)}</p>
            <p>Ví khả dụng: {money(detail.data.wallet?.availableBalance)} · Đang chờ: {money(detail.data.wallet?.pendingBalance)}</p>
            <Link to={`/admin/users?userId=${detail.data.id}`} className="inline-block font-semibold text-[#8F682E] underline">Xem hồ sơ eKYC</Link>
          </div>}
        </div>}
      </section>
    </div>}

    {pendingAction && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
      <section role="dialog" aria-modal="true" aria-label="Xác nhận trạng thái tài khoản" className={`${surface} w-full max-w-md p-5 shadow-xl`}>
        <h2 className="text-lg font-bold">{pendingAction.isActive ? 'Khóa' : 'Mở khóa'} tài khoản</h2>
        <p className="mt-2 text-sm text-[#7D715E]">{pendingAction.fullName} · {pendingAction.email}</p>
        <label className="mt-4 block text-sm font-medium" htmlFor="account-status-reason">Lý do <span className="text-[#DC2626]">*</span></label>
        <textarea id="account-status-reason" value={reason} onChange={event => setReason(event.target.value)} maxLength={500} rows={3} className="mt-2 w-full rounded-xl border border-[#EAE4D7] p-3 text-sm outline-none focus:border-[#C59B58]" placeholder="Nhập lý do để lưu vào nhật ký kiểm toán" />
        <div className="mt-4 flex justify-end gap-2"><button disabled={statusMutation.isPending} onClick={() => setPendingAction(null)} className="rounded-xl border border-[#EAE4D7] px-4 py-2 text-sm">Hủy</button><button disabled={!reason.trim() || statusMutation.isPending} onClick={() => statusMutation.mutate()} className="rounded-xl bg-[#C59B58] px-4 py-2 text-sm font-semibold text-[#231D15] disabled:opacity-50">{statusMutation.isPending ? 'Đang lưu…' : 'Xác nhận'}</button></div>
      </section>
    </div>}
  </main>;
}
