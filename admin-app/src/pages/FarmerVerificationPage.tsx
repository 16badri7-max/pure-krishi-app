import React, { useEffect, useState } from 'react';
import { UserCheck, CheckCircle2, XCircle, Clock, MapPin, ShieldCheck } from 'lucide-react';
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
import type { FarmerRecord, FarmRecord } from '../types/admin';

export const FarmerVerificationPage: React.FC = () => {
  const { user, accessToken } = useAdminAuth();
  const canVerify = canPerformAdminAction(user?.role, 'verify_farmers');

  const [farmers, setFarmers] = useState<FarmerRecord[]>([]);
  const [farms, setFarms] = useState<FarmRecord[]>([]);
  const [filter, setFilter] = useState<'pending_queue' | 'approved' | 'rejected' | 'all'>('pending_queue');
  const [selectedFarmer, setSelectedFarmer] = useState<FarmerRecord | null>(null);
  const [decision, setDecision] = useState<'approved' | 'under_review' | 'rejected'>('approved');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const portfolio = await adminApi.fetchFarmersPortfolio();
      setFarmers(portfolio.farmers);
      setFarms(portfolio.farms);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load verification queue' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useAdminRealtime(['farmers', 'farms', 'profiles'], load);

  const handleToggleMarketplace = async (farmer: FarmerRecord) => {
    if (!canVerify) return;
    const nextEnabled = farmer.marketplaceEnabled === false;
    try {
      await adminApi.setFarmerMarketplacePermission(
        farmer.id,
        nextEnabled,
        nextEnabled
          ? 'Commercial supplier permission enabled by Admin.'
          : 'Commercial supplier permission paused; AI assistant remains active.',
        accessToken,
      );
      setBanner({
        type: 'success',
        message: `${farmer.name} supplier permission set to ${nextEnabled ? 'Enabled' : 'Paused'}.`,
      });
      await load();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update marketplace permission',
      });
    }
  };

  const visibleFarmers = farmers.filter(f => {
    if (filter === 'pending_queue') {
      return f.verificationStatus === 'pending' || f.verificationStatus === 'under_review';
    }
    if (filter === 'all') return true;
    return f.verificationStatus === filter;
  });

  const handleOpenDecision = (farmer: FarmerRecord, nextDecision: 'approved' | 'under_review' | 'rejected') => {
    setSelectedFarmer(farmer);
    setDecision(nextDecision);
    setNotes(
      nextDecision === 'approved'
        ? 'Verified registration, acreage, and organic cultivation records.'
        : '',
    );
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarmer || !canVerify) return;
    setSubmitting(true);
    try {
      await adminApi.verifyFarmer(selectedFarmer.id, decision, notes, accessToken);
      setBanner({
        type: 'success',
        message: `Farmer "${selectedFarmer.name}" marked as ${decision}. Notification and profile status synchronized with Farmer Portal.`,
      });
      setSelectedFarmer(null);
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Verification action failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyFarmParcel = async (
    farm: FarmRecord,
    nextStatus: FarmRecord['verificationStatus'],
  ) => {
    if (!canVerify) return;
    try {
      await adminApi.updateFarmVerification(farm.id, nextStatus);
      setFarms(prev => prev.map(f => (f.id === farm.id ? { ...f, verificationStatus: nextStatus } : f)));
      setBanner({ type: 'success', message: `Farm "${farm.farmName}" status updated to "${nextStatus}".` });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update farm' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Farmer Verification & KYC Approval"
        subtitle="Verify farmer registrations, farm land parcels, and organic certification before granting marketplace submission clearance."
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiCard
          label="Pending / Under Review"
          value={farmers.filter(f => f.verificationStatus === 'pending' || f.verificationStatus === 'under_review').length}
          icon={<Clock className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
        <KpiCard
          label="Approved Farmers"
          value={farmers.filter(f => f.verificationStatus === 'approved').length}
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <KpiCard
          label="Rejected Applications"
          value={farmers.filter(f => f.verificationStatus === 'rejected').length}
          icon={<XCircle className="w-5 h-5" />}
          accent="bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        />
        <KpiCard
          label="Pending Farm Parcels"
          value={farms.filter(f => f.verificationStatus !== 'Verified by Pure Krishi').length}
          icon={<ShieldCheck className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        />
      </div>

      <DataCard
        title="Farmer Account Verification Queue"
        subtitle="Approving or rejecting updates farmers, farms, profiles, and notifies the Farmer Portal"
        headerRight={
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['pending_queue', 'Pending Queue'],
                ['approved', 'Verified'],
                ['rejected', 'Rejected'],
                ['all', 'All Farmers'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                  filter === key
                    ? 'bg-[#176B45] text-white'
                    : 'bg-slate-100 dark:bg-[#09120E] text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading verification queue...</div>
        ) : visibleFarmers.length === 0 ? (
          <EmptyState
            icon={<UserCheck className="w-6 h-6" />}
            title="No farmers in this verification state"
            description="Switch filters to view verified or rejected farmers."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-emerald-950">
            {visibleFarmers.map(farmer => (
              <div
                key={farmer.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{farmer.name}</h3>
                    <StatusBadge
                      tone={
                        farmer.verificationStatus === 'approved'
                          ? 'emerald'
                          : farmer.verificationStatus === 'rejected'
                          ? 'rose'
                          : 'amber'
                      }
                    >
                      {farmer.verificationStatus.replace('_', ' ')}
                    </StatusBadge>
                    <StatusBadge tone="slate">{farmer.accountStatus}</StatusBadge>
                    <StatusBadge tone={farmer.marketplaceEnabled === false ? 'rose' : 'sky'}>
                      {farmer.marketplaceEnabled === false ? 'Supply Paused (AI Active)' : 'Supplier Enabled'}
                    </StatusBadge>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#176B45]" />
                      {farmer.village}, {farmer.district}, {farmer.state}
                    </span>
                    <span>• {farmer.totalAcres} Acres</span>
                    <span>• {farmer.farmingPractices}</span>
                    <span>• {farmer.phone}</span>
                  </div>
                  {farmer.verificationNotes && (
                    <p className="text-[11px] text-slate-500">
                      Review Note: <em>{farmer.verificationNotes}</em>
                    </p>
                  )}
                </div>

                {canVerify && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => void handleToggleMarketplace(farmer)}
                      className={`px-3 py-1.5 rounded-xl border font-bold ${
                        farmer.marketplaceEnabled === false
                          ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {farmer.marketplaceEnabled === false ? 'Enable Supplier' : 'Pause Supplier'}
                    </button>
                    <button
                      onClick={() => handleOpenDecision(farmer, 'under_review')}
                      className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-bold hover:bg-amber-50 dark:hover:bg-amber-950/40"
                    >
                      Schedule Inspection
                    </button>
                    <button
                      onClick={() => handleOpenDecision(farmer, 'rejected')}
                      className="px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => handleOpenDecision(farmer, 'approved')}
                      className="px-3.5 py-1.5 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white font-bold"
                    >
                      Approve Farmer
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </DataCard>

      {/* Farm Parcel Verification Table */}
      <DataCard
        title="Farm Land Parcel Inspections"
        subtitle="Verify individual farm plots, soil testing, and organic compliance"
      >
        {farms.length === 0 ? (
          <EmptyState
            icon={<MapPin className="w-6 h-6" />}
            title="No farms registered yet"
            description="Registered farm plots will appear here for verification."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Farm Name</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Soil & Water</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                {farms.map(farm => (
                  <tr key={farm.id}>
                    <td className="px-4 py-3">
                      <div className="font-bold">{farm.farmName}</div>
                      <div className="text-[11px] text-slate-500">
                        {farm.cultivatedAreaAcres}/{farm.totalLandAreaAcres} acres • {farm.farmingPractice}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {farm.village}, {farm.district}, {farm.state}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <div>{farm.soilType} • {farm.waterSource}</div>
                      {(farm.soilPh != null || farm.soilNpkSummary || farm.soilTestLab) && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          pH {farm.soilPh ?? 'N/A'} {farm.soilNpkSummary ? `• ${farm.soilNpkSummary}` : ''}{' '}
                          {farm.soilTestLab ? `(${farm.soilTestLab})` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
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
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canVerify && (
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => void handleVerifyFarmParcel(farm, 'Verified by Pure Krishi')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-100"
                          >
                            Verify
                          </button>
                          <button
                            onClick={() => void handleVerifyFarmParcel(farm, 'Rejected')}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold hover:bg-rose-100"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataCard>

      <AdminModal
        isOpen={Boolean(selectedFarmer)}
        onClose={() => setSelectedFarmer(null)}
        title={`${decision === 'approved' ? 'Approve' : decision === 'rejected' ? 'Reject' : 'Schedule Inspection for'} ${selectedFarmer?.name || ''}`}
        subtitle="Decision updates shared database and sends notification to Farmer Portal"
      >
        <form onSubmit={handleSubmitVerification} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold mb-1">Verification Notes / Reason</label>
            <textarea
              rows={4}
              required={decision === 'rejected'}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder={
                decision === 'rejected'
                  ? 'Provide clear rejection reason for the farmer...'
                  : 'Optional inspection notes...'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelectedFarmer(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-4 py-2 rounded-xl text-white font-bold ${
                decision === 'rejected' ? 'bg-rose-600' : 'bg-[#176B45]'
              }`}
            >
              {submitting ? 'Saving...' : `Confirm ${decision.replace('_', ' ')}`}
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
