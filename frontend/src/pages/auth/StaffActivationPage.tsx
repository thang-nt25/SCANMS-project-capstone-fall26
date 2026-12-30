import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '@/services/api';

export default function StaffActivationPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  return <main className="flex min-h-dvh items-center justify-center bg-[#FAF8F5] p-4 text-[#1A1612]"><section className="w-full max-w-lg rounded-[4px]! border border-[#EAE4D7] bg-white p-6 sm:p-8">
    <p className="mb-4 text-sm font-bold tracking-[.2em] text-[#B88E4F]">SCANMS</p><h1 className="text-xl font-bold">Thiết lập mật khẩu nhân sự</h1><p className="mt-2 text-sm leading-6 text-[#7D715E]">Dành cho tài khoản được Quản trị viên bổ nhiệm. Liên kết có hiệu lực 24 giờ và chỉ sử dụng một lần.</p>
    {success ? <div role="status" className="my-5 border-l-2 border-[#C59B58] bg-[#FBF5EB] p-4 text-sm">Đã thiết lập mật khẩu thành công. Bạn có thể đăng nhập bằng email được bổ nhiệm.</div> : !token ? <p role="alert" className="my-5 text-sm text-[#DC2626]">Thiếu liên kết thiết lập mật khẩu. Vui lòng mở liên kết trong email hoặc nhờ Quản trị viên gửi lại.</p> : <form className="mt-6 space-y-4" onSubmit={async e => {
      e.preventDefault(); if (lock.current) return;
      if (password !== confirmation) { setError('Hai mật khẩu chưa trùng nhau'); return; }
      lock.current = true; setBusy(true); setError('');
      try { await api.post('/users/staff-invitations/accept', {token,password}); setSuccess(true); setPassword(''); setConfirmation(''); window.history.replaceState(null,'',window.location.pathname); }
      catch (err: any) { const message=err.response?.data?.message;setError(Array.isArray(message)?message.join('. '):message || 'Chưa thiết lập được mật khẩu. Vui lòng thử lại.'); }
      finally { lock.current=false;setBusy(false); }
    }}>
      <label className="block text-sm">Mật khẩu mới<input aria-label="Mật khẩu mới" required type="password" autoComplete="new-password" minLength={8} maxLength={50} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).*" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} className="mt-2 h-11 w-full rounded-[4px]! border border-[#EAE4D7] px-3" /></label><p className="text-xs text-[#7D715E]">8–50 ký tự, gồm chữ hoa, chữ thường và số.</p>
      <label className="block text-sm">Nhập lại mật khẩu<input aria-label="Nhập lại mật khẩu" required type="password" autoComplete="new-password" minLength={8} maxLength={50} value={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.value)} className="mt-2 h-11 w-full rounded-[4px]! border border-[#EAE4D7] px-3" /></label>
      {error && <p role="alert" className="text-sm text-[#DC2626]">{error}</p>}<button disabled={busy} className="flex h-11 w-full items-center justify-center rounded-[4px]! bg-[#C59B58] text-sm font-semibold disabled:opacity-50">{busy?'Đang thiết lập…':'Xác nhận mật khẩu'}</button>
    </form>}
    <Link to="/login" className="mt-5 inline-flex text-sm text-[#805B27] underline">Về trang đăng nhập</Link>
  </section></main>;
}
