import React, { useEffect, useMemo, useState } from 'react';
import {
  Tractor,
  Search,
  MapPin,
  Wheat,
  Eye,
  BadgeIndianRupee,
  Package,
  Sprout,
} from 'lucide-react';
import { adminApi } from '../lib/adminApi';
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
  CropRecord,
  CustomerOrderItem,
  FarmerRecord,
  FarmRecord,
  HarvestBatch,
  PaymentRecord,
} from '../types/admin';

export const FarmersPage: React.FC = () => {
  const [farmers, setFarmers] = useState<FarmerRecord[]>([]);
  const [farms, setFarms] = useState<FarmRecord[]>([]);
  const [crops, setCrops] = useState<CropRecord[]>([]);
  const [batches, setBatches] = useState<HarvestBatch[]>([]);
  const [farmerOrderItems, setFarmerOrderItems] = useState<CustomerOrderItem[]>([]);
  const [farmerPayments, setFarmerPayments] = useState<PaymentRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedFarmer, setSelectedFarmer] = useState<FarmerRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminApi
      .fetchFarmersPortfolio()
      .then(res => {
        setFarmers(res.farmers);
        setFarms(res.farms);
        setCrops(res.crops);
        setBatches(res.batches);
        setFarmerOrderItems(res.farmerOrderItems);
        setFarmerPayments(res.farmerPayments);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load farmer directory'))
      .finally(() => setLoading(false));
  }, []);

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Farmer Management"
        subtitle="Comprehensive visibility into partner farmers, farms, cultivated crops, harvest batches, orders, and payouts."
      />

      {error && <FeedbackBanner feedback={{ type: 'error', message: error }} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiCard
          label="Registered Farmers"
          value={farmers.length}
          hint={`${farmers.filter(f => f.verificationStatus === 'approved').length} verified growers`}
          icon={<Tractor className="w-5 h-5" />}
        />
        <KpiCard
          label="Registered Farms"
          value={farms.length}
          hint={`${farms.reduce((s, f) => s + f.cultivatedAreaAcres, 0).toFixed(1)} cultivated acres`}
          icon={<Sprout className="w-5 h-5" />}
          accent="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
        />
        <KpiCard
          label="Active Crop Records"
          value={crops.length}
          hint={`${batches.length} harvest batches logged`}
          icon={<Wheat className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
        <KpiCard
          label="Pending Farmer Payouts"
          value={`₹${farmers.reduce((s, f) => s + f.pendingPayment, 0).toLocaleString('en-IN')}`}
          hint={`₹${farmers.reduce((s, f) => s + f.totalEarnings, 0).toLocaleString('en-IN')} disbursed`}
          icon={<BadgeIndianRupee className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        />
      </div>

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
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setSelectedFarmer(f)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-emerald-950/60 hover:bg-emerald-50 dark:hover:bg-emerald-900 text-slate-700 dark:text-emerald-300 font-bold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataCard>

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
    </div>
  );
};
