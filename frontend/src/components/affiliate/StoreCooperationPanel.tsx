import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { CooperationRequestModal } from './CooperationRequestModal';
import { WithdrawCooperationButton } from './WithdrawCooperationButton';

type Cooperation = { id: string; storeId: string; collaboratorId?: string; status: string; requestedByKol?: boolean; createdAt: string; note?: string; collaborator?: { id?: string; fullName: string; collaboratorProfile?: { totalFollowers?: number } } };

export function StoreCooperationPanel({ mode, storeId, collaboratorId, onChanged }: { mode: 'shop' | 'kol'; storeId?: string; collaboratorId?: string; onChanged?: () => void }) {
  const [items, setItems] = useState<Cooperation[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const actionLocked = useRef(false);
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const requestVersion = ++version.current;
    try {
      const response: any = await api.get(mode === 'shop' ? '/store-collaborators/shop' : '/store-collaborators/my-invitations', {
        params: mode === 'shop' && storeId ? { storeId } : undefined,
        headers: { 'x-skip-cache': '1' },
      });
      const body = response?.data || response;
      if (requestVersion !== version.current) return;
      if (mode === 'shop') {
        const mergedShopRelations = [
          ...(Array.isArray(body?.pendingRequests) ? body.pendingRequests : []),
          ...(Array.isArray(body?.members) ? body.members : []),
        ];
        setItems(mergedShopRelations);
      } else {
        setItems(Array.isArray(body) ? body : []);
      }
      setLoaded(true);
      setError(false);
    } catch { if (requestVersion === version.current) setError(true); }
  }, [mode, storeId]);
  useEffect(() => {
    void refresh();
    const update = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(update, 15000);
    window.addEventListener('focus', update);
    window.addEventListener('scanms_cooperation_changed', update);
    return () => {
      version.current += 1;
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
      window.removeEventListener('scanms_cooperation_changed', update);
    };
  }, [refresh]);

  const act = async (id: string, accept: boolean) => {
    if (actionLocked.current) return;
    actionLocked.current = true;
    setBusy(id);
    try {
      await api.patch(`/store-collaborators/${id}/${mode === 'shop' ? accept ? 'shop-approve' : 'shop-reject' : accept ? 'accept' : 'reject'}`, {});
      toast.success(
        accept
          ? 'Đã xác nhận hợp tác thành công. Hai bên có thể bắt đầu tạo Deal độc quyền.'
          : 'Đã từ chối hợp tác.',
      );
      window.dispatchEvent(new Event('scanms_cooperation_changed'));
      onChanged?.();
      await refresh();
    } catch (e: any) { toast.error(e.response?.data?.message || e.message || 'Không xử lý được yêu cầu'); }
    finally { actionLocked.current = false; setBusy(null); }
  };
  const buttonClass = 'rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-1.5 text-xs font-semibold text-[#1A1612] hover:bg-[#F3EFE6] disabled:opacity-50 cursor-pointer';
  if (mode === 'shop') {
    const pending = items.filter(item => item.status === 'PENDING' && item.requestedByKol && (!collaboratorId || (item.collaboratorId || item.collaborator?.id) === collaboratorId));
    if (!error && pending.length === 0) return null;
    return (
      <section className="kol-cooperation-request shrink-0 border-b border-[#EAE4D7] bg-[#FAF8F5] px-4 py-3" aria-label="Yêu cầu hợp tác từ KOL">
        {error ? <div role="alert" className="flex items-center justify-between gap-3 text-xs text-[#DC2626]"><p>Chưa tải được yêu cầu.</p><button type="button" className={buttonClass} onClick={() => void refresh()}>Thử lại</button></div> : !loaded ? <p className="text-xs text-[#7D715E]">Đang tải…</p> : pending.length === 0 ? <p className="text-xs text-[#7D715E]">Chưa có yêu cầu đang chờ Shop duyệt.</p> : (
          <div className="max-h-40 space-y-2 overflow-y-auto">
            {pending.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAE4D7] bg-white p-3">
              <div className="min-w-0"><p className="text-xs font-semibold text-[#1A1612]">{item.collaborator?.fullName || 'KOL'}</p><p className="mt-0.5 text-[11px] text-[#7D715E]">Đã gửi yêu cầu hợp tác · {new Date(item.createdAt).toLocaleString('vi-VN')}</p>{item.collaborator?.collaboratorProfile?.totalFollowers != null && <p className="text-[11px] text-[#7D715E]">{item.collaborator.collaboratorProfile.totalFollowers.toLocaleString('vi-VN')} người theo dõi trong hồ sơ</p>}{item.note && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-[#1A1612]">{item.note}</p>}</div>
              <div className="flex gap-2"><button type="button" disabled={busy !== null} className="rounded-lg border border-[#EAE4D7] bg-white px-3 py-1.5 text-xs font-semibold text-[#7D715E] hover:bg-[#FAF8F5] hover:text-[#DC2626] disabled:opacity-50 cursor-pointer" onClick={() => void act(item.id, false)}>Từ chối</button><button type="button" disabled={busy !== null} className="rounded-lg border border-[#B88E4F] bg-[#C59B58] px-3 py-1.5 text-xs font-bold text-[#231D15] hover:bg-[#B88E4F] disabled:opacity-50 cursor-pointer" onClick={() => void act(item.id, true)}>{busy === item.id ? 'Đang xử lý…' : 'Duyệt hợp tác'}</button></div>
            </div>)}
          </div>
        )}
      </section>
    );
  }
  if (!storeId) return null;
  const current = items.find(item => item.storeId === storeId);
  const statusLabel = error
    ? 'Lỗi tải trạng thái'
    : !loaded
      ? 'Đang tải…'
      : current?.status === 'APPROVED'
        ? 'Đã liên kết hợp tác'
        : current?.status === 'PENDING'
          ? current.requestedByKol
            ? 'Chờ Shop duyệt'
            : 'Lời mời hợp tác từ Shop'
          : current?.status === 'CANCELLED'
            ? current.requestedByKol ? 'Đã rút yêu cầu hợp tác' : 'Shop đã thu hồi lời mời'
            : current?.status === 'REJECTED'
              ? 'Hợp tác đã bị từ chối'
              : current?.status === 'TERMINATED'
                ? 'Hợp tác đã chấm dứt'
                : current?.status === 'BLOCKED'
                  ? 'Cửa hàng đã khóa hợp tác'
                  : 'Chưa liên kết hợp tác';
  const needsResponse = loaded && current?.status === 'PENDING' && !current.requestedByKol;
  const canWithdraw = !error && loaded && current?.status === 'PENDING' && current.requestedByKol;
  const canRequest = loaded && current?.status !== 'APPROVED' && current?.status !== 'PENDING' && current?.status !== 'BLOCKED';
  const statusTone = error || current?.status === 'REJECTED' || current?.status === 'BLOCKED'
    ? 'text-[#B91C1C]'
    : current?.status === 'PENDING' ? 'text-[#855F2D]' : 'text-[#7D715E]';
  const compactButton = 'inline-flex min-h-8 items-center justify-center whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50 enabled:cursor-pointer';
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#EAE4D7] bg-[#FAF8F5] px-3 py-1.5 text-xs @2xl:px-4">
        <div className="min-w-0 flex-1 basis-36">
          <span role="status" className={`inline-flex items-center gap-1.5 font-semibold leading-5 ${statusTone}`}>
            {!error && current?.status === 'PENDING' && <span className="size-1.5 shrink-0 rounded-full bg-[#C59B58]" aria-hidden="true" />}
            {statusLabel}
          </span>
          {needsResponse && current.note && (
            <p className="truncate text-[11px] text-[#7D715E]" title={current.note}>Lời nhắn từ Shop: {current.note}</p>
          )}
        </div>
        {error ? (
          <button type="button" className={`${compactButton} border-[#EEDFC6] bg-white text-[#855F2D] hover:bg-[#FBF5EB]`} onClick={() => void refresh()}>
            Thử lại
          </button>
        ) : needsResponse ? (
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={`${compactButton} border-[#EAE4D7] bg-white text-[#7D715E] enabled:hover:bg-[#F3EFE6]`} disabled={busy !== null} onClick={() => void act(current.id, false)}>
              Từ chối lời mời
            </button>
            <button type="button" className={`${compactButton} border-[#B88E4F] bg-[#C59B58] text-[#231D15] enabled:hover:bg-[#B88E4F]`} disabled={busy !== null} onClick={() => void act(current.id, true)}>
              Chấp nhận lời mời
            </button>
          </div>
        ) : canRequest && (
          <button type="button" className={`${compactButton} border-[#EEDFC6] bg-[#FBF5EB] text-[#1A1612] enabled:hover:bg-[#F3EFE6]`} disabled={busy !== null} onClick={() => setRequestOpen(true)}>
            {current?.status === 'REJECTED' || current?.status === 'TERMINATED' ? 'Gửi yêu cầu hợp tác lại' : 'Gửi yêu cầu hợp tác'}
          </button>
        )}
        {canWithdraw && (
          <WithdrawCooperationButton
            id={current.id}
            mode="kol"
            className="shrink-0 whitespace-nowrap"
            onChanged={async () => { await refresh(); onChanged?.(); }}
          />
        )}
      </div>
      {requestOpen && (
        <CooperationRequestModal key={storeId} storeId={storeId} onClose={() => setRequestOpen(false)} onSuccess={() => {
          setRequestOpen(false);
          toast.success('Đã gửi yêu cầu, chờ Shop duyệt.');
          void refresh();
          onChanged?.();
          window.dispatchEvent(new Event('scanms_cooperation_changed'));
        }} />
      )}
    </>
  );
}
