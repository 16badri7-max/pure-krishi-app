import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Volume2, VolumeX, RotateCcw, X, Sparkles } from 'lucide-react';

interface FarmerMascot3DProps {
  customerName: string;
  businessName?: string;
  buyerMode: 'individual' | 'bulk';
  onStartShopping?: () => void;
  variant?: 'sidebar' | 'banner';
}

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return 'Friend';
  return trimmed.split(/\s+/)[0];
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

export const FarmerMascot3D: React.FC<FarmerMascot3DProps> = ({
  customerName,
  businessName,
  buyerMode,
  onStartShopping,
  variant = 'banner',
}) => {
  const [closed, setClosed] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pk_farmer_muted') === '1';
    } catch {
      return false;
    }
  });
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [reducedMotion] = useState(prefersReducedMotion);
  const timerRef = useRef<number | null>(null);

  const firstName = getFirstName(customerName);
  const cleanBusiness = businessName?.trim();

  const greetingText =
    buyerMode === 'bulk' && cleanBusiness
      ? `Hi, ${cleanBusiness}! Welcome to the Pure Krishi family. Let's plan your next fresh supply order!`
      : `Hi, ${firstName}! Welcome to the Pure Krishi family! Let's explore fresh organic products together!`;

  const stopSpeech = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synthesis errors
      }
    }
    setIsSpeaking(false);
  }, []);

  const speakGreeting = useCallback(() => {
    stopSpeech();
    if (muted) {
      timerRef.current = window.setTimeout(() => setIsSpeaking(false), 3200);
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utterance = new SpeechSynthesisUtterance(greetingText);
        utterance.rate = 0.98;
        utterance.pitch = 1.05;
        utterance.lang = 'en-IN';
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
        timerRef.current = window.setTimeout(() => setIsSpeaking(false), 7500);
        return;
      } catch {
        // fall through
      }
    }

    timerRef.current = window.setTimeout(() => setIsSpeaking(false), 3200);
  }, [greetingText, muted, stopSpeech]);

  useEffect(() => {
    if (!closed) {
      const startTimer = window.setTimeout(() => speakGreeting(), 150);
      return () => {
        window.clearTimeout(startTimer);
        stopSpeech();
      };
    }
    return () => {
      stopSpeech();
    };
  }, [closed, buyerMode, cleanBusiness, firstName, speakGreeting, stopSpeech]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try {
      localStorage.setItem('pk_farmer_muted', next ? '1' : '0');
    } catch {
      // ignore
    }
    if (next) {
      stopSpeech();
    }
  };

  if (variant === 'sidebar') {
    return (
      <div
        className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#FAF8F0] to-[#EAF5EB] border border-[#176B45]/15 p-3 shadow-inner"
        role="region"
        aria-label="Support Local Farmers"
      >
        <div className="flex items-end justify-between gap-2">
          {/* Farmer Character */}
          <div className="relative w-20 h-24 shrink-0">
            <svg viewBox="0 0 120 128" className="w-full h-full overflow-visible" aria-hidden="true">
              <defs>
                <radialGradient id="sbFaceGrad" cx="45%" cy="35%" r="60%">
                  <stop offset="0%" stopColor="#fbd3b6" />
                  <stop offset="100%" stopColor="#e5a97c" />
                </radialGradient>
                <linearGradient id="sbTurbanGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#e5e7eb" />
                </linearGradient>
                <linearGradient id="sbShirtGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fef3c7" />
                  <stop offset="100%" stopColor="#fde68a" />
                </linearGradient>
              </defs>
              {/* Torso & Vest */}
              <path d="M22 124 C24 88, 96 88, 98 124 Z" fill="url(#sbShirtGrad)" />
              <path d="M40 90 L60 124 L80 90 Z" fill="#15803d" opacity="0.18" />
              {/* Thumbs-up / Waving Arm */}
              <g
                style={{
                  transformOrigin: '24px 96px',
                  animation: !reducedMotion && isSpeaking ? 'pkFarmerWave 1.4s ease-in-out infinite' : undefined,
                }}
              >
                <path d="M28 98 Q12 84 14 68" stroke="#fde68a" strokeWidth="11" strokeLinecap="round" fill="none" />
                <circle cx="14" cy="64" r="7.5" fill="url(#sbFaceGrad)" />
              </g>
              {/* Head */}
              <circle cx="60" cy="60" r="24" fill="url(#sbFaceGrad)" />
              <circle cx="44" cy="65" r="4" fill="#fb7185" opacity="0.3" />
              <circle cx="76" cy="65" r="4" fill="#fb7185" opacity="0.3" />
              {/* Eyes & Mustache */}
              <circle cx="51" cy="56" r="2.8" fill="#17231C" />
              <circle cx="69" cy="56" r="2.8" fill="#17231C" />
              <path d="M48 64 Q54 61 60 64 Q66 61 72 64" stroke="#451a03" strokeWidth="2.6" strokeLinecap="round" fill="none" />
              {isSpeaking && !reducedMotion ? (
                <ellipse cx="60" cy="70" rx="5.5" ry="3.8" fill="#991b1b">
                  <animate attributeName="ry" values="1.5;4.5;2;4;1.5" dur="0.55s" repeatCount="indefinite" />
                </ellipse>
              ) : (
                <path d="M53 69 Q60 75 67 69" stroke="#7c2d12" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              )}
              {/* Traditional Pagdi / Turban */}
              <path d="M32 48 C30 22, 90 22, 88 48 Q60 40 32 48 Z" fill="url(#sbTurbanGrad)" stroke="#d1d5db" strokeWidth="1.5" />
              <path d="M36 42 Q60 32 84 42" stroke="#16a34a" strokeWidth="3" fill="none" />
            </svg>
          </div>

          {/* Wooden "Support Local Farmers" Sign */}
          <div className="flex-1 flex flex-col items-end gap-2">
            <div className="w-full rounded-xl bg-gradient-to-br from-[#92582c] to-[#6f3f1d] border-2 border-[#b47442] px-2.5 py-2 text-center shadow-md -rotate-2">
              <p className="text-[11px] font-extrabold text-amber-50 leading-tight tracking-tight">
                Support
                <br />
                Local Farmers
              </p>
              <div className="text-[9px] text-amber-200/80 mt-0.5">♡ Pure Krishi</div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={speakGreeting}
                className="p-1.5 rounded-lg bg-white border border-[#176B45]/20 text-[#104D35] hover:bg-[#F0F7F0] transition-colors"
                title="Replay Farmer Greeting"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={toggleMute}
                className="p-1.5 rounded-lg bg-white border border-[#176B45]/20 text-[#104D35] hover:bg-[#F0F7F0] transition-colors"
                title={muted ? 'Unmute Voice' : 'Mute Voice'}
              >
                {muted ? <VolumeX className="w-3 h-3 text-amber-600" /> : <Volume2 className="w-3 h-3 text-emerald-700" />}
              </button>
            </div>
          </div>
        </div>
        <style>{`
          @keyframes pkFarmerWave {
            0%, 100% { transform: rotate(0deg); }
            50% { transform: rotate(-14deg); }
          }
        `}</style>
      </div>
    );
  }

  if (closed) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setClosed(false)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#176B45]/20 shadow-xs text-xs font-bold text-[#104D35] hover:bg-[#F0F7F0] transition-all"
        >
          <span>🧑‍🌾</span>
          <span>Show Farmer Welcome</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-[#176B45]/20 bg-gradient-to-r from-[#F0F7F0] via-[#FAF8F0] to-[#E6F4EA] p-4 sm:p-5 shadow-sm"
      role="region"
      aria-label="Farmer Welcome Greeting"
    >
      {/* Subtle farm scenery hills */}
      <div className="pointer-events-none absolute -bottom-6 -right-8 w-56 h-24 rounded-full bg-[#176B45]/10 blur-xl" />

      <div className="relative flex flex-col sm:flex-row items-center gap-4">
        {/* 3D-Styled Animated Farmer Mascot */}
        <div className="relative shrink-0">
          <div
            className={`w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-br from-[#176B45] to-[#104D35] p-1.5 shadow-lg flex items-center justify-center ${
              !reducedMotion && isSpeaking ? 'ring-4 ring-emerald-400/40' : ''
            }`}
            style={{
              boxShadow: '0 12px 24px -8px rgba(16, 77, 53, 0.35), inset 0 2px 6px rgba(255,255,255,0.25)',
            }}
          >
            <svg viewBox="0 0 120 120" className="w-full h-full overflow-visible" aria-hidden="true">
              <defs>
                <radialGradient id="faceGrad" cx="45%" cy="35%" r="60%">
                  <stop offset="0%" stopColor="#fbd3b6" />
                  <stop offset="100%" stopColor="#e5a97c" />
                </radialGradient>
                <linearGradient id="hatGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde047" />
                  <stop offset="100%" stopColor="#ca8a04" />
                </linearGradient>
                <linearGradient id="shirtGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4ade80" />
                  <stop offset="100%" stopColor="#15803d" />
                </linearGradient>
              </defs>

              {/* Torso & Green Apron */}
              <path d="M26 112 C28 84, 92 84, 94 112 Z" fill="url(#shirtGrad)" />
              <rect x="44" y="88" width="32" height="24" rx="6" fill="#104D35" />
              <circle cx="60" cy="99" r="4" fill="#86efac" />

              {/* Waving Arm */}
              <g
                style={{
                  transformOrigin: '90px 92px',
                  animation: !reducedMotion ? 'pkFarmerWave 1.4s ease-in-out infinite' : undefined,
                }}
              >
                <path d="M84 92 Q102 76 106 58" stroke="#16a34a" strokeWidth="10" strokeLinecap="round" fill="none" />
                <circle cx="107" cy="54" r="7" fill="url(#faceGrad)" />
              </g>

              {/* Head */}
              <circle cx="60" cy="58" r="24" fill="url(#faceGrad)" />
              {/* Rosy cheeks */}
              <circle cx="44" cy="63" r="4" fill="#fb7185" opacity="0.35" />
              <circle cx="76" cy="63" r="4" fill="#fb7185" opacity="0.35" />

              {/* Eyes */}
              <circle cx="51" cy="54" r="3" fill="#17231C" />
              <circle cx="69" cy="54" r="3" fill="#17231C" />
              <circle cx="52" cy="53" r="1" fill="#ffffff" />
              <circle cx="70" cy="53" r="1" fill="#ffffff" />

              {/* Smiling / Speaking Mouth */}
              {isSpeaking && !reducedMotion ? (
                <ellipse cx="60" cy="67" rx="6.5" ry="4.5" fill="#991b1b">
                  <animate attributeName="ry" values="2;5;2.5;4.5;2" dur="0.55s" repeatCount="indefinite" />
                </ellipse>
              ) : (
                <path d="M51 66 Q60 74 69 66" stroke="#7c2d12" strokeWidth="2.8" strokeLinecap="round" fill="none" />
              )}

              {/* 3D Straw Hat */}
              <ellipse cx="60" cy="36" rx="34" ry="8" fill="url(#hatGrad)" />
              <path d="M36 35 C38 14, 82 14, 84 35 Z" fill="url(#hatGrad)" />
              <path d="M38 33 Q60 37 82 33" stroke="#15803d" strokeWidth="4" fill="none" />
            </svg>
          </div>
          {isSpeaking && (
            <span className="absolute -bottom-1 -right-1 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-bold text-white shadow">
              <Sparkles className="w-2.5 h-2.5" /> Speaking
            </span>
          )}
        </div>

        {/* Speech Bubble & Controls */}
        <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#176B45]">
            <span>🌱 Pure Krishi Farmer Host</span>
            {muted && <span className="text-amber-700">(Muted)</span>}
          </div>
          <p className="text-sm sm:text-base font-bold text-[#17231C] leading-snug">
            “{greetingText}”
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
            <button
              type="button"
              onClick={speakGreeting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#176B45]/20 text-xs font-bold text-[#104D35] hover:bg-[#F0F7F0] transition-colors"
              title="Replay Welcome"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay</span>
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#176B45]/20 text-xs font-bold text-[#104D35] hover:bg-[#F0F7F0] transition-colors"
              title={muted ? 'Unmute Voice' : 'Mute Voice'}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-amber-600" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-700" />}
              <span>{muted ? 'Unmute' : 'Mute'}</span>
            </button>
            {onStartShopping && (
              <button
                type="button"
                onClick={onStartShopping}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white text-xs font-bold shadow-xs transition-colors"
              >
                <span>Start Exploring</span>
              </button>
            )}
          </div>
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={() => {
            stopSpeech();
            setClosed(true);
          }}
          aria-label="Close farmer greeting"
          className="absolute top-3 right-3 p-1.5 rounded-xl text-[#104D35]/60 hover:text-[#104D35] hover:bg-white/80 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <style>{`
        @keyframes pkFarmerWave {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(-16deg); }
        }
      `}</style>
    </div>
  );
};
