export type DemoLoginRole = 'customer' | 'kol' | 'shop' | 'manager' | 'admin';

export interface DemoAccountDetail {
  id: string;
  name: string;
  email: string;
  password: string;
  role: DemoLoginRole;
  badge: string;
}

export const ALL_DEMO_ACCOUNTS: Record<DemoLoginRole, DemoAccountDetail[]> = {
  admin: [
    {
      id: 'admin-thang',
      name: 'Quản trị viên SCANMS',
      email: 'admin@scanms.vn',
      password: 'Admin@123456',
      role: 'admin',
      badge: 'Quản trị tối cao · Toàn quyền',
    },
  ],
  manager: [
    {
      id: 'manager-trang',
      name: 'Lê Thu Trang',
      email: 'manager@scanms.vn',
      password: 'Manager@123456',
      role: 'manager',
      badge: 'Vận hành hệ thống · Duyệt xác minh',
    },
  ],
  shop: [
    {
      id: 'shop-sora',
      name: 'Nguyễn Văn Minh',
      email: 'manager.sora@scanms.vn',
      password: 'Shop@123456',
      role: 'shop',
      badge: 'Sora Skincare (Kho Tân Bình)',
    },
    {
      id: 'shop-aura',
      name: 'Trần Thị Mai',
      email: 'manager.aura@scanms.vn',
      password: 'Shop@123456',
      role: 'shop',
      badge: 'Aura Apparel (Kho Bình Thạnh)',
    },
    {
      id: 'shop-greenbio',
      name: 'Lê Hoàng Nam',
      email: 'manager.greenbio@scanms.vn',
      password: 'Shop@123456',
      role: 'shop',
      badge: 'GreenBio Health (Kho Quận 7)',
    },
    {
      id: 'shop-lumiere',
      name: 'Vũ Tuấn Kiệt',
      email: 'manager.lumiere@scanms.vn',
      password: 'Shop@123456',
      role: 'shop',
      badge: 'Lumière Living (Kho Thủ Đức)',
    },
  ],
  kol: [
    {
      id: 'kol-bronze',
      name: 'Lê Hoàng Yến Nhi',
      email: 'kol.bronze@scanms.vn',
      password: 'Kol@123456',
      role: 'kol',
      badge: 'Hạng Đồng (10%) · 25K Theo dõi',
    },
    {
      id: 'kol-silver',
      name: 'Vũ Thanh Huyền',
      email: 'kol.silver@scanms.vn',
      password: 'Kol@123456',
      role: 'kol',
      badge: 'Hạng Bạc (11%) · 85K Theo dõi',
    },
    {
      id: 'kol-gold',
      name: 'Bùi Minh Anh',
      email: 'kol.gold@scanms.vn',
      password: 'Kol@123456',
      role: 'kol',
      badge: 'Hạng Vàng (12%) · 280K Theo dõi',
    },
    {
      id: 'kol-diamond',
      name: 'Dương Tuấn Anh',
      email: 'kol.diamond@scanms.vn',
      password: 'Kol@123456',
      role: 'kol',
      badge: 'Hạng Kim Cương (13%) · 650K Theo dõi',
    },
  ],
  customer: [
    {
      id: 'customer-an',
      name: 'Trần An',
      email: 'customer.an@scanms.vn',
      password: 'Customer@123456',
      role: 'customer',
      badge: 'Mua qua liên kết · Ví mua sắm',
    },
    {
      id: 'customer-binh',
      name: 'Lê Bình',
      email: 'customer.binh@scanms.vn',
      password: 'Customer@123456',
      role: 'customer',
      badge: 'Tài khoản mới · Ví 2,5Tr',
    },
  ],
};

// Local development only. Production builds discard the credential branch.
export function getDemoLogin(role: DemoLoginRole): { identifier: string; password: string } | null {
  if (!import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'true') return null;
  // Vite replaces explicit env properties; never mix a configured identifier
  // with a fallback password belonging to a different account.
  const accounts = {
    customer: { identifier: import.meta.env.VITE_DEMO_CUSTOMER_IDENTIFIER, password: import.meta.env.VITE_DEMO_CUSTOMER_PASSWORD },
    kol: { identifier: import.meta.env.VITE_DEMO_KOL_IDENTIFIER, password: import.meta.env.VITE_DEMO_KOL_PASSWORD },
    shop: { identifier: import.meta.env.VITE_DEMO_SHOP_IDENTIFIER, password: import.meta.env.VITE_DEMO_SHOP_PASSWORD },
    manager: { identifier: import.meta.env.VITE_DEMO_MANAGER_IDENTIFIER, password: import.meta.env.VITE_DEMO_MANAGER_PASSWORD },
    admin: { identifier: import.meta.env.VITE_DEMO_ADMIN_IDENTIFIER, password: import.meta.env.VITE_DEMO_ADMIN_PASSWORD },
  };
  const account = accounts[role];
  const identifier = account?.identifier?.trim();
  return identifier ? { identifier, password: account?.password || '' } : null;
}
