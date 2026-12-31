import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  User,
  Headphones,
  Shield,
  ShoppingBag,
  Store,
  X,
} from 'lucide-react';
import './shop-header.css';
import { SupportCenter } from './SupportCenter';
import { ProductSearchBox } from './ProductSearchBox';
import { ScanMSLogo } from '../common/ScanMSLogo';
import { HeaderAccountButton } from './HeaderAccountButton';
import { AccountMenu } from './AccountMenu';
import { authService, type UserProfile } from '../../services/auth.service';
import { uploadService } from '../../services/upload.service';
import { toast } from '../../utils/toast';
import { useCart } from '../../context/CartContext';
import { NotificationDropdown } from './NotificationDropdown';
import { AccountConnectionStatus } from './AccountConnectionStatus';
import { productLoginUrl } from '../../utils/login-return';
import { MarketplaceShortcuts } from '../marketplace/MarketplaceShortcuts';
import { HeaderCartPreview } from '../cart/HeaderCartPreview';

export interface PublicHeaderProps {
  showShoppingActions?: boolean;
  cartPage?: boolean;
  navigation?: ReactNode;
  layout?: 'marketplace' | 'cart' | 'standard' | 'workspace';
  sticky?: boolean;
  cartCount?: number;
  onOpenCart?: () => void;
  onOpenTracking?: () => void;
  defaultSearchQuery?: string;
  onSearchSubmit?: (query: string) => void;
  onOpenFilter?: () => void;
}

