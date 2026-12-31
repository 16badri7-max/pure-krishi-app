import React from 'react';
import type { BulkBusinessTypeId } from '../../types';

export interface BulkBuyerTypeMeta {
  id: BulkBusinessTypeId;
  label: string;
  shortDesc: string;
  recommendedMoq: number;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  illustration: React.ReactNode;
}

const IllustrationBox: React.FC<{ bg: string; children: React.ReactNode }> = ({ bg, children }) => (
  <div
    className={`w-14 h-14 rounded-2xl ${bg} flex items-center justify-center shrink-0 shadow-md`}
    style={{ boxShadow: '0 8px 18px -6px rgba(16, 77, 53, 0.25), inset 0 2px 4px rgba(255,255,255,0.45)' }}
  >
    {children}
  </div>
);

export const BULK_BUYER_TYPES: BulkBuyerTypeMeta[] = [
  {
    id: 'hostel',
    label: 'Hostel',
    shortDesc: 'Daily staples, veggies & grains for student dining halls.',
    recommendedMoq: 25,
    accentBg: 'from-emerald-50 to-green-100/70',
    accentBorder: 'border-emerald-200 hover:border-emerald-400',
    accentText: 'text-emerald-900',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-emerald-400 to-green-600">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <rect x="8" y="10" width="32" height="30" rx="4" fill="#ffffff" />
          <rect x="13" y="15" width="6" height="6" rx="1" fill="#104D35" />
          <rect x="21" y="15" width="6" height="6" rx="1" fill="#104D35" />
          <rect x="29" y="15" width="6" height="6" rx="1" fill="#104D35" />
          <rect x="13" y="24" width="6" height="6" rx="1" fill="#34d399" />
          <rect x="29" y="24" width="6" height="6" rx="1" fill="#34d399" />
          <rect x="20" y="31" width="8" height="9" rx="1.5" fill="#176B45" />
        </svg>
      </IllustrationBox>
    ),
  },
  {
    id: 'pg',
    label: 'PG / Paying Guest Accommodation',
    shortDesc: 'Fresh home-style produce packs for resident kitchens.',
    recommendedMoq: 15,
    accentBg: 'from-teal-50 to-emerald-100/60',
    accentBorder: 'border-teal-200 hover:border-teal-400',
    accentText: 'text-teal-900',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-teal-400 to-emerald-600">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <path d="M6 23 L24 9 L42 23 Z" fill="#fde047" />
          <rect x="11" y="22" width="26" height="18" rx="3" fill="#ffffff" />
          <rect x="20" y="29" width="8" height="11" rx="1.5" fill="#176B45" />
          <circle cx="16" cy="28" r="2.5" fill="#34d399" />
          <circle cx="32" cy="28" r="2.5" fill="#34d399" />
        </svg>
      </IllustrationBox>
    ),
  },
  {
    id: 'restaurant',
    label: 'Restaurant',
    shortDesc: 'Chef-grade heirloom vegetables, herbs & seasonal fruits.',
    recommendedMoq: 20,
    accentBg: 'from-amber-50 to-orange-100/60',
    accentBorder: 'border-amber-200 hover:border-amber-400',
    accentText: 'text-amber-950',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-amber-400 to-orange-500">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <circle cx="24" cy="26" r="13" fill="#ffffff" />
          <circle cx="24" cy="26" r="8" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
          <path d="M14 10 L14 20 M11 10 L11 16 M17 10 L17 16" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M34 10 L34 22" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </IllustrationBox>
    ),
  },
  {
    id: 'hotel',
    label: 'Hotel',
    shortDesc: 'Certified organic supply for banquets, buffets & suites.',
    recommendedMoq: 30,
    accentBg: 'from-sky-50 to-indigo-100/60',
    accentBorder: 'border-sky-200 hover:border-sky-400',
    accentText: 'text-slate-900',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-sky-400 to-indigo-600">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <rect x="10" y="8" width="28" height="32" rx="4" fill="#ffffff" />
          <path d="M18 14 L20 11 L22 14 L24 11 L26 14 L28 11 L30 14" stroke="#f59e0b" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="15" y="19" width="6" height="5" rx="1" fill="#0ea5e9" />
          <rect x="27" y="19" width="6" height="5" rx="1" fill="#0ea5e9" />
          <rect x="15" y="27" width="6" height="5" rx="1" fill="#0ea5e9" />
          <rect x="27" y="27" width="6" height="5" rx="1" fill="#0ea5e9" />
        </svg>
      </IllustrationBox>
    ),
  },
  {
    id: 'cafe',
    label: 'Café',
    shortDesc: 'Fresh greens, avocados, berries & artisan spice lots.',
    recommendedMoq: 10,
    accentBg: 'from-rose-50 to-amber-50',
    accentBorder: 'border-rose-200 hover:border-rose-400',
    accentText: 'text-rose-950',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-rose-400 to-amber-500">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <path d="M12 20 H32 V30 C32 35 28 38 22 38 C16 38 12 35 12 30 Z" fill="#ffffff" />
          <path d="M32 22 H35 C37 22 38 24 38 26 C38 28 37 30 35 30 H32" stroke="#ffffff" strokeWidth="2.5" fill="none" />
          <path d="M18 14 Q20 10 18 8 M24 14 Q26 10 24 8" stroke="#fef08a" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      </IllustrationBox>
    ),
  },
  {
    id: 'catering',
    label: 'Catering Service',
    shortDesc: 'High-volume event & wedding harvest crates on schedule.',
    recommendedMoq: 50,
    accentBg: 'from-purple-50 to-violet-100/60',
    accentBorder: 'border-purple-200 hover:border-purple-400',
    accentText: 'text-purple-950',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-purple-400 to-violet-600">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <path d="M10 30 C10 20 38 20 38 30 Z" fill="#ffffff" />
          <circle cx="24" cy="18" r="3" fill="#fde047" />
          <rect x="8" y="31" width="32" height="4" rx="2" fill="#e9d5ff" />
        </svg>
      </IllustrationBox>
    ),
  },
  {
    id: 'mess',
    label: 'Mess / Canteen',
    shortDesc: 'Consistent weekly staples & bulk vegetables at contract rates.',
    recommendedMoq: 30,
    accentBg: 'from-lime-50 to-emerald-100/60',
    accentBorder: 'border-lime-300 hover:border-lime-500',
    accentText: 'text-lime-950',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-lime-500 to-emerald-600">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <rect x="9" y="14" width="30" height="22" rx="4" fill="#ffffff" />
          <rect x="13" y="18" width="10" height="7" rx="1.5" fill="#84cc16" />
          <rect x="25" y="18" width="10" height="7" rx="1.5" fill="#22c55e" />
          <rect x="13" y="27" width="22" height="5" rx="1.5" fill="#104D35" />
        </svg>
      </IllustrationBox>
    ),
  },
  {
    id: 'retail_store',
    label: 'Retail Store',
    shortDesc: 'Traceable organic packs ready for supermarket shelves.',
    recommendedMoq: 20,
    accentBg: 'from-green-50 to-emerald-100/70',
    accentBorder: 'border-green-200 hover:border-green-400',
    accentText: 'text-green-950',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-green-500 to-emerald-700">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <path d="M8 18 L12 10 H36 L40 18 Z" fill="#fde047" />
          <rect x="10" y="18" width="28" height="20" rx="3" fill="#ffffff" />
          <rect x="15" y="23" width="8" height="8" rx="1.5" fill="#22c55e" />
          <rect x="26" y="23" width="7" height="15" rx="1.5" fill="#104D35" />
        </svg>
      </IllustrationBox>
    ),
  },
  {
    id: 'other',
    label: 'Other Business',
    shortDesc: 'Custom B2B organic sourcing tailored to your organization.',
    recommendedMoq: 15,
    accentBg: 'from-stone-50 to-emerald-50/70',
    accentBorder: 'border-stone-200 hover:border-emerald-400',
    accentText: 'text-stone-900',
    illustration: (
      <IllustrationBox bg="bg-gradient-to-br from-emerald-600 to-teal-700">
        <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
          <rect x="11" y="12" width="26" height="26" rx="6" fill="#ffffff" />
          <path d="M24 18 V30 M18 24 H30" stroke="#176B45" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      </IllustrationBox>
    ),
  },
];

