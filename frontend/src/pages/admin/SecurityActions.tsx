import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import { FilterMenu } from '@/components/common/FilterMenu';

export type SecurityPeriod = '24h' | '7d' | '30d' | 'all';

export function SecurityActions({target, period, onPeriod, label, icon: Icon, busy, action, onAction}: {
  target: HTMLDivElement | null;
  period: SecurityPeriod;
  onPeriod: (period: SecurityPeriod) => void;
  label: string;
  icon: LucideIcon;
  busy: boolean;
  action: string;
  onAction: () => void;
}) {
  if (!target) return null;
  return createPortal(<>
    <FilterMenu calendar label={label} value={period}
      options={[['24h','24 giờ qua'],['7d','7 ngày qua'],['30d','30 ngày qua'],['all','Tất cả thời gian']]}
      onChange={value => onPeriod(value as SecurityPeriod)}/>
    <button className="security-action" type="button" onClick={onAction} disabled={busy} aria-busy={busy}>
      <Icon size={16}/>{action}
    </button>
  </>, target);
}
