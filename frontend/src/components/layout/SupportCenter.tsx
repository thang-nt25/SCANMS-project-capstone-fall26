import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Headphones,
  MessageSquare,
  RotateCcw,
  Search,
  Truck,
} from 'lucide-react';
import { SupportRequests } from './SupportRequests';
import './support-center.css';
import { Modal } from '../ui/Modal';
import { productLoginUrl } from '../../utils/login-return';

const orders = '/customer/orders?support=orders';
const contact = '/customer/orders?support=contact';
const returns = '/customer/orders?support=returns';
const shortcuts = [
  {
    icon: Truck,
    label: 'Tra cứu đơn hàng',
    hint: 'Xem tiến độ giao hàng',
    path: '/tracking',
  },
  {
    icon: MessageSquare,
    label: 'Liên hệ cửa hàng',
    hint: 'Chọn cửa hàng để chat',
    path: contact,
  },
  {
    icon: RotateCcw,
    label: 'Trả hàng và hoàn tiền',
    hint: 'Gửi hoặc xem yêu cầu',
    path: returns,
  },
];

const guides = [
  [
    'Đơn hàng chưa được giao, tôi cần làm gì?',
    'Tra cứu đơn để xem cập nhật vận chuyển mới nhất. Nếu đã quá ngày dự kiến, mở đơn hàng và chọn Chat cạnh tên cửa hàng để nhờ kiểm tra.',
    'Tra cứu đơn hàng',
    '/tracking',
  ],
  [
    'Làm sao để nhắn tin cho shop?',
    'Trong danh sách đơn hàng, tìm theo mã đơn, sản phẩm hoặc tên cửa hàng. Chọn Chat cạnh tên shop để bắt đầu cuộc trò chuyện.',
    'Chọn cửa hàng để nhắn tin',
    contact,
  ],
  [
    'Tôi muốn đổi trả sản phẩm hoặc yêu cầu hoàn tiền',
    'Mở đơn đã nhận và chọn yêu cầu đổi trả nếu đơn đủ điều kiện. Chuẩn bị ảnh hoặc video sản phẩm và mô tả vấn đề trước khi gửi. Bạn có thể theo dõi tiến độ trong mục Trả hàng/Hoàn tiền.',
    'Chọn đơn cần hỗ trợ',
    '/customer/orders?support=completed',
  ],
  [
    'Tôi xem kết quả xử lý đổi trả ở đâu?',
    'Trong mục Trả hàng/Hoàn tiền, chọn đơn rồi bấm Xem yêu cầu đổi trả để kiểm tra trạng thái và phản hồi.',
    'Xem yêu cầu đã gửi',
    returns,
  ],
  [
    'Tôi có thể hủy đơn đã đặt không?',
    'Mở đơn hàng để kiểm tra nút Hủy đơn. Nếu đơn đã chuyển sang bước xử lý khác và không còn nút hủy, hãy nhắn tin cho cửa hàng để được hướng dẫn.',
    'Mở đơn hàng của tôi',
    orders,
  ],
];
const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

