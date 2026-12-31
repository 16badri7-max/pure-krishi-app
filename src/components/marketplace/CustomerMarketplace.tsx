import React, { useEffect, useState } from 'react';
import { 
  ShoppingBag, 
  Search, 
  ShieldCheck, 
  Plus, 
  Minus, 
  CheckCircle2, 
  MapPin, 
  ArrowRight, 
  ExternalLink, 
  Truck, 
  Heart, 
  UserCheck, 
  HelpCircle, 
  Package, 
  Building2,
  User,
  PhoneCall,
  FileText,
  Lock,
  Smartphone,
  CreditCard,
  Banknote,
  Landmark,
  LayoutGrid,
  List,
  Leaf,
  Sprout,
  Headphones,
  Video,
} from 'lucide-react';
import { useStore } from '../../services/useStore';
import { centralApi, type CustomerFeedbackItem } from '../../lib/centralApi';
import { isUuid } from '../../lib/database';
import { centralBackendUrl, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { ProductListing, CustomerOrder } from '../../types';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { ProfileEditorModal } from '../common/ProfileEditorModal';
import { FarmerMascot3D } from './FarmerMascot3D';
import { BulkBuyerDashboard } from './BulkBuyerDashboard';
import { FarmMediaGallery } from './FarmMediaGallery';
import { GrowingPlantLoader, OrderSuccessCelebration } from './MarketplaceEffects';

export type CustomerNav = 
  | 'shop'
  | 'farmers'
  | 'orders'
  | 'track_order'
  | 'wishlist'
  | 'addresses'
  | 'profile'
  | 'support';

const BROKEN_IMAGE_OVERRIDES: Record<string, string> = {
  'photo-1626200419199-391ae4be7a41': '/images/millet-grains.jpg',
  'photo-1558618666-fcd25c85cd64': '/images/millet-grains.jpg',
  'photo-1593642632559-0c6d3fc62b89': '/images/millet-grains.jpg',
  'photo-1585032226651-759b368d7246': '/images/organic-pulses.jpg',
};

function getSafeProductImage(url: string): string {
  for (const [brokenId, replacement] of Object.entries(BROKEN_IMAGE_OVERRIDES)) {
    if (url.includes(brokenId)) return replacement;
  }
  return url;
}

const CATEGORY_ICONS: Record<string, string> = {
  all: '🌿',
  Vegetables: '🥦',
  Fruits: '🥭',
  Grains: '🌾',
  Pulses: '🫘',
  'Dry fruits': '🥜',
  Spices: '🌶️',
};

interface CustomerMarketplaceProps {
  onRequireAuth?: () => void;
}

export const CustomerMarketplace: React.FC<CustomerMarketplaceProps> = ({ onRequireAuth }) => {
  const { user: authUser } = useAuth();
  const { state, store } = useStore();
  const [activeNav, setActiveNav] = useState<CustomerNav>('shop');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [traceProduct, setTraceProduct] = useState<ProductListing | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<CustomerOrder | null>(null);
  const myCustomerOrders = state.customerOrders.filter(
    o => o.customerId === state.currentUser.id || state.currentUser.role === 'super_admin' || state.currentUser.role === 'operations_admin'
  );
  const [selectedTrackingOrderId, setSelectedTrackingOrderId] = useState<string | null>(null);
  const trackingOrder =
    myCustomerOrders.find(o => o.id === selectedTrackingOrderId) || myCustomerOrders[0] || null;

  // Customer Support / Complaint / Refund Requests
  const [supportTickets, setSupportTickets] = useState<CustomerFeedbackItem[]>([]);
  const [supportType, setSupportType] = useState<'complaint' | 'refund_request' | 'feedback' | 'product_review'>('complaint');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportOrderId, setSupportOrderId] = useState('');
  const [supportNotice, setSupportNotice] = useState<string | null>(null);
  const [cancelOrderTarget, setCancelOrderTarget] = useState<CustomerOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    const loadFeedback = () => {
      void centralApi.getCustomerFeedback().then(setSupportTickets).catch(() => {});
    };
    loadFeedback();
    window.addEventListener('pk-customer-feedback-refresh', loadFeedback);
    return () => window.removeEventListener('pk-customer-feedback-refresh', loadFeedback);
  }, [state.currentUser.id]);

  // Customer type: individual, bulk, or farm cultivation media
  const [customerType, setCustomerType] = useState<'individual' | 'bulk' | 'farm_media'>('individual');
  const activeCustomerName = authUser?.name || state.currentUser.name;

  // Wishlist & Marketplace View State
  const [wishlistIds, setWishlistIds] = useState<string[]>(['prd-01', 'prd-04']);
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc'>('popular');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [qtyDraft, setQtyDraft] = useState<Record<string, number>>({});

  // Checkout Form
  const [shippingAddress, setShippingAddress] = useState(
    state.savedAddresses[0]?.fullAddress || 'Flat 402, Sea Green Apts, Perry Cross Road, Bandra West, Mumbai 400050'
  );
  const [customerPhone, setCustomerPhone] = useState('+91 98200 44556');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cod' | 'card'>('upi');
  const [upiApp, setUpiApp] = useState<'GPay' | 'PhonePe' | 'Paytm' | 'BHIM'>('GPay');
  const [upiId, setUpiId] = useState('');
  const [cardSubMode, setCardSubMode] = useState<'card' | 'netbanking'>('card');
  const [deliverySlot, setDeliverySlot] = useState('Tomorrow Morning (07:00 AM - 10:00 AM)');
  const effectivePaymentMethod = paymentMethod === 'card' ? cardSubMode : paymentMethod;

  const activeCategoryNames = state.categories.filter(c => c.isActive).map(c => c.name);
  const categories = ['all', ...(activeCategoryNames.length > 0 ? activeCategoryNames : ['Vegetables', 'Fruits', 'Grains', 'Pulses', 'Dry fruits', 'Spices'])];

  // Customers only see Admin-approved, published, active products
  const approvedProducts = state.products.filter(
    p => p.isActive !== false && p.isPublished !== false && (p.approvalStatus ?? 'approved') === 'approved'
  );

  const filteredProducts = approvedProducts
    .filter((p) => {
      const matchesSearch = 
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.farmerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.farmerLocation.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      // Individual customers: hide B2B locked. Bulk buyers: show all
      const matchesLock = customerType === 'bulk' || !p.isLockedForCustomers;
      return matchesSearch && matchesCat && matchesLock;
    })
    .sort((a, b) => {
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      return 0;
    });

  const getDraftQty = (prodId: string) => Math.max(1, qtyDraft[prodId] ?? 1);

  const cartItemCount = state.cart.reduce((s, i) => s + i.quantity, 0);
  const cartSubtotal = state.cart.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const effectiveDeliveryFee = cartSubtotal >= state.platformSettings.freeDeliveryAbove ? 0 : state.platformSettings.deliveryFee;

  const toggleWishlist = (id: string) => {
    if (wishlistIds.includes(id)) {
      setWishlistIds(wishlistIds.filter(i => i !== id));
    } else {
      setWishlistIds([...wishlistIds, id]);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state.cart.length === 0 || isCheckingOut) return;
    setCheckoutError('');
    setIsCheckingOut(true);

    try {
      const order = await centralApi.placeCustomerOrder({
        shippingAddress,
        customerPhone,
        paymentMethod: effectivePaymentMethod,
        deliverySlot,
      });
      setOrderSuccess(order);
      setSelectedTrackingOrderId(order.id);
      setIsCheckoutOpen(false);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to place order. Please check stock availability.');
    } finally {
      setIsCheckingOut(false);
    }
  };

  // Order tracking steps
  const orderSteps = [
    { label: 'Order Placed', desc: 'Received & Confirmed' },
    { label: 'Harvest Matched', desc: 'Farm origin verified' },
    { label: 'Packed', desc: 'Cold storage crate staged' },
    { label: 'Dispatched', desc: 'In climate-controlled fleet' },
    { label: 'Out for Delivery', desc: 'With local delivery partner' },
    { label: 'Delivered', desc: 'At doorstep' },
  ];

  const getStepIndex = (status: string) => {
    switch (status) {
      case 'Order Placed': return 0;
      case 'Confirmed': return 1;
      case 'Packed': return 2;
      case 'Dispatched': return 3;
      case 'Out for Delivery': return 4;
      case 'Delivered': return 5;
      default: return 1;
    }
  };

  const navItems = [
    { id: 'shop', label: 'Fresh Marketplace', icon: ShoppingBag },
    { id: 'orders', label: 'My Orders', icon: Package, badge: myCustomerOrders.length },
    { id: 'track_order', label: 'Live Order Tracker', icon: Truck },
    { id: 'farmers', label: 'Meet the Farmers', icon: UserCheck },
    { id: 'wishlist', label: 'Wishlist', icon: Heart, badge: wishlistIds.length },
    { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'support', label: 'Customer Support', icon: HelpCircle },
  ];

  return (
    <div className="flex flex-col md:flex-row gap-5 w-full md:h-full min-h-0">
      
      {/* Customer Navigation Sidebar (Fixed in place on desktop) */}
      <aside className="w-full md:w-64 shrink-0 space-y-3 md:h-full md:overflow-y-auto pr-0.5">
        <div className="bg-[#FBFDF8]/95 backdrop-blur-xs rounded-3xl p-3.5 border border-[#176B45]/15 shadow-[0_10px_28px_-10px_rgba(23,107,69,0.16)] space-y-3">
          {/* User Profile Greeting */}
          <div className="flex items-center gap-3 pb-2.5 border-b border-gray-100">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#176B45] to-[#104D35] text-white flex items-center justify-center font-extrabold text-sm shadow-sm shrink-0">
              {activeCustomerName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#66736A]">Hello,</div>
              <h2 className="font-extrabold text-sm text-[#17231C] truncate uppercase tracking-tight">
                {activeCustomerName}
              </h2>
              <p className="text-[11px] text-[#66736A] flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 text-[#176B45] shrink-0" />
                <span className="truncate">{state.savedAddresses[0]?.city || 'Bandra West, Mumbai'}</span>
              </p>
            </div>
          </div>

          {/* Navigation Items */}
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveNav(item.id as CustomerNav)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-2xl text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#176B45] to-[#238858] text-white shadow-sm'
                      : 'text-[#17231C] hover:bg-[#F0F7F0] hover:text-[#176B45]'
                  }`}
                >
                  <div className="flex items-center space-x-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#176B45]'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      isActive ? 'bg-white/25 text-white' : 'bg-[#176B45] text-white'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact Farmer Mascot + "Support Local Farmers" */}
          <FarmerMascot3D
            customerName={activeCustomerName}
            businessName={state.bulkProfile?.businessName}
            buyerMode={customerType === 'bulk' ? 'bulk' : 'individual'}
            variant="sidebar"
          />
        </div>

        {/* Why Choose Pure Krishi Card */}
        <div className="bg-[#FBFDF8]/95 backdrop-blur-xs rounded-3xl p-3.5 border border-[#176B45]/15 shadow-[0_10px_28px_-10px_rgba(23,107,69,0.14)] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#104D35]">
            <Leaf className="w-4 h-4 text-[#176B45]" />
            <span>Why Choose Pure Krishi?</span>
          </div>
          <ul className="space-y-1.5 text-[11px] text-[#17231C]">
            {[
              '100% Organic Products',
              'Direct from Farmers',
              'Fresh & Healthy',
              'Eco-Friendly',
            ].map((point) => (
              <li key={point} className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#176B45] shrink-0" />
                <span className="font-medium">{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Main Content Area (Scrolls independently while sidebar stays fixed) */}
      <main className="flex-1 min-w-0 md:h-full md:overflow-y-auto pr-1 space-y-6 pb-6">
        
        {/* Navigation 1: Shop */}
        {activeNav === 'shop' && (
          <div className="space-y-5">

            {/* ══ INDIVIDUAL VIEW ══ */}
            {customerType === 'individual' && (
              <>
                {/* Lush Farm-Fresh Hero Banner */}
                <div className="relative overflow-hidden rounded-3xl bg-[#0E472E] text-white shadow-xl min-h-[260px] flex items-center">
                  <img
                    src="/images/hero-farm-banner.jpg"
                    alt="Farm-Fresh Organic Food Delivered"
                    className="absolute inset-0 w-full h-full object-cover object-right"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0B3B24] via-[#0E472E]/90 to-transparent" />

                  <div className="relative z-10 p-6 sm:p-8 max-w-xl space-y-3.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-xs px-3 py-1 text-[11px] font-bold text-emerald-100 border border-white/15">
                      <Leaf className="w-3.5 h-3.5 text-emerald-300" />
                      AI-Powered AgriTech Platform
                    </span>

                    <h1 className="text-3xl sm:text-4xl font-black leading-[1.08] tracking-tight drop-shadow-sm">
                      Farm-Fresh
                      <br />
                      <span className="text-amber-300">Organic Food</span>
                      <br />
                      Delivered
                    </h1>

                    <p className="text-xs sm:text-sm text-emerald-50/95 max-w-md leading-relaxed">
                      Direct from verified organic farms. Zero synthetic pesticides.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => document.getElementById('product-grid')?.scrollIntoView({ behavior: 'smooth' })}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FEF9E7] hover:bg-white text-[#104D35] text-xs font-extrabold shadow-md transition-all hover:scale-[1.02]"
                      >
                        <span>Shop Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-emerald-50">
                        <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-300" /> 100% Organic</span>
                        <span className="inline-flex items-center gap-1"><Truck className="w-3.5 h-3.5 text-emerald-300" /> Fast Delivery</span>
                        <span className="inline-flex items-center gap-1"><UserCheck className="w-3.5 h-3.5 text-emerald-300" /> Farmer Verified</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Buyer Mode Switch + Search */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#176B45]/15 shadow-sm w-fit">
                    <button
                      onClick={() => setCustomerType('individual')}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#176B45] text-white shadow-sm transition-all"
                    >
                      <User className="w-4 h-4" />
                      Individual / Retail
                    </button>
                    <button
                      onClick={() => setCustomerType('bulk')}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#17231C] hover:bg-[#F0F7F0] transition-all"
                    >
                      <Building2 className="w-4 h-4" />
                      Bulk Buyer / B2B
                      <span className="bg-amber-400 text-stone-900 text-[9px] font-bold px-1.5 py-0.5 rounded-full">B2B</span>
                    </button>
                    <button
                      onClick={() => setCustomerType('farm_media')}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#17231C] hover:bg-[#F0F7F0] transition-all"
                    >
                      <Video className="w-4 h-4 text-[#176B45]" />
                      Farm Videos &amp; Photos
                    </button>
                  </div>

                  <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search organic fruits, vegetables..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 text-xs rounded-full bg-white border border-[#176B45]/15 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#176B45]"
                    />
                  </div>
                </div>

                {/* Horizontal Category Cards */}
                <div className="grid grid-cols-3 sm:grid-cols-7 gap-2.5">
                  {categories.map((cat) => {
                    const isSelected = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`flex flex-col items-center justify-center gap-1.5 px-3 py-3 rounded-2xl border text-xs font-bold transition-all ${
                          isSelected
                            ? 'bg-[#176B45] border-[#176B45] text-white shadow-md'
                            : 'bg-white border-[#176B45]/12 text-[#17231C] hover:bg-[#F0F7F0] shadow-xs'
                        }`}
                      >
                        <span className="text-2xl leading-none">{CATEGORY_ICONS[cat] || '🌱'}</span>
                        <span className="capitalize text-[11px] truncate max-w-full">{cat === 'all' ? 'All' : cat}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Section Header: Our Organic Products + Sort + Grid/List */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FBFDF8]/90 backdrop-blur-xs px-4 py-2.5 rounded-2xl border border-[#176B45]/15 shadow-xs">
                  <div className="flex items-center gap-2">
                    <Leaf className="w-5 h-5 text-[#176B45]" />
                    <h2 className="text-lg sm:text-xl font-extrabold text-[#17231C]">Our Organic Products</h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'popular' | 'price_asc' | 'price_desc')}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#176B45]/15 text-xs font-semibold text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#176B45]"
                    >
                      <option value="popular">Sort by: Popular</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                    </select>

                    <div className="flex items-center bg-white border border-[#176B45]/15 rounded-xl p-0.5">
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="Grid view"
                        className={`p-1.5 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-[#176B45] text-white' : 'text-gray-500 hover:text-[#176B45]'}`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        aria-label="List view"
                        className={`p-1.5 rounded-lg transition-colors ${viewMode === 'list' ? 'bg-[#176B45] text-white' : 'text-gray-500 hover:text-[#176B45]'}`}
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {filteredProducts.length === 0 && (isSupabaseConfigured || centralBackendUrl) && (
                  <div className="bg-white rounded-2xl border border-[#176B45]/15 p-8 text-center space-y-2 text-xs">
                    <h3 className="text-sm font-bold text-[#17231C]">No Published Live Products Yet</h3>
                    <p className="text-gray-500">
                      Publish products (such as Apples or Tomatoes) in <strong>Admin Portal → Product Catalogue</strong> to make them immediately available here.
                    </p>
                  </div>
                )}

                <div
                  id="product-grid"
                  className={
                    viewMode === 'grid'
                      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4'
                      : 'space-y-3'
                  }
                >
                  {filteredProducts.map((prod) => {
                    const cartItem = state.cart.find(i => i.product.id === prod.id);
                    const isWishlisted = wishlistIds.includes(prod.id);
                    const draftQty = getDraftQty(prod.id);

                    return (
                      <div
                        key={prod.id}
                        className={`bg-white rounded-3xl border border-[#176B45]/12 overflow-hidden shadow-sm hover:shadow-md transition-all relative group ${
                          viewMode === 'list' ? 'flex flex-col sm:flex-row items-center' : 'flex flex-col'
                        }`}
                      >
                        {/* Top-left Organic badge */}
                        <span className="absolute top-3 left-3 z-10 bg-[#176B45] text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                          Organic
                        </span>

                        {/* Top-right Wishlist Heart */}
                        <button
                          onClick={() => toggleWishlist(prod.id)}
                          aria-label="Toggle wishlist"
                          className={`absolute top-3 right-3 z-10 p-1.5 rounded-full border transition-colors ${
                            isWishlisted
                              ? 'bg-rose-50 border-rose-200 text-rose-600'
                              : 'bg-white/90 border-gray-200 text-gray-400 hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                        </button>

                        <div className={`${viewMode === 'list' ? 'w-full sm:w-44 h-40 shrink-0' : 'h-40 w-full'} bg-[#FAF8F0] overflow-hidden`}>
                          <img
                            src={getSafeProductImage(prod.imageUrl)}
                            alt={prod.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5 w-full">
                          <div className="space-y-1">
                            <h3 className="font-bold text-sm text-[#17231C] leading-snug line-clamp-1">{prod.name}</h3>
                            <p className="text-[11px] text-[#66736A] line-clamp-1">{prod.description}</p>
                            <div className="flex items-center justify-between pt-0.5">
                              <div>
                                <span className="text-base font-extrabold text-[#104D35]">₹{prod.price}</span>
                                <span className="text-[11px] text-[#66736A]"> / {prod.unit}</span>
                              </div>
                              <button
                                onClick={() => setTraceProduct(prod)}
                                className="text-[10px] font-bold text-[#176B45] hover:underline flex items-center gap-0.5"
                              >
                                <span>Trace</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          </div>

                          {/* Quantity Stepper + Add to Cart */}
                          <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                            {cartItem ? (
                              <div className="w-full flex items-center justify-between bg-[#F0F7F0] px-2.5 py-1.5 rounded-full border border-[#DCECDC]">
                                <button
                                  onClick={() => store.updateCartQuantity(prod.id, cartItem.quantity - 1)}
                                  className="p-1 text-[#176B45] hover:bg-[#DCECDC] rounded-full"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="font-extrabold text-xs text-[#104D35]">
                                  {cartItem.quantity} in cart
                                </span>
                                <button
                                  disabled={cartItem.quantity >= prod.availableQuantity}
                                  onClick={() => store.updateCartQuantity(prod.id, cartItem.quantity + 1)}
                                  className="p-1 text-[#176B45] hover:bg-[#DCECDC] rounded-full disabled:opacity-40"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-1.5 bg-[#FAF8F0] px-2 py-1 rounded-full border border-gray-200">
                                  <button
                                    type="button"
                                    onClick={() => setQtyDraft(prev => ({ ...prev, [prod.id]: Math.max(1, draftQty - 1) }))}
                                    className="p-0.5 text-gray-600 hover:text-[#176B45]"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="text-xs font-bold text-[#17231C] w-4 text-center">{draftQty}</span>
                                  <button
                                    type="button"
                                    onClick={() => setQtyDraft(prev => ({ ...prev, [prod.id]: Math.min(prod.availableQuantity || 99, draftQty + 1) }))}
                                    className="p-0.5 text-gray-600 hover:text-[#176B45]"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>

                                <button
                                  disabled={prod.availableQuantity <= 0}
                                  onClick={() => store.addToCart(prod, draftQty)}
                                  className="flex-1 py-2 px-3 bg-[#176B45] hover:bg-[#104D35] disabled:bg-gray-300 text-white text-xs font-bold rounded-full shadow-xs transition-all flex items-center justify-center gap-1.5"
                                >
                                  <ShoppingBag className="w-3.5 h-3.5" />
                                  <span>{prod.availableQuantity <= 0 ? 'Sold Out' : 'Add to Cart'}</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bottom 4-Column Trust Bar */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-gradient-to-r from-[#F2F9EA] via-[#FBFDF7] to-[#EDF6E6] rounded-3xl p-4 border border-[#176B45]/15 shadow-sm">
                  <div className="flex items-center gap-3 p-2">
                    <div className="w-10 h-10 rounded-2xl bg-[#F0F7F0] text-[#176B45] flex items-center justify-center shrink-0">
                      <Sprout className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-[#17231C]">Farm to Fork</div>
                      <div className="text-[11px] text-[#66736A]">Naturally</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-2">
                    <div className="w-10 h-10 rounded-2xl bg-[#F0F7F0] text-[#176B45] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-[#17231C]">Verified Farmers</div>
                      <div className="text-[11px] text-[#66736A]">& Quality</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-2">
                    <div className="w-10 h-10 rounded-2xl bg-[#F0F7F0] text-[#176B45] flex items-center justify-center shrink-0">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-[#17231C]">Fast & Safe</div>
                      <div className="text-[11px] text-[#66736A]">Delivery</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-2">
                    <div className="w-10 h-10 rounded-2xl bg-[#F0F7F0] text-[#176B45] flex items-center justify-center shrink-0">
                      <Headphones className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-[#17231C]">24x7</div>
                      <div className="text-[11px] text-[#66736A]">Support</div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ══ BULK BUYER VIEW ══ */}
            {customerType === 'bulk' && (
              <>
                <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#176B45]/15 shadow-sm w-fit">
                  <button
                    onClick={() => setCustomerType('individual')}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#17231C] hover:bg-[#F0F7F0] transition-all"
                  >
                    <User className="w-4 h-4" />
                    Individual / Retail
                  </button>
                  <button
                    onClick={() => setCustomerType('bulk')}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#176B45] text-white shadow-sm transition-all"
                  >
                    <Building2 className="w-4 h-4" />
                    Bulk Buyer / B2B
                    <span className="bg-amber-400 text-stone-900 text-[9px] font-bold px-1.5 py-0.5 rounded-full">B2B</span>
                  </button>
                  <button
                    onClick={() => setCustomerType('farm_media')}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#17231C] hover:bg-[#F0F7F0] transition-all"
                  >
                    <Video className="w-4 h-4 text-[#176B45]" />
                    Farm Videos &amp; Photos
                  </button>
                </div>
                <BulkBuyerDashboard
                  approvedProducts={approvedProducts}
                  categories={categories}
                />
              </>
            )}

            {/* ══ FARM VIDEOS & PHOTOS VIEW ══ */}
            {customerType === 'farm_media' && (
              <>
                <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#176B45]/15 shadow-sm w-fit">
                  <button
                    onClick={() => setCustomerType('individual')}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#17231C] hover:bg-[#F0F7F0] transition-all"
                  >
                    <User className="w-4 h-4" />
                    Individual / Retail
                  </button>
                  <button
                    onClick={() => setCustomerType('bulk')}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#17231C] hover:bg-[#F0F7F0] transition-all"
                  >
                    <Building2 className="w-4 h-4" />
                    Bulk Buyer / B2B
                    <span className="bg-amber-400 text-stone-900 text-[9px] font-bold px-1.5 py-0.5 rounded-full">B2B</span>
                  </button>
                  <button
                    onClick={() => setCustomerType('farm_media')}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#176B45] text-white shadow-sm transition-all"
                  >
                    <Video className="w-4 h-4" />
                    Farm Videos &amp; Photos
                  </button>
                </div>
                <FarmMediaGallery />
              </>
            )}

          </div>
        )}

        {/* Navigation 2: Track Order Journey */}
        {(activeNav === 'track_order' || activeNav === 'orders') && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-5 border border-[#176B45]/15 shadow-sm space-y-5">
              <div className="flex justify-between items-start pb-3 border-b border-gray-100">
                <div>
                  <h2 className="text-base font-bold text-[#17231C]">Live Order Journey Tracker</h2>
                  <p className="text-xs text-[#66736A]">Tracking Order Ref: <strong>{trackingOrder?.id || 'ORD-CUST-901'}</strong></p>
                </div>
                <Badge variant="blue">{trackingOrder?.status || 'Out for Delivery'}</Badge>
              </div>

              {/* Progress Stepper Bar */}
              <div className="py-4">
                <div className="flex items-center justify-between relative">
                  <div className="absolute top-1/2 left-0 right-0 h-1 bg-gray-200 -translate-y-1/2 z-0" />
                  <div 
                    className="absolute top-1/2 left-0 h-1 bg-emerald-600 -translate-y-1/2 z-0 transition-all duration-500" 
                    style={{ width: `${(getStepIndex(trackingOrder?.status || 'Out for Delivery') / 5) * 100}%` }}
                  />

                  {orderSteps.map((step, idx) => {
                    const activeIdx = getStepIndex(trackingOrder?.status || 'Out for Delivery');
                    const isPassed = idx <= activeIdx;
                    return (
                      <div key={idx} className="relative z-10 flex flex-col items-center">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                          isPassed ? 'bg-[#176B45] text-white shadow-md' : 'bg-gray-100 text-gray-400 border border-gray-200'
                        }`}>
                          {isPassed ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                        </div>
                        <span className={`text-[11px] font-bold mt-2 text-center hidden sm:block ${
                          isPassed ? 'text-[#104D35]' : 'text-gray-400'
                        }`}>
                          {step.label}
                        </span>
                        <span className="text-[9px] text-gray-500 text-center hidden sm:block">
                          {step.desc}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Order Items in Tracking */}
              {trackingOrder && (
                <div className="bg-[#FAF8F0] p-4 rounded-xl border border-[#176B45]/10 space-y-2 text-xs">
                  <span className="font-bold text-[#17231C]">Delivering to: {trackingOrder.shippingAddress}</span>
                  <div className="space-y-1 pt-2 border-t border-gray-200">
                    {trackingOrder.items.map((i, idx) => (
                      <div key={idx} className="flex justify-between text-gray-700">
                        <span>{i.product.name} ({i.quantity} × ₹{i.product.price})</span>
                        <strong>₹{i.quantity * i.product.price}</strong>
                      </div>
                    ))}
                    <div className="flex justify-between font-bold text-sm text-[#104D35] pt-1 border-t border-gray-200">
                      <span>Total ({(trackingOrder.paymentMethod || 'upi').toUpperCase()} • {trackingOrder.paymentStatus || 'Pending'}):</span>
                      <span>₹{trackingOrder.totalAmount}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Past Orders List */}
            <div className="bg-white rounded-2xl p-5 border border-[#176B45]/15 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#17231C]">My Order History ({myCustomerOrders.length})</h3>
              {supportNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                  {supportNotice}
                </div>
              )}
              {myCustomerOrders.map(ord => (
                <div 
                  key={ord.id}
                  onClick={() => setSelectedTrackingOrderId(ord.id)}
                  className="p-3.5 rounded-xl border border-gray-200 hover:border-[#176B45]/30 cursor-pointer space-y-2 text-xs"
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-mono font-bold text-[#176B45]">{ord.id}</span>
                      <p className="text-gray-500 text-[11px]">
                        {new Date(ord.orderDate).toLocaleDateString()} • {ord.items.length} Items •{' '}
                        <span className="uppercase font-semibold">{ord.paymentMethod || 'upi'}</span> ({ord.paymentStatus || 'Pending'})
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-sm text-[#104D35]">₹{ord.totalAmount}</span>
                      <div className="mt-0.5 flex items-center justify-end gap-1.5">
                        <Badge variant="green">{ord.status}</Badge>
                        {ord.status !== 'Delivered' && ord.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              setCancelOrderTarget(cancelOrderTarget?.id === ord.id ? null : ord);
                              setCancelReason('');
                            }}
                            className="px-2 py-0.5 rounded-lg border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 text-[10px] font-bold"
                          >
                            Cancel / Refund
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {cancelOrderTarget?.id === ord.id && (
                    <div
                      onClick={e => e.stopPropagation()}
                      className="pt-2 border-t border-gray-100 flex flex-col sm:flex-row gap-2"
                    >
                      <input
                        type="text"
                        placeholder="Reason for cancellation or refund request..."
                        value={cancelReason}
                        onChange={e => setCancelReason(e.target.value)}
                        className="flex-1 rounded-xl border border-gray-200 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!cancelReason.trim()) return;
                          const ticket = await centralApi.requestOrderCancellation(ord, cancelReason.trim());
                          setSupportTickets(prev => [ticket, ...prev]);
                          setCancelOrderTarget(null);
                          setCancelReason('');
                          setSupportNotice(`Cancellation/refund request submitted to Admin for ${ord.id}.`);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold text-xs"
                      >
                        Send to Admin
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation 3: Meet the Farmers */}
        {activeNav === 'farmers' && (
          <div className="bg-white rounded-2xl p-5 border border-[#176B45]/15 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#17231C]">Our Organic Farmers & Cultivated Land</h2>
              <p className="text-xs text-[#66736A]">Pure Krishi eliminates all middle-agents, giving farmers fair guaranteed pricing.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {state.farmers.map(farmer => (
                <div key={farmer.id} className="p-4 rounded-xl border border-gray-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <div>
                      <h4 className="font-bold text-sm text-[#17231C]">{farmer.name}</h4>
                      <p className="text-gray-500">{farmer.village}, {farmer.district}</p>
                    </div>
                    <Badge variant="green">{farmer.farmingPractices}</Badge>
                  </div>
                  <p className="text-gray-600 text-[11px]">Crops Cultivated: <strong>{farmer.mainCrops.join(', ')}</strong></p>
                  <p className="text-emerald-700 font-semibold text-[11px]">Fair-trade earnings received: ₹{farmer.totalEarnings.toLocaleString()}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation 4: Wishlist */}
        {activeNav === 'wishlist' && (
          <div className="bg-white rounded-2xl p-5 border border-[#176B45]/15 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-[#17231C]">My Saved Organic Favourites ({wishlistIds.length})</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {state.products.filter(p => wishlistIds.includes(p.id)).map(prod => (
                <div key={prod.id} className="p-3 rounded-xl border border-gray-200 flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-3">
                    <img src={prod.imageUrl} alt={prod.name} className="w-12 h-12 rounded-lg object-cover" />
                    <div>
                      <strong className="text-gray-800">{prod.name}</strong>
                      <p className="text-[#104D35] font-bold">₹{prod.price} / {prod.unit}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => store.addToCart(prod, 1)}
                    className="px-3 py-1.5 bg-[#176B45] text-white font-bold rounded-lg text-xs"
                  >
                    Add to Cart
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation 5: Saved Addresses */}
        {activeNav === 'addresses' && (
          <div className="bg-white rounded-2xl p-5 border border-[#176B45]/15 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-[#17231C]">Saved Delivery Addresses</h2>
            <div className="space-y-3 text-xs">
              {state.savedAddresses.map(addr => (
                <div key={addr.id} className="p-3.5 rounded-xl border border-gray-200 flex justify-between items-center">
                  <div>
                    <span className="font-bold text-[#104D35]">{addr.title}</span>
                    <p className="text-gray-700 mt-0.5">{addr.fullAddress}, {addr.city} - {addr.pincode}</p>
                  </div>
                  {addr.isDefault && <Badge variant="green">Default</Badge>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation: My Profile */}
        {activeNav === 'profile' && (
          <div className="bg-white rounded-2xl p-5 border border-[#176B45]/15 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-base font-bold text-[#17231C]">My Customer Profile</h2>
                <p className="text-xs text-[#66736A]">Manage only your own account details & delivery preferences.</p>
              </div>
              <button
                onClick={() => setIsProfileModalOpen(true)}
                className="px-4 py-2 bg-[#176B45] text-white text-xs font-bold rounded-xl"
              >
                Edit My Profile
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-[#FAF8F0] rounded-xl">
                <span className="text-gray-500 block">Full Name</span>
                <strong>{state.currentUser.name}</strong>
              </div>
              <div className="p-3 bg-[#FAF8F0] rounded-xl">
                <span className="text-gray-500 block">Email</span>
                <strong>{state.currentUser.email}</strong>
              </div>
              <div className="p-3 bg-[#FAF8F0] rounded-xl">
                <span className="text-gray-500 block">Phone</span>
                <strong>{state.currentUser.phone || customerPhone}</strong>
              </div>
              <div className="p-3 bg-[#FAF8F0] rounded-xl">
                <span className="text-gray-500 block">Location</span>
                <strong>{state.currentUser.location || 'Mumbai, Maharashtra'}</strong>
              </div>
            </div>
            <ProfileEditorModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
          </div>
        )}

        {/* Navigation 6: Support */}
        {activeNav === 'support' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-5 border border-[#176B45]/15 shadow-sm space-y-4 text-xs">
              <h2 className="text-base font-bold text-[#17231C]">Pure Krishi Help, Complaints & Quality Assurance</h2>
              <p className="text-gray-600">Have questions about your organic delivery, refunds, or chemical test reports?</p>
              <div className="p-4 bg-[#FAF8F0] rounded-xl border border-[#176B45]/10 space-y-1">
                <p>Customer Care Hotline: <strong>1800-PURE-KRISHI (Toll Free)</strong></p>
                <p>Email: <strong>support@purekrishi.org</strong></p>
                <p>WhatsApp Care: <strong>+91 98200 44556</strong></p>
              </div>
              {supportNotice && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl font-semibold text-emerald-800">
                  {supportNotice}
                </div>
              )}
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  if (!supportSubject.trim() || !supportMessage.trim()) return;
                  const ticket = await centralApi.submitCustomerFeedback({
                    orderId: supportOrderId || undefined,
                    feedbackType: supportType,
                    subject: supportSubject.trim(),
                    message: supportMessage.trim(),
                    priority: supportType === 'refund_request' ? 'high' : 'medium',
                  });
                  setSupportTickets(prev => [ticket, ...prev]);
                  setSupportSubject('');
                  setSupportMessage('');
                  setSupportOrderId('');
                  setSupportNotice('Your support request has been routed directly to Pure Krishi Admin Support.');
                }}
                className="space-y-3 pt-2 border-t border-gray-100"
              >
                <h3 className="font-bold text-sm text-[#17231C]">Submit Support / Refund / Complaint Ticket</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Request Type</label>
                    <select
                      value={supportType}
                      onChange={e => setSupportType(e.target.value as typeof supportType)}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white"
                    >
                      <option value="complaint">Order / Quality Complaint</option>
                      <option value="refund_request">Cancellation / Refund Request</option>
                      <option value="feedback">General Support / Feedback</option>
                      <option value="product_review">Product Quality Review</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Related Order (optional)</label>
                    <select
                      value={supportOrderId}
                      onChange={e => setSupportOrderId(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white"
                    >
                      <option value="">None</option>
                      {myCustomerOrders.map(o => (
                        <option key={o.id} value={o.dbId || o.id}>{o.id} (₹{o.totalAmount})</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Subject *</label>
                  <input
                    required
                    value={supportSubject}
                    onChange={e => setSupportSubject(e.target.value)}
                    placeholder="e.g., Missing item or delivery rescheduling"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Details *</label>
                  <textarea
                    required
                    rows={3}
                    value={supportMessage}
                    onChange={e => setSupportMessage(e.target.value)}
                    placeholder="Describe your issue or request..."
                    className="w-full rounded-xl border border-gray-200 px-3 py-2"
                  />
                </div>
                <button type="submit" className="px-4 py-2 bg-[#176B45] hover:bg-[#104D35] text-white font-bold rounded-xl">
                  Submit to Admin Support
                </button>
              </form>
            </div>

            {supportTickets.length > 0 && (
              <div className="bg-white rounded-2xl p-5 border border-[#176B45]/15 shadow-sm space-y-2.5 text-xs">
                <h3 className="font-bold text-sm text-[#17231C]">My Support & Refund Requests ({supportTickets.length})</h3>
                {supportTickets.map(t => (
                  <div key={t.id} className="p-3 rounded-xl border border-gray-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="text-[#17231C]">{t.subject}</strong>
                      <Badge variant={t.status === 'resolved' || t.status === 'closed' ? 'green' : 'amber'}>
                        {t.status.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-gray-600">{t.message}</p>
                    {t.adminResponse && (
                      <p className="text-[#176B45] font-semibold">Admin Response: {t.adminResponse}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </main>

      {/* Floating Cart Button */}
      {cartItemCount > 0 && customerType === 'individual' && (
        <div className="fixed bottom-6 right-6 z-40">
          <button
            onClick={() => setIsCheckoutOpen(true)}
            className="bg-[#176B45] hover:bg-[#104D35] text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center space-x-3 transition-all transform hover:scale-105 border-2 border-white"
          >
            <div className="w-6 h-6 rounded-full bg-white text-[#176B45] flex items-center justify-center font-bold text-xs">
              {cartItemCount}
            </div>
            <span className="font-bold text-xs sm:text-sm">Proceed to Checkout • ₹{cartSubtotal}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Traceability Modal */}
      {traceProduct && (
        <Modal
          isOpen={Boolean(traceProduct)}
          onClose={() => setTraceProduct(null)}
          title="Digital Traceability Certificate"
          subtitle={`Verified provenance for Batch ID: ${traceProduct.harvestBatchId}`}
        >
          <div className="space-y-4">
            {traceProduct.isLockedForCustomers && (
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex items-start space-x-3 text-xs text-amber-950">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-stone-900 flex items-center justify-center shrink-0 mt-0.5">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <strong className="block font-bold text-sm text-amber-900">
                    Exclusively Contracted & Locked for Supermarket B2B
                  </strong>
                  <p className="text-amber-800 text-xs">
                    This harvest batch was pre-purchased and locked by <strong>{traceProduct.lockedByBuyerName || 'Supermarket Procurement'}</strong> ({traceProduct.lockedQuantityKg || 1200} kg). Retail customer checkout is disabled for this batch.
                  </p>
                  {traceProduct.lockedReason && (
                    <span className="text-[10px] text-amber-700 block italic">Ref: {traceProduct.lockedReason}</span>
                  )}
                </div>
              </div>
            )}

            <div className="p-4 bg-[#F0F7F0] rounded-2xl border border-[#DCECDC] flex items-center space-x-3">
              <div className="w-12 h-12 rounded-xl bg-[#176B45] text-white flex items-center justify-center font-bold shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-[#104D35]">{traceProduct.verificationBadge}</h4>
                <p className="text-xs text-[#66736A]">
                  Certified organic under NPOP standards. Clean multi-residue gas chromatography screening.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-[#FAF8F0] rounded-xl border border-[#176B45]/10">
                <span className="text-[10px] text-gray-500 block">Cultivating Farmer</span>
                <strong className="text-sm font-bold text-[#17231C]">{traceProduct.farmerName}</strong>
                <p className="text-[11px] text-gray-600 mt-0.5">{traceProduct.farmerLocation}</p>
              </div>

              <div className="p-3 bg-[#FAF8F0] rounded-xl border border-[#176B45]/10">
                <span className="text-[10px] text-gray-500 block">Farm Parcel</span>
                <strong className="text-sm font-bold text-[#17231C]">{traceProduct.farmName}</strong>
                <p className="text-[11px] text-emerald-800 mt-0.5">ZBNF Bio-Dynamic Soil (pH 6.8)</p>
              </div>
            </div>

            <div className="text-xs space-y-1">
              <span className="font-bold text-[#17231C]">Health & Nutritional Advantages:</span>
              <ul className="list-disc list-inside space-y-0.5 text-gray-600 text-[11px]">
                {traceProduct.nutritionalBenefits.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setTraceProduct(null)}
                className="px-4 py-2 bg-[#176B45] text-white font-bold text-xs rounded-xl"
              >
                Close Certificate
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Checkout Modal */}
      {isCheckoutOpen && (
        <Modal
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          title="Direct Farm-to-Consumer Checkout"
          subtitle="Harvested fresh from verified farms, dispatched in climate-controlled crates."
        >
          {isCheckingOut ? (
            <GrowingPlantLoader label="Planting your order with verified organic farmers..." />
          ) : (
            <form onSubmit={handleCheckout} className="space-y-4">
            <div className="space-y-2 max-h-48 overflow-y-auto bg-[#FAF8F0] p-3 rounded-xl border border-[#176B45]/10">
              {state.cart.map((item) => (
                <div key={item.product.id} className="flex justify-between items-center text-xs">
                  <div>
                    <strong className="text-gray-800">{item.product.name}</strong>
                    <span className="text-gray-500 text-[11px]"> ({item.quantity} × ₹{item.product.price})</span>
                  </div>
                  <strong className="text-[#104D35]">₹{item.quantity * item.product.price}</strong>
                </div>
              ))}
              <div className="pt-2 border-t border-gray-200 flex justify-between text-xs text-gray-600">
                <span>Eco-friendly Reefer Dispatch Fee:</span>
                <span>{effectiveDeliveryFee === 0 ? 'FREE' : `₹${effectiveDeliveryFee}`}</span>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-[#104D35]">
                <span>Total Amount:</span>
                <span>₹{cartSubtotal + effectiveDeliveryFee}</span>
              </div>
            </div>
            {checkoutError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
                {checkoutError}
              </div>
            )}

            {(isSupabaseConfigured || centralBackendUrl) && !isUuid(state.currentUser.id) && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>Please sign in or register with Email so your order syncs live with Pure Krishi Admin.</span>
                {onRequireAuth && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCheckoutOpen(false);
                      onRequireAuth();
                    }}
                    className="px-3 py-1.5 bg-[#176B45] text-white font-bold rounded-lg shrink-0"
                  >
                    Sign In / Register
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#17231C] mb-1">Delivery Address *</label>
              <textarea
                rows={2}
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="w-full text-xs rounded-xl border border-gray-200 px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17231C] mb-1">Contact Phone *</label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full text-xs rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231C] mb-1">Preferred Slot</label>
                <select
                  value={deliverySlot}
                  onChange={(e) => setDeliverySlot(e.target.value)}
                  className="w-full text-xs rounded-xl border border-gray-200 px-3 py-2 bg-white"
                >
                  <option value="Tomorrow Morning (07:00 AM - 10:00 AM)">Tomorrow Morning (07:00 AM - 10:00 AM)</option>
                  <option value="Tomorrow Evening (05:00 PM - 08:00 PM)">Tomorrow Evening (05:00 PM - 08:00 PM)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5 bg-[#F6FAF6] p-3.5 rounded-xl border border-[#176B45]/20">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-extrabold text-[#17231C]">
                  Select Payment Mode to Confirm Order *
                </label>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-[#104D35]">
                  3 Options
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`p-3 rounded-xl border-2 text-left text-xs transition-all flex items-start gap-2 ${
                    paymentMethod === 'upi'
                      ? 'bg-white border-[#176B45] text-[#104D35] shadow-sm'
                      : 'bg-white/70 border-gray-200 text-gray-700 hover:border-[#176B45]/40'
                  }`}
                >
                  <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-[#176B45]" />
                  <div>
                    <div className="font-bold">UPI</div>
                    <div className="text-[10px] text-gray-500">GPay / PhonePe / Paytm</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`p-3 rounded-xl border-2 text-left text-xs transition-all flex items-start gap-2 ${
                    paymentMethod === 'cod'
                      ? 'bg-white border-[#176B45] text-[#104D35] shadow-sm'
                      : 'bg-white/70 border-gray-200 text-gray-700 hover:border-[#176B45]/40'
                  }`}
                >
                  <Banknote className="w-4 h-4 shrink-0 mt-0.5 text-[#176B45]" />
                  <div>
                    <div className="font-bold">Cash on Delivery</div>
                    <div className="text-[10px] text-gray-500">Pay at doorstep</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`p-3 rounded-xl border-2 text-left text-xs transition-all flex items-start gap-2 ${
                    paymentMethod === 'card'
                      ? 'bg-white border-[#176B45] text-[#104D35] shadow-sm'
                      : 'bg-white/70 border-gray-200 text-gray-700 hover:border-[#176B45]/40'
                  }`}
                >
                  <CreditCard className="w-4 h-4 shrink-0 mt-0.5 text-[#176B45]" />
                  <div>
                    <div className="font-bold">Card / NetBanking</div>
                    <div className="text-[10px] text-gray-500">Debit, Credit or Bank</div>
                  </div>
                </button>
              </div>

              {paymentMethod === 'upi' && (
                <div className="bg-white rounded-xl border border-emerald-200 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {(['GPay', 'PhonePe', 'Paytm', 'BHIM'] as const).map(app => (
                      <button
                        key={app}
                        type="button"
                        onClick={() => setUpiApp(app)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                          upiApp === app
                            ? 'bg-[#176B45] text-white border-[#176B45]'
                            : 'bg-gray-50 text-gray-700 border-gray-200'
                        }`}
                      >
                        {app}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={upiId}
                    onChange={e => setUpiId(e.target.value)}
                    placeholder={`Optional ${upiApp} UPI ID (e.g. name@okaxis)`}
                    className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs"
                  />
                  <p className="text-[10px] text-emerald-800">
                    Recorded as <strong>UPI ({upiApp}) • Pending Verification</strong> (demo checkout — no real money is debited or marked paid without verification).
                  </p>
                </div>
              )}

              {paymentMethod === 'cod' && (
                <div className="bg-amber-50/80 rounded-xl border border-amber-200 p-3 text-[11px] text-amber-950">
                  Pay <strong>₹{cartSubtotal + effectiveDeliveryFee}</strong> in cash or UPI scan upon delivery during <strong>{deliverySlot}</strong>. Recorded as <strong>COD • Pending</strong> until collected.
                </div>
              )}

              {paymentMethod === 'card' && (
                <div className="bg-white rounded-xl border border-emerald-200 p-3 space-y-2 text-xs">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCardSubMode('card')}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg font-bold border flex items-center justify-center gap-1.5 ${
                        cardSubMode === 'card'
                          ? 'bg-[#176B45] text-white border-[#176B45]'
                          : 'bg-gray-50 text-gray-700 border-gray-200'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Debit / Credit Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardSubMode('netbanking')}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg font-bold border flex items-center justify-center gap-1.5 ${
                        cardSubMode === 'netbanking'
                          ? 'bg-[#176B45] text-white border-[#176B45]'
                          : 'bg-gray-50 text-gray-700 border-gray-200'
                      }`}
                    >
                      <Landmark className="w-3.5 h-3.5" /> NetBanking
                    </button>
                  </div>
                  <p className="text-[10px] text-emerald-800">
                    Do not enter real card details. Confirmation records <strong>{cardSubMode === 'card' ? 'CARD' : 'NETBANKING'} • Pending Verification</strong> for demo/testing and syncs with Admin.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 sticky bottom-0 bg-white">
              <div className="text-[11px] text-gray-600">
                Mode: <strong className="uppercase text-[#104D35]">{effectivePaymentMethod}</strong>
              </div>
              <div className="flex space-x-2">
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCheckingOut}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#176B45] hover:bg-[#104D35] disabled:opacity-50 rounded-xl shadow-md transition-all"
                >
                  {isCheckingOut
                    ? 'Confirming Order...'
                    : `Confirm Order (${effectivePaymentMethod.toUpperCase()} • ₹${cartSubtotal + effectiveDeliveryFee})`}
                </button>
              </div>
            </div>
          </form>
          )}
        </Modal>
      )}

      {/* Order Success Modal */}
      {orderSuccess && (
        <Modal
          isOpen={Boolean(orderSuccess)}
          onClose={() => setOrderSuccess(null)}
          title="Order Successfully Placed!"
          subtitle={`Order ID: ${orderSuccess.id}`}
        >
          <OrderSuccessCelebration
            title="Thank you for supporting verified organic farmers!"
            subtitle={`Your fresh produce is being picked and packed at the Bhiwandi Regional Agro-Hub for delivery by ${deliverySlot}.`}
            details={
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                <span>
                  Payment Mode:{' '}
                  <strong className="uppercase text-[#104D35]">
                    {orderSuccess.paymentMethod || effectivePaymentMethod}
                  </strong>
                </span>
                <span>
                  Status:{' '}
                  <strong className="text-[#176B45]">
                    {orderSuccess.paymentStatus || 'Pending'}
                  </strong>
                </span>
                <span>
                  Total: <strong>₹{orderSuccess.totalAmount}</strong>
                </span>
              </div>
            }
            primaryLabel="Track Live Delivery Journey"
            onPrimary={() => {
              setOrderSuccess(null);
              setActiveNav('track_order');
            }}
            secondaryLabel="Continue Shopping"
            onSecondary={() => setOrderSuccess(null)}
          />
        </Modal>
      )}

    </div>
  );
};
