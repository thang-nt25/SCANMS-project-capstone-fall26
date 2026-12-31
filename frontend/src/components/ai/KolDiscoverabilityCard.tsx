import { CheckCircle2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import { analyticsService } from '@/services/analytics.service';
import { kycService } from '@/services/kyc.service';

const samples = '/collaborator/marketing?tab=samples';
const createLink = '/collaborator/marketing?tab=links&openCreate=1';

export function KolDiscoverabilityCard() {
  const profile = useQuery({
    queryKey: ['kol-roadmap', 'profile'],
    queryFn: async () => {
      const data = await kycService.getMyKyc();
      return { verified: data.kycStatus === 'VERIFIED', bio: Boolean(data.bio?.trim()) };
    },
  });
  const review = useQuery({
    queryKey: ['kol-roadmap', 'review'],
    queryFn: async () => {
      const response = await api.get<{status: string}[]>('/sample-requests/my');
      return response.data.some(item => item.status === 'COMPLETED');
    },
  });
  const orders = useQuery({
    queryKey: ['kol-roadmap', 'completed'],
    queryFn: async () => (await analyticsService.getCollaboratorReferralOrders({ status: 'COMPLETED', limit: 1 })).total,
  });
  const steps = [
    { label: 'Xác minh hồ sơ', done: profile.data?.verified, path: '/collaborator/profile?tab=kyc' },
    { label: 'Lĩnh vực & giới thiệu', done: profile.data?.bio, path: '/collaborator/profile?tab=kyc' },
    { label: 'Đánh giá hàng mẫu', done: review.data, path: samples },
    { label: '5 đơn đầu tiên', done: orders.data == null ? undefined : orders.data >= 5, path: createLink },
  ];
  const complete = steps.filter(step => step.done).length;
  const pending = steps.some(step => step.done === undefined);
  const failed = [profile, review, orders].filter(query => query.isError);
  return <section className="ko-panel ko-roadmap">
    <header className="ko-row">
      <h2><Sparkles size={20}/>Lộ trình KOL{(orders.data ?? 0) < 5 && ' mới'}</h2>
      {failed.length ? <button onClick={() => failed.forEach(query => void query.refetch())}>Thử lại</button>
        : <strong>{pending ? '…' : complete}/4 bước</strong>}
    </header>
    <progress aria-label="Tiến độ KOL" max={4} value={pending ? undefined : complete}/>
    <ol>{steps.map(({ label, done, path }, index) =>
      <li key={label}>
        <Link to={path} title={index === 3 ? 'Tạo link tiếp thị' : label}>
          {done ? <CheckCircle2 size={23} color="#059669" aria-label="Hoàn tất"/> : <b>{done == null ? '–' : index + 1}</b>}
          {label}
          {index === 2 && done === false && <span>Xin mẫu</span>}
          {index === 3 && <small>{orders.data == null ? '—' : Math.min(5, orders.data)}/5</small>}
        </Link>
      </li>)}</ol>
  </section>;
}
