import { createPortal } from 'react-dom';
import { Layers, Store, Medal } from 'lucide-react';
import { useQueryClient } from "@tanstack/react-query";
import { PartnerRules, partnerRulesQuery } from './PartnerRules';
import { useEffect, useState } from 'react';
import { CategoryEntryPolicySettings } from './CategoryEntryPolicySettings';
import './commission-policy-settings.css';

export function CommissionPolicyWorkspace({ actions, scopeSlot }: { actions?: HTMLDivElement | null; scopeSlot?: HTMLDivElement | null }) {
  const client = useQueryClient();
  useEffect(() => { void client.prefetchQuery(partnerRulesQuery); }, [client]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [scope,setScope] = useState(0);
  const showRules = scope !== 0;

  return (
    <div className={`commission-workspace ${showRules?'pb-0!':''} ${historyOpen ? 'is-history-open' : ''}`}>
      {!historyOpen && scopeSlot && createPortal(
        <div className="policy-scope flex max-w-full items-center gap-2">
          <div className="grid min-w-0 grid-cols-3 overflow-hidden rounded-[6px]! border border-[#EAE4D7] bg-white" role="tablist" aria-label="Nhóm chính sách">
            {['Ngành hàng','Cửa hàng','Bậc CTV'].map((label,i)=>{
              const Icon=[Layers,Store,Medal][i];
              return <button type="button" key={label} role="tab" aria-selected={scope===i}
                onClick={()=>{setScope(i)}}>
                <Icon size={16} className="hidden shrink-0 text-current sm:block"/>{label}
              </button>
            })}
          </div>
        </div>, scopeSlot)}
      {showRules ? <PartnerRules key={scope} tiersOnly={scope===2}/> : <CategoryEntryPolicySettings actions={actions} compact onHistoryToggle={setHistoryOpen} />}
    </div>
  );
}
