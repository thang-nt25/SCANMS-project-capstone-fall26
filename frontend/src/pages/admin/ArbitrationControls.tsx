import { createPortal } from 'react-dom';
import { History, LockKeyhole } from 'lucide-react';
import { FinancePeriod, type Period } from '../../components/wallet/FinancePeriod';

type Controls = {
  actions?: HTMLDivElement | null;
  history: boolean;
  showHistory: () => void;
} & (
  | { samples: true; blocked: boolean; toggleBlocked: () => void }
  | { samples?: false; period: Period; change: (period: Period) => void }
);

export function ArbitrationControls(props: Controls) {
  const { actions, history, showHistory } = props;
  if (!actions) return null;
  return createPortal(<>
    {props.samples ? (
      <button type="button" className="pm-secondary sample-lock-toggle"
        aria-pressed={props.blocked} onClick={props.toggleBlocked}>
        <LockKeyhole size={16}/> Hạn chế nhận mẫu
      </button>
    ) : (
      <FinancePeriod hint="Theo ngày gửi yêu cầu đổi trả" value={props.period} onChange={props.change}/>
    )}
    <button type="button" className="pm-primary" aria-pressed={history} onClick={showHistory}>
      <History size={16}/>{history?'Quay lại danh sách':props.samples?'Lịch sử xử lý':'Lịch sử phân xử'}
    </button>
  </>,actions);
}
