import { useEffect, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Ticket, ArrowRight,
  Bell,
  CheckCheck,
  Loader2,
  Package,
} from 'lucide-react';
import type {
  AppNotification,
  NotificationCategory,
} from '../../services/notifications.service';
import { CustomerNotificationCard } from './CustomerNotificationCard';

type SpecificCategory = Exclude<NotificationCategory, 'ALL'>;
interface CustomerNotificationsTabProps {
  items: AppNotification[];
  loading: boolean;
  category: NotificationCategory;
  unreadCount: number;
  categoryUnread: Record<SpecificCategory, number>;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  onSelectCategory: (category: NotificationCategory) => void;
  onOpen: (notification: AppNotification) => Promise<void>;
  onMarkRead: (
    event: MouseEvent,
    notification: AppNotification,
  ) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onLoadMore: () => void;
  onRetry: () => void;
  getCategory: (type: string) => SpecificCategory;
}

const categories = [
  { key: 'ALL', label: 'Tất cả', icon: Bell },
  { key: 'ORDER', label: 'Đơn hàng', icon: Package },
  { key: 'PROMOTION', label: 'Ưu đãi', icon: Ticket },
  { key: 'SYSTEM', label: 'Hệ thống', icon: Bell },
] as const;
export function CustomerNotificationsTab({
  items,
  loading,
  category,
  unreadCount,
  categoryUnread,
  error,
  hasMore,
  loadingMore,
  onSelectCategory,
  onOpen,
  onMarkRead,
  onMarkAllRead,
  onLoadMore,
  onRetry,
  getCategory,
}: CustomerNotificationsTabProps) {
  const [markingAll, setMarkingAll] = useState(false);
  const [markingIds, setMarkingIds] = useState<string[]>([]);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const visible = onlyUnread ? items.filter(item => !item.isRead) : items;
  const { label: title, icon: HeadingIcon } = categories.find(c => c.key === category) ?? categories[0];

  const unreadHere = category === 'ALL' ? unreadCount : categoryUnread[category];
  const seekUnread = onlyUnread && !visible.length && unreadHere > 0 && hasMore;
  useEffect(() => {
    if (seekUnread && !loading && !loadingMore && !error) onLoadMore();
  }, [seekUnread, loading, loadingMore, error, onLoadMore]);

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await onMarkAllRead();
    } finally {
      setMarkingAll(false);
    }
  };
  const markRead = async (event: MouseEvent, item: AppNotification) => {
    setMarkingIds((ids) => [...ids, item.id]);
    try {
      await onMarkRead(event, item);
    } finally {
      setMarkingIds((ids) => ids.filter((id) => id !== item.id));
    }
  };

  return (
    <section
      className="customer-notifications @container/notifications grid gap-[14px] w-full max-w-[1200px] min-w-0 text-left text-[#1A1612] max-md:pb-[64px]"
      aria-label="Thông báo"
    >
      <div className="customer-notification-filters">
        <header>
          <h1 aria-live="polite"><HeadingIcon aria-hidden="true" />{title}</h1>
          <label>
            <input type="checkbox" checked={onlyUnread} onChange={e => setOnlyUnread(e.target.checked)} />
            Chỉ hiện chưa đọc
          </label>
          <button type="button" aria-label="Đánh dấu tất cả thông báo đã đọc"
            disabled={!unreadCount || markingAll || loading} onClick={() => void markAll()}>
            {markingAll ? <Loader2 size={17} className="animate-spin" /> : <CheckCheck size={17} />}
            Đọc tất cả
          </button>
        </header>
        <nav aria-label="Lọc thông báo">
          {categories.map(({ key, label, icon: Icon }) => {
            const unread = key === 'ALL' ? unreadCount : categoryUnread[key];
            const isActive = category === key;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={isActive}
                onClick={() => onSelectCategory(key)}
              >
                <Icon size={16} aria-hidden="true" className={`shrink-0 ${isActive ? 'text-[#B88E4F]' : 'text-[#7D715E]'}`} />
                <span className="whitespace-nowrap">{label}</span>
                {unread > 0 && (
                  <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center px-1 rounded-full bg-[#F3EFE6] text-[#7D715E] text-[10px] tabular-nums font-semibold">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {loading ? (
        <div className="flex flex-col items-center gap-[10px] py-[32px] px-[12px] border border-[#EAE4D7] rounded-[12px] bg-white text-[#B88E4F] text-center" role="status">
          <Loader2 size={26} className="animate-spin" />
          <p className="m-0 text-[11px] text-[#7D715E] leading-[1.6]">Đang tải thông báo…</p>
        </div>
      ) : error && items.length === 0 ? (
        <div className="flex flex-col items-center gap-[10px] py-[32px] px-[12px] border border-[#EAE4D7] rounded-[12px] bg-white text-center" role="alert">
          <Bell size={25} className="text-[#DC2626]" />
          <p className="m-0 text-[11px] text-[#7D715E] leading-[1.6]">{error}</p>
          <button type="button" className="inline-flex items-center justify-center gap-[6px] p-[7px_10px] border border-[#EEDFC6] rounded-[7px] bg-[#FBF5EB] text-[#1A1612] text-[11px] font-[500] leading-[1.4] hover:border-[#C59B58] transition cursor-pointer active:scale-[0.96]" onClick={onRetry}>
            Thử tải lại
          </button>
        </div>
      ) : onlyUnread && !visible.length ? (
        <div className="bg-white text-center text-sm p-5 rounded-lg" role="status">
          {seekUnread ? (error ? 'Chưa tải được tin chưa đọc.' : 'Đang tìm thông báo chưa đọc…') : 'Không còn thông báo chưa đọc trong mục này.'}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-[10px] py-[32px] px-[12px] border border-[#EAE4D7] rounded-[12px] bg-white text-center">
          <span className="grid place-items-center shrink-0 w-[40px] h-[40px] rounded-[11px] bg-[#FBF5EB] text-[#B88E4F]">
            <Bell size={24} />
          </span>
          <h2 className="m-0 font-inherit text-[15px] font-[600] text-[#1A1612]">Chưa có thông báo</h2>
          <p className="m-0 text-[11px] text-[#7D715E] leading-[1.6] break-words">Các cập nhật mới trong mục này sẽ xuất hiện tại đây.</p>
          {category === 'ORDER' && (
            <Link to="/marketplace" className="inline-flex items-center justify-center gap-[6px] min-h-[30px] p-[6px_9px] border border-[#EEDFC6] rounded-[7px] bg-[#FBF5EB] text-[#1A1612] text-[10px] font-[500] hover:border-[#C59B58] transition cursor-pointer mt-1 no-underline active:scale-[0.96]">
              Khám phá sản phẩm <ArrowRight size={13} className="text-[#B88E4F]" />
            </Link>
          )}
        </div>
      ) : (
        <div className="customer-notification-list grid min-w-0 @container border border-[#EAE4D7] rounded-xl overflow-hidden bg-white shadow-2xs">
          {visible.map((item) => (
            <CustomerNotificationCard key={item.id} item={item}
              category={getCategory(item.type)} busy={markingIds.includes(item.id) || markingAll}
              onOpen={() => void onOpen(item)}
              onMarkRead={(event) => void markRead(event, item)} />
          ))}
        </div>
      )}
      {!loading && items.length > 0 && error && (
        <div className="flex items-center justify-between flex-wrap gap-[8px] p-[10px_12px] border border-[#EAE4D7] rounded-[9px] bg-white text-[#7D715E] text-[11px]" role="alert">
          <span className="break-words">{error}</span>
          <button type="button" className="inline-flex items-center justify-center gap-[6px] p-[7px_10px] border border-[#EEDFC6] rounded-[7px] bg-[#FBF5EB] text-[#DC2626] text-[11px] font-[500] leading-[1.4] hover:border-[#C59B58] cursor-pointer" onClick={onRetry}>Thử lại</button>
        </div>
      )}
      {!loading && items.length > 0 && hasMore && (!onlyUnread || visible.length < unreadHere) && !seekUnread && (
        <div className="flex justify-center">
          <button
            type="button"
            className="inline-flex items-center justify-center gap-[6px] min-h-[32px] p-[7px_10px] border border-[#EEDFC6] rounded-[7px] bg-white text-[#1A1612] text-[11px] font-[500] leading-[1.4] hover:border-[#C59B58] transition cursor-pointer disabled:opacity-55 disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-[#B88E4F] focus-visible:outline-offset-2"
            disabled={loadingMore}
            onClick={onLoadMore}
          >
            {loadingMore && <Loader2 size={14} className="animate-spin text-[#B88E4F]" />}
            {loadingMore ? 'Đang tải…' : 'Xem thông báo cũ hơn'}
          </button>
        </div>
      )}
    </section>
  );
}
