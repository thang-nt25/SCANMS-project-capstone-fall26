import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useState, type FormEventHandler } from 'react';

interface PasswordProps {
  email: string;
  maskedEmail: string;
  currentPassword: string;
  newPassword: string;
  confirmation: string;
  saving: boolean;
  sending: boolean;
  onSendCode: () => void;
  onCurrentPassword: (value: string) => void;
  onNewPassword: (value: string) => void;
  onConfirmation: (value: string) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
}

export function CustomerDirectPasswordForm(props: PasswordProps) {
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const busy = props.saving || props.sending;
  const fields = [
    { id: 'current', label: 'Mật khẩu hiện tại', value: props.currentPassword, change: props.onCurrentPassword },
    { id: 'new', label: 'Mật khẩu mới', value: props.newPassword, change: props.onNewPassword },
    { id: 'confirm', label: 'Xác nhận mật khẩu mới', value: props.confirmation, change: props.onConfirmation },
  ];
  return <form className="account-panel account-split account-password" onSubmit={props.onSubmit}>
    <section className="account-fields">
      <h2><Lock/>Đổi mật khẩu</h2>
      <input type="email" hidden name="username" value={props.email} autoComplete="username" readOnly />
      {fields.map(({ id, label, value, change }) => (
        <div key={id}>
          <label htmlFor={'customer-security-' + id}>{label}</label>
          <div className="account-entry">
            <input id={'customer-security-' + id} type={visible[id] ? 'text' : 'password'} required
              placeholder={id === 'new' ? 'Tối thiểu 6 ký tự' : label}
              autoComplete={id === 'current' ? 'current-password' : 'new-password'}
              minLength={id === 'new' ? 6 : undefined} value={value} onChange={e => change(e.target.value)} />
            <button type="button" aria-label={(visible[id] ? 'Ẩn ' : 'Hiện ') + label.toLowerCase()}
              onClick={() => setVisible(old => ({ ...old, [id]: !old[id] }))}>
              {visible[id] ? <EyeOff size={17}/> : <Eye size={17}/>}
            </button>
          </div>
        </div>
      ))}
    </section>
    <aside className="account-fields">
      <h2><ShieldCheck/>Xác thực tài khoản</h2>
      <div>Email<div className="account-entry"><Mail size={17}/>{props.maskedEmail}</div></div>
      <button className="account-outline self-center" type="button" disabled={busy} onClick={props.onSendCode}>
        {props.sending ? 'Đang gửi mã…' : 'Xác thực qua email'}
      </button>
    </aside>
    <div className="account-actions">
      <button type="button" className="account-outline" disabled={busy} onClick={() => {
        fields.forEach(field => field.change(''));
        setVisible({});
      }}>Hủy thay đổi</button>
      <button className="account-primary" type="submit" disabled={busy}>
        {props.saving ? <Loader2 size={16} className="animate-spin"/> : <CheckCircle2 size={16}/>}Đổi mật khẩu
      </button>
    </div>
  </form>;
}
