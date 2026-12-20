import { Scale, Search, Layers, Clock, CheckCircle, AlertTriangle, History, PlayCircle, ShieldCheck } from 'lucide-react';
const icons = {
  disputes: Scale, active: Clock, stalled: AlertTriangle, history: CheckCircle,
  REVIEW: Search, WAIT: Clock, LATE: AlertTriangle,
  ALL: Layers,
  PENDING: Clock,
  APPROVED: CheckCircle,
  ACTIVE: PlayCircle,
  HISTORY: History,
  SET: ShieldCheck,
  MISSING: Clock,
  LOW: AlertTriangle,
  ESCALATED: AlertTriangle,
  RESOLVED: CheckCircle,
};
export function QueueMetrics({
  items,
  value,
  choose,
  toggle = true,
}: {
  items: [keyof typeof icons, string, number | undefined, string][];
  toggle?: boolean;
  value: string;
  choose: (key: string) => void;
}) {
  return (
    <div className="pm-board">
      <div className="pm-cards">
        {items.map(([key, label, count, description]) => {
          const Icon = icons[key];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={value === key}
              onClick={() => choose(toggle && value === key ? 'ALL' : key)}
            >
              <Icon />
              <span>{label}</span>
              <strong>{count ?? '—'}</strong>
              <small>{description}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
