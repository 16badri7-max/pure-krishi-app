import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, LogOut, ShoppingBag, ArrowLeft } from 'lucide-react';
import { CustomerMarketplace } from '../components/marketplace/CustomerMarketplace';
import { useAuth } from '../lib/auth';
import { centralApi } from '../lib/centralApi';
import { subscribeCustomerRealtime } from '../lib/realtime';
import { centralBackendUrl, isSupabaseConfigured, resendSignupConfirmationEmail } from '../lib/supabase';
import { Modal } from '../components/common/Modal';
import { useStore } from '../services/useStore';
import logoImg from '../assets/logo.jpg';

export const CustomerApp: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, loginWithEmailPassword, registerPublicAccount, loginWithOtpDemoOrSupabase, logout } = useAuth();
  const { state, store } = useStore();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mode, setMode] = useState<'login' | 'register' | 'phone'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  // Sync approved products, customer orders, and live Supabase Realtime updates
  useEffect(() => {
    void centralApi.getApprovedCatalogue().catch(() => {});
    if (isAuthenticated && user?.role === 'customer') {
      void centralApi.syncCustomerOrders().catch(() => {});
    }
    const unsubscribe = subscribeCustomerRealtime({
      customerId: user?.id,
      onCatalogueChanged: () => {
        void centralApi.getApprovedCatalogue().catch(() => {});
      },
      onOrdersChanged: () => {
        if (isAuthenticated && user?.role === 'customer') {
          void centralApi.syncCustomerOrders().catch(() => {});
        }
      },
      onFeedbackOrNotificationsChanged: () => {
        window.dispatchEvent(new Event('pk-customer-feedback-refresh'));
      },
    });
    return unsubscribe;
  }, [isAuthenticated, user?.id, user?.role]);

  // Ensure Customer app operates strictly in customer scope when unauthenticated or browsing
  useEffect(() => {
    if (isAuthenticated && user) {
      if (state.currentUser.id !== user.id || state.currentUser.name !== user.name) {
        store.setCurrentUser(user);
      }
      return;
    }

    if (state.currentUser.role !== 'customer') {
      store.switchRole('customer');
    }

    try {
      const raw = localStorage.getItem('pk_onboarding');
      if (raw) {
        const parsed = JSON.parse(raw) as { name?: string; phone?: string };
        if (parsed.name && parsed.name.trim() && state.currentUser.name !== parsed.name.trim()) {
          store.setCurrentUser({
            ...state.currentUser,
            role: 'customer',
            name: parsed.name.trim(),
            phone: parsed.phone ? `+91 ${parsed.phone}` : state.currentUser.phone,
          });
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [isAuthenticated, user, state.currentUser, store]);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      await loginWithEmailPassword(email, password, 'customer');
      setAuthModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email.trim()) {
      setError('Enter your registered email address first.');
      return;
    }
    setResending(true);
    setInfoMsg('');
    try {
      await resendSignupConfirmationEmail(email);
      setError('');
      setInfoMsg(
        `Verification email re-sent to ${email.trim().toLowerCase()}. Open the link (check Spam/Junk too) and then sign in.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend verification email.');
    } finally {
      setResending(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      await registerPublicAccount({ name, email, password, phone, role: 'customer' });
      setAuthModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      if (msg.toLowerCase().includes('account registered')) {
        setInfoMsg(msg);
        setMode('login');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const isEmailUnconfirmedError = /email not confirmed/i.test(error);

  const handleOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp !== '123456') {
      setError('Invalid OTP. Use 123456 in demo mode.');
      return;
    }
    setLoading(true);
    try {
      await loginWithOtpDemoOrSupabase({ phone, name: name || 'Customer', role: 'customer' });
      setAuthModalOpen(false);
    } finally {
      setLoading(false);
    }
  };

  const cartCount = state.cart.reduce((s, i) => s + i.quantity, 0);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div
      className="min-h-screen text-[#17231C] flex flex-col relative overflow-x-hidden"
      style={{
        background:
          'radial-gradient(circle at 10% 12%, rgba(167, 219, 146, 0.35) 0%, transparent 38%), radial-gradient(circle at 92% 14%, rgba(167, 219, 146, 0.32) 0%, transparent 36%), radial-gradient(circle at 50% 100%, rgba(187, 228, 165, 0.38) 0%, transparent 50%), linear-gradient(180deg, #F3F8EA 0%, #FAF8EE 48%, #ECF5E4 100%)',
      }}
    >
      {/* Decorative Botanical Corner Leaves (Top & Bottom) */}
      <svg
        viewBox="0 0 220 160"
        className="pointer-events-none fixed top-14 left-0 w-44 sm:w-56 opacity-75 z-0"
        aria-hidden="true"
      >
        <path d="M-10,10 C40,15 75,45 90,85 C45,82 10,55 -10,10 Z" fill="#2E7D32" opacity="0.55" />
        <path d="M-10,60 C35,55 68,80 78,118 C38,115 8,95 -10,60 Z" fill="#43A047" opacity="0.45" />
        <path d="M20,-5 C55,20 70,55 60,92 C32,70 15,35 20,-5 Z" fill="#66BB6A" opacity="0.45" />
      </svg>
      <svg
        viewBox="0 0 220 160"
        className="pointer-events-none fixed top-14 right-0 w-44 sm:w-56 opacity-75 z-0 scale-x-[-1]"
        aria-hidden="true"
      >
        <path d="M-10,10 C40,15 75,45 90,85 C45,82 10,55 -10,10 Z" fill="#2E7D32" opacity="0.55" />
        <path d="M-10,60 C35,55 68,80 78,118 C38,115 8,95 -10,60 Z" fill="#43A047" opacity="0.45" />
        <path d="M20,-5 C55,20 70,55 60,92 C32,70 15,35 20,-5 Z" fill="#66BB6A" opacity="0.45" />
      </svg>
      <svg
        viewBox="0 0 260 120"
        className="pointer-events-none fixed bottom-0 left-0 w-52 sm:w-64 opacity-70 z-0"
        aria-hidden="true"
      >
        <path d="M-10,125 C20,65 75,55 115,125 Z" fill="#66BB6A" opacity="0.55" />
        <path d="M40,125 C75,78 125,82 155,125 Z" fill="#43A047" opacity="0.45" />
        <path d="M-5,95 C30,80 65,92 85,125 Z" fill="#2E7D32" opacity="0.4" />
      </svg>
      <svg
        viewBox="0 0 260 120"
        className="pointer-events-none fixed bottom-0 right-0 w-52 sm:w-64 opacity-75 z-0"
        aria-hidden="true"
      >
        {/* Subtle wooden fence silhouette */}
        <rect x="135" y="55" width="16" height="65" rx="3" fill="#A1622B" opacity="0.55" />
        <rect x="170" y="48" width="16" height="72" rx="3" fill="#8D5220" opacity="0.6" />
        <rect x="205" y="52" width="16" height="68" rx="3" fill="#A1622B" opacity="0.55" />
        <rect x="122" y="74" width="130" height="11" rx="2" fill="#B47442" opacity="0.5" />
        <path d="M180,125 C205,72 240,68 270,125 Z" fill="#43A047" opacity="0.5" />
      </svg>

      {/* Dedicated Customer Header */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#114B2C] via-[#196A3E] to-[#125231] text-white shadow-lg border-b border-emerald-300/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => void handleLogout()}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
              title="Back to Role Selection"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-9 h-9 rounded-xl overflow-hidden border border-white/30">
              <img src={logoImg} alt="Pure Krishi" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="font-extrabold text-base leading-none">PURE KRISHI</div>
              <div className="text-[10px] text-emerald-200 font-medium">Customer Organic Marketplace</div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl text-xs font-semibold">
              <ShoppingBag className="w-3.5 h-3.5 text-amber-300" />
              <span>{cartCount} in cart</span>
            </div>

            {isAuthenticated && user ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold hidden sm:inline">Hi, {user.name}</span>
                <button
                  onClick={() => void handleLogout()}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-semibold flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="px-3.5 py-1.5 bg-white text-[#104D35] hover:bg-emerald-50 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <LogIn className="w-3.5 h-3.5" /> Login
                </button>
                <button
                  onClick={() => void handleLogout()}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                  title="Logout / Switch Role"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        {!isSupabaseConfigured && !centralBackendUrl && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <strong>Offline Demo Mode Active:</strong> This Customer deployment is missing{' '}
              <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>. Orders placed here stay only in this browser and{' '}
              <strong>will NOT appear in Pure Krishi Admin</strong> until Supabase env vars are added in Vercel and redeployed.
            </div>
          </div>
        )}
        <CustomerMarketplace onRequireAuth={() => setAuthModalOpen(true)} />
      </main>

      <Modal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="Customer Account Sign In / Registration"
        subtitle="Sign in to track orders, save delivery addresses, and checkout seamlessly."
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          <div className="flex gap-1.5 bg-gray-100 p-1 rounded-xl">
            <button
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 py-2 rounded-lg font-bold ${mode === 'login' ? 'bg-white shadow text-[#104D35]' : 'text-gray-600'}`}
            >
              Email Login
            </button>
            <button
              onClick={() => { setMode('register'); setError(''); }}
              className={`flex-1 py-2 rounded-lg font-bold ${mode === 'register' ? 'bg-white shadow text-[#104D35]' : 'text-gray-600'}`}
            >
              Sign Up Free
            </button>
            {!isSupabaseConfigured && !centralBackendUrl && (
              <button
                onClick={() => { setMode('phone'); setError(''); }}
                className={`flex-1 py-2 rounded-lg font-bold ${mode === 'phone' ? 'bg-white shadow text-[#104D35]' : 'text-gray-600'}`}
              >
                Phone OTP
              </button>
            )}
          </div>

          {infoMsg && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 font-semibold">
              {infoMsg}
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 space-y-2">
              <div className="font-semibold">{error}</div>
              {isEmailUnconfirmedError && (
                <div className="text-[11px] text-rose-800 space-y-2 pt-1 border-t border-rose-200/70">
                  <p>
                    Supabase requires email confirmation before first sign-in. Click the link in your inbox/spam, or ask the Admin to click <strong>Confirm user</strong> in Supabase Dashboard → Authentication → Users.
                  </p>
                  {isSupabaseConfigured && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => void handleResendConfirmation()}
                      className="px-3 py-1.5 rounded-lg bg-[#176B45] hover:bg-[#104D35] text-white font-bold disabled:opacity-60"
                    >
                      {resending ? 'Sending...' : 'Resend Confirmation Email'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleEmailLogin} className="space-y-3">
              <input
                required
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Customer Email"
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5"
              />
              <input
                required
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5"
              />
              <button disabled={loading} type="submit" className="w-full py-2.5 bg-[#176B45] text-white font-bold rounded-xl">
                {loading ? 'Signing in...' : 'Sign In as Customer'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <input required value={name} onChange={e => setName(e.target.value)} placeholder="Full Name" className="w-full rounded-xl border border-gray-200 px-3 py-2.5" />
              <input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email Address" className="w-full rounded-xl border border-gray-200 px-3 py-2.5" />
              <input required type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Mobile Number" className="w-full rounded-xl border border-gray-200 px-3 py-2.5" />
              <input required type="password" minLength={6} value={password} onChange={e => setPassword(e.target.value)} placeholder="Create Password (min 6 chars)" className="w-full rounded-xl border border-gray-200 px-3 py-2.5" />
              <button disabled={loading} type="submit" className="w-full py-2.5 bg-[#176B45] text-white font-bold rounded-xl flex items-center justify-center gap-1.5">
                <UserPlus className="w-4 h-4" /> Create Customer Account
              </button>
            </form>
          )}

          {mode === 'phone' && (
            <form onSubmit={handleOtpVerify} className="space-y-3">
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Your Name" className="w-full rounded-xl border border-gray-200 px-3 py-2.5" />
              <input
                required
                maxLength={10}
                value={phone}
                onChange={e => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit Mobile Number"
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5"
              />
              {!otpSent ? (
                <button
                  type="button"
                  onClick={() => {
                    if (phone.length < 10) setError('Enter 10 digits');
                    else { setError(''); setOtpSent(true); }
                  }}
                  className="w-full py-2.5 bg-[#176B45] text-white font-bold rounded-xl"
                >
                  Send OTP
                </button>
              ) : (
                <>
                  <input
                    required
                    maxLength={6}
                    value={otp}
                    onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter OTP (Demo: 123456)"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-center font-mono tracking-widest"
                  />
                  <button disabled={loading} type="submit" className="w-full py-2.5 bg-[#176B45] text-white font-bold rounded-xl">
                    Verify & Continue
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
};
