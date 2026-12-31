import React, { useState, useRef, useEffect, useLayoutEffect, useId } from 'react';
import { ChevronDown, Check, Search, X } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
}

export interface CustomSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onOptionIntent?: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  searchable?: boolean;
  placement?: 'auto' | 'top' | 'bottom';
  compact?: boolean;
  allowClear?: boolean;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  id,
  value,
  onChange,
  onOptionIntent,
  options,
  placeholder = '-- Chọn --',
  disabled = false,
  required = false,
  className = '',
  searchable,
  placement = 'auto',
  compact = false,
  allowClear = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const generatedId = useId();
  const selectId = id || generatedId;

  // Auto-enable search if there are more than 7 options
  const isSearchable = searchable ?? options.length > 7;

  // Find currently selected option
  const selectedOption = options.find((opt) => String(opt.value) === String(value));

  // Keep the menu in the browser top layer, inside the dialog DOM for focus handling.
  useLayoutEffect(() => {
    if (!isOpen || disabled) return;
    const menu = menuRef.current;
    const trigger = triggerRef.current;
    if (!menu || !trigger) return;
    menu.showPopover?.();
    const boundary = trigger.closest('[data-select-bounds]');
    const position = () => {
      const rect = trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportWidth = viewport?.width ?? window.innerWidth;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const bounds = boundary?.getBoundingClientRect();
      const bottom = Math.min(viewportBottom, bounds?.bottom ?? viewportBottom);
      const top = Math.max(viewportTop, bounds?.top ?? viewportTop);
      const below = Math.max(0, bottom - rect.bottom - 14);
      const above = Math.max(0, rect.top - top - 14);
      const upwards = placement === 'top'
        ? above >= 160 || above > below
        : placement === 'bottom'
        ? below < 160 && above > below
        : below < 240 && above > below;
      const available = upwards ? above : below;
      menu.style.width = `${Math.min(rect.width, compact ? 360 : Infinity, viewportWidth - 16)}px`;
      menu.style.maxHeight = `${Math.min(compact ? 220 : 280, available)}px`;
      menu.style.left = `${Math.max(viewportLeft + 8, Math.min(rect.left, viewportLeft + viewportWidth - menu.offsetWidth - 8))}px`;
      menu.style.top = `${upwards ? rect.top - menu.offsetHeight - 6 : rect.bottom + 6}px`;
      menu.dataset.side = upwards ? 'top' : 'bottom';
      if (rect.bottom < top || rect.top > bottom) setIsOpen(false);
    };
    position();
    const onScroll = (event: Event) => { if (!menu.contains(event.target as Node)) position(); };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', position);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    const observer = new ResizeObserver(position);
    observer.observe(trigger);
    if (boundary) observer.observe(boundary);
    observer.observe(menu);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
      observer.disconnect();
      if (menu.matches(':popover-open')) menu.hidePopover?.();
    };
  }, [isOpen, disabled, isSearchable, placement, compact]);

  useEffect(() => { if (disabled) setIsOpen(false); }, [disabled]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Focus search input on open
  useEffect(() => {
    if (isOpen && isSearchable && searchInputRef.current) {
      searchInputRef.current.focus();
    }
    if (!isOpen) {
      setSearchQuery('');
    }
  }, [isOpen, isSearchable]);

  // Filter options by search query
  const filteredOptions = isSearchable && searchQuery.trim()
    ? options.filter((opt) =>
        opt.label.toLowerCase().includes(searchQuery.toLowerCase().trim())
      )
    : options;

  return (
    <div ref={containerRef} className={`relative min-w-0 max-w-full w-full ${className}`} onKeyDownCapture={event => {
      if (isOpen && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }}>
      {/* Hidden input for HTML form validation */}
      {required && (
        <input
          tabIndex={-1}
          autoComplete="off"
          value={value}
          onChange={() => {}}
          required={required}
          className="sr-only"
        />
      )}

      {/* Trigger Button */}
      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={`w-full min-h-11 min-w-0 bg-[#FAF8F5] border rounded-xl px-3.5 py-2 text-base sm:text-sm font-semibold text-left flex items-center justify-between gap-2 transition-all duration-200 cursor-pointer shadow-2xs outline-none ${
          disabled
            ? 'opacity-50 cursor-not-allowed border-[#EAE4D7] text-[#7D715E]'
            : isOpen
            ? 'bg-white border-[#C59B58] ring-2 ring-[#C59B58]/20 text-[#1A1612]'
            : 'border-[#EAE4D7] text-[#1A1612] hover:border-[#C59B58]/60 hover:bg-white'
        }`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${selectId}-options` : undefined}
      >
        <span className={`min-w-0 truncate ${!selectedOption ? 'text-[#7D715E] font-normal' : 'text-[#1A1612]'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#B88E4F] transition-transform duration-200 shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Floating Dropdown Menu */}
      {isOpen && (
        <div
          ref={menuRef}
          id={`${selectId}-options`}
          popover="manual"
          role="listbox"
          aria-labelledby={selectId}
          style={{ position: 'fixed', inset: 'auto', margin: 0 }}
          className={`custom-select-menu ${compact ? 'custom-select-menu-compact' : ''} z-[100] bg-white border border-[#EEDFC6] rounded-xl shadow-xl p-1.5 flex flex-col gap-1 overflow-hidden`}
        >
          {/* Quick Search Header if options > 7 */}
          {isSearchable && (
            <div className="relative shrink-0 px-2 py-1.5 border-b border-[#EAE4D7] pb-2">
              <div className="custom-select-search flex items-center gap-1.5 bg-[#FAF8F5] border border-[#EAE4D7] focus-within:border-[#C59B58] focus-within:bg-white rounded-lg px-2 py-1 transition">
                <Search className="w-3 h-3 text-[#B88E4F] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm nhanh..."
                  className="min-w-0 w-full bg-transparent text-base sm:text-sm text-[#1A1612] outline-none placeholder-[#7D715E]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa tìm kiếm"
                    className="flex size-11 shrink-0 items-center justify-center rounded-lg text-[#7D715E] hover:text-[#1A1612]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Options Scrollable Container */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5">
            {/* Default Placeholder Option (e.g. unselect or default) */}
            {allowClear && <button
              type="button"
              onClick={() => {
                onChange('');
                setIsOpen(false);
                triggerRef.current?.focus();
              }}
              className={`w-full min-h-11 px-3 py-2 rounded-xl text-sm text-left transition flex items-center justify-between cursor-pointer ${
                value === ''
                  ? 'bg-[#FBF5EB] text-[#B88E4F] font-bold border border-[#EEDFC6]'
                  : 'text-[#7D715E] hover:bg-[#FAF8F5] hover:text-[#1A1612]'
              }`}
            >
              <span>{placeholder}</span>
              {value === '' && <Check className="w-3.5 h-3.5 text-[#B88E4F]" />}
            </button>}

            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[#7D715E]">
                Không tìm thấy kết quả phù hợp
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onPointerEnter={onOptionIntent && (() => onOptionIntent(opt.value))}
                    onFocus={onOptionIntent && (() => onOptionIntent(opt.value))}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`w-full min-h-11 px-3 py-2 rounded-xl text-sm text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[#FBF5EB] text-[#B88E4F] font-black border border-[#EEDFC6] shadow-2xs'
                        : 'text-[#1A1612] hover:bg-[#FAF8F5] hover:text-[#B88E4F]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
