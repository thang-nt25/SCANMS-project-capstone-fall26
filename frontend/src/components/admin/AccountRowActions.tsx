import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, LockKeyhole, ChevronDown, UnlockKeyhole } from 'lucide-react';

export function AccountRowActions({ name, active, onProfile, onStatus, entityLabel = 'tài khoản', profileLabel = 'Xem hồ sơ', statusLabel, statusIcon: StatusIcon }: {
  name: string; active: boolean; onProfile: () => void; onStatus: () => void;
  entityLabel?: string; profileLabel?: string; statusLabel?: string; statusIcon?: typeof Eye;
}) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!position) return;
    const anchor = trigger.current?.getBoundingClientRect();
    const outside = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) setPosition(null); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPosition(null); trigger.current?.focus({ preventScroll: true }); } };
    const scroll = () => { const current = trigger.current?.getBoundingClientRect(); if (!anchor || !current || Math.abs(current.top - anchor.top) > 1 || Math.abs(current.left - anchor.left) > 1) setPosition(null); };
    const resize = () => setPosition(null);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', resize);
    menu.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', resize); };
  }, [position]);
  return <>
    <button ref={trigger} type="button" aria-label={`Thao tác ${entityLabel} ${name}`} aria-haspopup="menu" aria-expanded={Boolean(position)} className="dir-manage inline-flex items-center justify-center border border-[#EAE4D7] bg-white text-[#655A49] hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-[#C59B58]" onClick={() => {
      if (position) { setPosition(null); return; }
      const rect = trigger.current!.getBoundingClientRect();
      setPosition({ left: Math.max(8, Math.min(rect.right - 216, window.innerWidth - 224)), top: rect.bottom + 104 < innerHeight ? rect.bottom + 6 : Math.max(8, rect.top - 104) });
    }}>Quản lý <ChevronDown size={15} /></button>
    {position && createPortal(<div ref={menu} role="menu" aria-label={`Thao tác ${entityLabel} ${name}`} className="fixed z-[60] w-[216px] rounded-[5px]! border border-[#EAE4D7] bg-white p-1.5 text-[13px] text-[#1A1612] shadow-lg" style={position}>
      <button type="button" role="menuitem" className="flex min-h-10 w-full items-center gap-2 rounded-[3px]! px-3 text-left hover:bg-[#FAF8F5]" onClick={() => { setPosition(null); onProfile(); }}><Eye size={15} />{profileLabel}</button>
      <button type="button" role="menuitem" className={`flex min-h-10 w-full items-center gap-2 rounded-[3px]! border-t border-[#EAE4D7] px-3 text-left hover:bg-[#FAF8F5] ${active ? 'text-[#DC2626]' : 'text-[#805B27]'}`} onClick={() => { setPosition(null); onStatus(); }}>{StatusIcon ? <StatusIcon size={15} /> : active ? <LockKeyhole size={15} /> : <UnlockKeyhole size={15} />}{statusLabel ?? (active ? 'Khóa tài khoản' : 'Mở khóa tài khoản')}</button>
    </div>, document.body)}
  </>;
}
