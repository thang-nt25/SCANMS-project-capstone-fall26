import { apiCache } from '@/utils/api-cache.utils';
import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { customerService } from '@/services/customer.service';
import { notificationsService } from '@/services/notifications.service';
import { walletService } from '@/services/wallet.service';
import { kycService } from '@/services/kyc.service';

// Share only an in-flight GET or a single, very recent navigation preview.
function menuRead<T>(load: () => Promise<T>) {
  let slot: { token: string | null; revision: number; until: number; promise: Promise<T> } | undefined;
  registerPrivateCacheReset(() => { slot = undefined; });
  return (preview = false) => {
    const token = localStorage.getItem('token');
    const revision = apiCache.revision;
    if (slot && slot.token === token && slot.revision === revision && slot.until > Date.now()) {
      const { promise } = slot;
      if (!preview) void promise.then(() => {
        if (slot?.promise === promise) slot = undefined;
      }, () => {});
      return promise;
    }
    const promise = load();
    slot = { token, revision, until: Date.now() + 2000, promise };
    const clear = () => { if (slot?.promise === promise) slot = undefined; };
    void promise.then(preview ? () => window.setTimeout(clear, 2000) : clear, clear);
    return promise;
  };
}

export const menuReads = {
  orders: menuRead(() => customerService.getOrders()),
  notifications: menuRead(() => notificationsService.getNotifications('ALL', 1, 40)),
  profile: menuRead(() => customerService.getProfile()),
  addresses: menuRead(() => customerService.getAddresses()),
  wallet: menuRead(() => walletService.getMyWallet(true)),
  ledger: menuRead(() => walletService.getMyLedger(1, true, { limit: 5 })),
  upgrade: menuRead(() => kycService.getMyUpgradeStatus(true)),
};

export function previewCustomerMenu(path: string) {
  if (!localStorage.getItem('token') || location.pathname === path) return;
  switch (path) {
    case '/customer/orders': return menuReads.orders(true);
    case '/customer/notifications': return menuReads.notifications(true);
    case '/customer/profile': return Promise.all([menuReads.profile(true), menuReads.addresses(true)]);
    case '/customer/wallet': return menuReads.wallet(true);
    case '/customer/upgrade': return menuReads.upgrade(true);
    // Wishlist already shares the sidebar's live query.
  }
}
