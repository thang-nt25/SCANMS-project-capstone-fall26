import { UsersRound, UserCheck, UserLock } from 'lucide-react';
import { DirectoryHeading, DirectoryMetrics, DirectoryAvatar, DirectoryState, DirectoryPager } from '@/components/admin/DirectoryControls';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { adminAccountsService, type AccountRole, type ManagedAccount } from '../../services/admin-accounts.service';
import { toast } from '../../utils/toast';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { Modal } from '../../components/ui/Modal';
import { AccountRowActions } from '../../components/admin/AccountRowActions';

const money = (value?: string | null) => Number(value || 0).toLocaleString('vi-VN') + ' ₫';
const date = (value: string) => new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const surface = 'rounded-[6px]! border border-[#EAE4D7] bg-white';
const kycLabel = (value?: string) => ({ APPROVED: 'Đã xác minh', PENDING: 'Chờ xác minh', REJECTED: 'Bị từ chối', NOT_SUBMITTED: 'Chưa nộp hồ sơ' }[value || ''] || 'Chưa xác minh');
const pageSize = 10;

export default function AdminAccountsPage({ accountRole = 'COLLABORATOR', navigation }: { accountRole?: AccountRole; navigation?: ReactNode }) {
  const queryClient = useQueryClient();
  const role = accountRole;
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<ManagedAccount | null>(null);
  const [reason, setReason] = useState('');
  useEffect(() => { setPage(1); setSelectedId(null); setPendingAction(null); setReason(''); setSearchInput(''); setSearch(''); setStatus('ALL'); }, [role]);

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const counts = useQuery({
    queryKey: ['admin-accounts',role,'summary'],
    queryFn: () => Promise.all((['ACTIVE','LOCKED'] as const).map(async status =>
      (await adminAccountsService.list({role,status,search:'',page:1,pageSize:1})).total)),
    refetchInterval: 30000,
  });
  const list = useQuery({
    queryKey: ['admin-accounts', role, search, status, page],
    queryFn: () => adminAccountsService.list({ role, search, status, page, pageSize }),
    refetchInterval: selectedId || pendingAction ? false : 5000,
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
  const totalPages = Math.max(1, Math.ceil((list.data?.total || 0) / pageSize));

  return <section className="directory-page w-full min-w-0 space-y-3 text-[#1A1612]">
    <section className="directory-toolbar" aria-label="Bộ lọc tài khoản">
      <DirectoryHeading section={role==='COLLABORATOR'?'kol':'customers'}/>
      {navigation}
    </section>
    <DirectoryMetrics<typeof status> active={status} onSelect={key=>{
      setSearchInput(''); setSearch(''); setStatus(key===status?'ALL':key); setPage(1);
    }} items={[
      ['ALL','Tổng tài khoản',counts.data && counts.data[0]+counts.data[1],UsersRound],
      ['ACTIVE','Hoạt động',counts.data?.[0],UserCheck],
      ['LOCKED','Đã khóa',counts.data?.[1],UserLock],
    ]}/>
    <div className="dir-list">
      <div className="dir-filters">
        <h2>{role==='COLLABORATOR'?'Danh sách CTV':'Danh sách khách hàng'}</h2>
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
    <section className={`${surface} overflow-hidden rounded-xl`} aria-label="Danh sách tài khoản">
      {list.isPending ? <p className="p-8 text-center text-sm text-[#7D715E]">Đang tải tài khoản…</p>
        : list.isError ? <div className="p-8 text-center text-sm">Không tải được tài khoản. <button className="text-[#B88E4F] underline" onClick={() => void list.refetch()}>Thử lại</button></div>
        : !list.data?.items.length ? <p className="p-8 text-center text-sm text-[#7D715E]">Không có tài khoản phù hợp.</p>
        : <>
          <div className="divide-y divide-[#EAE4D7] md:hidden">{list.data.items.map(account => <article key={account.id} className="space-y-3 p-4 text-[13px]">
            <div className="flex min-w-0 items-start gap-3"><DirectoryAvatar name={account.fullName} url={account.avatarUrl} /><div className="min-w-0 flex-1"><strong className="block break-words leading-5">{account.fullName}</strong><span className="block break-all text-xs leading-5 text-[#7D715E]">{account.email}</span><span className="text-xs text-[#7D715E]">{account.phoneNumber || 'Chưa cập nhật điện thoại'}</span></div><AccountRowActions name={account.fullName} active={account.isActive} onProfile={() => setSelectedId(account.id)} onStatus={() => {setPendingAction(account);setReason('');}} /></div>
            <div className="grid grid-cols-2 gap-3 text-xs"><div><span className="block text-[#7D715E]">Trạng thái</span><span>{account.isActive ? 'Hoạt động' : 'Đã khóa'}</span></div><div><span className="block text-[#7D715E]">{role === 'COLLABORATOR' ? 'Xác minh / Bậc' : 'Đơn hàng'}</span><span>{role === 'COLLABORATOR' ? `${kycLabel(account.collaboratorProfile?.kycStatus) || 'Chưa có hồ sơ'} · ${account.collaboratorProfile?.tier?.name || 'Chưa phân bậc'}` : `${account._count.customerOrders} đơn`}</span></div></div>
            <div className="border-t border-[#EAE4D7] pt-2 text-xs text-[#7D715E]">Ngày tham gia: <span className="tabular-nums">{date(account.createdAt)}</span></div>
          </article>)}</div>
          <div className="hidden overflow-x-auto md:block"><table className="directory-account-table w-full min-w-[1040px] table-fixed border-collapse text-left text-[13px]">
            <colgroup><col style={{width:"25%"}}/><col style={{width:"18%"}}/><col style={{width:"18%"}}/><col style={{width:"13%"}}/><col style={{width:"13%"}}/><col style={{width:"13%"}}/></colgroup>
            <thead className="bg-[#FAF8F5] text-xs font-medium text-[#7D715E]"><tr className="border-b border-[#EAE4D7]">{[role === 'COLLABORATOR' ? 'Cộng tác viên (CTV)' : 'Khách hàng',role === 'COLLABORATOR' ? 'Xác minh / Bậc CTV' : 'Đơn hàng','Điện thoại','Ngày tham gia','Trạng thái','Thao tác'].map((label,index)=><th key={label} scope="col" className={`h-12 whitespace-nowrap px-4 font-semibold ${index===5?'text-right':''}`}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#EAE4D7]">{list.data.items.map(account => <tr key={account.id} className="h-[72px] hover:bg-[#FAF8F5]">
              <td className="px-4 py-3"><div className="flex min-w-0 items-center gap-2.5"><DirectoryAvatar name={account.fullName} url={account.avatarUrl} /><div className="min-w-0"><p className="m-0 truncate text-[13px] font-semibold leading-5" title={account.fullName}>{account.fullName}</p><p className="m-0 truncate text-xs leading-5 text-[#7D715E]" title={account.email}>{account.email}</p></div></div></td>
              <td className="px-4 py-3 text-xs text-[#655A49]">{role === 'COLLABORATOR' ? <><span className="block leading-5">{kycLabel(account.collaboratorProfile?.kycStatus)}</span><span className="directory-role-badge mt-0.5 inline-flex border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-0.5 text-[10px] text-[#8F682E]">{account.collaboratorProfile?.tier?.name || 'Chưa phân bậc'}</span></> : <span className="tabular-nums">{account._count.customerOrders.toLocaleString('vi-VN')} đơn</span>}</td>
              <td className="px-4 py-3 text-xs tabular-nums text-[#655A49]">{account.phoneNumber || <span className="text-[#7D715E]">Chưa cập nhật</span>}</td>
              <td className="px-4 py-3 text-xs tabular-nums text-[#655A49]">{date(account.createdAt)}</td>
              <td className="px-4 py-3"><DirectoryState active={account.isActive} /></td>
              <td className="px-4 py-3 text-right"><AccountRowActions name={account.fullName} active={account.isActive} onProfile={() => setSelectedId(account.id)} onStatus={() => {setPendingAction(account);setReason('');}} /></td>
            </tr>)}</tbody>
          </table></div>
        </>}
      <DirectoryPager page={page} pages={totalPages} onChange={setPage}/>
    </section>
    </div>

    {selectedId && <Modal isOpen onClose={() => setSelectedId(null)} title={role === 'COLLABORATOR' ? 'Hồ sơ CTV' : 'Hồ sơ khách hàng'} subtitle="Thông tin tài khoản trong hệ thống" stickyHeader maxWidth="3xl" className="directory-dialog" bodyClassName="p-4! sm:p-5!" footer={<div className="flex justify-end"><button onClick={() => setSelectedId(null)} className="border border-[#EAE4D7] bg-white">Đóng</button></div>}>
        {detail.isPending ? <p className="py-8 text-sm">Đang tải…</p> : detail.isError ? <p className="py-8 text-sm">Không tải được chi tiết.</p> : detail.data && <>
          <div className="directory-identity"><span className="directory-avatar">{detail.data.fullName.charAt(0).toUpperCase()}</span><div className="min-w-0 flex-1"><strong className="text-sm">{detail.data.fullName}</strong><p className="mt-1 break-all text-xs text-[#7D715E]">{detail.data.email}</p></div><span className="directory-state"><i className={detail.data.isActive ? 'bg-[#059669]' : 'bg-[#DC2626]'} />{detail.data.isActive ? 'Hoạt động' : 'Đã khóa'}</span></div>
          <dl className="directory-detail-grid"><div><dt>Điện thoại</dt><dd>{detail.data.phoneNumber || 'Chưa cập nhật'}</dd></div><div><dt>Ngày tham gia</dt><dd>{date(detail.data.createdAt)}</dd></div><div><dt>Đơn mua hàng</dt><dd>{detail.data._count.customerOrders.toLocaleString('vi-VN')} đơn</dd></div><div><dt>Ví mua sắm</dt><dd className="tabular-nums">{money(detail.data.wallet?.shoppingBalance)}</dd></div>
          {detail.data.role === 'COLLABORATOR' && <><div><dt>Xác minh / Bậc CTV</dt><dd>{kycLabel(detail.data.collaboratorProfile?.kycStatus)} · {detail.data.collaboratorProfile?.tier?.name || 'Chưa phân bậc'}</dd></div><div><dt>Đơn giới thiệu / Thù lao đã ghi nhận</dt><dd className="tabular-nums">{detail.data.collaboratorProfile?.totalOrdersReferred ?? 0} đơn · {money(detail.data.collaboratorProfile?.totalEarnedCommission)}</dd></div><div><dt>Ví khả dụng</dt><dd className="tabular-nums">{money(detail.data.wallet?.availableBalance)}</dd></div><div><dt>Chờ đối soát</dt><dd className="tabular-nums">{money(detail.data.wallet?.pendingBalance)}</dd></div></>}
          </dl>
          {detail.data.role === 'COLLABORATOR' && <Link to={`/admin/users?userId=${detail.data.id}`} className="mt-4 inline-flex h-10 items-center justify-center rounded-[4px]! border border-[#EEDFC6] bg-[#FBF5EB] px-4 text-xs font-semibold text-[#805B27]">Xem hồ sơ xác minh danh tính</Link>}
        </>}
    </Modal>}

    {pendingAction && <Modal isOpen onClose={() => { if (!statusMutation.isPending) setPendingAction(null); }} title={`${pendingAction.isActive ? 'Khóa' : 'Mở khóa'} tài khoản`} subtitle="Ghi nhận thay đổi trạng thái" stickyHeader maxWidth="xl" className="directory-dialog" bodyClassName="p-4! sm:p-5!" footer={<div className="flex justify-end gap-2"><button disabled={statusMutation.isPending} onClick={() => setPendingAction(null)} className="border border-[#EAE4D7] bg-white">Hủy</button><button disabled={!reason.trim() || statusMutation.isPending} onClick={() => statusMutation.mutate()} className="bg-[#C59B58]! font-semibold text-[#231D15] disabled:opacity-50">{statusMutation.isPending ? 'Đang lưu…' : 'Xác nhận'}</button></div>}>
        <p className="mt-2 text-sm text-[#7D715E]">{pendingAction.fullName} · {pendingAction.email}</p>
        <label className="mt-4 block text-sm font-medium" htmlFor="account-status-reason">Lý do <span className="text-[#DC2626]">*</span></label>
        <textarea id="account-status-reason" value={reason} onChange={event => setReason(event.target.value)} maxLength={500} rows={3} className="mt-2 w-full rounded-xl border border-[#EAE4D7] p-3 text-sm outline-none focus:border-[#C59B58]" placeholder="Nhập lý do để lưu vào nhật ký kiểm toán" />
    </Modal>}
  </section>;
}
