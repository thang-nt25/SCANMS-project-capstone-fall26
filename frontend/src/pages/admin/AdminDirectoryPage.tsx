import { directorySections as sections } from '@/components/admin/DirectoryControls';
import '@/components/admin/directory.css';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { AdminPersonnelPage } from './AdminPersonnelPage';
import AdminAccountsPage from './AdminAccountsPage';
import { personnelService } from '../../services/personnel.service';
import { adminAccountsService } from '../../services/admin-accounts.service';

type Section = typeof sections[number]['id'];

export default function AdminDirectoryPage() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const active: Section = sections.some(section => section.id === requested)
    ? requested as Section : location.pathname === '/admin/accounts' ? 'kol' : 'staff';
  const counts = useQuery({
    queryKey: ['admin-directory-counts'],
    queryFn: async () => {
      const [staff, stores, kol, customers] = await Promise.all([
        personnelService.getStaffList(), personnelService.getAdminStores(true),
        adminAccountsService.list({ role: 'COLLABORATOR', page: 1, pageSize: 1 }),
        adminAccountsService.list({ role: 'CUSTOMER', page: 1, pageSize: 1 }),
      ]);
      return { staff: staff.length, stores: stores.length, kol: kol.total, customers: customers.total };
    },
    staleTime: 0,
    refetchInterval: 30000,
  });
  const select = (section: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('tab', section);
    return next;
  });
  const navigation = <div role="tablist" aria-label="Tài khoản và cửa hàng" className="directory-tabs grid grid-cols-2 rounded-[6px]! lg:grid-cols-4">
    {sections.map(section => (
      <button key={section.id} type="button" role="tab" aria-selected={active === section.id} onClick={() => select(section.id)}
        className={`flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-[5px]! px-2 py-1.5 text-center text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#B88E4F] ${active === section.id ? 'bg-[#FBF5EB] font-semibold text-[#8F682E]' : 'text-[#655A49] hover:bg-[#FAF8F5]'}`}>
        <section.icon size={16} className="hidden shrink-0 sm:block" /><span className="min-w-0 leading-4">{section.label}</span>
        <span className="shrink-0 rounded-md bg-[#F3EFE6] px-1.5 py-0.5 text-[10px] leading-4 tabular-nums text-[#795A2D]">{counts.data?.[section.id] ?? '—'}</span>
      </button>
    ))}
  </div>;
  if (location.pathname !== '/admin/personnel') {
    const next = new URLSearchParams(params);
    next.set('tab', active);
    return <Navigate replace to={{ pathname: '/admin/personnel', search: `?${next}` }} />;
  }
  return active === 'staff' || active === 'stores'
    ? <AdminPersonnelPage section={active} navigation={navigation} onStoresCreated={() => { select('stores'); void counts.refetch(); }} />
    : <AdminAccountsPage accountRole={active === 'kol' ? 'COLLABORATOR' : 'CUSTOMER'} navigation={navigation} />;
}
