import { CircleX, Copy, Landmark } from 'lucide-react';
import { findBankByQuery } from '../../config/banks.config';
import { handleAvatarImageError } from '../../utils/image-fallback.utils';
import { payoutTableTaxLabel, type MonthlyTaxContext } from '../../utils/payout-tax';
import { toast } from '../../utils/toast';
import { PayoutStatus } from './PayoutStatus';

const formatMoney = (val: string) => Number(val).toLocaleString('vi-VN') + ' ₫';

export function BankLogo({ bank }: { bank: ReturnType<typeof findBankByQuery> }) {
  return <span className="kol-bank-logo" data-bank={bank?.code} aria-hidden="true">
  <Landmark size={18} />
  {bank?.logo && <img key={bank.logo} src={bank.code === 'VCB' || bank.code === 'BIDV' ? '/assets/banks/' + bank.code + '.png' : bank.logo} alt="" referrerPolicy="no-referrer"
    onError={event => { event.currentTarget.hidden = true; }} />}
</span>;
}

type StatementItem = {
  status: 'PENDING' | 'PROCESSING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  bankRefCode?: string | null;
  amount: string;
  taxAmount: string;
  netAmount: string;
  taxContext?: MonthlyTaxContext | null;
  refundedAmount?: string | null;
  rejectedReason?: string | null;
};

export function PayoutStatement({ item, name, email, avatar, customer = false }: {
  item: StatementItem;
  name: string;
  email?: string;
  avatar?: string | null;
  customer?: boolean;
}) {
  const rejected = item.status === 'REJECTED';
  const created = new Date(item.createdAt);
  const zone = { timeZone: 'Asia/Ho_Chi_Minh' };
  const bank = findBankByQuery(item.bankName);
  const copy = (text: string) => navigator.clipboard.writeText(text)
    .then(() => toast.success('Đã sao chép')).catch(() => toast.error('Không thể sao chép'));
  const fee = payoutTableTaxLabel(item.amount, item.taxAmount, item.taxContext).replace('Phí vận hành', 'Phí hệ thống');
  return <div className="kol-statement-body">
    <div className="kol-statement-meta">
      <PayoutStatus status={item.status} customer={customer}/>
      <time dateTime={item.createdAt}>Gửi lúc {created.toLocaleTimeString('vi-VN', zone)} · {created.toLocaleDateString('vi-VN', zone)}</time>
    </div>
    {rejected && <section className="kol-statement-reason">
      <strong className="flex items-center gap-2 text-[#DC2626]"><CircleX size={16}/>Lý do từ chối</strong>
      <p className="mt-1 mb-0 whitespace-pre-line">{item.rejectedReason || 'Lệnh cũ chưa lưu lý do chi tiết.'}</p>
    </section>}
    <div className="kol-statement-parties">
      <section>
        <h4>Người yêu cầu</h4>
        <div className="flex items-center gap-3">
          <img alt="" className="size-11 rounded-full object-cover shrink-0"
            src={avatar || '/assets/avatar-placeholder.svg'}
            onError={handleAvatarImageError}/>
          <div className="min-w-0"><strong>{name}</strong>
            {email && <small>{email}</small>}
          </div>
        </div>
      </section>
      <section>
        <h4>Tài khoản thụ hưởng</h4>
        <div className="flex items-center gap-2">
          <BankLogo bank={bank}/>
          <div className="min-w-0">
            <strong>{bank?.shortName || item.bankName}</strong>
            <div>{item.bankAccountNumber}<button type="button" className="payout-copy" aria-label="Sao chép số tài khoản"
              onClick={() => void copy(item.bankAccountNumber)}><Copy size={13}/></button></div>
            <small>{item.bankAccountName}</small>
          </div>
        </div>
      </section>
    </div>
    <dl className="kol-statement-totals">
      <div><dt>Số tiền yêu cầu</dt><dd>{formatMoney(item.amount)}</dd></div>
      <div><dt>{customer || rejected ? 'Phí hệ thống' : fee}</dt><dd>{customer || rejected ? 'Không thu phí' : (Number(item.taxAmount) > 0 ? '−' : '') + formatMoney(item.taxAmount)}</dd></div>
      <div><dt>{rejected ? (Number(item.refundedAmount) > 0 ? 'Đã hoàn về ví' : 'Hoàn về ví') : item.status === 'APPROVED' ? (customer ? 'Khách hàng thực nhận' : 'KOL thực nhận') : 'Thực nhận dự kiến'}</dt>
        <dd>{rejected ? (Number(item.refundedAmount) > 0 ? formatMoney(item.refundedAmount!) : <small>Chưa xác nhận bút toán hoàn</small>) : formatMoney(item.netAmount)}</dd></div>
    </dl>
    {item.bankRefCode && <div className="kol-statement-meta"><span>Mã giao dịch</span>
      <strong>{item.bankRefCode}<button type="button" className="payout-copy" aria-label="Sao chép mã giao dịch"
        onClick={() => void copy(item.bankRefCode!)}><Copy size={14}/></button></strong>
    </div>}
  </div>;
}
