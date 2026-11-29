import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle, Send, ShieldCheck, Ticket, X } from 'lucide-react';
import {
  couponService,
  type CouponItem,
} from '../../services/coupon.service';
import { toast as sonnerToast } from '../../utils/toast';
import api from '../../services/api';
import { KolCouponWorkspace } from './KolCouponWorkspace';
import { CouponProposalDialog } from './CouponProposalDialog';
import { Modal } from '../../components/ui/Modal';

interface EligibleStore {
  id?: string;
  storeId?: string;
  name?: string;
  storeName?: string;
  logoUrl?: string | null;
  owner?: { avatarUrl?: string | null } | null;
}

export const KolCouponsPage: React.FC = () => {
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [summary, setSummary] = useState<{
    totalSales: number;
    totalCommission: number;
    totalOrders: number;
    activeCoupons: number;
  }>({ totalSales: 0, totalCommission: 0, totalOrders: 0, activeCoupons: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);


  const [isModalOpen, setIsModalOpen] = useState(false);
  const [approvedStores, setApprovedStores] = useState<EligibleStore[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [proposeCode, setProposeCode] = useState('');
  const [proposeNote, setProposeNote] = useState<string>('');
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSuccess, setModalSuccess] = useState<string | null>(null);


  const [deleteTarget, setDeleteTarget] = useState<CouponItem | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const deleteLock = useRef(false);
  const isCancellation = deleteTarget?.status === 'ACTIVE' || deleteTarget?.status === 'PAUSED';


  const [toast, setToast] = useState<{
    id: number;
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
  } | null>(null);

  const showToast = (
    type: 'success' | 'error' | 'info',
    title: string,
    message: string,
  ) => {
    const id = Date.now();
    setToast({ id, type, title, message });

    if (window.self !== window.top) {
      window.parent.postMessage(
        { type: 'SCANMS_TOAST', message: `${title}: ${message}` },
        window.location.origin,
      );
    }

    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  };

  const hasOpenModal = isModalOpen || deleteTarget !== null;

  useEffect(() => {
    if (window.self === window.top) return;

    window.parent.postMessage(
      { type: 'SCANMS_MODAL_STATE', open: hasOpenModal },
      window.location.origin,
    );

    return () => {
      if (hasOpenModal) {
        window.parent.postMessage(
          { type: 'SCANMS_MODAL_STATE', open: false },
          window.location.origin,
        );
      }
    };
  }, [hasOpenModal]);


  const fetchCouponsRef = useRef<(retryCount?: number) => Promise<void>>(() => Promise.resolve());
  const fetchApprovedStoresRef = useRef<(fresh?: boolean) => Promise<void>>(() => Promise.resolve());

  useEffect(() => {
    if (isModalOpen) void fetchApprovedStoresRef.current(true);
  }, [isModalOpen]);

  useEffect(() => {
    fetchCouponsRef.current();
    fetchApprovedStoresRef.current();

    const handleSync = (e: MessageEvent) => {
      if (e.data?.type === 'SCANMS_AUTH_SYNC') {
        fetchCouponsRef.current();
        fetchApprovedStoresRef.current();
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'token' || e.key === 'user' || e.key === 'scanms-current-role') {
        fetchCouponsRef.current();
        fetchApprovedStoresRef.current();
      }
    };
    const handleFocus = () => {
      fetchCouponsRef.current();
    };

    window.addEventListener('message', handleSync);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);

    const handleOpenPropose = () => {
      setIsModalOpen(true);
      setModalError(null);
      setModalSuccess(null);
      setSelectedProductIds([]);
    };
    window.addEventListener('scanms_open_propose_coupon', handleOpenPropose);

    return () => {
      window.removeEventListener('message', handleSync);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('scanms_open_propose_coupon', handleOpenPropose);
    };
  }, []);

  const fetchCoupons = async (retryCount = 0) => {
    try {
      setLoading(true);
      const res = await couponService.getKolCoupons({ page: 1, limit: 100, view: 'latest' });
      const list = Array.isArray(res?.data)
        ? res.data
        : (Array.isArray(res?.data?.data) ? res.data.data : (Array.isArray(res) ? res : []));
      const allCoupons = [...list];
      const total = Number(res?.meta?.total ?? res?.data?.meta?.total ?? list.length);
      for (let nextPage = 2; allCoupons.length < total; nextPage++) {
        const next = await couponService.getKolCoupons({ page: nextPage, limit: 100, view: 'latest' });
        const batch = Array.isArray(next?.data) ? next.data : next?.data?.data;
        if (!Array.isArray(batch) || !batch.length) break;
        allCoupons.push(...batch);
      }
      setCoupons(allCoupons);
      setLoadError('');
      const sum = res?.summary || res?.data?.summary;
      if (sum) {
        setSummary(sum);
      }
      if (list.length === 0 && retryCount < 2) {
        setTimeout(() => fetchCoupons(retryCount + 1), 400);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách coupon của KOL:', err);
      setLoadError('Không tải được danh sách mã giảm giá. Vui lòng thử lại.');
      if (retryCount < 2) {
        setTimeout(() => fetchCoupons(retryCount + 1), 400);
      }
    } finally {
      setLoading(false);
    }
  };
  fetchCouponsRef.current = fetchCoupons;

  const fetchApprovedStores = async (fresh = false) => {
    try {

      const res = await api.get('/collaborator/coupons/eligible-stores', {
        headers: fresh ? { 'x-skip-cache': 'true' } : undefined,
      });
      const storeList = res.data?.data || res.data || [];
      setApprovedStores(storeList);
      if (storeList.length > 0) {
        setSelectedStoreId(current => storeList.some((store: EligibleStore) => (store.id || store.storeId) === current)
          ? current
          : storeList[0].id || storeList[0].storeId);
      } else {
        setSelectedStoreId('');
      }
    } catch (err) {
      console.error('Lỗi lấy danh sách gian hàng đủ điều kiện tạo coupon:', err);
      setApprovedStores([]);
      setSelectedStoreId('');
    }
  };
  fetchApprovedStoresRef.current = fetchApprovedStores;

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      sonnerToast.success('Đã sao chép mã giảm giá!');
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      sonnerToast.error('Không thể sao chép mã giảm giá. Vui lòng thử lại.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || deleteLock.current || (isCancellation && deleteReason.trim().length < 5)) return;
    deleteLock.current = true;
    try {
      setDeleteLoading(true);
      if (isCancellation) {
        const { coupon } = await couponService.requestCancellation(deleteTarget.id, deleteReason.trim());
        setCoupons(current => current.map(item => item.id === coupon.id ? { ...item, ...coupon } : item));
      } else {
        await couponService.deleteCoupon(deleteTarget.id, deleteReason);
      }
      setDeleteTarget(null);
      setDeleteReason('');
      sonnerToast.success(isCancellation ? 'Đã gửi yêu cầu hủy cho chủ shop và System Manager' : 'Đã xóa mã giảm giá');
      await fetchCoupons();
    } catch (err: any) {
      sonnerToast.error(err.response?.data?.message || err.message || 'Không thể xử lý mã giảm giá');
    } finally {
      deleteLock.current = false;
      setDeleteLoading(false);
    }
  };


  const trimmedCode = proposeCode.trim().toUpperCase();
  const isLengthValid = trimmedCode.length >= 4 && trimmedCode.length <= 20;
  const isAlphanumeric = /^[A-Z0-9]+$/.test(trimmedCode);
  const hasLetter = /[A-Z]/.test(trimmedCode);
  const isBanned = [
    'ADMIN',
    'SCANMS',
    'OFFICIAL',
    'SYSTEM',
    'SUPPORT',
    'ROOT',
    'MODERATOR',
    'STAFF',
    'HELPDESK',
    'VOUCHER',
    'PROMO',
    'DISCOUNT',
  ].some((word) => trimmedCode === word || trimmedCode.includes(word));

  const isCodeValid =
    isLengthValid && isAlphanumeric && hasLetter && !isBanned;
  const codeValidationError = !isLengthValid ? 'Mã cần từ 4 đến 20 ký tự.'
    : !isAlphanumeric ? 'Chỉ dùng chữ cái không dấu và số.'
    : !hasLetter ? 'Mã cần có ít nhất một chữ cái.'
    : isBanned ? 'Tên mã chứa từ khóa không được phép.' : '';

  const handleProposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStoreId) {
      setModalError('Vui lòng chọn Gian hàng đối tác');
      return;
    }
    if (!isCodeValid) {
      setModalError('Mã không hợp lệ. Vui lòng kiểm tra lại các yêu cầu bên dưới');
      return;
    }
    if (!selectedProductIds.length) {
      setModalError('Vui lòng chọn sản phẩm áp dụng mã.');
      return;
    }

    try {
      setModalLoading(true);
      setModalError(null);

      await couponService.proposeCoupon({
        storeId: selectedStoreId,
        code: trimmedCode,
        discountType: 'PERCENTAGE',
        discountValue: 10,
        scopeType: 'PRODUCTS',
        productIds: selectedProductIds,
        note: proposeNote.trim() || undefined,
      });

      setModalSuccess(
        `Đề xuất tên mã "${trimmedCode}" thành công! Đang chuyển tiếp...`,
      );
      setTimeout(() => {
        setIsModalOpen(false);
        setModalSuccess(null);
        setProposeCode('');
        setProposeNote('');
        setSelectedProductIds([]);
        fetchCoupons();
        showToast(
          'success',
          'Đã gửi đề xuất tên mã thành công!',
          `Mã "${trimmedCode}" cho các sản phẩm đã chọn đang chờ Shop duyệt.`,
        );
      }, 500);
    } catch (err: any) {
      setModalError(
        err.response?.data?.message ||
          'Không thể gửi đề xuất mã giảm giá. Vui lòng kiểm tra lại.',
      );
    } finally {
      setModalLoading(false);
    }
  };


  return (
    <div className="kol-coupon-page text-[#1A1612]">
      <KolCouponWorkspace coupons={coupons} summary={summary} loading={loading} error={loadError} copiedCode={copiedCode}
        onCopy={handleCopy} onPropose={() => window.dispatchEvent(new Event('scanms_open_propose_coupon'))} onRetry={() => void fetchCoupons()}
        onDelete={coupon => { setDeleteReason(''); setDeleteTarget(coupon); }} />

      <CouponProposalDialog open={isModalOpen} onClose={() => setIsModalOpen(false)} stores={approvedStores}
        storeId={selectedStoreId} setStoreId={id => { setSelectedStoreId(id); setSelectedProductIds([]); }}
        productIds={selectedProductIds} setProductIds={setSelectedProductIds} code={proposeCode} setCode={setProposeCode}
        note={proposeNote} setNote={setProposeNote} valid={isCodeValid} validationError={codeValidationError}
        error={modalError} success={modalSuccess} busy={modalLoading} onSubmit={handleProposeSubmit} />

      {deleteTarget && (
        <Modal
          isOpen
          onClose={() => { if (!deleteLock.current) setDeleteTarget(null); }}
          title={isCancellation ? 'Yêu cầu hủy mã' : 'Xác nhận xóa mã giảm giá'}
          icon={isCancellation ? <Ticket size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
          maxWidth={isCancellation ? '2xl' : 'md'}
          stickyHeader
          footer={
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex sm:justify-end">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleteLoading}
                className="min-h-11 rounded-xl border border-[#EAE4D7] bg-white px-4 text-sm font-semibold text-[#665A48] enabled:cursor-pointer enabled:hover:bg-[#FAF8F5] disabled:opacity-60">
                Quay lại
              </button>
              <button type="submit" form="kol-coupon-remove-form"
                disabled={deleteLoading || (isCancellation && deleteReason.trim().length < 5)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-transparent bg-[#B91C1C] px-3 text-sm font-semibold text-white enabled:cursor-pointer enabled:hover:bg-[#991B1B] disabled:border-[#F2D5D5] disabled:bg-[#FFF1F1] disabled:text-[#8F5151] sm:px-5">
                {deleteLoading ? <LoaderCircle size={16} aria-hidden="true" className="motion-safe:animate-spin" />
                  : isCancellation ? <Send size={16} aria-hidden="true" /> : null}
                {deleteLoading ? 'Đang xử lý…' : isCancellation ? 'Gửi yêu cầu hủy' : 'Xác nhận xóa'}
              </button>
            </div>
          }
        >
          <form id="kol-coupon-remove-form" className="space-y-5"
            onSubmit={event => { event.preventDefault(); void handleDeleteConfirm(); }}>
            {isCancellation ? (
              <dl className="m-0 grid gap-3 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3.5 sm:grid-cols-[1fr_1.5fr] sm:gap-0 sm:divide-x sm:divide-[#EEDFC6] sm:px-0">
                <div className="min-w-0 sm:px-4">
                  <dt className="text-xs font-medium text-[#7D715E]">Mã ưu đãi</dt>
                  <dd className="m-0 mt-1 break-all font-mono text-base font-semibold text-[#79592C]">{deleteTarget.displayCode}</dd>
                </div>
                <div className="min-w-0 sm:px-4">
                  <dt className="text-xs font-medium text-[#7D715E]">Cửa hàng</dt>
                  <dd className="m-0 mt-1 wrap-anywhere text-sm font-semibold text-[#1A1612]">{deleteTarget.store?.name || 'Cửa hàng đối tác'}</dd>
                </div>
              </dl>
            ) : (
              <p className="m-0 text-sm leading-6 text-[#7D715E]"><strong>{deleteTarget.displayCode}</strong> sẽ được xóa khỏi danh sách. Dữ liệu đơn hàng cũ được bảo lưu.</p>
            )}
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <label htmlFor="kol-coupon-remove-reason" className="text-sm font-semibold text-[#1A1612]">
                  {isCancellation ? <>Lý do hủy <span className="text-[#B91C1C]">*</span></> : 'Lý do xóa (tùy chọn)'}
                </label>
                <span className="text-xs tabular-nums text-[#7D715E]" aria-hidden="true">{deleteReason.length}/255</span>
              </div>
              <textarea
                id="kol-coupon-remove-reason"
                aria-describedby={isCancellation ? 'kol-coupon-remove-hint' : undefined}
                maxLength={255}
                minLength={isCancellation ? 5 : undefined}
                required={isCancellation}
                disabled={deleteLoading}
                value={deleteReason}
                onChange={event => setDeleteReason(event.target.value)}
                placeholder={isCancellation ? 'Ví dụ: Tôi muốn ngừng mã này để đăng ký mã mới.' : 'Nhập lý do…'}
                rows={isCancellation ? 4 : 2}
                className="w-full resize-y rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] px-3.5 py-3 text-sm leading-6 outline-none focus:border-[#C59B58] focus:bg-white focus:ring-2 focus:ring-[#FBF5EB]"
              />
              {isCancellation && <p id="kol-coupon-remove-hint" className="m-0 text-xs text-[#7D715E]">Nhập ít nhất 5 ký tự.</p>}
            </div>
            {isCancellation && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] px-3.5 py-3">
                <ShieldCheck size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-[#79592C]" />
                <p className="m-0 text-xs leading-5 text-[#665A48]">Chủ shop nhận thông báo. Mã giữ nguyên trạng thái cho đến khi <strong className="text-[#1A1612]">System Manager</strong> quyết định.</p>
              </div>
            )}
          </form>
        </Modal>
      )}


      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 right-5 z-[99999] flex items-start gap-3.5 max-w-sm sm:max-w-md p-4 bg-white/95 backdrop-blur-md rounded-2xl border border-[#EAE4D7] shadow-2xl shadow-amber-900/15 animate-in fade-in slide-in-from-top-4 duration-300 pointer-events-auto"
        >
          <div className="w-9 h-9 rounded-xl bg-[#FBF5EB] border border-[#EAE4D7] flex items-center justify-center shrink-0 mt-0.5 text-[#B88E4F]">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-red-600" />
            ) : (
              <Ticket className="w-5 h-5 text-[#B88E4F]" />
            )}
          </div>

          <div className="flex-1 min-w-0 pr-1">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <h4 className="text-xs font-bold text-[#1A1612] uppercase tracking-wider">
                {toast.title}
              </h4>
            </div>
            <p className="text-xs text-[#7D715E] leading-relaxed break-words">
              {toast.message}
            </p>
          </div>

          <button
            onClick={() => setToast(null)}
            className="text-[#7D715E] hover:text-[#1A1612] p-1 rounded-lg hover:bg-[#F3EFE6] transition-colors cursor-pointer shrink-0 -mr-1 -mt-1"
            title="Đóng thông báo"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
};

export default KolCouponsPage;
