import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Tractor,
  Search,
  MapPin,
  Wheat,
  Eye,
  BadgeIndianRupee,
  Package,
  Sprout,
  UserCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Boxes,
  ArrowUpRight,
  Building2,
  Sparkles,
  Bell,
  Plus,
} from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';
import { useAdminAuth } from '../lib/auth';
import { canPerformAdminAction } from '../lib/rbac';
import {
  AdminModal,
  DataCard,
  EmptyState,
  FeedbackBanner,
  KpiCard,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';
import type {
  BuyerRequirementItemRecord,
  BuyerRequirementRecord,
  CropRecord,
  CustomerOrderItem,
  FarmerAllocationRecord,
  FarmerProductSubmission,
  FarmerRecord,
  FarmRecord,
  HarvestBatch,
  PaymentRecord,
  QualityInspection,
  StockSubmission,
  SupplyAgreementRecord,
} from '../types/admin';

type FarmerHubTab =
  | 'directory'
  | 'verification'
  | 'crops'
  | 'demands'
  | 'submissions'
  | 'orders_payouts';
const VALID_FARMER_TABS: readonly FarmerHubTab[] = [
  'directory',
  'verification',
  'crops',
  'demands',
  'submissions',
  'orders_payouts',
];

export const FarmersPage: React.FC = () => {
  const { user, accessToken } = useAdminAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canVerify = canPerformAdminAction(user?.role, 'verify_farmers');
  const canApproveProducts = canPerformAdminAction(user?.role, 'approve_products');
  const canAdjustStock = canPerformAdminAction(user?.role, 'adjust_inventory');

  const rawTab = searchParams.get('tab') as FarmerHubTab | null;
  const tab: FarmerHubTab = rawTab && VALID_FARMER_TABS.includes(rawTab) ? rawTab : 'directory';
  const setTab = (next: FarmerHubTab) => setSearchParams({ tab: next }, { replace: true });

  const [farmers, setFarmers] = useState<FarmerRecord[]>([]);
  const [farms, setFarms] = useState<FarmRecord[]>([]);
  const [crops, setCrops] = useState<CropRecord[]>([]);
  const [batches, setBatches] = useState<HarvestBatch[]>([]);
  const [farmerOrderItems, setFarmerOrderItems] = useState<CustomerOrderItem[]>([]);
  const [farmerPayments, setFarmerPayments] = useState<PaymentRecord[]>([]);
  const [productSubs, setProductSubs] = useState<FarmerProductSubmission[]>([]);
  const [stockSubs, setStockSubs] = useState<StockSubmission[]>([]);
  const [qualityInspections, setQualityInspections] = useState<QualityInspection[]>([]);
  const [requirements, setRequirements] = useState<BuyerRequirementRecord[]>([]);
  const [allocations, setAllocations] = useState<FarmerAllocationRecord[]>([]);
  const [agreements, setAgreements] = useState<SupplyAgreementRecord[]>([]);
  const [buyers, setBuyers] = useState<Array<{ id: string; businessName: string; city: string }>>([]);

  // Supermarket demand & farmer allocation modals
  const [demandModalOpen, setDemandModalOpen] = useState(false);
  const [demandForm, setDemandForm] = useState({
    buyerId: '',
    deliveryLocation: 'Mumbai Cold Chain Hub',
    productName: 'Desi Organic Tomatoes (Heirloom)',
    category: 'Vegetables',
    requiredQuantity: 1500,
    unit: 'kg',
    frequency: 'Weekly',
    qualityGrade: 'Grade A Premium',
    organicRequirement: 'NPOP Certified',
    requiredDeliveryDate: new Date(Date.now() + 7 * 86400 * 1000).toISOString().split('T')[0],
  });
  const [allocModalTarget, setAllocModalTarget] = useState<{
    req: BuyerRequirementRecord;
    item: BuyerRequirementItemRecord;
  } | null>(null);
  const [allocForm, setAllocForm] = useState({
    farmerId: '',
    cropRecordId: '',
    allocatedQuantityKg: 500,
    targetHarvestDate: new Date(Date.now() + 3 * 86400 * 1000).toISOString().split('T')[0],
    estimatedDeliveryDate: new Date(Date.now() + 6 * 86400 * 1000).toISOString().split('T')[0],
  });
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertForm, setAlertForm] = useState({
    farmerProfileId: '',
    title: '',
    message: '',
  });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedFarmer, setSelectedFarmer] = useState<FarmerRecord | null>(null);

  // Verification modal state
  const [verifyTarget, setVerifyTarget] = useState<FarmerRecord | null>(null);
  const [verifyDecision, setVerifyDecision] = useState<'approved' | 'under_review' | 'rejected'>('approved');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Product submission quick review modal
  const [reviewSub, setReviewSub] = useState<FarmerProductSubmission | null>(null);
  const [subPrice, setSubPrice] = useState(0);
  const [subQty, setSubQty] = useState(0);
  const [subNotes, setSubNotes] = useState('');

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [portfolio, prodBundle, invBundle, demandBundle] = await Promise.all([
        adminApi.fetchFarmersPortfolio(),
        adminApi.fetchProductsAndSubmissions().catch(() => null),
        adminApi.fetchWarehouseAndInventory().catch(() => null),
        adminApi.fetchFarmerDemandsAndContracts().catch(() => null),
      ]);
      setFarmers(portfolio.farmers);
      setFarms(portfolio.farms);
      setCrops(portfolio.crops);
      setBatches(portfolio.batches);
      setFarmerOrderItems(portfolio.farmerOrderItems);
      setFarmerPayments(portfolio.farmerPayments);
      if (prodBundle) {
        setProductSubs(prodBundle.submissions);
        setQualityInspections(prodBundle.qualityInspections);
      }
      if (invBundle) {
        setStockSubs(invBundle.stockSubmissions);
      }
      if (demandBundle) {
        setRequirements(demandBundle.requirements);
        setAllocations(demandBundle.allocations);
        setAgreements(demandBundle.agreements);
        setBuyers(demandBundle.buyers);
      }
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load farmer hub' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useAdminRealtime(
    [
      'farmers',
      'farms',
      'crops',
      'harvest_batches',
      'buyer_requirements',
      'buyer_requirement_items',
      'farmer_allocations',
      'farmer_product_submissions',
      'stock_submissions',
      'quality_inspections',
      'payments',
      'notifications',
    ],
    loadAll,
  );

  const handleToggleMarketplacePermission = async (farmer: FarmerRecord) => {
    if (!canVerify) return;
    const nextEnabled = farmer.marketplaceEnabled === false;
    try {
      await adminApi.setFarmerMarketplacePermission(
        farmer.id,
        nextEnabled,
        nextEnabled
          ? 'Re-enabled commercial marketplace supplier access.'
          : 'Commercial supply paused by Admin (AI Agronomy Assistant remains active).',
        accessToken,
      );
      setFarmers(prev =>
        prev.map(item => (item.id === farmer.id ? { ...item, marketplaceEnabled: nextEnabled } : item)),
      );
      setSelectedFarmer(prev => (prev?.id === farmer.id ? { ...prev, marketplaceEnabled: nextEnabled } : prev));
      setBanner({
        type: 'success',
        message: `${farmer.name} commercial supplier access ${nextEnabled ? 'enabled' : 'paused'} (AI assistant untouched).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update supplier permission',
      });
    }
  };

  const filteredFarmers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return farmers.filter(f => {
      const matchQ =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.district.toLowerCase().includes(q) ||
        f.state.toLowerCase().includes(q) ||
        f.mainCrops.some(c => c.toLowerCase().includes(q));
      const matchStatus = statusFilter === 'all' || f.verificationStatus === statusFilter;
      return matchQ && matchStatus;
    });
  }, [farmers, search, statusFilter]);

  const pendingFarmers = farmers.filter(
    f => f.verificationStatus === 'pending' || f.verificationStatus === 'under_review',
  );
  const pendingProdSubs = productSubs.filter(s => s.status === 'pending' || s.status === 'under_review');
  const pendingStockSubs = stockSubs.filter(s => s.status === 'pending');

  const selectedFarmerOrders = useMemo(
    () =>
      selectedFarmer
        ? farmerOrderItems.filter(
            it => it.farmerId === selectedFarmer.id || it.farmerName === selectedFarmer.name,
          )
        : [],
    [farmerOrderItems, selectedFarmer],
  );

  const selectedFarmerPayments = useMemo(
    () =>
      selectedFarmer
        ? farmerPayments.filter(p => p.entityId === selectedFarmer.id)
        : [],
    [farmerPayments, selectedFarmer],
  );

  const handleOpenVerify = (farmer: FarmerRecord, decision: 'approved' | 'under_review' | 'rejected') => {
    setVerifyTarget(farmer);
    setVerifyDecision(decision);
    setVerifyNotes(
      decision === 'approved' ? 'Verified land records, crops, and farmer KYC identity.' : '',
    );
  };

  const handleSubmitVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget || !canVerify) return;
    setSubmitting(true);
    try {
      await adminApi.verifyFarmer(verifyTarget.id, verifyDecision, verifyNotes, accessToken);
      setBanner({
        type: 'success',
        message: `Farmer "${verifyTarget.name}" marked as ${verifyDecision} and synced with Farmer Portal.`,
      });
      setVerifyTarget(null);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Verification failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFarmVerify = async (farm: FarmRecord, nextStatus: FarmRecord['verificationStatus']) => {
    if (!canVerify) return;
    try {
      await adminApi.updateFarmVerification(farm.id, nextStatus);
      setFarms(prev => prev.map(f => (f.id === farm.id ? { ...f, verificationStatus: nextStatus } : f)));
      setBanner({ type: 'success', message: `Farm "${farm.farmName}" marked "${nextStatus}".` });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Farm update failed' });
    }
  };

  const handleProductSubDecision = async (decision: 'approved' | 'rejected') => {
    if (!reviewSub || !canApproveProducts) return;
    try {
      await adminApi.reviewProductSubmission(
        reviewSub.id,
        decision,
        {
          adminNotes: subNotes,
          overridePrice: Number(subPrice),
          overrideQuantity: Number(subQty),
        },
        accessToken,
      );
      setBanner({
        type: 'success',
        message:
          decision === 'approved'
            ? `Published "${reviewSub.productName}" to Customer catalogue.`
            : `Rejected submission "${reviewSub.productName}".`,
      });
      setReviewSub(null);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Submission review failed' });
    }
  };

  const handleStockDecision = async (sub: StockSubmission, decision: 'approved' | 'rejected') => {
    if (!canAdjustStock) return;
    try {
      await adminApi.reviewStockSubmission(
        sub.id,
        decision,
        decision === 'approved' ? 'Verified inbound farmer harvest stock' : 'Rejected at inspection',
      );
      setBanner({
        type: 'success',
        message: `Stock submission for ${sub.productName} (+${sub.submittedQuantity} ${sub.unit}) ${decision}.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Stock approval failed' });
    }
  };

  const handleCreateDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demandForm.buyerId) return;
    try {
      await adminApi.createSupermarketDemand({
        ...demandForm,
        requiredQuantity: Number(demandForm.requiredQuantity),
      });
      setDemandModalOpen(false);
      setBanner({
        type: 'success',
        message: `Registered Supermarket Demand for "${demandForm.productName}". Ready to match farmers.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to create demand' });
    }
  };

  const handleAllocateFarmer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocModalTarget || !allocForm.farmerId) return;
    const chosenFarmer = farmers.find(f => f.id === allocForm.farmerId);
    try {
      await adminApi.allocateFarmerToDemand({
        requirementItemId: allocModalTarget.item.id,
        cropRecordId: allocForm.cropRecordId || undefined,
        farmerId: allocForm.farmerId,
        farmerProfileId: chosenFarmer?.profileId,
        productName: allocModalTarget.item.productName,
        allocatedQuantityKg: Number(allocForm.allocatedQuantityKg),
        targetHarvestDate: allocForm.targetHarvestDate,
        estimatedDeliveryDate: allocForm.estimatedDeliveryDate,
      });
      setAllocModalTarget(null);
      setBanner({
        type: 'success',
        message: `Matched ${chosenFarmer?.name || 'Farmer'} (${allocForm.allocatedQuantityKg} kg) and alerted Farmer Portal.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to allocate farmer' });
    }
  };

  const handleAllocationStatusChange = async (
    allocId: string,
    status: FarmerAllocationRecord['status'],
  ) => {
    try {
      await adminApi.updateFarmerAllocationStatus(allocId, status);
      setAllocations(prev => prev.map(a => (a.id === allocId ? { ...a, status } : a)));
      setBanner({ type: 'success', message: `Allocation status updated to "${status}".` });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Status update failed' });
    }
  };

  const handleSendFarmerAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.broadcastNotification({
        recipientRole: 'farmer',
        recipientId: alertForm.farmerProfileId || undefined,
        type: 'alert',
        title: alertForm.title.trim(),
        message: alertForm.message.trim(),
      });
      setAlertModalOpen(false);
      setAlertForm({ farmerProfileId: '', title: '', message: '' });
      setBanner({ type: 'success', message: 'Alert sent to Farmer Portal (Farmer Alerts).' });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to dispatch alert' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Farmer Ecosystem Forest-Green Hero Banner (matches Farmer Portal UI) */}
      <div className="bg-gradient-to-r from-[#176B45] to-[#104D35] rounded-3xl p-6 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold font-display">Farmer Control Hub</h1>
            <span className="bg-white/20 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
              {farmers.filter(f => f.verificationStatus === 'approved').length} Verified Growers (NPOP)
            </span>
          </div>
          <p className="text-xs text-emerald-100 mt-1">
            {farms.length} Farms • {farms.reduce((s, f) => s + f.totalLandAreaAcres, 0).toFixed(1)} Acres Registered • {allocations.length} Active Contracts
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setAlertModalOpen(true)}
            className="bg-amber-400 hover:bg-amber-300 text-stone-900 px-3.5 py-2 rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Send Farmer Alert</span>
          </button>
          {buyers.length > 0 && (
            <button
              onClick={() => {
                setDemandForm(f => ({ ...f, buyerId: buyers[0]?.id || '' }));
                setTab('demands');
                setDemandModalOpen(true);
              }}
              className="bg-white text-[#104D35] hover:bg-emerald-50 px-3.5 py-2 rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Supermarket Demand</span>
            </button>
          )}
        </div>
      </div>

      <PageHeader
        title="Farmer Portal Synchronization"
        subtitle="Manage every Farmer Portal section: profiles & farms, KYC verification, crops & harvest logs, matching supermarket demands, product/stock submissions, orders & payouts."
        actions={
          <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#101C17] p-1 rounded-xl border border-slate-200 dark:border-emerald-900/60">
            {(
              [
                ['directory', `Farmers & Farms (${farmers.length})`],
                ['verification', `KYC & Verify (${pendingFarmers.length} pending)`],
                ['crops', `Crops & Harvest (${crops.length + batches.length})`],
                ['demands', `Demands & Contracts (${requirements.reduce((s, r) => s + r.items.length, 0)})`],
                ['submissions', `Submissions (${pendingProdSubs.length + pendingStockSubs.length})`],
                ['orders_payouts', `Orders & Payouts (${farmerOrderItems.length})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  tab === k
                    ? 'bg-[#176B45] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Registered Farmers"
          value={farmers.length}
          hint={`${farmers.filter(f => f.verificationStatus === 'approved').length} verified • ${pendingFarmers.length} pending KYC`}
          icon={<Tractor className="w-5 h-5" />}
          onClick={() => setTab('directory')}
        />
        <KpiCard
          label="Farms & Cultivated Land"
          value={farms.length}
          hint={`${farms.reduce((s, f) => s + f.cultivatedAreaAcres, 0).toFixed(1)} acres • ${crops.length} crops`}
          icon={<Sprout className="w-5 h-5" />}
          accent="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
          onClick={() => setTab('crops')}
        />
        <KpiCard
          label="Pending Farmer Approvals"
          value={pendingProdSubs.length + pendingStockSubs.length}
          hint={`${pendingProdSubs.length} products • ${pendingStockSubs.length} stock batches`}
          icon={<Boxes className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
          onClick={() => setTab('submissions')}
        />
        <KpiCard
          label="Pending Farmer Payouts"
          value={`₹${farmers.reduce((s, f) => s + f.pendingPayment, 0).toLocaleString('en-IN')}`}
          hint={`₹${farmers.reduce((s, f) => s + f.totalEarnings, 0).toLocaleString('en-IN')} disbursed`}
          icon={<BadgeIndianRupee className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
          onClick={() => setTab('orders_payouts')}
        />
      </div>

      {tab === 'directory' && (
      <DataCard
        title="Partner Farmers Directory"
        subtitle="Inspect farm parcels, crops, harvest inventory, and farmer-linked order revenues"
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search farmer, district, crop..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
            >
              <option value="all">All Verification</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        }
      >
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading farmer records...</div>
        ) : filteredFarmers.length === 0 ? (
          <EmptyState
            icon={<Tractor className="w-6 h-6" />}
            title="No farmers found"
            description="No farmers match your filters or none have registered yet."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Region</th>
                  <th className="px-4 py-3">Acreage & Practice</th>
                  <th className="px-4 py-3">Main Crops</th>
                  <th className="px-4 py-3">Earnings / Pending</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                {filteredFarmers.map(f => (
                  <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-emerald-950/20">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 dark:text-white">{f.name}</div>
                      <div className="text-[11px] text-slate-500">{f.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <div>{f.village}, {f.district}</div>
                      <div className="text-[11px] text-slate-400">{f.state}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{f.totalAcres} Acres ({f.farms?.length || 0} farms)</div>
                      <div className="text-[11px] text-slate-500">{f.farmingPractices}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {f.mainCrops.slice(0, 3).map(crop => (
                          <StatusBadge key={crop} tone="emerald">{crop}</StatusBadge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#176B45] dark:text-emerald-400">
                        ₹{f.totalEarnings.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-amber-600">
                        Due: ₹{f.pendingPayment.toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge
                          tone={
                            f.verificationStatus === 'approved'
                              ? 'emerald'
                              : f.verificationStatus === 'rejected'
                              ? 'rose'
                              : 'amber'
                          }
                        >
                          {f.verificationStatus}
                        </StatusBadge>
                        <StatusBadge tone={f.marketplaceEnabled === false ? 'rose' : 'sky'}>
                          {f.marketplaceEnabled === false ? 'Supply Paused (AI Active)' : 'Supplier Enabled'}
                        </StatusBadge>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canVerify && (
                          <button
                            onClick={() => void handleToggleMarketplacePermission(f)}
                            className={`px-2 py-1.5 rounded-lg font-bold text-[11px] border ${
                              f.marketplaceEnabled === false
                                ? 'border-emerald-300 text-emerald-700 bg-emerald-50'
                                : 'border-amber-300 text-amber-800 bg-amber-50'
                            }`}
                          >
                            {f.marketplaceEnabled === false ? 'Enable Supply' : 'Pause Supply'}
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedFarmer(f)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-emerald-950/60 hover:bg-emerald-50 dark:hover:bg-emerald-900 text-slate-700 dark:text-emerald-300 font-bold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataCard>
      )}

      {tab === 'verification' && (
        <div className="space-y-6">
          <DataCard
            title="Farmer Account Verification & KYC"
            subtitle="Approve, place under review, or reject partner farmer registrations (syncs with Farmer Portal)"
            headerRight={
              <button
                onClick={() => navigate('/farmer-verification')}
                className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Open Full Verification Console</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            }
          >
            {farmers.length === 0 ? (
              <EmptyState
                icon={<UserCheck className="w-6 h-6" />}
                title="No farmer registrations to verify"
                description="Incoming farmer onboarding requests appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {farmers.map(farmer => (
                  <div
                    key={farmer.id}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {farmer.name}
                        </span>
                        <StatusBadge
                          tone={
                            farmer.verificationStatus === 'approved'
                              ? 'emerald'
                              : farmer.verificationStatus === 'rejected'
                              ? 'rose'
                              : 'amber'
                          }
                        >
                          {farmer.verificationStatus}
                        </StatusBadge>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">
                        {farmer.village}, {farmer.district}, {farmer.state} • {farmer.totalAcres} Acres •{' '}
                        {farmer.farmingPractices}
                      </p>
                      <p className="text-slate-500">Phone: {farmer.phone}</p>
                    </div>
                    {canVerify && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          onClick={() => handleOpenVerify(farmer, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B45] text-white font-bold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => handleOpenVerify(farmer, 'under_review')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold"
                        >
                          <Clock className="w-3.5 h-3.5" /> Review
                        </button>
                        <button
                          onClick={() => handleOpenVerify(farmer, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DataCard>

          <DataCard title="Registered Farm Parcels Verification" subtitle="Inspect land verification status per farm parcel">
            {farms.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No farm parcels recorded yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-5">
                {farms.map(farm => (
                  <div
                    key={farm.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-emerald-900/50 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white">{farm.farmName}</div>
                        <div className="text-slate-500">
                          {farm.village}, {farm.district}
                        </div>
                      </div>
                      <StatusBadge
                        tone={
                          farm.verificationStatus === 'Verified by Pure Krishi'
                            ? 'emerald'
                            : farm.verificationStatus === 'Rejected'
                            ? 'rose'
                            : 'amber'
                        }
                      >
                        {farm.verificationStatus}
                      </StatusBadge>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {farm.cultivatedAreaAcres}/{farm.totalLandAreaAcres} acres • {farm.soilType} • {farm.farmingPractice}
                    </p>
                    {canVerify && (
                      <select
                        value={farm.verificationStatus}
                        onChange={e =>
                          void handleFarmVerify(farm, e.target.value as FarmRecord['verificationStatus'])
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                      >
                        <option value="Verified by Pure Krishi">Verified by Pure Krishi</option>
                        <option value="Inspection Scheduled">Inspection Scheduled</option>
                        <option value="Pending Verification">Pending Verification</option>
                        <option value="Rejected">Rejected</option>
                      </select>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'crops' && (
        <div className="space-y-6">
          <DataCard title="Cultivated Crops & Yield Telemetry" subtitle="Active seasonal crops, cultivation acreage, and surplus availability">
            {crops.length === 0 ? (
              <EmptyState
                icon={<Wheat className="w-6 h-6" />}
                title="No crop records yet"
                description="Farmer crop sowing and harvest forecasts appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Crop & Variety</th>
                      <th className="px-4 py-3">Farmer</th>
                      <th className="px-4 py-3">Acres & Stage</th>
                      <th className="px-4 py-3">Expected / Surplus</th>
                      <th className="px-4 py-3">Health</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {crops.map(crop => {
                      const f = farmers.find(x => x.id === crop.farmerId);
                      return (
                        <tr key={crop.id}>
                          <td className="px-4 py-3 font-bold">
                            {crop.cropName} ({crop.variety})
                          </td>
                          <td className="px-4 py-3">{f?.name || crop.farmerId.slice(0, 8)}</td>
                          <td className="px-4 py-3">
                            {crop.cultivatedAcres} ac • {crop.growthStage}
                          </td>
                          <td className="px-4 py-3">
                            {crop.expectedYieldKg} kg ({crop.surplusKg} kg surplus)
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge tone={crop.healthStatus === 'Attention Needed' ? 'amber' : 'emerald'}>
                              {crop.healthStatus}
                            </StatusBadge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>

          <DataCard title="Harvest Batches & Lab Quality" subtitle="Harvest lots logged by partner farmers and laboratory grading checks">
            {batches.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No harvest batches logged yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {batches.map(hb => {
                  const f = farmers.find(x => x.id === hb.farmerId);
                  const insp = qualityInspections.find(q => q.harvestBatchId === hb.id);
                  return (
                    <div key={hb.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {hb.cropName} • {hb.harvestQuantity} {hb.unit} ({hb.expectedGrade})
                        </div>
                        <div className="text-slate-500">
                          Farmer: {f?.name || hb.farmerId.slice(0, 8)} • Harvested: {hb.harvestDate}
                          {insp ? ` • QC: ${insp.status} (${insp.assignedGrade})` : ''}
                        </div>
                      </div>
                      <StatusBadge tone={hb.status === 'Approved' || hb.status === 'In Warehouse' ? 'emerald' : 'amber'}>
                        {hb.status}
                      </StatusBadge>
                    </div>
                  );
                })}
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'submissions' && (
        <div className="space-y-6">
          <DataCard
            title="Farmer Product Submissions"
            subtitle="Farmers cannot publish directly to customers without Admin approval"
            headerRight={
              <button
                onClick={() => navigate('/products')}
                className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Open Full Products Page</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            }
          >
            {productSubs.length === 0 ? (
              <EmptyState
                icon={<Package className="w-6 h-6" />}
                title="No farmer product submissions"
                description="Product listings submitted from the Farmer app appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {productSubs.map(sub => (
                  <div key={sub.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{sub.productName}</span>
                        <StatusBadge
                          tone={sub.status === 'approved' ? 'emerald' : sub.status === 'rejected' ? 'rose' : 'amber'}
                        >
                          {sub.status}
                        </StatusBadge>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">
                        {sub.farmerName} • {sub.category} • ₹{sub.proposedPrice}/{sub.unit} • Qty: {sub.proposedQuantity}
                      </p>
                    </div>
                    {canApproveProducts && (
                      <button
                        onClick={() => {
                          setReviewSub(sub);
                          setSubPrice(sub.proposedPrice);
                          setSubQty(sub.proposedQuantity);
                          setSubNotes('');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#176B45] text-white font-bold shrink-0"
                      >
                        Review & Publish
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DataCard>

          <DataCard title="Farmer Harvest Stock Submissions" subtitle="Verify physical stock arrivals and sync into warehouse inventory">
            {stockSubs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No farmer stock submissions queued.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {stockSubs.map(sub => (
                  <div key={sub.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {sub.productName} (+{sub.submittedQuantity} {sub.unit})
                      </div>
                      <div className="text-slate-500">
                        Farmer: {sub.farmerName} • Harvest: {sub.harvestDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={sub.status === 'approved' ? 'emerald' : sub.status === 'rejected' ? 'rose' : 'amber'}>
                        {sub.status}
                      </StatusBadge>
                      {canAdjustStock && sub.status === 'pending' && (
                        <>
                          <button
                            onClick={() => void handleStockDecision(sub, 'approved')}
                            className="px-3 py-1.5 rounded-lg bg-[#176B45] text-white font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => void handleStockDecision(sub, 'rejected')}
                            className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'demands' && (
        <div className="space-y-6">
          <DataCard
            title="Supermarket Buyer Demands Matching Farmer Crops"
            subtitle="Match verified partner farmers & cultivated crops directly to B2B supermarket requirements (visible in Farmer Portal)"
            headerRight={
              buyers.length > 0 && (
                <button
                  onClick={() => {
                    setDemandForm(f => ({ ...f, buyerId: buyers[0]?.id || '' }));
                    setDemandModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B45] text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Supermarket Demand
                </button>
              )
            }
          >
            {requirements.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="w-6 h-6" />}
                title="No supermarket demands posted yet"
                description="Register a B2B supermarket demand to match with partner farmers' crops."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {requirements.map(req =>
                  req.items.map(item => (
                    <div
                      key={item.id}
                      className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {item.productName}
                          </span>
                          <StatusBadge tone="emerald">{item.qualityGrade}</StatusBadge>
                          <StatusBadge tone={item.status === 'Sourced' || item.status === 'Fulfilled' ? 'sky' : 'amber'}>
                            {item.status}
                          </StatusBadge>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">
                          Buyer: <strong>{req.buyerName}</strong> • Location: {req.deliveryLocation} • Organic:{' '}
                          {item.organicRequirement}
                        </p>
                        <p className="font-semibold text-[#176B45] dark:text-emerald-400">
                          Demand: {item.requiredQuantity} {item.unit} ({item.frequency}) • Allocated:{' '}
                          {item.allocatedFarmerQuantity} {item.unit} • Due: {item.requiredDeliveryDate}
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setAllocModalTarget({ req, item });
                          setAllocForm({
                            farmerId: farmers[0]?.id || '',
                            cropRecordId: '',
                            allocatedQuantityKg: Math.max(
                              50,
                              item.requiredQuantity - item.allocatedFarmerQuantity,
                            ),
                            targetHarvestDate: item.requiredDeliveryDate,
                            estimatedDeliveryDate: item.requiredDeliveryDate,
                          });
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white font-bold shrink-0"
                      >
                        Match Farmer & Allocate
                      </button>
                    </div>
                  )),
                )}
              </div>
            )}
          </DataCard>

          <DataCard
            title="Supermarket Contracts & Farmer Allocations"
            subtitle="Committed farmer demand allocations and signed retail supply agreements"
          >
            {allocations.length === 0 && agreements.length === 0 ? (
              <EmptyState
                icon={<Building2 className="w-6 h-6" />}
                title="No committed farmer allocations or contracts"
                description="Matched farmer allocations and B2B supply agreements appear here."
              />
            ) : (
              <div className="space-y-4 p-5">
                {allocations.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-3">Farmer</th>
                          <th className="px-4 py-3">Produce Matched</th>
                          <th className="px-4 py-3">Allocated Qty</th>
                          <th className="px-4 py-3">Target Harvest / Delivery</th>
                          <th className="px-4 py-3">Contract Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                        {allocations.map(al => (
                          <tr key={al.id}>
                            <td className="px-4 py-3 font-bold">{al.farmerName || al.farmerId.slice(0, 8)}</td>
                            <td className="px-4 py-3">{al.productName || 'Contract Crop'}</td>
                            <td className="px-4 py-3 font-extrabold text-[#176B45] dark:text-emerald-400">
                              {al.allocatedQuantityKg} kg
                            </td>
                            <td className="px-4 py-3 text-slate-500">
                              {al.targetHarvestDate} → {al.estimatedDeliveryDate}
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={al.status}
                                onChange={e =>
                                  void handleAllocationStatusChange(
                                    al.id,
                                    e.target.value as FarmerAllocationRecord['status'],
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                              >
                                <option value="Proposed">Proposed</option>
                                <option value="Confirmed">Confirmed</option>
                                <option value="Cultivation Tracked">Cultivation Tracked</option>
                                <option value="Harvested & Dispatched">Harvested & Dispatched</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {agreements.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {agreements.map(ag => (
                      <div
                        key={ag.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-emerald-900/50 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 dark:text-white">{ag.buyerName}</span>
                          <StatusBadge tone="emerald">{ag.status}</StatusBadge>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{ag.productsSummary}</p>
                        <p className="text-slate-500">
                          {ag.agreedQuantityMonthly} {ag.unit}/mo • ₹{ag.estimatedValueMonthly.toLocaleString('en-IN')} • {ag.paymentTerms}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'orders_payouts' && (
        <div className="space-y-6">
          <DataCard
            title="Farmer Earnings & Disbursement Balances"
            subtitle="Track total earned revenues vs pending payouts owed to partner farmers"
            headerRight={
              <button
                onClick={() => navigate('/finance?tab=farmer_payouts')}
                className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Open Farmer Payouts in Finance</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Farmer</th>
                    <th className="px-4 py-3">District</th>
                    <th className="px-4 py-3">Total Earnings</th>
                    <th className="px-4 py-3">Pending Disbursement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {farmers.map(f => (
                    <tr key={f.id}>
                      <td className="px-4 py-3 font-bold">{f.name}</td>
                      <td className="px-4 py-3">{f.district}, {f.state}</td>
                      <td className="px-4 py-3 font-extrabold text-[#176B45] dark:text-emerald-400">
                        ₹{f.totalEarnings.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 font-bold text-amber-600">
                        ₹{f.pendingPayment.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DataCard>

          <DataCard title="Farmer-Sourced Customer Order Items" subtitle="Produce line items fulfilled from partner farmers">
            {farmerOrderItems.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No farmer-attributed order lines recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Farmer</th>
                      <th className="px-4 py-3">Qty</th>
                      <th className="px-4 py-3">Line Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {farmerOrderItems.map(it => (
                      <tr key={it.id}>
                        <td className="px-4 py-3 font-bold">{it.productName}</td>
                        <td className="px-4 py-3">{it.farmerName || 'Partner Farm'}</td>
                        <td className="px-4 py-3">{it.quantity}</td>
                        <td className="px-4 py-3 font-extrabold text-[#176B45] dark:text-emerald-400">
                          ₹{it.totalPrice.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>
        </div>
      )}

      {/* Detailed Farmer Portfolio Modal */}
      <AdminModal
        isOpen={Boolean(selectedFarmer)}
        onClose={() => setSelectedFarmer(null)}
        title={selectedFarmer ? `Farmer Portfolio: ${selectedFarmer.name}` : ''}
        subtitle={
          selectedFarmer
            ? `${selectedFarmer.village}, ${selectedFarmer.district}, ${selectedFarmer.state} • ${selectedFarmer.phone}`
            : ''
        }
        maxWidth="2xl"
      >
        {selectedFarmer && (
          <div className="space-y-5 text-xs">
            {/* Farmer Hero Banner (mirrors Farmer Dashboard Hero Card) */}
            <div className="bg-gradient-to-r from-[#176B45] to-[#104D35] rounded-2xl p-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold">{selectedFarmer.name}</span>
                  <span className="bg-white/20 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {selectedFarmer.farmingPractices}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-100 mt-0.5">
                  {selectedFarmer.village}, {selectedFarmer.district}, {selectedFarmer.state} •{' '}
                  {selectedFarmer.totalAcres} Acres Registered
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="bg-white/20 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    AI Agronomy Assistant: Always Active
                  </span>
                  <span className="bg-white/20 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {selectedFarmer.marketplaceEnabled === false ? 'Marketplace Supply: Paused' : 'Marketplace Supply: Active'}
                  </span>
                  {canVerify && (
                    <button
                      type="button"
                      onClick={() => void handleToggleMarketplacePermission(selectedFarmer)}
                      className="bg-white text-[#104D35] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full hover:bg-emerald-50"
                    >
                      {selectedFarmer.marketplaceEnabled === false ? 'Enable Supplier Access' : 'Pause Supplier Access'}
                    </button>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-emerald-200 uppercase">Earnings / Pending Payout</div>
                <div className="text-sm font-extrabold">
                  ₹{selectedFarmer.totalEarnings.toLocaleString('en-IN')} / Due ₹
                  {selectedFarmer.pendingPayment.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Farms */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#176B45]" />
                Registered Farms ({selectedFarmer.farms?.length || 0})
              </h4>
              {(selectedFarmer.farms?.length || 0) === 0 ? (
                <p className="text-slate-400">No farm parcels recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedFarmer.farms?.map(farm => (
                    <div
                      key={farm.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#09120E] border border-slate-200 dark:border-emerald-900/50 space-y-1"
                    >
                      <div className="flex justify-between items-start">
                        <span className="font-bold text-slate-900 dark:text-white">{farm.farmName}</span>
                        <StatusBadge
                          tone={
                            farm.verificationStatus === 'Verified by Pure Krishi'
                              ? 'emerald'
                              : farm.verificationStatus === 'Rejected'
                              ? 'rose'
                              : 'amber'
                          }
                        >
                          {farm.verificationStatus}
                        </StatusBadge>
                      </div>
                      <p className="text-slate-500">
                        {farm.cultivatedAreaAcres}/{farm.totalLandAreaAcres} acres • {farm.soilType} (pH {farm.soilPh ?? 'N/A'})
                      </p>
                      <p className="text-slate-500">
                        {farm.farmingPractice} • {farm.waterSource}
                      </p>
                      {(farm.soilNpkSummary || farm.soilTestLab || farm.soilTestDate) && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Soil Report: {farm.soilNpkSummary || 'Logged'} {farm.soilTestLab ? `• ${farm.soilTestLab}` : ''}{' '}
                          {farm.soilTestDate ? `(${farm.soilTestDate})` : ''}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Crops */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Wheat className="w-4 h-4 text-[#176B45]" />
                Active Crops ({selectedFarmer.crops?.length || 0})
              </h4>
              {(selectedFarmer.crops?.length || 0) === 0 ? (
                <p className="text-slate-400">No active crop cultivation records.</p>
              ) : (
                <div className="space-y-2">
                  {selectedFarmer.crops?.map(crop => (
                    <div
                      key={crop.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-emerald-900/50 flex justify-between items-center"
                    >
                      <div>
                        <span className="font-bold">{crop.cropName}</span> ({crop.variety})
                        <div className="text-[11px] text-slate-500">
                          {crop.cultivatedAcres} acres • Stage: {crop.growthStage} • Expected: {crop.expectedYieldKg} kg
                        </div>
                      </div>
                      <StatusBadge tone={crop.healthStatus === 'Attention Needed' ? 'amber' : 'emerald'}>
                        {crop.healthStatus}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Farmer Order Sales & Payments */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#176B45]" />
                Marketplace Order Lines ({selectedFarmerOrders.length}) & Disbursements ({selectedFarmerPayments.length})
              </h4>
              {selectedFarmerOrders.length === 0 ? (
                <p className="text-slate-400">No customer order lines linked to this farmer yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {selectedFarmerOrders.map(it => (
                    <div
                      key={it.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#09120E] flex justify-between"
                    >
                      <span>
                        <strong>{it.productName}</strong> × {it.quantity}
                      </span>
                      <span className="font-bold text-[#176B45] dark:text-emerald-400">
                        ₹{it.totalPrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>

      {/* Inline Farmer KYC Verification Modal */}
      <AdminModal
        isOpen={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        title={`Farmer Verification: ${verifyTarget?.name || ''}`}
      >
        {verifyTarget && (
          <form onSubmit={handleSubmitVerify} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold mb-1">Decision</label>
              <select
                value={verifyDecision}
                onChange={e => setVerifyDecision(e.target.value as typeof verifyDecision)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="approved">Approved</option>
                <option value="under_review">Under Review</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Verification Notes</label>
              <textarea
                rows={3}
                required={verifyDecision === 'rejected'}
                value={verifyNotes}
                onChange={e => setVerifyNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold"
              >
                Confirm Decision
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Product Submission Review Modal */}
      <AdminModal
        isOpen={Boolean(reviewSub)}
        onClose={() => setReviewSub(null)}
        title={`Review Farmer Product: ${reviewSub?.productName || ''}`}
      >
        {reviewSub && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Retail Price (₹/{reviewSub.unit})</label>
                <input
                  type="number"
                  value={subPrice}
                  onChange={e => setSubPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Stock Quantity</label>
                <input
                  type="number"
                  value={subQty}
                  onChange={e => setSubQty(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold mb-1">Admin Notes</label>
              <input
                value={subNotes}
                onChange={e => setSubNotes(e.target.value)}
                placeholder="Optional feedback to farmer..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleProductSubDecision('rejected')}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => void handleProductSubDecision('approved')}
                className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold"
              >
                Approve & Publish
              </button>
            </div>
          </div>
        )}
      </AdminModal>

      {/* Register Supermarket Demand Modal */}
      <AdminModal
        isOpen={demandModalOpen}
        onClose={() => setDemandModalOpen(false)}
        title="Register Supermarket Buyer Demand"
      >
        <form onSubmit={handleCreateDemand} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Supermarket / Buyer *</label>
            <select
              required
              value={demandForm.buyerId}
              onChange={e => setDemandForm(f => ({ ...f, buyerId: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            >
              <option value="">Select buyer...</option>
              {buyers.map(b => (
                <option key={b.id} value={b.id}>
                  {b.businessName} ({b.city})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Requested Produce *</label>
              <input
                required
                value={demandForm.productName}
                onChange={e => setDemandForm(f => ({ ...f, productName: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Delivery Location *</label>
              <input
                required
                value={demandForm.deliveryLocation}
                onChange={e => setDemandForm(f => ({ ...f, deliveryLocation: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Quantity (kg) *</label>
              <input
                type="number"
                required
                min={1}
                value={demandForm.requiredQuantity}
                onChange={e => setDemandForm(f => ({ ...f, requiredQuantity: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Required Date *</label>
              <input
                type="date"
                required
                value={demandForm.requiredDeliveryDate}
                onChange={e => setDemandForm(f => ({ ...f, requiredDeliveryDate: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Post Demand
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Match Farmer to Supermarket Demand Modal */}
      <AdminModal
        isOpen={Boolean(allocModalTarget)}
        onClose={() => setAllocModalTarget(null)}
        title={`Match Farmer: ${allocModalTarget?.item.productName || ''}`}
        subtitle={allocModalTarget ? `Buyer: ${allocModalTarget.req.buyerName}` : ''}
      >
        {allocModalTarget && (
          <form onSubmit={handleAllocateFarmer} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold mb-1">Select Partner Farmer *</label>
              <select
                required
                value={allocForm.farmerId}
                onChange={e => setAllocForm(f => ({ ...f, farmerId: e.target.value, cropRecordId: '' }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="">Choose farmer...</option>
                {farmers.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.district} • {f.verificationStatus})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Linked Crop Record (optional)</label>
              <select
                value={allocForm.cropRecordId}
                onChange={e => setAllocForm(f => ({ ...f, cropRecordId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="">General farmer supply</option>
                {crops
                  .filter(c => !allocForm.farmerId || c.farmerId === allocForm.farmerId)
                  .map(c => (
                    <option key={c.id} value={c.id}>
                      {c.cropName} ({c.surplusKg} kg surplus)
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-bold mb-1">Allocated (kg) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={allocForm.allocatedQuantityKg}
                  onChange={e => setAllocForm(f => ({ ...f, allocatedQuantityKg: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Harvest Date *</label>
                <input
                  type="date"
                  required
                  value={allocForm.targetHarvestDate}
                  onChange={e => setAllocForm(f => ({ ...f, targetHarvestDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Delivery Date *</label>
                <input
                  type="date"
                  required
                  value={allocForm.estimatedDeliveryDate}
                  onChange={e => setAllocForm(f => ({ ...f, estimatedDeliveryDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
                Allocate & Alert Farmer
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Send Alert to Farmer Portal Modal */}
      <AdminModal
        isOpen={alertModalOpen}
        onClose={() => setAlertModalOpen(false)}
        title="Dispatch Alert to Farmer Portal"
        subtitle="Synchronizes directly into Farmer Alerts in the Farmer Application."
      >
        <form onSubmit={handleSendFarmerAlert} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Target Farmer (optional)</label>
            <select
              value={alertForm.farmerProfileId}
              onChange={e => setAlertForm(f => ({ ...f, farmerProfileId: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            >
              <option value="">All Registered Farmers (Broadcast)</option>
              {farmers
                .filter(f => Boolean(f.profileId))
                .map(f => (
                  <option key={f.id} value={f.profileId}>
                    {f.name} ({f.district})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Alert Title *</label>
            <input
              required
              value={alertForm.title}
              onChange={e => setAlertForm(f => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Urgent Cold Hub Tomato Intake Window"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Message *</label>
            <textarea
              required
              rows={3}
              value={alertForm.message}
              onChange={e => setAlertForm(f => ({ ...f, message: e.target.value }))}
              placeholder="Write instructions for farmers..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Send Farmer Alert
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