interface BulkBuyerTypesProps {
  selectedType: BulkBusinessTypeId | null;
  onSelect: (typeId: BulkBusinessTypeId) => void;
}

export const BulkBuyerTypes: React.FC<BulkBuyerTypesProps> = ({ selectedType, onSelect }) => {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-extrabold text-[#17231C]">Choose Your Business Type</h2>
        <p className="text-xs text-[#66736A] mt-0.5">
          Select your organization to unlock tailored bulk pack sizes, tiered pricing, and scheduled deliveries.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {BULK_BUYER_TYPES.map(type => {
          const isSelected = selectedType === type.id;
          return (
            <button
              key={type.id}
              type="button"
              onClick={() => onSelect(type.id)}
              className={`group relative flex items-start gap-3.5 p-4 rounded-2xl border-2 bg-gradient-to-br ${type.accentBg} ${type.accentBorder} text-left transition-all duration-200 motion-safe:hover:-translate-y-1 hover:shadow-lg ${
                isSelected ? 'ring-2 ring-[#176B45] shadow-md' : ''
              }`}
            >
              {type.illustration}
              <div className="flex-1 min-w-0 space-y-1">
                <h3 className={`font-extrabold text-sm leading-snug ${type.accentText}`}>{type.label}</h3>
                <p className="text-[11px] text-[#66736A] leading-relaxed">{type.shortDesc}</p>
                <span className="inline-block text-[10px] font-bold bg-white/80 text-[#104D35] px-2 py-0.5 rounded-full border border-[#176B45]/15">
                  MOQ from {type.recommendedMoq} units
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
