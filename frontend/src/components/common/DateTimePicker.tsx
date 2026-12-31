import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  Sparkles,
} from 'lucide-react';

export interface DateTimePickerProps {
  value?: string; // YYYY-MM-DDTHH:mm or ISO or YYYY-MM-DD
  onChange?: (val: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  minDateTime?: string;
  maxDateTime?: string;
  mode?: 'datetime' | 'date';
  className?: string;
  id?: string;
  label?: string;
  'aria-label'?: string;
  popoverAlign?: 'start' | 'end';
  popoverWidth?: number;
  popoverOffsetX?: number;
  smallCalendar?: boolean;
  earliestShortcut?: boolean;
  compact?: boolean;
  popoverTitle?: string;
  popoverClassName?: string;
  inlinePopoverRef?: RefObject<HTMLDivElement | null>;
  popoverPortalRef?: RefObject<HTMLElement | null>;
  inline?: boolean;
  getCurrentDate?: () => Date;
}

const DAYS_OF_WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const FULL_DAYS_OF_WEEK = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const MONTH_NAMES = [
  'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
  'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12',
];

function padZero(num: number): string {
  return num < 10 ? `0${num}` : `${num}`;
}

/**
 * Chuỗi có múi giờ là một thời điểm tuyệt đối; chuỗi không có múi giờ dùng giờ máy.
 */
function parseSafeDate(val?: string | null): Date | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;

