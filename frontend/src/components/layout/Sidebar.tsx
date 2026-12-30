import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { useState, useEffect, useRef } from 'react';
import { AccountAvatar } from './AccountAvatar';
import { Link, useLocation } from 'react-router-dom';
import { LogIn, LogOut, Store, Camera, Loader2, Edit2 } from 'lucide-react';
import { NAVIGATION_BY_ROLE } from '../../config/navigation.config';
import { authService, type UserProfile } from '../../services/auth.service';
import { uploadService } from '../../services/upload.service';
import { orderService } from '../../services/order.service';
import { productService, shopCatalogQuery } from '../../services/product.service';
import { notificationsService } from '../../services/notifications.service';
import { toast } from '../../utils/toast';
import { handleRouteHover, cancelRouteHover, prewarmCoreRoutes } from '../../utils/route-preloader.utils';
import { useCustomerWishlist } from '../../hooks/useCustomerWishlist';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { getChatSocket } from '../../services/chat-socket.service';
import './admin-sidebar.css';

export interface SidebarProps {
  currentUser: UserProfile | null;
  onLogout: () => void;
  className?: string;
}

// Module-level cache to eliminate redundant background polling on routine page switches
let cachedPendingOrdersCount: number | null = null;
let cachedPendingOrdersTime = 0;
let cachedUnreadNotifs: { ORDER?: number; PROMOTION?: number; SYSTEM?: number } = {};
let cachedUnreadNotifsTime = 0;
registerPrivateCacheReset(() => { cachedPendingOrdersCount = null; cachedPendingOrdersTime = 0; cachedUnreadNotifs = {}; cachedUnreadNotifsTime = 0; });