export function SupportCenter({
  userId,
  staff = false,
  initial,
  onClose,
}: {
  userId?: string;
  staff?: boolean;
  initial?: string;
  onClose: () => void;
}) {
  const signedIn = !!userId;
  const [tab, setTab] = useState(
    staff
      ? 'Yêu cầu hỗ trợ'
      : initial === 'new'
        ? 'Gửi yêu cầu'
        : initial === 'mine'
          ? 'Yêu cầu của tôi'
          : 'Hướng dẫn',
  );
  const [initialId, setInitialId] = useState('');
  const creating = tab === 'Gửi yêu cầu';
  const [query, setQuery] = useState('');
  const words = normalize(query.trim()).split(/\s+/);
  const matches = guides.filter(([title, body]) =>
    words.every((word) => normalize(title + ' ' + body).includes(word)),
  );
  const destination = (path: string) =>
    path === '/tracking' ? (signedIn ? '/customer/orders?support=tracking' : path) : signedIn ? path : productLoginUrl(path, 'customer');

  return createPortal(
    <Modal
      isOpen
      stickyHeader
      title={staff ? 'Hỗ trợ khách hàng' : 'Trung tâm hỗ trợ'}
      subtitle={
        staff
          ? 'Tiếp nhận và trả lời yêu cầu của khách hàng'
          : 'Tra cứu hướng dẫn hoặc trò chuyện với bộ phận vận hành'
      }
      icon={<Headphones size={19} />}
      onClose={onClose}
      maxWidth="3xl"
      className="sc-dialog"
      bodyClassName="sc-body sm:!p-5"
      belowHeader={
        !staff && (
          <nav className="sc-tabs" aria-label="Hỗ trợ">
            {['Hướng dẫn', 'Gửi yêu cầu', 'Yêu cầu của tôi'].map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  setInitialId('');
                  setTab(name);
                }}
              >
                {name}
              </button>
            ))}
          </nav>
        )
      }
    >
      {tab !== 'Hướng dẫn' ? (
        userId ? (
          <SupportRequests
            key={tab + initialId}
            initialId={initialId}
            staff={staff}
            userId={userId}
            create={creating}
            onList={(id) => {
              setInitialId(id);
              setTab('Yêu cầu của tôi');
            }}
          />
        ) : (
          <div className="sc-empty">
            Đăng nhập để gửi yêu cầu và xem phản hồi riêng của bạn.
            <Link
              className="sc-primary"
              to={productLoginUrl(
                '/customer/orders?help=' + (creating ? 'new' : 'mine'),
                'customer',
              )}
              onClick={onClose}
            >
              Đăng nhập
            </Link>
          </div>
        )
      ) : (
        <div className="sc-guides grid gap-4 text-sm text-[#1A1612]">
          <div className="grid gap-2 sm:grid-cols-3">
            {shortcuts.map(({ icon: Icon, label, hint, path }) => (
              <Link
                key={path}
                to={destination(path)}
                onClick={onClose}
                className="group flex items-center gap-3 rounded-md border border-[#EEDFC6] bg-white p-3 hover:border-[#B88E4F] hover:bg-[#FBF5EB] sm:grid sm:grid-cols-[1fr_auto] sm:gap-2"
              >
                <Icon size={19} className="shrink-0 text-[#94682F]" />
                <ChevronRight
                  size={16}
                  className="order-last ml-auto text-[#795A2D] sm:order-none"
                />
                <span className="grid gap-1 sm:col-span-2">
                  <strong className="font-semibold">{label}</strong>
                  <span className="text-xs text-[#655744]">{hint}</span>
                </span>
              </Link>
            ))}
          </div>
          <section>
            <h4 className="mb-3 text-base font-semibold">Câu hỏi thường gặp</h4>
            <label className="flex items-center gap-2 rounded-md border border-[#EAE4D7] px-3 focus-within:border-[#B88E4F]">
              <Search size={17} className="shrink-0 text-[#7D715E]" />
              <input
                type="search"
                aria-label="Tìm câu hỏi"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tìm theo từ khóa, ví dụ hoàn tiền..."
                className="h-10 w-full min-w-0 bg-transparent outline-none"
              />
            </label>
            <div className="mt-2 divide-y divide-[#EAE4D7]">
              {matches.map(([title, body, action, path]) => (
                <details key={title} name="support-guide" className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-2.5 font-medium">
                    {title}
                    <ChevronDown
                      size={16}
                      className="shrink-0 text-[#94682F] group-open:rotate-180"
                    />
                  </summary>
                  <p className="text-[#655744] leading-6">{body}</p>
                  <Link
                    className="inline-flex items-center gap-1 py-3 font-semibold text-[#795A2D]"
                    to={destination(path)}
                    onClick={onClose}
                  >
                    {action}
                    <ChevronRight size={15} />
                  </Link>
                </details>
              ))}
              {!matches.length && (
                <div role="status" className="py-4">
                  Không tìm thấy câu hỏi.{' '}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => setQuery('')}
                  >
                    Xem tất cả
                  </button>
                </div>
              )}
            </div>
          </section>
          <div className="sc-line sc-help">
            <span>
              <strong>Vẫn cần hỗ trợ?</strong>
              <small>
                Gửi nội dung và minh chứng để trao đổi với nhân viên.
              </small>
            </span>
            <button
              className="sc-primary"
              onClick={() => setTab('Gửi yêu cầu')}
            >
              Gửi yêu cầu <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </Modal>,
    document.body,
  );
}
