import { useState, useEffect, useLayoutEffect, useRef, Suspense } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { authService, type UserProfile } from '../../services/auth.service';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { applyTheme } from '../../utils/theme.utils';
import { SeedDataNotice } from '../common/SeedDataNotice';
import { WorkspaceMobileNavigation } from './WorkspaceMobileNavigation';
import { Menu, X } from 'lucide-react';
import './admin-workspace-geometry.css';

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pageColumnRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setMobileMenuOpen(false); }, [location.pathname]);
  useLayoutEffect(() => {
    const column = pageColumnRef.current;
    if (!column) return;
    const syncHeaderInset = () => {
      document.documentElement.style.setProperty('--workspace-scrollbar-width', `${Math.max(0, column.offsetWidth - column.clientWidth)}px`);
    };
    syncHeaderInset();
    const observer = new ResizeObserver(syncHeaderInset);
    observer.observe(column);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--workspace-scrollbar-width');
    };
  }, [location.pathname, location.search]);
  useEffect(() => {
    applyTheme('light');
  }, []);

  useEffect(() => {
    const user = authService.getCurrentUser();
    if (user) {
      setCurrentUser(user);
    }
    const token = localStorage.getItem('token');
    if (token) {
      authService
        .getMe()
        .then((freshUser) => {
          if (freshUser && freshUser.id) {
            setCurrentUser(freshUser);
          }
        })
        .catch(() => {
          // Token expired or invalid
        });
    }

    const handleUserUpdated = () => {
      const updated = authService.getCurrentUser();
      if (updated) {
        setCurrentUser(updated);
      }
    };

    window.addEventListener('auth-user-updated', handleUserUpdated);
    window.addEventListener('scanms_workspace_changed', handleUserUpdated);
    return () => {
      window.removeEventListener('auth-user-updated', handleUserUpdated);
      window.removeEventListener('scanms_workspace_changed', handleUserUpdated);
    };
  }, []);

  const handleLogout = () => {
    authService.logout();
    setCurrentUser(null);
    navigate('/login');
  };

  const isAuth = location.pathname === '/login' || location.pathname === '/register';
  const isShopWorkspace = /^\/(merchant|shop)(\/|$)/.test(location.pathname);
  const isShopKolHub = location.pathname === '/merchant/kol-hub' || location.pathname === '/merchant/customer-messages';
  const useWideShopSidebar = isShopWorkspace && !isShopKolHub;
  const isKycPage = location.pathname === '/collaborator/wallet' &&
    new URLSearchParams(location.search).get('tab') === 'kyc';
  const isIframe = typeof window !== 'undefined' && window.self !== window.top;

  if (isAuth || isIframe) {
    return (
      <main className="w-full">
        <Outlet />
      </main>
    );
  }

  return (
    <div className={`workspace-shell bg-[#FAF8F5] text-[#1A1612] flex flex-col font-sans ${isKycPage ? 'min-h-dvh workspace-document-scroll' : 'min-h-screen lg:h-screen lg:overflow-hidden'}`}>
      {/* 1. Topbar nằm full-width trên cùng (chuẩn vị trí Header như Customer) */}
      <Topbar
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      <div className="mx-auto w-full max-w-[1520px] px-4 pt-3 sm:px-6 lg:hidden">
        <button type="button" aria-controls="workspace-mobile-navigation" aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen(open => !open)}
          className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#EAE4D7] bg-white px-4 text-sm font-semibold text-[#795A2D] shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F]">
          <span className="flex items-center gap-2">{mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />} {mobileMenuOpen ? 'Đóng menu chức năng' : 'Mở menu chức năng'}</span>
          <span className="text-xs font-normal text-[#7D715E]">{currentUser?.role === 'SHOP_MANAGER' ? 'Gian hàng' : currentUser?.role === 'COLLABORATOR' ? 'KOL' : 'Quản lý'}</span>
        </button>
      </div>

      {/* 2. Container nội dung căn giữa đồng bộ 100% với Customer (max-w-[1520px]) */}
      <main data-admin-workspace={location.pathname.startsWith('/admin/') || undefined} className="max-w-[1520px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-0 pb-0 flex-1 min-h-0 flex flex-col">
        <div className={`flex flex-col lg:flex-row gap-5 items-start flex-1 min-h-0 ${useWideShopSidebar ? 'lg:gap-6' : ''}`}>
          {/* Cột trái: Sidebar điều hướng các chức năng của từng vai trò */}
          <div id="workspace-mobile-navigation" className={`${mobileMenuOpen ? 'block' : 'hidden'} ${useWideShopSidebar ? 'lg:w-[265px] lg:after:-right-3' : 'lg:w-[250px] lg:after:-right-2.5'} relative w-full lg:shrink-0 lg:h-full lg:flex lg:flex-col after:content-[''] after:pointer-events-none after:absolute after:left-3 after:right-3 after:-bottom-2.5 after:h-px after:bg-[linear-gradient(90deg,transparent,#EEDFC6_12%,#EAE4D7_88%,transparent)] lg:after:top-7 lg:after:bottom-5 lg:after:left-auto lg:after:w-px lg:after:h-auto lg:after:bg-[linear-gradient(180deg,transparent,#EEDFC6_32px,#EAE4D7_calc(100%-32px),transparent)]`}>
            <Sidebar currentUser={currentUser} onLogout={handleLogout} className={isShopWorkspace ? 'px-0 lg:h-full lg:overflow-y-auto no-scrollbar' : undefined} />
          </div>

          {/* Cột phải: Khung nội dung chính của vai trò */}
          <div ref={pageColumnRef} className={`workspace-page-column w-full flex-1 min-w-0 min-h-0 lg:px-3 pt-4 sm:pt-5 pb-5 [scrollbar-gutter:stable] flex flex-col gap-4 text-left [scrollbar-width:thin] [scrollbar-color:rgba(180,140,75,0.45)_transparent] ${isKycPage ? '' : 'lg:h-full lg:overflow-y-auto'}`}>
            <SeedDataNotice user={currentUser} />
            {currentUser?.role === 'COLLABORATOR' && !currentUser.phoneNumber?.trim() && (
              <aside className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-3 text-sm text-[#231D15]">
                <span>Hồ sơ của bạn còn thiếu số điện thoại liên hệ.</span>
                {location.pathname === '/collaborator/profile' && [null, 'profile'].includes(new URLSearchParams(location.search).get('tab')) ? (
                  <span>Chọn “Thay đổi” ở mục Số điện thoại rồi lưu hồ sơ.</span>
                ) : <button type="button" className="font-semibold text-[#805B27] underline underline-offset-4"
                  onClick={() => navigate('/collaborator/profile?tab=profile')}>
                  Bổ sung số điện thoại
                </button>}
              </aside>
            )}
            <Suspense
              fallback={
                <div className="w-full py-20 flex flex-col items-center justify-center text-[#7D715E] gap-3 animate-in fade-in duration-200">
                  <div className="w-7 h-7 border-2 border-[#C59B58] border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-semibold text-[#7D715E]">Đang tải dữ liệu chức năng...</span>
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </div>
        </div>
      </main>
      <WorkspaceMobileNavigation user={currentUser} />
    </div>
  );
}