export function PublicHeader({
  showShoppingActions = true,
  cartPage = false,
  navigation,
  layout,
  sticky = true,
  cartCount,
  defaultSearchQuery = '',
  onSearchSubmit,
  onOpenFilter,
}: PublicHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const loginUrl = productLoginUrl(`${location.pathname}${location.search}${location.hash}`);
  const { totalCount } = useCart();

  const effectiveCartCount = cartCount !== undefined ? cartCount : totalCount;
  const handleCartClick = () => navigate('/cart');

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => authService.getCurrentUser());
  const [searchQuery, setSearchQuery] = useState(defaultSearchQuery);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [showOrderLoginModal, setShowOrderLoginModal] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setIsUserMenuOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!isUserMenuOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false);
        userMenuRef.current?.querySelector<HTMLButtonElement>('button[aria-controls="public-account-menu"]')?.focus();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [isUserMenuOpen]);

  useEffect(() => {
    setSearchQuery(defaultSearchQuery);
  }, [defaultSearchQuery]);

  useEffect(() => {
    const user = authService.getCurrentUser();
    setCurrentUser(user);

    const token = localStorage.getItem('token');
    if (token) {
      authService
        .getMe()
        .then((fresh) => {
          if (fresh && fresh.id) setCurrentUser(fresh);
        })
        .catch(() => {
          // Token expired or invalid
        });
    }

    const handleUserSync = () => {
      setCurrentUser(authService.getCurrentUser());
    };
    window.addEventListener('auth-user-updated', handleUserSync);
    return () => window.removeEventListener('auth-user-updated', handleUserSync);
  }, [location.pathname]);

  // Click outside listener for user dropdown menu
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearch = (value: string) => {
    const query = value.trim();
    if (onSearchSubmit) onSearchSubmit(query);
    else navigate('/search?q=' + encodeURIComponent(query));
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    if (onSearchSubmit) onSearchSubmit('');
    else if (location.pathname === '/search' || location.pathname === '/marketplace/search') {
      const params = new URLSearchParams(location.search);
      params.delete('q');
      params.delete('page');
      navigate({ pathname: location.pathname, search: params.toString() });
    }
  };

  const handleFilterClick = () => {
    if (onOpenFilter) {
      onOpenFilter();
    } else if (location.pathname !== '/search') {
      navigate('/search');
    }
  };

  const handleLogout = () => {
    setIsUserMenuOpen(false);
    authService.logout(`${location.pathname}${location.search}${location.hash}`);
  };

  const handleOrdersClick = () => {
    if (currentUser) {
      navigate('/customer/orders');
    } else {
      setShowOrderLoginModal(true);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP)');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Kích thước ảnh tối đa 5MB');
      e.target.value = '';
      return;
    }

    setUploadingAvatar(true);
    try {
      const secureUrl = await uploadService.uploadImage(file, 'scanms/avatars');
      await authService.updateAvatar(secureUrl);
      setCurrentUser(authService.getCurrentUser());
      toast.success('Cập nhật ảnh đại diện thành công!');
    } catch (err: any) {
      console.error('Lỗi tải ảnh đại diện:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Không thể tải ảnh đại diện lên');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const role = currentUser?.role;
  const isShop = role === 'SHOP_MANAGER';
  const storeName = currentUser?.stores?.[0]?.name || 'Gian Hàng Đối Tác';
  const displayRoleDetail = isShop
    ? storeName
    : role === 'SYSTEM_ADMIN'
    ? 'Tổng Quản Trị'
    : role === 'SYSTEM_MANAGER'
    ? 'Vận Hành & Tuân Thủ'
    : role === 'COLLABORATOR'
    ? currentUser?.collaboratorProfile?.tier?.name
      ? `KOL Hạng ${currentUser.collaboratorProfile.tier.name}`
      : 'KOL Đối Tác'
    : 'Khách mua sắm';
  const isMarketplace = layout === 'marketplace' || Boolean(navigation);
  const hasShortcuts = Boolean(navigation);
  const desktopNavigation = navigation ?? (showShoppingActions && !cartPage ? <MarketplaceShortcuts /> : null);

  const [supportOpen, setSupportOpen] = useState(false);
  const [supportTab,setSupportTab] = useState<string>();
  useEffect(()=>{
    const params = new URLSearchParams(location.search);
    const help = params.get('help');
    if(currentUser && (help==='new'||help==='mine')){
      setSupportTab(help);
      setSupportOpen(true);
      params.delete('help');
      navigate({pathname:location.pathname,search:params.toString()},{replace:true});
    }
  },[currentUser,location.search,location.pathname,navigate]);
  const workspaces = currentUser ? authService.getUserAvailableWorkspaces(currentUser) : [];
  const kol = workspaces.find(item => item.key === 'kol');
  const shop = workspaces.find(item => item.key === 'shop');
  const kolLabel = currentUser?.role === 'COLLABORATOR' ? 'Kênh KOL của tôi'
    : currentUser?.role === 'CUSTOMER' ? 'Trở thành KOL' : 'Kênh KOL Tiếp Thị';
  const kocLink = kol?.route ?? (currentUser?.role === 'CUSTOMER'
    ? '/customer/upgrade/kol'
    : '/login?returnUrl=' + encodeURIComponent('/collaborator/dashboard'));

  const renderTopHeader = () => (
    <div className="commerce-tools relative z-50 hidden h-12 items-center justify-between overflow-x-clip border-b border-[#eedfc6] bg-[#fffaf2] px-4 text-[13px] text-[#352516] sm:flex lg:px-10">
      {/* Left: Ecosystem links */}
      <div className="relative isolate flex h-full items-center gap-2 text-[#fff8ed] font-medium lg:gap-4 before:absolute before:inset-y-0 before:-left-12 before:-right-4 before:-z-10 before:-skew-x-12 before:bg-[#2a1e11]">
        <Link to={kocLink} className="flex items-center gap-1.5" title={kolLabel}>
          <Shield size={14} className="text-[#d4af70]" />
          <span>{kolLabel}</span>
        </Link>
        <span className="text-[#d4af70]/40 select-none mx-1">·</span>
        {shop ? (
          <Link to={shop.route} className="flex items-center gap-1.5">
            <Store size={14} className="text-[#d4af70]" />
            <span>Quản trị nhãn hàng</span>
          </Link>
        ) : (
          <button type="button" aria-haspopup="dialog" onClick={() => setSupportOpen(true)}
            className="flex cursor-pointer items-center gap-1.5 !text-[#fff8ed] hover:!text-[#ffda94]">
            <Headphones size={14} className="text-[#d4af70]" />
            Trung tâm hỗ trợ
          </button>
        )}
      </div>

      {/* Right: Utilities */}
      <div className="flex items-center gap-2 lg:gap-3.5">
        {showShoppingActions && (
          <button
            type="button"
            onClick={handleOrdersClick}
            className="inline-flex h-8 items-center gap-1.5 rounded-[5px] !bg-[rgb(197,155,88)] !border-[rgb(197,155,88)] px-2 cursor-pointer font-semibold !text-[#231D15] hover:!bg-[rgb(184,142,79)] transition-colors"
            title="Xem danh sách và tiến độ đơn hàng"
          >
            <ShoppingBag size={14} className="!text-[#231D15]" />
            <span>Đơn hàng</span>
          </button>
        )}

        <span className="text-[#d4af70]/30 select-none">|</span>

        {/* Notifications */}
        <div className="flex items-center gap-3">
          <AccountConnectionStatus userId={currentUser?.id} />
          <NotificationDropdown darkMode={false} />
        </div>

        <span className="text-[#d4af70]/30 select-none">|</span>

        {/* Account Trigger */}
        {currentUser ? (
          <div
            className="commerce-account relative z-50 flex items-center"
            ref={userMenuRef}
          >
            <HeaderAccountButton
              user={currentUser}
              role={currentUser.role}
              expanded={isUserMenuOpen}
              menuId="public-account-menu"
              detail={displayRoleDetail}
              darkMode={true}
              onClick={() => setIsUserMenuOpen((prev) => !prev)}
            />
            {isUserMenuOpen && (
              <AccountMenu
                id="public-account-menu"
                user={currentUser}
                role={currentUser.role}
                onClose={() => setIsUserMenuOpen(false)}
                onLogout={handleLogout}
                inputRef={avatarInputRef}
                onAvatarUpload={handleAvatarUpload}
                uploading={uploadingAvatar}
              />
            )}
          </div>
        ) : (
          <Link
            to={loginUrl}
            className="commerce-account group inline-flex items-center gap-2 font-bold"
          >
            <User size={14} className="text-[#d4af70]" />
            <span className="whitespace-nowrap !text-[#fff8ed] group-hover:!text-[#ffda94] group-focus-visible:!text-[#ffda94] transition-colors">Đăng nhập / Đăng ký</span>
          </Link>
        )}
      </div>
    </div>
  );

  const renderOrderLoginModal = () => {
    if (!showOrderLoginModal) return null;
    return (
      <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="relative w-full max-w-md bg-[#fffdf9] border border-[#eadbc5] rounded-2xl p-6 shadow-2xl text-left animate-in fade-in zoom-in-95 duration-150">
          <button
            type="button"
            onClick={() => setShowOrderLoginModal(false)}
            className="absolute top-4 right-4 p-1.5 rounded-full text-[#7d715e] hover:bg-[#f3efe6] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
          <div className="flex items-center gap-3.5 mb-3">
            <div className="w-11 h-11 rounded-full bg-[#fbf5eb] border border-[#eedfc6] flex items-center justify-center text-[#b88e4f] shrink-0">
              <ShoppingBag size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#1a1612]">Đăng nhập để xem Đơn hàng</h3>
              <p className="text-xs text-[#7d715e] mt-0.5">Quản lý và theo dõi tiến độ đơn hàng SCANMS</p>
            </div>
          </div>
          <p className="text-sm text-[#5c4d3c] leading-relaxed mb-6 bg-[#faf8f5] p-3.5 rounded-xl border border-[#eae4d7]">
            Vui lòng đăng nhập tài khoản của bạn để tra cứu lịch sử mua sắm, hành trình vận chuyển bưu tá GHN và yêu cầu bảo hành đổi trả sản phẩm.
          </p>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowOrderLoginModal(false)}
              className="px-4 py-2.5 rounded-full text-xs font-semibold text-[#7d715e] hover:bg-[#f3efe6] transition-colors cursor-pointer"
            >
              Để sau
            </button>
            <button
              type="button"
              onClick={() => {
                setShowOrderLoginModal(false);
                navigate('/login?returnUrl=' + encodeURIComponent('/customer/orders'));
              }}
              className="bg-[linear-gradient(135deg,#c99545,#94621f)] text-white border-0 rounded-full py-2.5 px-5 text-xs font-semibold cursor-pointer no-underline inline-flex items-center gap-2 transition-all duration-200 shadow-sm hover:-translate-y-0.5 hover:shadow-[0_8px_18px_rgba(160,105,35,0.25)]"
            >
              Đăng nhập ngay
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <header
      className={`scanms-site-header public-commerce-header ${cartPage ? 'public-commerce-header--cart' : ''} ${isMarketplace ? 'public-commerce-header--marketplace' : ''} ${sticky ? 'sticky top-0' : 'relative'} z-40`}
      data-shortcuts={hasShortcuts}
      data-shopping-actions={showShoppingActions}
    >
      {/* TẦNG 1: TOP UTILITY STRIP */}
      {renderTopHeader()}

      {/* TẦNG 2: MAIN HEADER */}
      <div className="commerce-main-row bg-[#fffaf3]/96 border-b border-[#eadbc5] py-4 sm:py-[18px] px-4 sm:px-10 shadow-[0_4px_16px_rgba(80,50,20,0.04)] relative z-40">
        <div className="commerce-main-grid grid grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 lg:gap-7 max-w-[1600px] mx-auto">
          <div className="flex items-center gap-3">
            <Link to="/marketplace" className="flex items-center gap-2 group" title="Về trang chủ Hệ Thống SCANMS">
              <ScanMSLogo size="md" darkMode={false} className="scanms-header-logo [&_.scanms-logo-subtitle]:hidden sm:[&_.scanms-logo-subtitle]:block" showSubtitle={!cartPage && !hasShortcuts} />
            </Link>
            {!hasShortcuts && <div className={`hidden sm:block h-8 w-[1px] bg-[#d4af70]/40 order-last ml-1 ${cartPage ? "" : "lg:hidden"}`} />}
            {cartPage && <h1 className="text-xl font-bold ml-2 text-[#302317]">Giỏ hàng</h1>}
          </div>

          {desktopNavigation && <div className="commerce-inline-links hidden lg:block">{desktopNavigation}</div>}
          <div className="hidden lg:flex items-center w-full">
            <ProductSearchBox
              value={searchQuery}
              onChange={setSearchQuery}
              onSearch={handleSearch}
              onClear={handleClearSearch}
              className="w-full"
            />
          </div>

          {showShoppingActions && !cartPage && (
            <div className="hidden lg:flex justify-end items-center">
              <HeaderCartPreview showCount count={effectiveCartCount} onOpenCart={handleCartClick} />
            </div>
          )}

          {/* Mobile cluster */}
          <div className="flex lg:hidden items-center justify-end gap-2">
            {!shop && <button type="button" aria-label="Trung tâm hỗ trợ" aria-haspopup="dialog" className="sm:hidden p-1.5 text-[#795A2D]" onClick={() => setSupportOpen(true)}><Headphones size={19}/></button>}
            <NotificationDropdown />
            {showShoppingActions && !cartPage && (
              <HeaderCartPreview showCount={hasShortcuts} count={effectiveCartCount} onOpenCart={handleCartClick} />
            )}
            {currentUser ? (
              <div className="relative" ref={userMenuRef}>
                <HeaderAccountButton
                  user={currentUser}
                  role={currentUser.role}
                  expanded={isUserMenuOpen}
                  menuId="public-account-menu-mobile"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                />
                {isUserMenuOpen && <AccountMenu id="public-account-menu-mobile" user={currentUser} role={currentUser.role} onClose={() => setIsUserMenuOpen(false)} onLogout={handleLogout} inputRef={avatarInputRef} onAvatarUpload={handleAvatarUpload} uploading={uploadingAvatar} />}
              </div>
            ) : (
              <Link to={loginUrl} className="p-2 text-[#302317]" aria-label="Đăng nhập">
                <User size={20} />
              </Link>
            )}
          </div>
        </div>

      </div>

      {/* Mobile Search Bar & Navigation */}
      <div className="lg:hidden px-4 pb-3 pt-2 bg-[#fffaf3] border-b border-[#eadbc5] relative z-10">
        <ProductSearchBox
          value={searchQuery}
          onChange={setSearchQuery}
          onSearch={handleSearch}
          onClear={handleClearSearch}
          onFilter={onOpenFilter || location.pathname !== '/search' ? handleFilterClick : undefined}
        />
        {navigation && <div className="mt-2 flex w-full min-w-0 max-w-full justify-start overflow-x-auto overscroll-x-contain pb-1 sm:justify-center">{navigation}</div>}
      </div>

      {/* Modal Popup Yêu Cầu Đăng Nhập Khi Bấm "Đơn hàng" */}
      {renderOrderLoginModal()}
      {supportOpen && <SupportCenter key={currentUser?.id} userId={currentUser?.id} initial={supportTab} onClose={() => {setSupportOpen(false);setSupportTab(undefined)}} />}
    </header>
  );
}
