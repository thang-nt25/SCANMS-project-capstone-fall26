import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Store, Search, MessageSquare } from 'lucide-react';
import { Modal } from '../ui/Modal';
import api from '../../services/api';
import './contact-store.css';

type Shop = { id: string; name: string; logoUrl?: string; category?: string };
const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

function ShopLogo({ shop }: { shop: Shop }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="contact-logo" aria-hidden="true">
      {shop.logoUrl && !failed ? (
        <img src={shop.logoUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        shop.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((word) => word[0])
          .join('')
          .toUpperCase()
      )}
    </span>
  );
}

export function ContactStoreDialog({
  onClose,
  onChat,
}: {
  onClose: () => void;
  onChat: (shop: Shop) => void;
}) {
  const [search, setSearch] = useState('');
  const shops = useQuery({
    queryKey: ['support-store-picker'],
    staleTime: 60000,
    queryFn: async () => {
      const response = await api.get('/stores/marketplace');
      const rows = response?.data?.data ?? response?.data ?? response;
      if (!Array.isArray(rows)) throw new Error('Không tải được cửa hàng');
      return rows as Shop[];
    },
  });
  const keyword = normalize(search.trim());
  const matches = (shops.data ?? []).filter((shop) =>
    normalize(shop.name + ' ' + (shop.category ?? '')).includes(keyword),
  );
  return createPortal(
    <Modal
      isOpen
      stickyHeader
      maxWidth="2xl"
      className="contact-picker"
      onClose={onClose}
      title="Liên hệ cửa hàng"
      subtitle="Chọn cửa hàng để bắt đầu trò chuyện"
      icon={<Store size={20} />}
      belowHeader={
        <div className="contact-search">
          <label>
            <Search size={18} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Tìm cửa hàng"
              placeholder="Tìm tên cửa hàng hoặc ngành hàng…"
            />
          </label>
          <div aria-live="polite">
            {shops.isSuccess &&
              (keyword
                ? matches.length + ' kết quả'
                : matches.length + ' cửa hàng')}
          </div>
        </div>
      }
      bodyClassName="contact-list"
    >
      {shops.isError ? (
        <button className="contact-retry" onClick={() => void shops.refetch()}>
          Không tải được cửa hàng. Thử lại
        </button>
      ) : shops.isPending ? (
        <p role="status">Đang tải cửa hàng…</p>
      ) : !matches.length ? (
        <p>
          Không tìm thấy cửa hàng phù hợp.{' '}
          {keyword && (
            <button onClick={() => setSearch('')}>Xóa tìm kiếm</button>
          )}
        </p>
      ) : (
        matches.map((shop) => (
          <button
            key={shop.id}
            type="button"
            className="contact-row"
            aria-label={'Nhắn tin cho ' + shop.name}
            onClick={() => onChat(shop)}
          >
            <ShopLogo shop={shop} />
            <span className="contact-name">
              <strong>{shop.name}</strong>
              {shop.category && <small>{shop.category}</small>}
            </span>
            <span className="contact-action">
              <MessageSquare size={16} />
              Nhắn tin
            </span>
          </button>
        ))
      )}
    </Modal>,
    document.body,
  );
}
