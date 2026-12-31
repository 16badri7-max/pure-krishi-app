import React from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';

export const GrowingPlantLoader: React.FC<{ label?: string }> = ({ label = 'Growing fresh harvest data...' }) => {
  return (
    <div className="flex flex-col items-center justify-center py-8 px-4 text-center space-y-3" role="status" aria-live="polite">
      <div className="relative w-16 h-16 rounded-2xl bg-[#F0F7F0] border border-[#176B45]/20 flex items-center justify-center shadow-sm">
        <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
          {/* Soil mound */}
          <path d="M12 52 Q32 44 52 52 Z" fill="#78350f" />
          {/* Growing stem */}
          <path
            d="M32 48 L32 22"
            stroke="#15803d"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="motion-safe:animate-pulse"
          />
          {/* Left leaf */}
          <path d="M32 36 Q18 30 20 20 Q30 22 32 36 Z" fill="#22c55e" />
          {/* Right leaf */}
          <path d="M32 30 Q46 24 44 14 Q34 16 32 30 Z" fill="#4ade80" />
          {/* Top sprout bud */}
          <circle cx="32" cy="18" r="4" fill="#fbbf24" className="motion-safe:animate-bounce" />
        </svg>
      </div>
      <p className="text-xs font-bold text-[#104D35]">{label}</p>
    </div>
  );
};

interface OrderSuccessCelebrationProps {
  title: string;
  subtitle: string;
  details?: React.ReactNode;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export const OrderSuccessCelebration: React.FC<OrderSuccessCelebrationProps> = ({
  title,
  subtitle,
  details,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}) => {
  return (
    <div className="relative overflow-hidden text-center space-y-4 p-4">
      <div className="relative mx-auto w-20 h-20 rounded-full bg-gradient-to-br from-emerald-100 to-green-200 text-[#176B45] flex items-center justify-center shadow-md motion-safe:animate-bounce">
        <CheckCircle2 className="w-11 h-11" />
        <Sparkles className="w-5 h-5 text-amber-500 absolute -top-1 -right-1" />
      </div>

      <div className="flex justify-center gap-1.5 text-lg" aria-hidden="true">
        <span>🌱</span>
        <span>🥬</span>
        <span>🍅</span>
        <span>🌾</span>
      </div>

      <div>
        <h3 className="text-base font-extrabold text-[#17231C]">{title}</h3>
        <p className="text-xs text-[#66736A] mt-1 leading-relaxed">{subtitle}</p>
      </div>

      {details && (
        <div className="bg-[#FAF8F0] border border-[#176B45]/15 rounded-2xl p-3.5 text-left text-xs space-y-1">
          {details}
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-2 pt-2">
        {secondaryLabel && onSecondary && (
          <button
            type="button"
            onClick={onSecondary}
            className="px-4 py-2.5 rounded-xl border border-[#176B45]/20 text-xs font-bold text-[#104D35] hover:bg-[#F0F7F0]"
          >
            {secondaryLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onPrimary}
          className="px-5 py-2.5 bg-[#176B45] hover:bg-[#104D35] text-white font-bold text-xs rounded-xl shadow-md transition-all"
        >
          {primaryLabel}
        </button>
      </div>
    </div>
  );
};
