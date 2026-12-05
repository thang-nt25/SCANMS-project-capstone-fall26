import { useState, useEffect, useRef, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { couponService } from '../../services/coupon.service';
import { CouponProposalDialog } from '../../pages/collaborator/CouponProposalDialog';
import { buildCouponProposal, couponProposalCodeError } from '../coupons/coupon-proposal';

interface ProposeCouponInChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  storeName: string;
  onSuccess: (cardPayload: any) => void;
}

export function ProposeCouponInChatModal({ isOpen, onClose, storeId, storeName, onSuccess }: ProposeCouponInChatModalProps) {
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  useEffect(() => {
    if (!isOpen) return;
    setCode(''); setNote(''); setError(null);
  }, [isOpen, storeId]);
  const validationError = couponProposalCodeError(code);
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setError(null);
    try {
      const payload = buildCouponProposal(storeId, code, note);
      const res = await couponService.proposeCoupon(payload);
      onSuccess(res?.chatMessage || {
        type: 'COUPON_PROPOSAL', couponId: res?.coupon?.id || res?.id,
        ...payload, storeName, status: 'PENDING_APPROVAL', conversationId: res?.conversationId,
      });
      onClose();
    } catch (caught: any) {
      setError(caught?.response?.data?.message || caught?.message || 'Không thể gửi đề xuất lúc này. Vui lòng thử lại.');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };
  const content = <CouponProposalDialog open={isOpen} onClose={onClose}
    stores={[{ id: storeId, name: storeName }]} storeId={storeId} setStoreId={() => {}} fixedStore
    code={code} setCode={setCode} note={note} setNote={setNote}
    valid={!validationError} validationError={validationError} error={error} success={null}
    busy={loading} onSubmit={handleSubmit} />;
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
