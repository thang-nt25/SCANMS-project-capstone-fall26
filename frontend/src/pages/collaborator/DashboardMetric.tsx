import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function DashboardMetric({ label, value, note, icon: Icon }: {
  label: string; value: string; note: ReactNode; icon: LucideIcon;
}) {
  return <article><Icon size={19}/><span>{label}</span><strong>{value}</strong><div>{note}</div></article>;
}

