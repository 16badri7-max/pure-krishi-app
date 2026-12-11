import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export type BadgeTone = 'emerald' | 'amber' | 'rose' | 'sky' | 'indigo' | 'slate';

const TONE_MAP: Record<BadgeTone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80',
  amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80',
  rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80',
  sky: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/80',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/80',
  slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const StatusBadge: React.FC<{ tone?: BadgeTone; children: React.ReactNode; className?: string }> = ({
  tone = 'slate',
  children,
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${TONE_MAP[tone]} ${className}`}
  >
    {children}
  </span>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
    <div>
      <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
        {title}
      </h1>
      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ReactNode;
  accent?: string;
  onClick?: () => void;
}> = ({ label, value, hint, icon, accent = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300', onClick }) => (
  <div
    onClick={onClick}
    className={`bg-white dark:bg-[#101C17] rounded-2xl border border-slate-200/80 dark:border-emerald-900/50 p-4 shadow-sm transition-all ${
      onClick ? 'cursor-pointer hover:border-[#176B45] dark:hover:border-emerald-500 hover:shadow-md' : ''
    }`}
  >
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{label}</p>
        <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tracking-tight">{value}</p>
        {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{hint}</p>}
      </div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>{icon}</div>
    </div>
  </div>
);

export const DataCard: React.FC<{
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, headerRight, children, className = '' }) => (
  <div
    className={`bg-white dark:bg-[#101C17] rounded-2xl border border-slate-200/80 dark:border-emerald-900/50 shadow-sm overflow-hidden ${className}`}
  >
    {(title || headerRight) && (
      <div className="px-5 py-4 border-b border-slate-100 dark:border-emerald-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          {title && <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>}
          {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        {headerRight && <div className="flex items-center gap-2 flex-wrap">{headerRight}</div>}
      </div>
    )}
    {children}
  </div>
);

export const AdminModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: 'md' | 'lg' | '2xl';
  children: React.ReactNode;
}> = ({ isOpen, onClose, title, subtitle, maxWidth = 'lg', children }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const widthClass =
    maxWidth === 'md' ? 'max-w-md' : maxWidth === '2xl' ? 'max-w-2xl' : 'max-w-lg';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div
        className={`w-full ${widthClass} bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/60 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-emerald-900/40 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-emerald-950/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
}> = ({ icon, title, description }) => (
  <div className="py-12 px-6 text-center">
    <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-emerald-950/60 text-slate-400 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
      {icon}
    </div>
    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</p>
    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">{description}</p>
  </div>
);

export const FeedbackBanner: React.FC<{
  feedback: { type: 'success' | 'error'; message: string } | null;
  onDismiss?: () => void;
}> = ({ feedback, onDismiss }) => {
  if (!feedback) return null;
  const styles =
    feedback.type === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
      : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300';

  return (
    <div className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${styles}`}>
      <span>{feedback.message}</span>
      {onDismiss && (
        <button onClick={onDismiss} className="opacity-70 hover:opacity-100">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
