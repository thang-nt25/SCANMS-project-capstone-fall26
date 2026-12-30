import React, { useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { authService } from '../services/auth.service';
import { toast } from '../utils/toast';

interface RoleGuardProps {
  requiredWorkspace: 'kol' | 'shop' | 'admin';
  adminOnly?: boolean;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({ requiredWorkspace, adminOnly = false }) => {
  const location = useLocation();
  const user = authService.getCurrentUser();
  const token = localStorage.getItem('token');
  const hasNotifiedRef = useRef(false);

  const availableWorkspaces = user ? authService.getUserAvailableWorkspaces(user).map((w) => w.key) : [];
  const hasWorkspace = Boolean(user && token && availableWorkspaces.includes(requiredWorkspace));
  const hasPermission = hasWorkspace && (!adminOnly || user?.role === 'SYSTEM_ADMIN');

  useEffect(() => {
    if (user && token && !hasPermission && !hasNotifiedRef.current) {
      hasNotifiedRef.current = true;
      if (requiredWorkspace === 'kol') {
        toast.error('Tài khoản của bạn chưa kích hoạt quyền Cộng tác viên tiếp thị. Vui lòng hoàn tất đăng ký nâng cấp để truy cập.');
      } else if (requiredWorkspace === 'shop') {
        toast.error('Tài khoản của bạn chưa được Quản trị viên bổ nhiệm quản lý cửa hàng.');
      } else if (requiredWorkspace === 'admin') {
        toast.error(adminOnly ? 'Chỉ Quản trị tối cao được mở chức năng này.' : 'Bạn không có quyền truy cập khu vực Quản trị hệ thống SCANMS.');
      }
    }
  }, [hasPermission, requiredWorkspace, user, token]);

  // 1. Chưa đăng nhập -> Chuyển về trang đăng nhập kèm returnTo
  if (!user || !token) {
    return <Navigate to={`/login?role=${requiredWorkspace}&redirect=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`} replace />;
  }

  // 2. Không có quyền -> Chuyển hướng đúng workspace của tài khoản đang đăng nhập
  if (!hasPermission) {
    if (hasWorkspace && adminOnly) return <Navigate to="/admin/analytics" replace />;
    if (user.role === 'COLLABORATOR') return <Navigate to="/collaborator/dashboard" replace />;
    if (user.role === 'SYSTEM_MANAGER' || user.role === 'SYSTEM_ADMIN') {
      return <Navigate to="/admin/analytics" replace />;
    }
    if (user.role === 'SHOP_MANAGER') return <Navigate to="/merchant/dashboard" replace />;
    if (requiredWorkspace === 'kol' || requiredWorkspace === 'shop') {
      return <Navigate to="/customer/upgrade" replace />;
    }
    return <Navigate to="/customer/orders" replace />;
  }

  return <Outlet />;
};
