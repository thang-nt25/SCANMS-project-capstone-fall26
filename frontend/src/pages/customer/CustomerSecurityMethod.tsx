import { ArrowLeft, ArrowRight, CheckCircle2, HelpCircle, KeyRound, Loader2, Mail } from 'lucide-react';
import type { FormEventHandler, ReactNode } from 'react';

interface CustomerSecurityMethodProps {
  email: string;
  sending: boolean;
  onSendCode: () => void;
  onUsePassword: () => void;
}

function CustomerSecurityLayout({ children, method = 'email' }: { children: ReactNode; method?: 'email' | 'password' }) {
  return <div className="customer-account-security">
    {children}
    <aside className="customer-account-panel customer-account-help" aria-labelledby="security-help-title">
      <h3 id="security-help-title"><HelpCircle size={18} aria-hidden="true" />Trợ giúp xác minh</h3>
      {method === 'password' ? <>
        <div><h4>Vì sao cần mật khẩu hiện tại?</h4><p>Xác nhận bạn là chủ tài khoản trước khi đổi mật khẩu.</p></div>
        <div><h4>Quên mật khẩu hoặc dùng Google?</h4><p>Chọn xác minh qua email để nhận mã và đặt mật khẩu mới.</p></div>
      </> : <>
        <div><h4>Vì sao cần xác minh?</h4><p>Xác nhận bạn là chủ tài khoản trước khi đổi mật khẩu.</p></div>
        <div><h4>Chưa nhận được mã?</h4><p>Kiểm tra thư rác hoặc gửi lại khi hết thời gian chờ.</p></div>
      </>}
    </aside>
  </div>;
}

export function CustomerSecurityMethod({ email, sending, onSendCode, onUsePassword }: CustomerSecurityMethodProps) {
  return <CustomerSecurityLayout>
    <section className="customer-account-panel" aria-labelledby="security-method-title">
      <header className="customer-account-panel-heading"><Mail size={20} /><h3 id="security-method-title">Đổi mật khẩu</h3></header>
      <div className="customer-account-security-body">
        <div className="customer-account-methods" aria-label="Phương thức đổi mật khẩu">
          <button type="button" aria-pressed="true"><Mail size={15} />Xác minh qua email</button>
          <button type="button" onClick={onUsePassword} disabled={sending}><KeyRound size={15} />Mật khẩu hiện tại</button>
        </div>
        <label className="customer-account-email">Email nhận mã<strong>{email}</strong></label>
        <button type="button" className="customer-account-send" onClick={onSendCode} disabled={sending} aria-busy={sending}>
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
          {sending ? 'Đang gửi mã…' : 'Gửi mã xác minh'}
        </button>
      </div>
    </section>
  </CustomerSecurityLayout>;
}

export function CustomerDirectPasswordForm({ email, currentPassword, newPassword, confirmation, saving, onCurrentPassword, onNewPassword, onConfirmation, onBack, onSubmit }: {
  email: string;
  currentPassword: string;
  newPassword: string;
  confirmation: string;
  saving: boolean;
  onCurrentPassword: (value: string) => void;
  onNewPassword: (value: string) => void;
  onConfirmation: (value: string) => void;
  onBack: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
}) {
  const fields = [
    { id: 'customer-security-current', label: 'Mật khẩu hiện tại', placeholder: 'Nhập mật khẩu hiện tại', value: currentPassword, onChange: onCurrentPassword, autoComplete: 'current-password', fullWidth: true },
    { id: 'customer-security-new', label: 'Mật khẩu mới', placeholder: 'Tối thiểu 6 ký tự', value: newPassword, onChange: onNewPassword, autoComplete: 'new-password', minLength: 6 },
    { id: 'customer-security-confirm', label: 'Xác nhận mật khẩu mới', placeholder: 'Nhập lại mật khẩu mới', value: confirmation, onChange: onConfirmation, autoComplete: 'new-password' },
  ];

  return <CustomerSecurityLayout method="password">
    <section className="@container customer-account-panel" aria-labelledby="security-password-title">
      <header className="customer-account-panel-heading">
        <KeyRound size={20} aria-hidden="true" />
        <h3 id="security-password-title">Đổi mật khẩu</h3>
        <button type="button" onClick={onBack} className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[#7D715E] hover:text-[#715126]">
          <ArrowLeft size={14} aria-hidden="true" /> Quay lại
        </button>
      </header>
      <form onSubmit={onSubmit} className="grid gap-2 px-5 pt-4 pb-5 max-[480px]:px-4">
        <input type="email" name="username" value={email} autoComplete="username" readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
        <div className="grid gap-x-3 gap-y-2 @[400px]:grid-cols-2">
          {fields.map(({ id, label, placeholder, value, onChange, autoComplete, minLength, fullWidth }) => (
            <label key={id} htmlFor={id} className={`grid min-w-0 gap-1 text-xs font-medium text-[#1A1612] ${fullWidth ? 'col-span-full' : ''}`}>
              <span>{label}</span>
              <input id={id} type="password" value={value} onChange={event => onChange(event.target.value)} required
                autoComplete={autoComplete} minLength={minLength} placeholder={placeholder}
                className="h-11 w-full min-w-0 rounded-[10px] border border-[#EAE4D7] bg-white px-3 text-[13px] text-[#1A1612] outline-none transition-colors placeholder:text-[#7D715E] hover:border-[#EEDFC6] focus:border-[#C59B58] focus:ring-2 focus:ring-[#FBF5EB]"
              />
            </label>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2.5 border-t border-[#EAE4D7] pt-[9px]">
          <button type="button" onClick={onBack} className="inline-flex min-w-0 items-center gap-1.5 text-left text-xs font-medium text-[#715126] hover:underline">
            <span>Xác minh qua email</span><ArrowRight size={13} className="shrink-0" aria-hidden="true" />
          </button>
          <button type="submit" disabled={saving} aria-busy={saving} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[#EEDFC6] bg-[#FBF5EB] px-3 text-xs font-semibold text-[#1A1612] hover:enabled:border-[#C59B58] hover:enabled:bg-[#F3EFE6] disabled:cursor-wait disabled:opacity-60">
            {saving ? <Loader2 size={15} className="animate-spin text-[#B88E4F]" aria-hidden="true" /> : <CheckCircle2 size={15} className="text-[#B88E4F]" aria-hidden="true" />}
            {saving ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
          </button>
        </div>
      </form>
    </section>
  </CustomerSecurityLayout>;
}