export function Sidebar({ currentUser, onLogout, className = '' }: SidebarProps) {
  const location = useLocation();
  const currentPath = location.pathname;

  const [activeWs, setActiveWs] = useState(() => authService.getActiveWorkspace());
  const [uploading, setUploading] = useState(false);
  const wishlistInventory = useCustomerWishlist(currentPath.startsWith('/customer') ? currentUser?.id : undefined);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleWsChange = () => {
      setActiveWs(authService.getActiveWorkspace());
    };
    window.addEventListener('scanms_workspace_changed', handleWsChange);
    window.addEventListener('storage', handleWsChange);
    return () => {
      window.removeEventListener('scanms_workspace_changed', handleWsChange);
      window.removeEventListener('storage', handleWsChange);
    };
  }, []);

  const role = (() => {
    if (currentPath.startsWith('/customer')) return 'CUSTOMER';
    if (currentPath.startsWith('/merchant') || currentPath.startsWith('/shop')) {
      return currentUser?.role === 'SHOP_MANAGER' ? 'SHOP_MANAGER' : (currentUser?.role || 'COLLABORATOR');
    }
    if (currentPath.startsWith('/collaborator')) return 'COLLABORATOR';
    if (currentPath.startsWith('/admin')) {
      return currentUser?.role === 'SYSTEM_MANAGER' ? 'SYSTEM_MANAGER' : 'SYSTEM_ADMIN';
    }
    if (activeWs === 'shop') return 'SHOP_MANAGER';
    if (activeWs === 'kol') return 'COLLABORATOR';
    if (activeWs === 'customer') return 'CUSTOMER';
    if (activeWs === 'admin') {
      return currentUser?.role === 'SYSTEM_MANAGER' ? 'SYSTEM_MANAGER' : 'SYSTEM_ADMIN';
    }
    return currentUser?.role || 'COLLABORATOR';
  })();

  useEffect(() => {
    return prewarmCoreRoutes(role);
  }, [role]);

  const [pendingOrdersCount, setPendingOrdersCount] = useState<number | null>(null);
  const [unreadNotifs, setUnreadNotifs] = useState<{ ORDER?: number; PROMOTION?: number; SYSTEM?: number }>({});
  const storeId = localStorage.getItem('current_store_id') || currentUser?.storeId || currentUser?.stores?.[0]?.id;
  const catalogClient = useQueryClient();
  const warmRoute = (path: string) => {
    handleRouteHover(path);
    if (path === '/merchant/products' && role === 'SHOP_MANAGER' && currentUser?.id && currentPath !== path) {
      void catalogClient.prefetchQuery(shopCatalogQuery(currentUser.id, localStorage.getItem('current_store_id') || undefined));
    }
  };
  const { data: productCount } = useQuery({
    queryKey: ['shop-product-count', storeId],
    enabled: role === 'SHOP_MANAGER' && Boolean(storeId),
    queryFn: async () => {
      const result = await productService.getProducts({ storeId, limit: 1 }, true);
      return result.pagination?.total ?? null;
    },
    staleTime: 30000,
  });
  const { data: unreadCustomerMessages, refetch: refreshCustomerMessages } = useQuery({
    queryKey: ['customer-chat-unread', currentUser?.id, role],
    enabled: role === 'SHOP_MANAGER' && Boolean(currentUser?.id),
    queryFn: async () => {
      const response = await api.get('/chat/unread-count', { params: { scope: 'customer' }, headers: { 'x-skip-cache': '1' } });
      const count = response?.data?.data ?? response?.data ?? response;
      if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) throw new Error('Invalid unread chat count');
      return count;
    },
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
  useEffect(() => {
    if (role !== 'SHOP_MANAGER' || !currentUser?.id) return;
    const socket = getChatSocket();
    const refresh = () => { void refreshCustomerMessages(); };
    socket.on('new_message', refresh);
    socket.on('messages_read', refresh);
    window.addEventListener('scanms_chat_read', refresh);
    return () => {
      socket.off('new_message', refresh);
      socket.off('messages_read', refresh);
      window.removeEventListener('scanms_chat_read', refresh);
    };
  }, [role, currentUser?.id, refreshCustomerMessages]);

  useEffect(() => {
    let mounted = true;
    const now = Date.now();
    if (role === 'SHOP_MANAGER' && currentUser?.role === 'SHOP_MANAGER') {
      if (cachedPendingOrdersCount !== null && now - cachedPendingOrdersTime < 30000) {
        setPendingOrdersCount(cachedPendingOrdersCount);
      } else {
        orderService
          .getMyStoreOrders({ status: 'PENDING', limit: 1 }, true)
          .then((res) => {
            if (mounted && res?.pagination?.total !== undefined) {
              cachedPendingOrdersCount = res.pagination.total;
              cachedPendingOrdersTime = Date.now();
              setPendingOrdersCount(res.pagination.total);
            }
          })
          .catch(() => {});
      }
    }

    if (Object.keys(cachedUnreadNotifs).length > 0 && now - cachedUnreadNotifsTime < 30000) {
      setUnreadNotifs(cachedUnreadNotifs);
    } else {
      notificationsService
        .getUnreadDetails()
        .then((res) => {
          if (mounted && res?.categoryUnreadCounts) {
            cachedUnreadNotifs = res.categoryUnreadCounts;
            cachedUnreadNotifsTime = Date.now();
            setUnreadNotifs(res.categoryUnreadCounts);
          }
        })
        .catch(() => {});
    }

    const handleOrderUpdate = () => {
      if (role === 'SHOP_MANAGER' && currentUser?.role === 'SHOP_MANAGER') {
        orderService
          .getMyStoreOrders({ status: 'PENDING', limit: 1 }, true)
          .then((res) => {
            if (mounted && res?.pagination?.total !== undefined) {
              setPendingOrdersCount(res.pagination.total);
            }
          })
          .catch(() => {});
      }
    };
    window.addEventListener('scanms_order_updated', handleOrderUpdate);
    window.addEventListener('scanms_notification_received', handleOrderUpdate);
    const syncOrderCount = (event: Event) => {
      if (role !== 'SHOP_MANAGER') return;
      const pending = (event as CustomEvent<{ pending?: number }>).detail?.pending;
      if (typeof pending !== 'number' || !Number.isFinite(pending) || pending < 0) return;
      cachedPendingOrdersCount = pending;
      cachedPendingOrdersTime = Date.now();
      if (mounted) setPendingOrdersCount(pending);
    };
    window.addEventListener('scanms_shop_orders_refreshed', syncOrderCount);

    return () => {
      mounted = false;
      window.removeEventListener('scanms_order_updated', handleOrderUpdate);
      window.removeEventListener('scanms_notification_received', handleOrderUpdate);
      window.removeEventListener('scanms_shop_orders_refreshed', syncOrderCount);
    };
  }, [role]);

  const getItemBadge = (path: string, staticBadge?: string) => {
    if (path === '/customer/wishlist') {
      return !wishlistInventory.loading && !wishlistInventory.error
        ? { text: String(wishlistInventory.count), isHighlight: false }
        : null;
    }
    if (staticBadge) {
      return { text: staticBadge, isHighlight: false };
    }
    if (path === '/merchant/orders') {
      if (pendingOrdersCount !== null && pendingOrdersCount > 0) {
        return { text: String(pendingOrdersCount), isHighlight: true };
      }
      if (unreadNotifs.ORDER && unreadNotifs.ORDER > 0) {
        return { text: String(unreadNotifs.ORDER), isHighlight: true };
      }
    }
    if (path === '/merchant/products') {
      if (productCount != null) {
        return { text: String(productCount), isHighlight: true };
      }
    }
    if (path === '/merchant/customer-messages') {
      if (unreadCustomerMessages && unreadCustomerMessages > 0) {
        return { text: String(unreadCustomerMessages), isHighlight: false };
      }
    }
    if (path === '/customer/orders') {
      if (unreadNotifs.ORDER && unreadNotifs.ORDER > 0) {
        return { text: String(unreadNotifs.ORDER), isHighlight: true };
      }
    }
    if (path === '/customer/notifications') {
      const totalCustomerUnread = (unreadNotifs.ORDER || 0) + (unreadNotifs.PROMOTION || 0) + (unreadNotifs.SYSTEM || 0);
      if (totalCustomerUnread > 0) {
        return { text: String(totalCustomerUnread), isHighlight: true };
      }
    }
    return null;
  };

  const navConfig = NAVIGATION_BY_ROLE[role] || NAVIGATION_BY_ROLE.COLLABORATOR;
  const isLinkActive = (path: string) => {
    if (path.startsWith('/customer')) {
      if (path === '/customer/orders') {
        return (
          currentPath === '/customer' ||
          currentPath === '/customer/portal' ||
          currentPath === '/customer/orders' ||
          currentPath.startsWith('/customer/orders/')
        );
      }
      return currentPath === path || currentPath.startsWith(`${path}/`);
    }

    if (path === '/' || path === '/collaborator/dashboard') {
      return currentPath === '/' || currentPath === '/collaborator/dashboard';
    }

    if (path === '/collaborator/marketing') {
      return (
        currentPath.startsWith('/collaborator/marketing') ||
        currentPath.startsWith('/collaborator/referral-links') ||
        currentPath.startsWith('/collaborator/links') ||
        currentPath.startsWith('/collaborator/media-hub') ||
        currentPath.startsWith('/collaborator/coupons') ||
        currentPath.startsWith('/collaborator/samples') ||
        currentPath.startsWith('/collaborator/sample-requests')
      );
    }

    if (path === '/collaborator/collaboration') {
      return (
        currentPath.startsWith('/collaborator/collaboration') ||
        currentPath.startsWith('/collaborator/sample-requests') ||
        currentPath.startsWith('/collaborator/messages') ||
                currentPath === '/chat'
      );
    }

    if (path === '/collaborator/profile') {
      return (
        currentPath.startsWith('/collaborator/profile') ||
        currentPath.startsWith('/collaborator/kyc') ||
        currentPath.startsWith('/collaborator/social-channels') ||
        currentPath.startsWith('/collaborator/tiers') ||
        currentPath.startsWith('/collaborator/leaderboard') ||
        currentPath.startsWith('/collaborator/bonus-progress')
      );
    }

    if (path === '/merchant/kol-hub') {
      return (
        currentPath.startsWith('/merchant/kol-hub') ||
        currentPath.startsWith('/merchant/sample-requests') ||
        currentPath.startsWith('/merchant/kol-recommendations') ||
        currentPath.startsWith('/merchant/collaborators') ||
        currentPath.startsWith('/merchant/messages')
      );
    }

    if (path === '/merchant/promotions') {
      return (
        currentPath.startsWith('/merchant/promotions') ||
        currentPath.startsWith('/merchant/coupons') ||
        currentPath.startsWith('/merchant/commission-rules') ||
        currentPath.startsWith('/merchant/referral-links') ||
        currentPath.startsWith('/merchant/campaigns')
      );
    }

    if (path === '/admin/affiliate-oversight') {
      return (
        currentPath.startsWith('/admin/affiliate-oversight') ||
        currentPath.startsWith('/admin/referral-links') ||
        currentPath.startsWith('/admin/coupons')
      );
    }

    if (path === '/admin/analytics') {
      return (
        currentPath.startsWith('/admin/analytics') ||
        currentPath.startsWith('/admin/leaderboard') ||
        currentPath.startsWith('/admin/kol-recommendations')
      );
    }

    if (path === '/admin/users') {
      return (
        currentPath.startsWith('/admin/users') ||
        currentPath.startsWith('/merchant/kyc-approval')
      );
    }

    if (path === '/admin/fraud-sentinel') {
      return (
        currentPath.startsWith('/admin/fraud-sentinel') ||
        currentPath.startsWith('/merchant/fraud-sentinel') ||
        currentPath.startsWith('/merchant/ai-fraud')
      );
    }

    if (path === '/admin/audit-logs') {
      return (
        currentPath.startsWith('/admin/audit-logs') ||
        currentPath.startsWith('/admin/audit') ||
        currentPath.startsWith('/merchant/audit-logs')
      );
    }

    if (path === '/customer/profile') {
      return (
        currentPath.startsWith('/customer/profile') ||
        currentPath.startsWith('/customer/addresses') ||
        currentPath.startsWith('/customer/security')
      );
    }

    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  const displayName = role === 'SHOP_MANAGER'
    ? currentUser?.stores?.[0]?.name || currentUser?.fullName || 'Gian Hàng Của Bạn'
    : currentUser?.fullName || currentUser?.email || (role === 'CUSTOMER' ? 'Khách Hàng' : 'Đối Tác Tiếp Thị');

  const editProfilePath = role === 'SHOP_MANAGER'
    ? '/merchant/settings'
    : role === 'SYSTEM_ADMIN' || role === 'SYSTEM_MANAGER'
    ? '/admin/profile'
    : role === 'CUSTOMER'
    ? '/customer/profile'
    : '/collaborator/profile';

  const editProfileLabel = role === 'SHOP_MANAGER'
    ? 'Cài đặt cửa hàng'
    : role === 'SYSTEM_ADMIN' || role === 'SYSTEM_MANAGER'
    ? 'Hồ sơ cá nhân'
    : 'Sửa Hồ Sơ';

  return (
    <aside
      data-workspace-role={role}
      className={`workspace-sidebar workspace-sidebar-compact ${role === 'SYSTEM_ADMIN' ? 'admin-sidebar' : ''} w-full shrink-0 ${className ? className : 'px-3.5 lg:w-[250px]'} pt-4 sm:pt-5 pb-3.5 lg:h-full text-left select-none flex flex-col gap-2.5 z-30`}
    >
      {/* Hidden file input for avatar upload */}
      <input
        type="file"
        ref={avatarInputRef}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;

          if (!file.type.startsWith('image/')) {
            toast.error('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP)');
            return;
          }

          if (file.size > 5 * 1024 * 1024) {
            toast.error('Kích thước ảnh tối đa 5MB');
            return;
          }

          setUploading(true);
          try {
            const secureUrl = await uploadService.uploadImage(file, 'scanms/avatars');
            await authService.updateAvatar(secureUrl);
            toast.success('Cập nhật ảnh đại diện thành công!');
          } catch (err: any) {
            console.error('Lỗi tải ảnh đại diện:', err);
            toast.error(err?.response?.data?.message || err?.message || 'Không thể tải ảnh đại diện lên');
          } finally {
            setUploading(false);
            e.target.value = '';
          }
        }}
        accept="image/png,image/jpeg,image/webp,image/jpg"
        className="hidden"
      />

      {/* User Identity Header (SCANMS UI Reference Style matching Customer) */}
      <div className={`flex items-center gap-3 ${className.includes('px-0') ? 'px-0' : 'px-2'} py-1 pb-3 border-b border-[#EAE4D7]/70`}>
        <div className="relative shrink-0 group">
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
            disabled={uploading}
            className="w-11 h-11 rounded-full border border-[#EAE4D7] overflow-hidden bg-[#FAF8F5] flex items-center justify-center text-[#8C6226] font-bold text-base select-none relative cursor-pointer group-hover:opacity-90 transition shadow-2xs"
            title="Bấm vào để tải/đổi ảnh đại diện"
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 text-[#B88E4F] animate-spin" />
            ) : (
              <AccountAvatar user={currentUser} name={displayName} useShopLogo={role === 'SHOP_MANAGER'} />
            )}
            {!uploading && (
              <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Camera className="w-3.5 h-3.5 text-white drop-shadow" />
              </div>
            )}
          </button>
        </div>

        <div className="min-w-0 flex-1 text-left">
          <strong className="block text-sm font-bold text-[#1A1612] truncate leading-tight" title={displayName}>
            {displayName}
          </strong>
          <Link
            to={editProfilePath}
            className="inline-flex items-center gap-1 text-[11px] text-[#7D715E] hover:text-[#C59B58] transition-colors mt-0.5 cursor-pointer font-normal"
          >
            <Edit2 className="w-3 h-3 text-[#7D715E]" />
            <span>{editProfileLabel}</span>
          </Link>
        </div>
      </div>

      {/* SCANMS UI Reference Minimalist Navigation List */}
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 pt-1 text-xs sm:text-[13px] overflow-y-auto no-scrollbar" aria-label="Menu chức năng">
        {navConfig.items.map((item, index) => {
          const active = isLinkActive(item.path);
          const Icon = item.icon;
          const badge = getItemBadge(item.path, item.badge);
          const isNewGroup = index > 0 && item.group !== undefined && navConfig.items[index - 1]?.group !== item.group;

          return (
            <div key={item.path} className="flex shrink-0 flex-col">
              {isNewGroup && (
                <div className="sidebar-nav-separator mx-2 my-1.5 h-px bg-[#EAE4D7]/40" aria-hidden="true" />
              )}
              <Link
                to={item.path}
                onMouseEnter={() => warmRoute(item.path)}
                onMouseLeave={cancelRouteHover}
                onFocus={() => warmRoute(item.path)}
                onBlur={cancelRouteHover}
                aria-current={active ? 'page' : undefined}
                className={`sidebar-nav-link group flex items-center gap-2.5 px-3 rounded-xl text-xs sm:text-[13px] min-h-[38px] py-2 transition-all duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#FAF5EB] text-[#B88E4F] font-bold border-l-[3px] border-l-[#C59B58] border-y border-r border-[#EEDFC6] shadow-2xs'
                    : 'text-[#4A3F33] hover:bg-[#FAF8F5] hover:text-[#B88E4F] font-medium border-l-[3px] border-l-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    active ? 'text-[#B88E4F]' : 'text-[#7D715E] group-hover:text-[#B88E4F]'
                  }`}
                />
                <span className="flex-1 truncate tracking-tight">{item.label}</span>
                {badge && (
                  <span
                    title={item.path === '/merchant/products' ? 'Tổng số sản phẩm' : undefined}
                    className={item.path === '/merchant/orders' || item.path === '/merchant/products'
                      ? 'ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[6px]! border border-[#EEDFC6] bg-[#FBF5EB] px-1.5 text-xs font-semibold leading-none text-[#805018] tabular-nums'
                      : `ml-auto text-[10px] font-bold font-mono tabular-nums px-1.5 py-0.5 rounded-full shrink-0 transition-transform ${
                      badge.isHighlight
                        ? 'bg-[#C59B58] text-white shadow-2xs'
                        : 'bg-[#F3EFE6] text-[#7D715E] border border-[#EAE4D7]'
                    }`}
                  >
                    {badge.text}
                  </span>
                )}
              </Link>
            </div>
          );
        })}
      </nav>

      <div className="sidebar-footer mt-auto flex shrink-0 flex-col gap-1 border-t border-[#EAE4D7] pt-3 text-xs sm:text-[13px]!">
        {currentUser ? (
          <>
            {/* Cổng Mua Sắm Link */}
            <Link
              to="/marketplace"
              className="group flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 [font-size:inherit] font-medium text-[#4A3F33] hover:text-[#B88E4F] hover:bg-[#FAF8F5] transition-all duration-150 cursor-pointer"
              title="Quay lại Cổng Mua Sắm SCANMS"
              aria-label="Quay lại Cổng Mua Sắm SCANMS"
            >
              <Store className="w-4 h-4 shrink-0 text-[#7D715E] group-hover:text-[#B88E4F] transition-colors" aria-hidden="true" />
              <span className="flex-1 truncate tracking-tight">Cổng Mua Sắm</span>
            </Link>

            {/* Đăng xuất */}
            <button
              type="button"
              onClick={onLogout}
              className="group flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left [font-size:inherit] font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-all duration-150 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0 text-rose-500 transition-colors" />
              <span className="flex-1 truncate tracking-tight font-semibold">Đăng xuất</span>
            </button>
          </>
        ) : (
          <Link
            to="/login"
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold bg-[#C59B58] hover:bg-[#B88E4F] text-white transition cursor-pointer text-center w-full shadow-2xs"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span>Đăng nhập</span>
          </Link>
        )}
      </div>
    </aside>
  );
}