  if (/[T\s].*(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const instant = new Date(trimmed);
    return Number.isNaN(instant.getTime()) ? null : instant;
  }

  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    const hour = match[4] ? parseInt(match[4], 10) : 0;
    const min = match[5] ? parseInt(match[5], 10) : 0;
    const second = match[6] ? Number(match[6]) : 0;
    const ms = match[7] ? Number(match[7].padEnd(3, '0')) : 0;
    const d = new Date(year, month, day, hour, min, second, ms);
    return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day &&
      d.getHours() === hour && d.getMinutes() === min && d.getSeconds() === second ? d : null;
  }

  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

export function DateTimePicker({
  value,
  onChange,
  placeholder = 'Chọn ngày và giờ (24h)...',
  required = false,
  disabled = false,
  minDateTime,
  maxDateTime,
  mode = 'datetime',
  className = '',
  id,
  label,
  'aria-label': ariaLabel,
  popoverAlign = 'start',
  popoverWidth,
  popoverOffsetX = 0,
  smallCalendar = false,
  compact = false,
  earliestShortcut = false,
  popoverTitle,
  popoverClassName = '',
  inlinePopoverRef,
  popoverPortalRef,
  inline = false,
  getCurrentDate = () => new Date(),
}: DateTimePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'calendar' | 'time'>('calendar');
  const containerRef = useRef<HTMLDivElement>(null);
  const hourScrollRef = useRef<HTMLDivElement>(null);
  const minuteScrollRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [popoverPosition, setPopoverPosition] = useState<{ top: number; left: number; width: number } | null>(null);

  const calculatePopoverPosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return null;

    const boundary = smallCalendar
      ? triggerRef.current?.closest('.promotion-light-dialog, .issue-kol-dialog')?.getBoundingClientRect()
      : undefined;
    const minLeft = boundary ? Math.max(8, boundary.left + 12) : 8;
    const maxRight = boundary ? Math.min(window.innerWidth - 8, boundary.right - 12) : window.innerWidth - 8;
    const minTop = boundary ? Math.max(8, boundary.top + 12) : 8;
    const maxBottom = boundary ? Math.min(window.innerHeight - 8, boundary.bottom - 12) : window.innerHeight - 8;
    const width = Math.min(popoverWidth ?? (smallCalendar ? 256 : mode === 'datetime' ? 480 : 310), maxRight - minLeft);
    const height = popoverRef.current?.offsetHeight ?? (smallCalendar ? 338 : mode === 'datetime' ? 450 : 360);
    const gap = smallCalendar ? 4 : 8;
    const spaceBelow = maxBottom - rect.bottom - gap;
    const spaceAbove = rect.top - gap - minTop;
    const preferredTop = height <= spaceBelow || spaceBelow >= spaceAbove
      ? rect.bottom + gap
      : rect.top - height - gap;
    const top = Math.max(minTop, Math.min(preferredTop, maxBottom - height));
    const requestedLeft = popoverAlign === 'end' ? rect.right - width : rect.left;
    const left = Math.max(minLeft, Math.min(requestedLeft + popoverOffsetX, maxRight - width));
    return { top, left, width };
  }, [mode, popoverAlign, popoverWidth, popoverOffsetX, smallCalendar]);

  const togglePicker = () => {
    if (disabled) return;
    const nextOpen = !isOpen;
    if (nextOpen && popoverPortalRef?.current) {
      setPopoverPosition(calculatePopoverPosition());
    }
    setIsOpen(nextOpen);
  };

  useEffect(() => { if (disabled) setIsOpen(false); }, [disabled]);

  // Parse parsed dates
  const parsedValue = useMemo(() => parseSafeDate(value), [value]);
  const minDate = useMemo(() => parseSafeDate(minDateTime), [minDateTime]);
  const maxDate = useMemo(() => parseSafeDate(maxDateTime), [maxDateTime]);

  const defaultRefDate = parsedValue || minDate || getCurrentDate();

  const [currentYear, setCurrentYear] = useState<number>(defaultRefDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(defaultRefDate.getMonth());
  const [selectedDate, setSelectedDate] = useState<Date | null>(parsedValue);
  const [selectedHour, setSelectedHour] = useState<number>(parsedValue ? parsedValue.getHours() : 20);
  const [selectedMinute, setSelectedMinute] = useState<number>(parsedValue ? parsedValue.getMinutes() : 0);

  // Đồng bộ khi prop `value` thay đổi từ bên ngoài
  useEffect(() => {
    if (value) {
      const d = parseSafeDate(value);
      if (d) {
        setSelectedDate(d);
        setSelectedHour(d.getHours());
        setSelectedMinute(d.getMinutes());
        setCurrentYear(d.getFullYear());
        setCurrentMonth(d.getMonth());
      }
    } else {
      setSelectedDate(null);
    }
  }, [value]);

  // Click outside listener
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node) && !popoverRef.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || (!inline && !inlinePopoverRef)) return;
    const frame = requestAnimationFrame(() => popoverRef.current?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [isOpen, inline, inlinePopoverRef]);

  useLayoutEffect(() => {
    if (!isOpen || !popoverPortalRef?.current) {
      setPopoverPosition(null);
      return;
    }

    const updatePosition = () => {
      const position = calculatePopoverPosition();
      if (position) setPopoverPosition(position);
    };

    updatePosition();
    const observer = new ResizeObserver(updatePosition);
    if (popoverRef.current) {
      observer.observe(popoverRef.current);
      popoverRef.current.focus({ preventScroll: true });
    }

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, calculatePopoverPosition, popoverPortalRef]);

  // Tự động cuộn đến giờ & phút đã chọn khi mở popup
  useLayoutEffect(() => {
    if (isOpen && mode === 'datetime') {
      const scrollItem = (container: HTMLDivElement | null, selectedIndex: number) => {
        if (!container) return;
        const item = container.children[selectedIndex] as HTMLElement;
        if (item) {
          if (container.closest('.promotion-proposal-overlay, .issue-kol-dialog')) {
            const row = item.getBoundingClientRect();
            const list = container.getBoundingClientRect();
            container.scrollTop += row.top - list.top + (row.height - list.height) / 2;
          } else {
            container.scrollTop = item.offsetTop - container.offsetTop - 55;
          }
        }
      };
      const alignTime = () => {
        scrollItem(hourScrollRef.current, selectedHour);
        scrollItem(minuteScrollRef.current, selectedMinute);
      };
      if (smallCalendar && popoverPortalRef) return alignTime();
      const timer = setTimeout(alignTime, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen, selectedHour, selectedMinute, mode, activeTab, smallCalendar, popoverPortalRef]);

  // Format value to standard string
  const formatOutput = (date: Date, hour: number, minute: number): string => {
    const y = date.getFullYear();
    const m = padZero(date.getMonth() + 1);
    const d = padZero(date.getDate());
    if (mode === 'date') {
      return `${y}-${m}-${d}`;
    }
    const h = padZero(hour);
    const min = padZero(minute);
    return `${y}-${m}-${d}T${h}:${min}`;
  };

  const emitChange = (date: Date | null, hour: number, minute: number) => {
    if (!date) {
      onChange?.('');
      return;
    }
    const str = formatOutput(date, hour, minute);
    onChange?.(str);
  };

  const isDayDisabled = (year: number, month: number, day: number) => {
    const checkDate = new Date(year, month, day, 23, 59, 59, 999);
    if (minDate) {
      const minDayStart = new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate(), 0, 0, 0, 0);
      const targetDayStart = new Date(year, month, day, 0, 0, 0, 0);
      if (targetDayStart < minDayStart) return true;
    }
    if (maxDate && checkDate > maxDate) {
      return true;
    }
    return false;
  };

  const isTimeDisabled = (h: number, m: number) => {
    if (!selectedDate || !minDate) return false;
    const target = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
      h,
      m,
      0,
    );
    if (target < minDate) return true;
    if (maxDate && target > maxDate) return true;
    return false;
  };

  const handleSelectDay = (day: number) => {
    if (isDayDisabled(currentYear, currentMonth, day)) return;
    const newDate = new Date(currentYear, currentMonth, day);
    setSelectedDate(newDate);

    let nextH = selectedHour;
    let nextM = selectedMinute;
    if (minDate) {
      const targetTime = new Date(currentYear, currentMonth, day, nextH, nextM);
      if (targetTime < minDate) {
        nextH = minDate.getHours();
        nextM = minDate.getMinutes();
        setSelectedHour(nextH);
        setSelectedMinute(nextM);
      }
    }

    emitChange(newDate, nextH, nextM);
    if (mode === 'date') {
      setIsOpen(false);
      triggerRef.current?.focus();
    }
    if (mode === 'datetime' && window.innerWidth < 640) {
      setActiveTab('time');
    }
  };

  const handleSelectHour = (h: number) => {
    if (isTimeDisabled(h, selectedMinute)) return;
    setSelectedHour(h);
    const baseDate = selectedDate || getCurrentDate();
    setSelectedDate(baseDate);
    emitChange(baseDate, h, selectedMinute);
  };

  const handleSelectMinute = (m: number) => {
    if (isTimeDisabled(selectedHour, m)) return;
    setSelectedMinute(m);
    const baseDate = selectedDate || getCurrentDate();
    setSelectedDate(baseDate);
    emitChange(baseDate, selectedHour, m);
  };

  const handleSetNow = () => {
    const now = getCurrentDate();
    if (minDate && (earliestShortcut || now < minDate)) {
      setSelectedDate(minDate);
      setSelectedHour(minDate.getHours());
      setSelectedMinute(minDate.getMinutes());
      setCurrentYear(minDate.getFullYear());
      setCurrentMonth(minDate.getMonth());
      emitChange(minDate, minDate.getHours(), minDate.getMinutes());
      return;
    }
    setSelectedDate(now);
    setSelectedHour(now.getHours());
    setSelectedMinute(now.getMinutes());
    setCurrentYear(now.getFullYear());
    setCurrentMonth(now.getMonth());
    emitChange(now, now.getHours(), now.getMinutes());
  };

  const handleClear = () => {
    setSelectedDate(null);
    onChange?.('');
    setIsOpen(false);
  };

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  // Calendar Math
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay(); // 0 is Sunday
  const adjustedFirstDay = firstDayIndex === 0 ? 6 : firstDayIndex - 1;

  const today = getCurrentDate();
  const isCurrentMonthToday = today.getFullYear() === currentYear && today.getMonth() === currentMonth;

  // Nhãn hiển thị trực quan trong ô Input trigger
  const displayLabel = useMemo(() => {
    if (!selectedDate) return '';
    const dayOfWeekName = FULL_DAYS_OF_WEEK[selectedDate.getDay()];
    const d = padZero(selectedDate.getDate());
    const m = padZero(selectedDate.getMonth() + 1);
    const y = selectedDate.getFullYear();

    if (mode === 'date') {
      return `${dayOfWeekName}, ${d}/${m}/${y}`;
    }
    const h = padZero(selectedHour);
    const min = padZero(selectedMinute);
    return `${compact ? '' : `${dayOfWeekName}, `}${d}/${m}/${y} • ${h}:${min}`;
  }, [selectedDate, selectedHour, selectedMinute, mode, compact]);

  const renderPopover = (node: React.ReactNode) => {
    if (inlinePopoverRef?.current) return createPortal(node, inlinePopoverRef.current);
    if (popoverPortalRef?.current) return createPortal(node, popoverPortalRef.current);
    return node;
  };

  return (
    <div ref={containerRef} className={`relative inline-block w-full ${className || ''}`}>
      {label && (
        <label className="block text-xs font-bold text-[#1A1612] mb-1.5">{label}</label>
      )}

      {/* Trigger Button / Input Box */}
      <div
        id={id}
        ref={triggerRef}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={ariaLabel || label || popoverTitle || placeholder}
        aria-disabled={disabled}
        onKeyDown={(e) => {
          if (isOpen && e.key === 'Escape') {
            e.stopPropagation();
            setIsOpen(false);
          } else if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            togglePicker();
          }
        }}
        onClick={togglePicker}
        className={`group w-full ${
          compact ? 'h-[42px] px-2.5 py-2 gap-1.5 rounded-[10px] border-[#EAE4D7]' : 'rounded-xl border-[#EEDFC6] px-3.5 py-2.5 gap-2.5'
        } bg-white text-left ${compact ? 'text-[11px]' : 'text-xs sm:text-sm'} font-normal text-[#1A1612] outline-none transition-all flex items-center justify-between cursor-pointer select-none border focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 ${
          isOpen
            ? 'border-[#C59B58] ring-2 ring-[#C59B58]/20 shadow-md'
            : 'hover:border-[#C59B58] hover:shadow-xs'
        } ${disabled ? 'opacity-50 cursor-not-allowed bg-[#FAF8F5]' : ''}`}
      >
        <div className="flex items-center gap-2.5 truncate pointer-events-none min-w-0">
          <div className={`${compact ? 'w-4 h-5 border-0 bg-transparent rounded-none' : 'w-8 h-8 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6]'} flex items-center justify-center shrink-0 text-[#B88E4F] group-hover:scale-105 transition`}>
            {mode === 'datetime' ? <Clock className="w-4 h-4 text-[#B88E4F]" /> : <Calendar className="w-4 h-4 text-[#B88E4F]" />}
          </div>
          <div className="flex flex-col min-w-0 truncate">
            {displayLabel ? (
              <span className={`font-bold text-[#1A1612] truncate text-xs ${compact ? '' : 'sm:text-sm'}`}>
                {displayLabel}
              </span>
            ) : (
              <span className="text-[#8C7D6B]/80 font-normal text-xs sm:text-sm truncate">
                {placeholder}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {displayLabel && !disabled && !(compact && required) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="p-1 text-[#8C7D6B] hover:text-[#DC2626] rounded-full hover:bg-[#FAF8F5] transition cursor-pointer"
              title="Xóa thời gian"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="text-[10px] font-bold text-[#B88E4F] bg-[#FBF5EB] px-2 py-0.5 rounded-full border border-[#EEDFC6] hidden sm:inline-block">
            {mode === 'datetime' ? '24h' : 'Ngày'}
          </span>
        </div>
      </div>

      {/* Hidden real input for native form validity if required */}
      {required && (
        <input
          type="text"
          value={displayLabel}
          required={required}
          onChange={() => {}}
          className="sr-only"
          tabIndex={-1}
        />
      )}

      {/* Dropdown Popover Modal */}
      {isOpen && renderPopover(
        <div
          ref={popoverRef}
          tabIndex={popoverPortalRef ? -1 : undefined}
          role="group"
          aria-label={popoverTitle || 'Chọn ngày giờ'}
          onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setIsOpen(false); triggerRef.current?.focus(); } }}
          className={`${popoverClassName} ${smallCalendar ? 'scanms-small-calendar' : ''} ${
            inline ? 'relative mt-1.5 shadow-sm' : inlinePopoverRef ? 'relative inset-auto shadow-none' : popoverPortalRef ? 'fixed' : 'absolute top-[calc(100%+6px)]'
          } ${!inline && !inlinePopoverRef && !popoverPortalRef ? (popoverAlign === 'end' ? 'right-0' : 'left-0') : ''} ${popoverPortalRef ? 'z-[100]' : 'z-50'} ${
            compact ? `${smallCalendar ? 'p-2.5' : 'p-3.5'} rounded-[14px] border border-[#EEDFC6]` : 'rounded-2xl border border-[#EEDFC6] p-4 shadow-2xl shadow-[#C59B58]/10'
          } bg-white outline-none ring-1 ring-[#C59B58]/15 ${popoverPortalRef ? 'shadow-xl shadow-[#231D15]/15' : 'transition-all animate-in fade-in zoom-in-95 duration-150'} ${
            smallCalendar && mode === 'datetime' ? 'w-[288px] max-w-full' : mode === 'datetime'
              ? 'w-[320px] sm:w-[480px] max-w-[calc(100vw-2rem)]'
              : 'w-[280px] sm:w-[310px]'
          }`}
          style={popoverPortalRef ? {
            top: popoverPosition?.top ?? 8,
            left: popoverPosition?.left ?? 8,
            width: popoverPosition?.width ?? 310,
            maxHeight: 'calc(100vh - 16px)',
            overflowY: 'auto',
          } : undefined}
        >
          {/* Header Preview */}
          <div className={`border-b border-[#F3EFE6] flex items-center justify-between gap-2 ${smallCalendar ? 'mb-2 pb-1.5' : 'mb-3.5 pb-2.5'}`}>
            <span className="text-xs font-bold text-[#7D715E] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C59B58]" />
              {popoverTitle || (mode === 'datetime' ? 'Chọn ngày & giờ phát sóng' : 'Chọn ngày')}
            </span>
            {displayLabel && !compact && (
              <span className="text-[11px] font-extrabold text-[#B88E4F] bg-[#FAF8F5] px-2.5 py-0.5 rounded-lg border border-[#EEDFC6] flex items-center gap-1 shadow-2xs">
                <Sparkles className="w-3 h-3 text-[#B88E4F]" />
                {displayLabel}
              </span>
            )}
            {compact && (
              <button
                type="button"
                className="grid place-items-center w-[26px] h-[26px] border-0 rounded-lg bg-[#FAF8F5] text-[#7D715E] hover:bg-[#FBF5EB] hover:text-[#B88E4F] transition-colors cursor-pointer"
                aria-label="Đóng lịch"
                onClick={() => { setIsOpen(false); triggerRef.current?.focus(); }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Mobile Tab Switcher (if datetime mode on small screens) */}
          {mode === 'datetime' && (
            <div className={`scanms-datetime-tabs flex ${smallCalendar ? 'mb-2' : 'mb-3 sm:hidden'} gap-2 rounded-xl bg-[#FAF8F5] p-1 border border-[#EEDFC6]`}>
              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                aria-pressed={activeTab === 'calendar'}
                className={`relative flex-1 py-1.5 text-xs font-bold rounded-lg transition after:pointer-events-none after:absolute after:-right-[5px] after:top-1/2 after:h-3 after:w-px after:-translate-y-1/2 after:bg-[#EAE4D7] after:content-[''] ${
                  activeTab === 'calendar'
                    ? 'bg-white text-[#1A1612] shadow-xs'
                    : 'text-[#7D715E] hover:text-[#1A1612]'
                }`}
              >
                <Calendar size={13} className="inline mr-1" /> Ngày
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('time')}
                aria-pressed={activeTab === 'time'}
                className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition ${
                  activeTab === 'time'
                    ? 'bg-white text-[#1A1612] shadow-xs'
                    : 'text-[#7D715E] hover:text-[#1A1612]'
                }`}
              >
                <Clock size={13} className="inline mr-1" /> Giờ ({padZero(selectedHour)}:{padZero(selectedMinute)})
              </button>
            </div>
          )}

          {/* Main Content Area */}
          <div className={`scanms-datetime-content flex flex-col gap-4 ${smallCalendar ? '' : 'sm:flex-row'}`}>
            {/* Left: Calendar Panel (Giữ nguyên logic và cấu trúc ngày) */}
            <div
              className={`scanms-datetime-calendar flex-1 ${inline ? 'min-w-0' : 'min-w-[210px]'} ${
                mode === 'datetime' && activeTab === 'time' ? (smallCalendar ? 'hidden' : 'hidden sm:block') : 'block'
              }`}
            >
              {/* Month / Year Navigation */}
              <div className="flex items-center justify-between mb-2.5 px-1">
                <span className="text-xs sm:text-sm font-extrabold text-[#1A1612]">
                  {MONTH_NAMES[currentMonth]} {currentYear}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    disabled={Boolean(earliestShortcut && minDate && new Date(currentYear, currentMonth, 1) <= minDate)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#EEDFC6] bg-white text-[#7D715E] hover:text-[#B88E4F] hover:bg-[#FAF8F5] transition cursor-pointer shadow-2xs"
                    title="Tháng trước"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#EEDFC6] bg-white text-[#7D715E] hover:text-[#B88E4F] hover:bg-[#FAF8F5] transition cursor-pointer shadow-2xs"
                    title="Tháng sau"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Day Headers */}
              <div className="grid grid-cols-7 gap-1 text-center mb-1">
                {DAYS_OF_WEEK.map((day) => (
                  <div key={day} className="text-[11px] font-bold text-[#8C7D6B] py-1">
                    {day}
                  </div>
                ))}
              </div>

              {/* Day Grid */}
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: adjustedFirstDay }).map((_, idx) => (
                  <div key={`empty-${idx}`} />
                ))}

                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const isDisabled = isDayDisabled(currentYear, currentMonth, day);
                  const isSelected =
                    selectedDate &&
                    selectedDate.getFullYear() === currentYear &&
                    selectedDate.getMonth() === currentMonth &&
                    selectedDate.getDate() === day;
                  const isToday = isCurrentMonthToday && today.getDate() === day;

                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={isDisabled}
                      aria-label={`${padZero(day)}/${padZero(currentMonth + 1)}/${currentYear}`}
                      aria-pressed={Boolean(isSelected)}
                      onClick={() => handleSelectDay(day)}
                      className={`scanms-datetime-day relative max-w-full justify-self-center ${smallCalendar ? 'size-7' : 'size-7 sm:size-8'} rounded-lg text-xs font-semibold flex items-center justify-center transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#C59B58] text-white font-bold shadow-md shadow-[#C59B58]/30 scale-105'
                          : isDisabled
                          ? 'text-[#A89E90]/40 bg-[#FAF8F5]/40 cursor-not-allowed line-through'
                          : isToday
                          ? 'border border-[#C59B58] text-[#B88E4F] font-bold bg-[#FBF5EB]/50 hover:bg-[#FBF5EB]'
                          : 'text-[#1A1612] hover:bg-[#FBF5EB] hover:text-[#B88E4F]'
                      }`}
                    >
                      {day}
                      {isToday && !isSelected && (
                        <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[#C59B58]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Time Chooser (ĐÃ ĐƯỢC THIẾT KẾ LẠI: TONE SÁNG, SANG TRỌNG, RỘNG RÃI & MƯỢT MÀ) */}
            {mode === 'datetime' && (
              <div
                className={`scanms-datetime-time shrink-0 ${smallCalendar ? '[&_.scanms-datetime-time-list]:h-36' : 'sm:w-[205px] sm:border-l sm:border-[#F3EFE6] sm:pl-4'} ${
                  activeTab === 'calendar' ? (smallCalendar ? 'hidden' : 'hidden sm:block') : 'block'
                }`}
              >
                {/* Hai cột cuộn Giờ & Phút rộng rãi, sáng sủa, thanh cuộn ẩn hoàn toàn với no-scrollbar */}
                <div className="flex gap-2.5">
                  {/* Cột Giờ (00 - 23) */}
                  <div className="flex-1 flex flex-col items-center">
                    <span className="text-[11px] font-bold text-[#8C7D6B] mb-2 px-1">Giờ</span>
                    <div
                      ref={hourScrollRef}
                      className="scanms-datetime-time-list h-56 w-full overflow-y-auto rounded-xl border border-[#EEDFC6] bg-[#FAF8F5]/60 p-1 space-y-1 no-scrollbar"
                    >
                      {Array.from({ length: 24 }).map((_, h) => {
                        const disabled = isTimeDisabled(h, selectedMinute);
                        const isSelected = selectedHour === h;
                        return (
                          <button
                            key={h}
                            type="button"
                            disabled={disabled}
                            aria-label={`${padZero(h)} giờ`}
                            aria-pressed={isSelected}
                            onClick={() => handleSelectHour(h)}
                            className={`w-full h-7 rounded-lg text-xs font-bold text-center transition-all cursor-pointer flex items-center justify-center ${
                              isSelected
                                ? 'bg-[#C59B58] text-white font-extrabold shadow-xs scale-105'
                                : disabled
                                ? 'text-[#A89E90]/40 cursor-not-allowed'
                                : 'text-[#1A1612] hover:bg-white hover:text-[#B88E4F] hover:shadow-2xs'
                            }`}
                          >
                            {padZero(h)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cột Phút (00 - 59) */}
                  <div className="flex-1 flex flex-col items-center">
                    <span className="text-[11px] font-bold text-[#8C7D6B] mb-2 px-1">Phút</span>
                    <div
                      ref={minuteScrollRef}
                      className="scanms-datetime-time-list h-56 w-full overflow-y-auto rounded-xl border border-[#EEDFC6] bg-[#FAF8F5]/60 p-1 space-y-1 no-scrollbar"
                    >
                      {Array.from({ length: 60 }).map((_, m) => {
                        const disabled = isTimeDisabled(selectedHour, m);
                        const isSelected = selectedMinute === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            disabled={disabled}
                            aria-label={`${padZero(m)} phút`}
                            aria-pressed={isSelected}
                            onClick={() => handleSelectMinute(m)}
                            className={`w-full h-7 rounded-lg text-xs font-bold text-center transition-all cursor-pointer flex items-center justify-center ${
                              isSelected
                                ? 'bg-[#C59B58] text-white font-extrabold shadow-xs scale-105'
                                : disabled
                                ? 'text-[#A89E90]/40 cursor-not-allowed'
                                : 'text-[#1A1612] hover:bg-white hover:text-[#B88E4F] hover:shadow-2xs'
                            }`}
                          >
                            {padZero(m)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions (Sáng sủa, sắc nét) */}
          <div className={`scanms-datetime-footer border-t border-[#F3EFE6] flex items-center ${compact && required ? 'justify-end' : 'justify-between'} text-xs ${smallCalendar ? 'mt-2 pt-2' : 'mt-3.5 pt-3'}`}>
            {!(compact && required) && <button
              type="button"
              onClick={handleClear}
              className="text-[#8C7D6B] hover:text-[#DC2626] font-semibold transition cursor-pointer text-xs"
            >
              Xóa
            </button>}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSetNow}
                className="px-3 py-1.5 rounded-xl border border-[#EEDFC6] bg-white text-[#B88E4F] font-bold hover:bg-[#FAF8F5] transition cursor-pointer text-xs shadow-2xs"
              >
                {earliestShortcut && minDate ? 'Ngày sớm nhất' : 'Bây giờ'}
              </button>
              <button
                type="button"
                onClick={() => { setIsOpen(false); triggerRef.current?.focus(); }}
                className="px-4 py-1.5 rounded-xl bg-[#C59B58] text-white font-extrabold hover:bg-[#B88E4F] shadow-sm shadow-[#C59B58]/20 transition cursor-pointer flex items-center gap-1.5 text-xs"
              >
                <Check className="w-3.5 h-3.5" />
                Xong
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DateTimePicker;
