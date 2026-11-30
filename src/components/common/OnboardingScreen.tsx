import React, { useState } from 'react';
import { User, Phone, ChevronRight, Sprout, ShoppingBasket, ShieldCheck } from 'lucide-react';
import logoImg from '../../assets/logo.jpg';

export type OnboardingRole = 'customer' | 'farmer' | 'admin';

interface OnboardingScreenProps {
  onDone: (data: { name: string; phone: string; role: OnboardingRole }) => void;
}

const roles: {
  key: OnboardingRole;
  label: string;
  sub: string;
  icon: React.ReactNode;
  gradient: string;
  border: string;
  glow: string;
}[] = [
  {
    key: 'customer',
    label: 'Customer',
    sub: 'Buy fresh organic produce',
    icon: <ShoppingBasket className="w-7 h-7" />,
    gradient: 'from-amber-400/20 to-orange-500/10',
    border: 'border-amber-400/40',
    glow: 'shadow-amber-500/20',
  },
  {
    key: 'farmer',
    label: 'Farmer',
    sub: 'Sell your harvest directly',
    icon: <Sprout className="w-7 h-7" />,
    gradient: 'from-emerald-400/20 to-green-600/10',
    border: 'border-emerald-400/40',
    glow: 'shadow-emerald-500/20',
  },
  {
    key: 'admin',
    label: 'Admin',
    sub: 'Manage the platform',
    icon: <ShieldCheck className="w-7 h-7" />,
    gradient: 'from-blue-400/20 to-indigo-600/10',
    border: 'border-blue-400/40',
    glow: 'shadow-blue-500/20',
  },
];

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onDone }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRole, setSelectedRole] = useState<OnboardingRole | null>(null);
  const [error, setError] = useState('');
  const [exiting, setExiting] = useState(false);

  const handleSubmit = () => {
    if (!name.trim()) { setError('Please enter your name'); return; }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit phone number'); return;
    }
    if (!selectedRole) { setError('Please select your role'); return; }

    setError('');
    setExiting(true);

    // Save to localStorage so we don't ask again
    try {
      localStorage.setItem('pk_onboarding', JSON.stringify({ name: name.trim(), phone: phone.trim(), role: selectedRole }));
    } catch { /* ignore */ }

    setTimeout(() => onDone({ name: name.trim(), phone: phone.trim(), role: selectedRole }), 400);
  };

  return (
    <div
      className={`fixed inset-0 z-[998] flex flex-col items-center justify-center overflow-auto transition-all duration-400 ${
        exiting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
      }`}
      style={{ background: 'radial-gradient(ellipse at 30% 20%, #0f4a2a 0%, #083020 40%, #030f07 100%)' }}
    >
      {/* Grid overlay */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            'linear-gradient(#4ade80 1px, transparent 1px), linear-gradient(90deg, #4ade80 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />

      {/* Glow blobs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl animate-pulse pointer-events-none" />
      <div
        className="absolute bottom-1/4 right-1/4 w-72 h-72 bg-green-400/8 rounded-full blur-3xl animate-pulse pointer-events-none"
        style={{ animationDelay: '1s' }}
      />

      {/* Card */}
      <div className="relative z-10 w-full max-w-sm mx-auto px-5 py-8 flex flex-col items-center gap-6">

        {/* Logo + Title */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-emerald-400/40 shadow-xl"
            style={{ boxShadow: '0 0 40px rgba(74,222,128,0.3)' }}>
            <img src={logoImg} alt="Pure Krishi" className="w-full h-full object-cover" />
          </div>
          <div className="text-center">
            <h2 className="text-2xl font-black text-white tracking-tight">
              Welcome to <span className="text-emerald-400">PureKrishi</span>
            </h2>
            <p className="text-emerald-300/60 text-xs mt-1">Tell us a bit about yourself</p>
          </div>
        </div>

        {/* Name field */}
        <div className="w-full">
          <label className="block text-emerald-300 text-xs font-semibold mb-1.5 uppercase tracking-wider">
            Your Name
          </label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
            <input
              type="text"
              value={name}
              onChange={e => { setName(e.target.value); setError(''); }}
              placeholder="e.g. Ramesh Kumar"
              maxLength={60}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/8 border border-white/15 text-white placeholder-white/30 text-sm focus:outline-none focus:border-emerald-400/60 focus:bg-white/10 transition-all"
            />
          </div>
        </div>

        {/* Phone field */}
        <div className="w-full">
          <label className="block text-emerald-300 text-xs font-semibold mb-1.5 uppercase tracking-wider">
            Phone Number
          </label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
            <span className="absolute left-9 top-1/2 -translate-y-1/2 text-white/40 text-sm">+91</span>
            <input
              type="tel"
              value={phone}
              onChange={e => { setPhone(e.target.value.replace(/[^\d]/g, '')); setError(''); }}
              placeholder="9876543210"
              maxLength={10}
              className="w-full pl-16 pr-4 py-3 rounded-xl bg-white/8 border border-white/15 text-white placeholder-white/30 text-sm focus:outline-none focus:border-emerald-400/60 focus:bg-white/10 transition-all"
            />
          </div>
        </div>

        {/* Role selection */}
        <div className="w-full">
          <label className="block text-emerald-300 text-xs font-semibold mb-2.5 uppercase tracking-wider">
            I am a...
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            {roles.map(r => (
              <button
                key={r.key}
                onClick={() => { setSelectedRole(r.key); setError(''); }}
                className={`relative flex flex-col items-center gap-2 px-2 py-4 rounded-2xl border backdrop-blur-sm bg-gradient-to-b transition-all duration-200 ${r.gradient} ${r.border} ${
                  selectedRole === r.key
                    ? `ring-2 ring-offset-1 ring-offset-transparent shadow-lg ${r.glow} scale-105 ${
                        r.key === 'customer' ? 'ring-amber-400' :
                        r.key === 'farmer'   ? 'ring-emerald-400' : 'ring-blue-400'
                      }`
                    : 'hover:scale-102 opacity-70 hover:opacity-100'
                }`}
              >
                <div className={`${
                  selectedRole === r.key
                    ? r.key === 'customer' ? 'text-amber-300' :
                      r.key === 'farmer'   ? 'text-emerald-300' : 'text-blue-300'
                    : 'text-white/50'
                } transition-colors`}>
                  {r.icon}
                </div>
                <span className={`text-xs font-bold leading-none ${
                  selectedRole === r.key ? 'text-white' : 'text-white/60'
                }`}>
                  {r.label}
                </span>
                <span className={`text-[9px] leading-tight text-center ${
                  selectedRole === r.key ? 'text-white/70' : 'text-white/30'
                }`}>
                  {r.sub}
                </span>

                {/* Selected tick */}
                {selectedRole === r.key && (
                  <div className={`absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center ${
                    r.key === 'customer' ? 'bg-amber-400' :
                    r.key === 'farmer'   ? 'bg-emerald-400' : 'bg-blue-400'
                  }`}>
                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <p className="w-full text-center text-red-400 text-xs font-semibold animate-pulse">
            ⚠ {error}
          </p>
        )}

        {/* CTA Button */}
        <button
          onClick={handleSubmit}
          disabled={!name || !phone || !selectedRole}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-sm transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-white shadow-lg shadow-emerald-900/40 hover:scale-[1.02] active:scale-[0.98]"
          style={{ boxShadow: name && phone && selectedRole ? '0 0 24px rgba(74,222,128,0.35)' : 'none' }}
        >
          Get Started
          <ChevronRight className="w-4 h-4" />
        </button>

        <p className="text-white/20 text-[10px] text-center">
          Your info is stored only on this device
        </p>
      </div>
    </div>
  );
};
