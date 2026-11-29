import { useRef, useState } from 'react';
import { LoaderCircle, Pause, Play } from 'lucide-react';
import { couponService, type CouponItem } from '../../services/coupon.service';
import { toast } from '../../utils/toast';

type CouponState = Pick<CouponItem, 'id' | 'status' | 'updatedAt'>;

export function ShopCouponPauseButton({ storeId, coupon, disabled, onUpdated }: {
  storeId: string;
  coupon: { id: string; status: string; expiresAt?: string | null };
  disabled?: boolean;
  onUpdated: (updated: CouponState) => void;
}) {
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  if (!storeId || !['ACTIVE', 'PAUSED'].includes(coupon.status)
    || (coupon.expiresAt && Date.parse(coupon.expiresAt) <= Date.now())) return null;

  const pause = coupon.status === 'ACTIVE';
  const submit = async () => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      const result = await couponService.setStoreCouponPaused(storeId, coupon.id, pause);
      onUpdated(result.coupon);
      toast.success(result.message || (pause ? 'Đã tạm ngưng mã giảm giá' : 'Đã kích hoạt lại mã giảm giá'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể thay đổi trạng thái mã.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const Icon = saving ? LoaderCircle : pause ? Pause : Play;
  return (
    <button type="button" disabled={disabled || saving} aria-busy={saving}
      onClick={() => void submit()}
      className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors enabled:cursor-pointer disabled:opacity-60 ${pause
        ? 'border-[#EBC693] bg-[#FFF2DF] text-[#803B12] enabled:hover:bg-[#FFE5C2]'
        : 'border-[#B88E4F] bg-[#C59B58] text-[#231D15] enabled:hover:bg-[#D4AF73]'}`}>
      <Icon size={14} className={saving ? 'animate-spin' : undefined} aria-hidden="true" />
      {saving ? 'Đang xử lý…' : pause ? 'Tạm ngưng' : 'Kích hoạt lại'}
    </button>
  );
}
