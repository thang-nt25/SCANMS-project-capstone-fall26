import React, { useState } from 'react';
import { Landmark, ChevronDown } from 'lucide-react';
import { type VietQrBank, findBankByQuery } from '@/config/banks.config';
import { BankSelectorModal } from './BankSelectorModal';

export interface BankSelectTriggerProps {
  value: string; // Tên ngân hàng hoặc mã BIN
  onChange: (bankName: string, bank?: VietQrBank) => void;
  disabled?: boolean;
  required?: boolean;
  label?: string;
  placeholder?: string;
  className?: string;
  compact?: boolean;
  spacious?: boolean;
}

export const BankSelectTrigger: React.FC<BankSelectTriggerProps> = ({
  value,
  onChange,
  disabled = false,
  required = false,
  label,
  placeholder = '-- Chọn ngân hàng từ danh sách VietQR --',
  className,
  compact = false,
  spacious,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);

  const currentBank = findBankByQuery(value);

  const handleSelectBank = (bank: VietQrBank) => {
    // Lưu định dạng chuẩn: "MBBank (970422) - Ngân hàng TMCP Quân đội" hoặc "MBBank"
    onChange(`${bank.shortName} (${bank.name})`, bank);
  };

  return (
    <div className={`text-left ${className || 'w-full'}`}>
      {label && (
        <label className="text-xs font-bold text-[#1A1612] block mb-1.5">
          {label} {required && <strong className="text-rose-600">*</strong>}
        </label>
      )}

      {/* Hidden input for HTML5 form validation */}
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

      <button
        type="button"
        disabled={disabled}
        aria-label={currentBank ? `Đổi ngân hàng: ${currentBank.shortName}` : 'Chọn ngân hàng thụ hưởng'}
        aria-haspopup="dialog"
        aria-expanded={isModalOpen}
        onClick={() => !disabled && setIsModalOpen(true)}
        className={`bank-select-trigger w-full h-11 px-3.5 border transition-all flex items-center justify-between gap-2.5 text-left cursor-pointer shadow-2xs ${compact ? 'rounded-lg!' : 'rounded-xl'} ${
          disabled
            ? 'opacity-50 cursor-not-allowed bg-[#FAF8F5] border-[#EAE4D7]'
            : currentBank && !compact
            ? 'bg-[#FAF8F5] hover:bg-white border-[#C59B58] ring-1 ring-[#C59B58]/20'
            : 'bg-[#FAF8F5] hover:bg-white border-[#EAE4D7] hover:border-[#C59B58]/60'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {currentBank ? (
            <>
              <div className="bank-select-logo w-8 h-7 rounded-lg bg-white border border-[#EAE4D7] p-0.5 flex items-center justify-center shrink-0 shadow-2xs">
                {failedLogo === currentBank.logo ? <Landmark className="w-4 h-4 text-[#B88E4F]" aria-hidden="true"/> : <img
                  src={currentBank.logo}
                  alt={currentBank.shortName}
                  className="max-w-full max-h-full object-contain"
                  onError={() => setFailedLogo(currentBank.logo)}
                />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <strong className="text-xs font-black text-[#1A1612] truncate">
                    {currentBank.shortName}
                  </strong>
                  {!compact && <span className="bank-select-bin text-[9.5px] font-mono font-bold bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] px-1 py-0.2 rounded">
                    BIN {currentBank.bin}
                  </span>}
                </div>
                <p className="text-[10.5px] text-[#7D715E] truncate leading-none mt-0.5">
                  {currentBank.name}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="w-7 h-7 rounded-lg bg-white border border-[#EAE4D7] flex items-center justify-center text-[#B88E4F] shrink-0">
                <Landmark className="w-3.5 h-3.5 text-[#B88E4F]" />
              </div>
              <span className="text-xs text-[#7D715E] font-medium truncate">
                {value || placeholder}
              </span>
            </>
          )}
        </div>

        <div className="bank-select-action flex items-center gap-1 shrink-0 text-[#B88E4F]">
          <span className="text-[11px] font-bold hidden sm:inline">
            {currentBank ? 'Đổi' : 'Chọn'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[#7D715E]" />
        </div>
      </button>

      {/* Modal Danh sách Ngân Hàng Việt Nam */}
      <BankSelectorModal
        spacious={spacious}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSelectBank={handleSelectBank}
        selectedBankBin={currentBank?.bin}
        selectedBankName={value}
      />
    </div>
  );
};
