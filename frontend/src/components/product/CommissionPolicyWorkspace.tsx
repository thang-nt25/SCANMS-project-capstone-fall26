import { useState } from 'react';
import { CategoryEntryPolicySettings } from './CategoryEntryPolicySettings';
import './commission-policy-settings.css';

export function CommissionPolicyWorkspace({ actions }: { actions?: HTMLDivElement | null }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  return (
    <div className={`commission-workspace ${historyOpen ? 'is-history-open' : ''}`}>
      <CategoryEntryPolicySettings actions={actions} compact onHistoryToggle={setHistoryOpen} />
    </div>
  );
}
