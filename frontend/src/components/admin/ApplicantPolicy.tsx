import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { authService } from '../../services/auth.service';
import { readPolicy, type ReviewRules } from '../../services/kyc.service';

export function useApplicantPolicy() {
  return useQuery({ queryKey: ['applicant-policy'], queryFn: readPolicy, refetchInterval: 30000 });
}

export function ApplicantPolicy({
  rules,
  value,
  onChange,
}: {
  rules?: ReviewRules;
  value: string;
  onChange: (date: string) => void;
}) {
  if (!rules?.age && !rules?.phone) return null;
  const profile =
    authService.getCurrentUser()?.role === 'COLLABORATOR'
      ? '/collaborator/profile?tab=profile'
      : '/customer/profile';
  return (
    <section className="rounded-lg border border-[#eedfc6] bg-[#fbf5eb] p-4 text-sm">
      <strong>Điều kiện đăng ký</strong>
      {rules.phone && (
        <p className="my-2">
          Tài khoản cần có số điện thoại liên hệ trước khi nộp hồ sơ.{' '}
          <Link to={profile} target="_blank" rel="noopener" className="font-semibold underline">
            Kiểm tra hồ sơ cá nhân
          </Link>
        </p>
      )}
      {rules.age > 0 && (
        <>
          <p className="my-2">
            Từ {rules.age} tuổi · Tối thiểu {rules.channels} kênh khác nền tảng · Tổng{' '}
            {rules.followers.toLocaleString('vi-VN')} lượt theo dõi
            {rules.bank ? ' · Cần thông tin ngân hàng' : ''}
            {rules.proof ? ' · Cần minh chứng kênh chính' : ''}
          </p>
          <label>
            Ngày sinh theo CCCD{' '}
            <input
              type="date"
              required
              className="rounded border bg-white p-2"
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
          </label>
        </>
      )}
    </section>
  );
}
