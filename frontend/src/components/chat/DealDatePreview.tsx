import { useEffect, useState } from 'react';

const vietnamDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
});

export const MAX_DEAL_DAYS = 366;
const dayMs = 86400000;
const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

export function useDealTerm() {
  const [term, setTerm] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [today, setToday] = useState(() => localDay.format(Date.now()));
  useEffect(() => {
    const refresh = () => setToday(localDay.format(Date.now()));
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const start = Date.parse(today);
  const end = new Date(start);
  if (term === 'custom') {
    end.setTime(Date.parse(customEnd));
  } else if (term) {
    // Clamp to the last day of the target month, e.g. Jan 31 → Feb 28.
    const day = end.getUTCDate();
    end.setUTCMonth(end.getUTCMonth() + Number(term) + 1, 0);
    end.setUTCDate(Math.min(day, end.getUTCDate()));
  }
  const dateAfter = (n: number) => new Date(start + n * dayMs).toISOString().slice(0, 10);
  return { term, setTerm, customEnd, setCustomEnd, days: (end.getTime() - start) / dayMs,
    minEnd: dateAfter(7), maxEnd: dateAfter(MAX_DEAL_DAYS) };
}

export function validDealDays(value: unknown, review = false) {
  const days = Number(value);
  return Number.isInteger(days) && days >= (review ? 1 : 7) && days <= MAX_DEAL_DAYS;
}

export function DealDatePreview({ days, review = false }: { days: unknown; review?: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  if (!review && !validDealDays(days)) return null;
  return (
    <div aria-live="polite" className="mt-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-xs leading-5 text-[#231D15]">
      {validDealDays(days, review) ? (
        <>
          <strong className="block tabular-nums">
            Dự kiến từ {vietnamDate.format(now)} đến {vietnamDate.format(now + Number(days) * 86400000)} · {Number(days)} ngày
          </strong>
          Deal bắt đầu khi được duyệt lần cuối. Nếu duyệt muộn hơn, ngày kết thúc sẽ lùi tương ứng.
        </>
      ) : 'Chưa xác định được thời hạn Deal.'}
    </div>
  );
}
