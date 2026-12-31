import React, { useMemo, useState } from 'react';
import {
  Building2,
  ShoppingBag,
  FileText,
  Package,
  RotateCcw,
  Bookmark,
  CalendarClock,
  HelpCircle,
  Search,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  PauseCircle,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import { useStore } from '../../services/useStore';
import { centralApi } from '../../lib/centralApi';
import type {
  BulkBusinessTypeId,
  BulkCustomerOrder,
  ProductListing,
} from '../../types';
import { BULK_BUYER_TYPES, BulkBuyerTypes } from './BulkBuyerTypes';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { GrowingPlantLoader, OrderSuccessCelebration } from './MarketplaceEffects';

export type BulkDashboardTab =
  | 'marketplace'
  | 'quote'
  | 'orders'
  | 'repeat'
  | 'lists'
  | 'scheduled'
  | 'profile'
  | 'support';

interface BulkBuyerDashboardProps {
  approvedProducts: ProductListing[];
  categories: string[];
}

function getMinimumBulkQty(product: ProductListing, businessType: BulkBusinessTypeId): number {
  const meta = BULK_BUYER_TYPES.find(t => t.id === businessType);
  const baseMoq = meta?.recommendedMoq ?? 15;
  return Math.max(1, Math.min(baseMoq, product.availableQuantity || baseMoq));
}

function getPackSizeLabel(product: ProductListing): string {
  const unitLower = product.unit.toLowerCase();
  if (unitLower.includes('kg')) return '10 kg / 25 kg Crate';
  if (unitLower.includes('box') || unitLower.includes('pack')) return `Bulk Pack (${product.unit})`;
  return `Bulk Lot (${product.unit})`;
}

export const BulkBuyerDashboard: React.FC<BulkBuyerDashboardProps> = ({
  approvedProducts,
  categories,
}) => {
  const { state, store } = useStore();
  const [activeTab, setActiveTab] = useState<BulkDashboardTab>('marketplace');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [qtyDraft, setQtyDraft] = useState<Record<string, number>>({});
  const [cartFeedback, setCartFeedback] = useState('');

  // Business profile & type selection
  const savedProfile = state.bulkProfile;
  const [selectedBulkType, setSelectedBulkType] = useState<BulkBusinessTypeId | null>(
    savedProfile?.businessType || null
  );
  const [businessName, setBusinessName] = useState(
    savedProfile?.businessName || state.currentUser.organization || ''
  );
  const [contactPerson, setContactPerson] = useState(
    savedProfile?.contactPerson || state.currentUser.name || ''
  );
  const [phone, setPhone] = useState(
    savedProfile?.phone || state.currentUser.phone || ''
  );
  const [deliveryAddress, setDeliveryAddress] = useState(
    savedProfile?.deliveryAddress || state.savedAddresses[0]?.fullAddress || ''
  );
  const [gstNumber, setGstNumber] = useState(savedProfile?.gstNumber || '');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  // Checkout state
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [minDeliveryDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [requiredDeliveryDate, setRequiredDeliveryDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return tomorrow.toISOString().split('T')[0];
  });
  const [deliveryType, setDeliveryType] = useState<'one_time' | 'recurring'>('one_time');
  const [recurringFrequency, setRecurringFrequency] = useState<
    NonNullable<BulkCustomerOrder['recurringFrequency']>
  >('weekly');
  const [orderNotes, setOrderNotes] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [bulkOrderSuccess, setBulkOrderSuccess] = useState<BulkCustomerOrder | null>(null);

  // Quote state
  const [quoteItems, setQuoteItems] = useState<Record<string, number>>({});
  const [quoteFrequency, setQuoteFrequency] = useState('Weekly');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteSubmittedId, setQuoteSubmittedId] = useState<string | null>(null);

  // Saved purchase list state
  const [newListName, setNewListName] = useState('');

  const activeTypeMeta = useMemo(
    () => BULK_BUYER_TYPES.find(t => t.id === (selectedBulkType || 'other')) || BULK_BUYER_TYPES[8],
    [selectedBulkType]
  );

  const filteredProducts = useMemo(() => {
    return approvedProducts.filter(p => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.farmerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.farmerLocation.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      return matchesSearch && matchesCat;
    });
  }, [approvedProducts, searchTerm, selectedCategory]);

  const bulkCartTotalUnits = state.bulkCart.reduce((sum, i) => sum + i.quantity, 0);
  const bulkCartSubtotal = state.bulkCart.reduce(
    (sum, i) => sum + store.getBulkTierPrice(i.product, i.quantity) * i.quantity,
    0
  );

  const handleSelectBusinessType = (typeId: BulkBusinessTypeId) => {
    setSelectedBulkType(typeId);
    store.updateBulkProfile({
      businessName: businessName || `${BULK_BUYER_TYPES.find(t => t.id === typeId)?.label || 'Business'} Partner`,
      businessType: typeId,
      contactPerson: contactPerson || state.currentUser.name,
      phone: phone || state.currentUser.phone || '',
      deliveryAddress: deliveryAddress || state.savedAddresses[0]?.fullAddress || '',
      gstNumber: gstNumber || undefined,
    });
  };

  const getProductQty = (prod: ProductListing) => {
    if (qtyDraft[prod.id] !== undefined) return qtyDraft[prod.id];
    return getMinimumBulkQty(prod, selectedBulkType || 'other');
  };

  const handleAddToBulkCart = (prod: ProductListing) => {
    const qty = getProductQty(prod);
    try {
      setCartFeedback('');
      store.addToBulkCart(prod, qty);
      setCartFeedback(`Added ${qty} ${prod.unit} of ${prod.name} to Bulk Cart.`);
      window.setTimeout(() => setCartFeedback(''), 3000);
    } catch (err) {
      setCartFeedback(err instanceof Error ? err.message : 'Unable to add item.');
    }
  };

  const handleRequestQuoteForProduct = (prod: ProductListing) => {
    const qty = getProductQty(prod);
    setQuoteItems(prev => ({ ...prev, [prod.id]: qty }));
    setQuoteSubmittedId(null);
    setActiveTab('quote');
  };

  const handlePlaceBulkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state.bulkCart.length === 0 || isSubmittingOrder) return;
    setCheckoutError('');
    setIsSubmittingOrder(true);
    try {
      const order = await centralApi.placeBulkOrder({
        businessName: businessName || state.currentUser.name,
        businessType: selectedBulkType || 'other',
        contactPerson: contactPerson || state.currentUser.name,
        phone,
        deliveryAddress,
        requiredDeliveryDate,
        deliveryType,
        recurringFrequency: deliveryType === 'recurring' ? recurringFrequency : undefined,
        orderNotes,
      });
      setIsCheckoutOpen(false);
      setBulkOrderSuccess(order);
      setOrderNotes('');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not place bulk order.');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const handleRepeatBulkOrder = (order: BulkCustomerOrder) => {
    store.clearBulkCart();
    let skipped = 0;
    for (const item of order.items) {
      const liveProd = approvedProducts.find(p => p.id === item.product.id);
      if (liveProd && liveProd.availableQuantity >= item.quantity) {
        store.addToBulkCart(liveProd, item.quantity);
      } else {
        skipped += 1;
      }
    }
    setActiveTab('marketplace');
    setIsCheckoutOpen(true);
    if (skipped > 0) {
      setCartFeedback(`${skipped} item(s) had insufficient verified stock and were skipped.`);
    }
  };

  const handleSaveCurrentCartAsList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim() || state.bulkCart.length === 0) return;
    store.savePurchaseList(
      newListName,
      state.bulkCart.map(i => ({ productId: i.product.id, quantity: i.quantity }))
    );
    setNewListName('');
  };

  const handleLoadSavedList = (items: Array<{ productId: string; quantity: number }>) => {
    store.clearBulkCart();
    for (const item of items) {
      const live = approvedProducts.find(p => p.id === item.productId);
      if (live && live.availableQuantity > 0) {
        store.addToBulkCart(live, Math.min(item.quantity, live.availableQuantity));
      }
    }
    setActiveTab('marketplace');
    setCartFeedback('Saved purchase list loaded into your Bulk Cart.');
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedEntries = Object.entries(quoteItems).filter(([, qty]) => qty > 0);
    if (selectedEntries.length === 0) return;

    const quote = await centralApi.submitBulkQuote({
      businessName: businessName || state.currentUser.name,
      businessType: selectedBulkType || 'other',
      contactPerson: contactPerson || state.currentUser.name,
      phone,
      deliveryAddress,
      supplyFrequency: quoteFrequency,
      notes: quoteNotes,
      items: selectedEntries
        .map(([productId, quantity]) => {
          const prod = approvedProducts.find(p => p.id === productId);
          if (!prod) return null;
          return {
            productId: prod.id,
            productName: prod.name,
            quantity,
            unit: prod.unit,
            referencePrice: store.getBulkTierPrice(prod, quantity),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    });
    setQuoteSubmittedId(quote.id);
    setQuoteItems({});
    setQuoteNotes('');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    store.updateBulkProfile({
      businessName: businessName.trim(),
      businessType: selectedBulkType || 'other',
      contactPerson: contactPerson.trim(),
      phone: phone.trim(),
      deliveryAddress: deliveryAddress.trim(),
      gstNumber: gstNumber.trim() || undefined,
    });
    setProfileSavedMsg('Business profile saved!');
    window.setTimeout(() => setProfileSavedMsg(''), 3000);
  };

  // If business type hasn't been chosen yet, show the 9 clickable 3D cards first
  if (!selectedBulkType) {
    return (
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-[#104D35] via-[#176B45] to-[#104D35] rounded-3xl p-6 text-white shadow-lg">
          <div className="inline-flex items-center gap-2 bg-white/15 px-3 py-1 rounded-full text-xs font-bold mb-2">
            <Building2 className="w-4 h-4 text-amber-300" />
            <span>Pure Krishi Bulk Buyer / B2B Portal</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold">Farm-Direct Wholesale Organic Supply</h1>
          <p className="text-xs text-emerald-100 mt-1 max-w-2xl">
            Verified farm stock, transparent volume-tiered pricing, recurring delivery schedules, and dedicated B2B support.
          </p>
        </div>

        <BulkBuyerTypes selectedType={selectedBulkType} onSelect={handleSelectBusinessType} />
      </div>
    );
  }

  const tabs: Array<{ id: BulkDashboardTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'marketplace', label: 'Bulk Marketplace', icon: ShoppingBag, badge: bulkCartTotalUnits || undefined },
    { id: 'quote', label: 'Request a Quote', icon: FileText, badge: state.bulkQuotes.length || undefined },
    { id: 'orders', label: 'My Bulk Orders', icon: Package, badge: state.bulkOrders.length || undefined },
    { id: 'repeat', label: 'Repeat Previous Order', icon: RotateCcw },
    { id: 'lists', label: 'Saved Purchase Lists', icon: Bookmark, badge: state.savedPurchaseLists.length || undefined },
    { id: 'scheduled', label: 'Scheduled Deliveries', icon: CalendarClock },
    { id: 'profile', label: 'Business Profile', icon: Building2 },
    { id: 'support', label: 'Customer Support', icon: HelpCircle },
  ];

  const scheduledOrders = state.bulkOrders.filter(o => o.deliveryType === 'recurring');

  return (
    <div className="space-y-5">
      {/* B2B Header Banner */}
      <div className="bg-gradient-to-r from-[#104D35] via-[#176B45] to-[#104D35] rounded-3xl p-5 sm:p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 bg-white/15 px-3 py-1 rounded-full text-[11px] font-bold">
            <span>{activeTypeMeta.label}</span>
            <span>•</span>
            <span>Verified B2B Pricing</span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold">
            {businessName ? `${businessName} — Bulk Supply Hub` : 'Bulk Buyer Dashboard'}
          </h1>
          <p className="text-xs text-emerald-100">
            Volume discounts apply automatically: 20+ units (5% off) • 50+ units (10% off) • 100+ units (15% off)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold transition-colors"
          >
            Change Business Type
          </button>
          {bulkCartTotalUnits > 0 && (
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-900 text-xs font-extrabold shadow flex items-center gap-1.5"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Bulk Cart ({bulkCartTotalUnits}) • ₹{bulkCartSubtotal.toLocaleString()}</span>
            </button>
          )}
        </div>
      </div>

      {/* Dashboard Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-2xl border border-[#176B45]/15 shadow-xs">
        {tabs.map(t => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                isActive
                  ? 'bg-[#176B45] text-white shadow-xs'
                  : 'text-[#17231C] hover:bg-[#F0F7F0] hover:text-[#176B45]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.badge !== undefined && t.badge > 0 && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {cartFeedback && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#104D35] flex items-center justify-between">
          <span>{cartFeedback}</span>
          {bulkCartTotalUnits > 0 && (
            <button type="button" onClick={() => setIsCheckoutOpen(true)} className="underline text-[#176B45]">
              Open Bulk Checkout →
            </button>
          )}
        </div>
      )}

      {/* TAB 1: BULK MARKETPLACE */}
      {activeTab === 'marketplace' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-[#176B45]/15 shadow-xs">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search bulk produce, growers..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#176B45]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              {categories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all ${
                    selectedCategory === cat ? 'bg-[#176B45] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProducts.map(prod => {
              const qty = getProductQty(prod);
              const moq = getMinimumBulkQty(prod, selectedBulkType);
              const basePrice = prod.sellingPrice ?? prod.price;
              const tierPrice = store.getBulkTierPrice(prod, qty);
              const inBulkCart = state.bulkCart.find(i => i.product.id === prod.id);

              return (
                <div
                  key={prod.id}
                  className="bg-white rounded-2xl border border-[#176B45]/15 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col"
                >
                  <div className="relative h-44 bg-gray-100 overflow-hidden">
                    <img src={prod.imageUrl} alt={prod.name} className="w-full h-full object-cover" />
                    <div className="absolute top-2 left-2 bg-[#104D35]/90 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                      {getPackSizeLabel(prod)}
                    </div>
                    <div className="absolute bottom-2 left-2 bg-black/65 text-white text-[9px] font-bold px-2 py-0.5 rounded">
                      {prod.verificationBadge}
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#66736A]">
                        <span>{prod.category}</span>
                        <span className="font-bold text-emerald-800">MOQ: {moq} {prod.unit}</span>
                      </div>
                      <h3 className="font-bold text-sm text-[#17231C]">{prod.name}</h3>
                      <p className="text-[11px] text-[#66736A]">
                        Grower: <strong className="text-[#17231C]">{prod.farmerName}</strong> ({prod.farmerLocation})
                      </p>
                      <p className={`text-[11px] font-bold ${prod.availableQuantity <= 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        Verified Stock: {prod.availableQuantity} {prod.unit}
                      </p>
                    </div>

                    {/* Quantity-based pricing */}
                    <div className="bg-[#FAF8F0] rounded-xl p-2.5 border border-[#176B45]/10 text-[10px] space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="text-gray-600">Applied Rate ({qty} {prod.unit}):</span>
                        <strong className="text-sm text-[#104D35]">
                          ₹{tierPrice} / {prod.unit}
                          {tierPrice < basePrice && (
                            <span className="ml-1 text-[10px] line-through text-gray-400">₹{basePrice}</span>
                          )}
                        </strong>
                      </div>
                      <div className="flex justify-between text-gray-500">
                        <span>20+: ₹{Math.round(basePrice * 0.95)}</span>
                        <span>50+: ₹{Math.round(basePrice * 0.9)}</span>
                        <span>100+: ₹{Math.round(basePrice * 0.85)}</span>
                      </div>
                    </div>

                    {/* Quantity Controls */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 bg-[#F0F7F0] px-2 py-1 rounded-xl border border-[#DCECDC]">
                        <button
                          type="button"
                          onClick={() =>
                            setQtyDraft(prev => ({ ...prev, [prod.id]: Math.max(moq, qty - 5) }))
                          }
                          className="p-1 text-[#176B45] hover:bg-[#DCECDC] rounded"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={moq}
                          max={Math.max(moq, prod.availableQuantity)}
                          value={qty}
                          onChange={e =>
                            setQtyDraft(prev => ({
                              ...prev,
                              [prod.id]: Math.max(1, Number(e.target.value) || moq),
                            }))
                          }
                          className="w-12 text-center bg-transparent text-xs font-extrabold text-[#104D35] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setQtyDraft(prev => ({
                              ...prev,
                              [prod.id]: Math.min(prod.availableQuantity || qty + 5, qty + 5),
                            }))
                          }
                          className="p-1 text-[#176B45] hover:bg-[#DCECDC] rounded"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {inBulkCart && (
                        <span className="text-[10px] font-bold text-[#176B45]">
                          In cart: {inBulkCart.quantity} {prod.unit}
                        </span>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={prod.availableQuantity <= 0}
                        onClick={() => handleAddToBulkCart(prod)}
                        className="py-2 px-2.5 bg-[#176B45] hover:bg-[#104D35] disabled:bg-gray-300 text-white text-[11px] font-bold rounded-xl transition-colors"
                      >
                        Add to Bulk Cart
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestQuoteForProduct(prod)}
                        className="py-2 px-2.5 border border-[#176B45]/30 hover:bg-[#F0F7F0] text-[#104D35] text-[11px] font-bold rounded-xl transition-colors"
                      >
                        Request Quote
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: REQUEST A QUOTE */}
      {activeTab === 'quote' && (
        <div className="bg-white rounded-2xl border border-[#176B45]/15 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#17231C]">Request Custom B2B Quote</h2>
              <p className="text-xs text-[#66736A]">Specify target quantities for contract pricing and farm allocation.</p>
            </div>
          </div>

          {quoteSubmittedId ? (
            <OrderSuccessCelebration
              title="Bulk Quote Request Submitted!"
              subtitle={`Quote Reference ${quoteSubmittedId} has been sent to our B2B Procurement Desk.`}
              primaryLabel="Browse Bulk Marketplace"
              onPrimary={() => {
                setQuoteSubmittedId(null);
                setActiveTab('marketplace');
              }}
            />
          ) : (
            <form onSubmit={handleSubmitQuote} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Business Name *</label>
                  <input required value={businessName} onChange={e => setBusinessName(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Contact Person *</label>
                  <input required value={contactPerson} onChange={e => setContactPerson(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Phone / WhatsApp *</label>
                  <input required value={phone} onChange={e => setPhone(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Supply Frequency</label>
                  <select value={quoteFrequency} onChange={e => setQuoteFrequency(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white">
                    <option>One-Time</option>
                    <option>Daily</option>
                    <option>Every 2 Days</option>
                    <option>Weekly</option>
                    <option>Bi-Weekly</option>
                    <option>Monthly</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-bold">Select Products & Quantities</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {approvedProducts.map(prod => (
                    <div key={prod.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F0] border border-gray-200">
                      <div className="flex items-center gap-2 min-w-0">
                        <img src={prod.imageUrl} alt={prod.name} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold truncate">{prod.name}</p>
                          <p className="text-[10px] text-gray-500">₹{prod.price}/{prod.unit} • Stock: {prod.availableQuantity}</p>
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={quoteItems[prod.id] || 0}
                        onChange={e => setQuoteItems(prev => ({ ...prev, [prod.id]: Math.max(0, Number(e.target.value) || 0) }))}
                        className="w-16 text-center rounded-lg border border-gray-200 bg-white px-2 py-1 font-bold"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Additional Notes</label>
                <textarea rows={2} value={quoteNotes} onChange={e => setQuoteNotes(e.target.value)} placeholder="Packaging, grading, or delivery window notes..." className="w-full rounded-xl border border-gray-200 px-3 py-2" />
              </div>

              <button
                type="submit"
                disabled={Object.values(quoteItems).every(q => !q)}
                className="px-5 py-2.5 bg-[#176B45] hover:bg-[#104D35] disabled:opacity-40 text-white font-bold rounded-xl shadow"
              >
                Submit Bulk Quote Request
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: MY BULK ORDERS */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-2xl border border-[#176B45]/15 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#17231C]">My Bulk Orders ({state.bulkOrders.length})</h2>
          {state.bulkOrders.length === 0 ? (
            <div className="text-center py-8 text-xs text-gray-500 space-y-2">
              <p>You haven't placed any bulk orders yet.</p>
              <button type="button" onClick={() => setActiveTab('marketplace')} className="px-4 py-2 bg-[#176B45] text-white rounded-xl font-bold">
                Explore Bulk Marketplace
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {state.bulkOrders.map(ord => (
                <div key={ord.id} className="p-4 rounded-2xl border border-gray-200 bg-[#FAF8F0] space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#176B45]">{ord.id}</span>
                      <span className="ml-2 font-bold text-[#17231C]">{ord.businessName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="green">{ord.status}</Badge>
                      <Badge variant={ord.deliveryType === 'recurring' ? 'blue' : 'neutral'}>
                        {ord.deliveryType === 'recurring' ? `Recurring (${ord.recurringFrequency})` : 'One-Time'}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-gray-600">
                    Delivery Date: <strong>{ord.requiredDeliveryDate}</strong> • Address: {ord.deliveryAddress}
                  </p>
                  <div className="pt-2 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-sm text-[#104D35]">
                      Total: ₹{ord.totalAmount.toLocaleString()} ({ord.items.length} items)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRepeatBulkOrder(ord)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B45] text-white font-bold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Repeat Order
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: REPEAT PREVIOUS ORDER */}
      {activeTab === 'repeat' && (
        <div className="bg-white rounded-2xl border border-[#176B45]/15 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#17231C]">Repeat Previous Bulk Order</h2>
          <p className="text-xs text-[#66736A]">Quickly reload items from any previous supply order using live verified stock & pricing.</p>
          {state.bulkOrders.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">No previous bulk orders available to repeat yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {state.bulkOrders.map(ord => (
                <div key={ord.id} className="p-4 rounded-2xl border border-gray-200 space-y-2 text-xs">
                  <div className="flex justify-between font-bold">
                    <span className="text-[#176B45]">{ord.id}</span>
                    <span>₹{ord.totalAmount.toLocaleString()}</span>
                  </div>
                  <ul className="text-[11px] text-gray-600 space-y-0.5">
                    {ord.items.map((it, idx) => (
                      <li key={idx}>• {it.product.name} — {it.quantity} {it.product.unit}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => handleRepeatBulkOrder(ord)}
                    className="w-full py-2 bg-[#176B45] hover:bg-[#104D35] text-white font-bold rounded-xl flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Load into Bulk Cart & Checkout
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SAVED PURCHASE LISTS */}
      {activeTab === 'lists' && (
        <div className="bg-white rounded-2xl border border-[#176B45]/15 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#17231C]">Saved Purchase Lists</h2>

          <form onSubmit={handleSaveCurrentCartAsList} className="flex flex-col sm:flex-row gap-2 text-xs">
            <input
              value={newListName}
              onChange={e => setNewListName(e.target.value)}
              placeholder="List name (e.g. Weekly Kitchen Essentials)"
              className="flex-1 rounded-xl border border-gray-200 px-3 py-2"
            />
            <button
              type="submit"
              disabled={!newListName.trim() || state.bulkCart.length === 0}
              className="px-4 py-2 bg-[#176B45] disabled:opacity-40 text-white font-bold rounded-xl"
            >
              Save Current Bulk Cart ({state.bulkCart.length} items)
            </button>
          </form>

          {state.savedPurchaseLists.length === 0 ? (
            <p className="text-xs text-gray-500 py-4">Add items to your Bulk Cart and save a reusable purchase list here.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {state.savedPurchaseLists.map(list => (
                <div key={list.id} className="p-4 rounded-2xl border border-gray-200 bg-[#FAF8F0] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-[#17231C]">{list.name}</strong>
                    <button type="button" onClick={() => store.deletePurchaseList(list.id)} className="text-rose-600 hover:text-rose-700">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-600">{list.items.length} products saved</p>
                  <button
                    type="button"
                    onClick={() => handleLoadSavedList(list.items)}
                    className="w-full py-2 bg-[#176B45] text-white font-bold rounded-xl"
                  >
                    Add List to Bulk Cart
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: SCHEDULED DELIVERIES */}
      {activeTab === 'scheduled' && (
        <div className="bg-white rounded-2xl border border-[#176B45]/15 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#17231C]">Scheduled Recurring Deliveries</h2>
          {scheduledOrders.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">
              No recurring deliveries scheduled yet. Select "Recurring Delivery" during Bulk Checkout to automate supply.
            </p>
          ) : (
            <div className="space-y-3">
              {scheduledOrders.map(ord => (
                <div key={ord.id} className="p-4 rounded-2xl border border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <strong className="text-[#176B45]">{ord.id}</strong>
                      <Badge variant={ord.recurringActive ? 'green' : 'amber'}>
                        {ord.recurringActive ? 'Active Schedule' : 'Paused'}
                      </Badge>
                    </div>
                    <p className="text-gray-600 mt-1">
                      Frequency: <strong className="capitalize">{ord.recurringFrequency?.replace('_', ' ')}</strong> • Starting: {ord.requiredDeliveryDate}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => store.toggleBulkOrderRecurring(ord.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#176B45]/25 font-bold text-[#104D35] hover:bg-[#F0F7F0]"
                  >
                    {ord.recurringActive ? <PauseCircle className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                    <span>{ord.recurringActive ? 'Pause' : 'Resume'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 7: BUSINESS PROFILE */}
      {activeTab === 'profile' && (
        <div className="bg-white rounded-2xl border border-[#176B45]/15 p-5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#17231C]">Business Profile & Buyer Type</h2>
            <p className="text-xs text-[#66736A]">Update your organization details or switch your bulk business category anytime.</p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Business Name *</label>
                <input required value={businessName} onChange={e => setBusinessName(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold mb-1">Business Type *</label>
                <select
                  value={selectedBulkType}
                  onChange={e => setSelectedBulkType(e.target.value as BulkBusinessTypeId)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white"
                >
                  {BULK_BUYER_TYPES.map(t => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Contact Person *</label>
                <input required value={contactPerson} onChange={e => setContactPerson(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold mb-1">Phone Number *</label>
                <input required value={phone} onChange={e => setPhone(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">Delivery Address *</label>
                <textarea rows={2} required value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold mb-1">GSTIN (Optional)</label>
                <input value={gstNumber} onChange={e => setGstNumber(e.target.value)} placeholder="e.g. 27AABCP1234F1Z5" className="w-full rounded-xl border border-gray-200 px-3 py-2" />
              </div>
            </div>

            {profileSavedMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> {profileSavedMsg}
              </div>
            )}

            <button type="submit" className="px-5 py-2.5 bg-[#176B45] hover:bg-[#104D35] text-white font-bold rounded-xl shadow">
              Save Business Profile
            </button>
          </form>
        </div>
      )}

      {/* TAB 8: CUSTOMER SUPPORT */}
      {activeTab === 'support' && (
        <div className="bg-white rounded-2xl border border-[#176B45]/15 p-5 space-y-3 text-xs">
          <h2 className="text-base font-bold text-[#17231C]">Dedicated B2B Procurement Support</h2>
          <p className="text-gray-600">Need custom harvest contracts, GST invoices, or cold-chain dispatch assistance?</p>
          <div className="p-4 bg-[#FAF8F0] rounded-xl border border-[#176B45]/10 space-y-1">
            <p>B2B Desk Hotline: <strong>1800-PURE-KRISHI (Ext. 2)</strong></p>
            <p>B2B Email: <strong>b2b@purekrishi.org</strong></p>
            <p>WhatsApp Supply Desk: <strong>+91 98200 44556</strong></p>
          </div>
        </div>
      )}

      {/* Floating Bulk Cart Trigger */}
      {bulkCartTotalUnits > 0 && activeTab === 'marketplace' && (
        <div className="fixed bottom-6 right-6 z-40">
          <button
            type="button"
            onClick={() => setIsCheckoutOpen(true)}
            className="bg-[#104D35] hover:bg-[#176B45] text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 border-2 border-amber-300 transition-transform motion-safe:hover:scale-105"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span className="font-bold text-xs sm:text-sm">
              Bulk Checkout ({bulkCartTotalUnits} units) • ₹{bulkCartSubtotal.toLocaleString()}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bulk Checkout Modal */}
      {isCheckoutOpen && (
        <Modal
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          title="Bulk B2B Supply Checkout"
          subtitle="Verified farm stock & tiered wholesale pricing."
          maxWidth="lg"
        >
          {isSubmittingOrder ? (
            <GrowingPlantLoader label="Confirming verified farm stock and scheduling your bulk dispatch..." />
          ) : (
            <form onSubmit={handlePlaceBulkOrder} className="space-y-4 text-xs">
              {/* Order Summary */}
              <div className="bg-[#FAF8F0] rounded-2xl p-3.5 border border-[#176B45]/15 space-y-2 max-h-48 overflow-y-auto">
                <div className="font-extrabold text-[#104D35] uppercase text-[10px]">Verified Order Summary</div>
                {state.bulkCart.map(item => {
                  const tierPrice = store.getBulkTierPrice(item.product, item.quantity);
                  return (
                    <div key={item.product.id} className="flex items-center justify-between gap-2">
                      <div>
                        <strong className="text-[#17231C]">{item.product.name}</strong>
                        <span className="text-gray-500"> ({item.quantity} {item.product.unit} × ₹{tierPrice})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <strong className="text-[#104D35]">₹{(tierPrice * item.quantity).toLocaleString()}</strong>
                        <button
                          type="button"
                          onClick={() => store.updateBulkCartQuantity(item.product.id, 0)}
                          className="text-rose-500 hover:text-rose-700"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div className="pt-2 border-t border-gray-200 flex justify-between font-extrabold text-sm text-[#104D35]">
                  <span>Total Verified Payable:</span>
                  <span>₹{bulkCartSubtotal.toLocaleString()}</span>
                </div>
              </div>

              {checkoutError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-semibold">
                  {checkoutError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Business Name *</label>
                  <input required value={businessName} onChange={e => setBusinessName(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Contact Person *</label>
                  <input required value={contactPerson} onChange={e => setContactPerson(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Phone *</label>
                  <input required type="tel" value={phone} onChange={e => setPhone(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Required Delivery Date *</label>
                  <input
                    required
                    type="date"
                    min={minDeliveryDate}
                    value={requiredDeliveryDate}
                    onChange={e => setRequiredDeliveryDate(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Delivery Address *</label>
                <textarea rows={2} required value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Delivery Request Type</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryType('one_time')}
                      className={`py-2 rounded-xl border font-bold ${deliveryType === 'one_time' ? 'bg-[#F0F7F0] border-[#176B45] text-[#176B45]' : 'border-gray-200'}`}
                    >
                      One-Time
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryType('recurring')}
                      className={`py-2 rounded-xl border font-bold ${deliveryType === 'recurring' ? 'bg-[#F0F7F0] border-[#176B45] text-[#176B45]' : 'border-gray-200'}`}
                    >
                      Recurring
                    </button>
                  </div>
                </div>

                {deliveryType === 'recurring' && (
                  <div>
                    <label className="block font-bold mb-1">Recurring Frequency</label>
                    <select
                      value={recurringFrequency}
                      onChange={e => setRecurringFrequency(e.target.value as NonNullable<BulkCustomerOrder['recurringFrequency']>)}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white"
                    >
                      <option value="daily">Daily</option>
                      <option value="every_2_days">Every 2 Days</option>
                      <option value="weekly">Weekly</option>
                      <option value="bi_weekly">Bi-Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold mb-1">Order Notes</label>
                <textarea rows={2} value={orderNotes} onChange={e => setOrderNotes(e.target.value)} placeholder="Gate timing, crate sorting, or quality notes..." className="w-full rounded-xl border border-gray-200 px-3 py-2" />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsCheckoutOpen(false)} className="px-4 py-2 rounded-xl text-gray-600 hover:bg-gray-100 font-semibold">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={state.bulkCart.length === 0}
                  className="px-5 py-2.5 bg-[#176B45] hover:bg-[#104D35] text-white font-bold rounded-xl shadow-md"
                >
                  Confirm Bulk Order (₹{bulkCartSubtotal.toLocaleString()})
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* Bulk Order Success Celebration */}
      {bulkOrderSuccess && (
        <Modal
          isOpen={Boolean(bulkOrderSuccess)}
          onClose={() => setBulkOrderSuccess(null)}
          title="Bulk Supply Order Confirmed!"
          subtitle={`Order Reference: ${bulkOrderSuccess.id}`}
        >
          <OrderSuccessCelebration
            title="Your Bulk Organic Order Is Confirmed!"
            subtitle={`Dispatched fresh from verified farms for ${bulkOrderSuccess.businessName}.`}
            details={
              <>
                <p><strong>Delivery Date:</strong> {bulkOrderSuccess.requiredDeliveryDate}</p>
                <p><strong>Schedule:</strong> {bulkOrderSuccess.deliveryType === 'recurring' ? `Recurring (${bulkOrderSuccess.recurringFrequency})` : 'One-Time'}</p>
                <p><strong>Total Amount:</strong> ₹{bulkOrderSuccess.totalAmount.toLocaleString()}</p>
              </>
            }
            primaryLabel="View My Bulk Orders"
            onPrimary={() => {
              setBulkOrderSuccess(null);
              setActiveTab('orders');
            }}
            secondaryLabel="Continue Shopping"
            onSecondary={() => setBulkOrderSuccess(null)}
          />
        </Modal>
      )}
    </div>
  );
};
