import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, MoreHorizontal, PauseCircle, PlayCircle, QrCode, Trash2, BarChart3 } from 'lucide-react';
import type { ReferralLinkItem } from '../../services/referral-links.service';

interface ReferralLinkActionsProps {
  busy?: boolean;
  link: ReferralLinkItem;
  onQr: () => void;
  onDetails: () => void;
  onAnalytics: () => void;
  onToggle: () => void;
  onDelete: () => void;
}

export function ReferralLinkActions({ link, busy, onQr, onDetails, onAnalytics, onToggle, onDelete }: ReferralLinkActionsProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = `link-actions-${link.id}`;

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return;
    const anchor = triggerRef.current.getBoundingClientRect();
    const menu = menuRef.current.getBoundingClientRect();
    setPosition({
      top: Math.max(8, anchor.bottom + menu.height + 8 > window.innerHeight
        ? anchor.top - menu.height - 6 : anchor.bottom + 6),
      left: Math.max(8, Math.min(anchor.right - menu.width, window.innerWidth - menu.width - 8)),
    });
    menuRef.current.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event?: Event) => { if (event?.target !== menuRef.current) setOpen(false); };
    const outside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node) && !triggerRef.current?.contains(event.target as Node)) dismiss();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismiss();
        triggerRef.current?.focus({ preventScroll: true });
      } else if (event.key === 'Tab') {
        // Continue the tab order from the trigger when leaving the portaled menu.
        triggerRef.current?.focus({ preventScroll: true });
        dismiss();
      } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
          : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[next]?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keyboard);
    window.addEventListener('resize', dismiss);
    document.addEventListener('scroll', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keyboard);
      window.removeEventListener('resize', dismiss);
      document.removeEventListener('scroll', dismiss, true);
    };
  }, [open]);

  const run = (action: () => void) => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
    action();
  };

  return (
    <div className="kt-actions">
      <button type="button" disabled={busy} className="kt-qr" onClick={onQr} title="Xem mã QR"
        aria-label={`Xem mã QR của ${link.shortCode}`}>
        <QrCode size={17} aria-hidden="true" />
      </button>
      <button
        type="button"
        ref={triggerRef}
        disabled={busy}
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Thao tác khác cho ${link.shortCode}`}
        title="Thao tác khác"
      >
        <MoreHorizontal size={20} />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`Thao tác cho ${link.shortCode}`}
          className="kt-actions-menu fixed z-50 w-max min-w-[176px] p-1 bg-white border border-[#EAE4D7] rounded-lg shadow-[0_12px_40px_rgba(35,29,21,0.14)] space-y-0.5 text-left"
          style={{ top: position?.top ?? 0, left: position?.left ?? 0, visibility: position ? 'visible' : 'hidden', transition: 'none', animation: 'none', transform: 'none' }}
        >
          <button role="menuitem" type="button" onClick={() => run(onAnalytics)}><BarChart3 size={15}/>Xem thống kê</button>
          <button
            role="menuitem"
            type="button"
            onClick={() => run(onDetails)}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#1A1612] rounded-lg hover:bg-[#FAF8F5]"
          ><FileText size={14} /> Chi tiết liên kết</button>
          {!link.destinationWarning && (link.status === 'ACTIVE' || link.status === 'PAUSED') && (
          <button
            role="menuitem"
            type="button"
            onClick={() => run(onToggle)}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#1A1612] rounded-lg hover:bg-[#FAF8F5] transition cursor-pointer disabled:opacity-40"
          >
            {link.status === 'ACTIVE' ? (
              <>
                <PauseCircle className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Tạm dừng liên kết</span>
              </>
            ) : (
              <>
                <PlayCircle className="w-3.5 h-3.5 text-[#059669]" />
                <span>Kích hoạt liên kết</span>
              </>
            )}
          </button>
          )}
          <div className="h-px bg-[#EAE4D7]/70 my-1" />
          <button
            role="menuitem"
            type="button"
            onClick={() => run(onDelete)}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 rounded-lg hover:bg-rose-50 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            <span>Xóa liên kết</span>
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}
