import React, { useEffect, useState } from 'react';
import { GraduationCap, Bot, ShieldCheck, CheckCircle2 } from 'lucide-react';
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
import type { AdminUserProfile, ExpertReviewCase, QualityInspection } from '../types/admin';

export const ExpertsPage: React.FC = () => {
  const { user } = useAdminAuth();
  const canResolve = canPerformAdminAction(user?.role, 'resolve_experts');

  const [tab, setTab] = useState<'escalations' | 'experts' | 'inspections'>('escalations');
  const [experts, setExperts] = useState<AdminUserProfile[]>([]);
  const [reviews, setReviews] = useState<ExpertReviewCase[]>([]);
  const [inspections, setInspections] = useState<QualityInspection[]>([]);
  const [selectedReview, setSelectedReview] = useState<ExpertReviewCase | null>(null);
  const [assignedExpertId, setAssignedExpertId] = useState('');
  const [expertResponse, setExpertResponse] = useState('');
  const [status, setStatus] = useState<ExpertReviewCase['status']>('Resolved');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await adminApi.fetchExpertBundle();
      setExperts(data.experts);
      setReviews(data.reviews);
      setInspections(data.inspections);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load expert data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useAdminRealtime(['expert_reviews', 'quality_inspections', 'profiles'], load);

  const openResolve = (rev: ExpertReviewCase) => {
    setSelectedReview(rev);
    setAssignedExpertId(rev.assignedExpertId || experts[0]?.id || user?.id || '');
    setExpertResponse(rev.expertResponse || rev.aiSuggestedAnswer);
    setStatus('Resolved');
  };

  const handleSaveResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReview || !canResolve) return;
    try {
      await adminApi.resolveExpertReview(selectedReview.id, {
        status,
        assignedExpertId: assignedExpertId || undefined,
        expertResponse,
      });
      setBanner({ type: 'success', message: `Agronomy escalation for ${selectedReview.farmerName} updated.` });
      setSelectedReview(null);
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save review' });
    }
  };

  const pendingReviews = reviews.filter(r => r.status !== 'Resolved');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agricultural Expert Management"
        subtitle="Manage ICAR agronomists, low-confidence AI escalations, farmer prescriptions, and quality lab inspections."
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Certified Agricultural Experts"
          value={experts.length}
          hint="Active agronomist team"
          icon={<GraduationCap className="w-5 h-5" />}
        />
        <KpiCard
          label="Open AI & Farmer Escalations"
          value={pendingReviews.length}
          hint={`${reviews.filter(r => r.status === 'Resolved').length} resolved`}
          icon={<Bot className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
        <KpiCard
          label="Quality Lab Inspections"
          value={inspections.length}
          hint={`${inspections.filter(i => i.status === 'Approved').length} approved batches`}
          icon={<ShieldCheck className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['escalations', `Expert Escalations (${pendingReviews.length} open)`],
            ['experts', `Agronomist Roster (${experts.length})`],
            ['inspections', `Quality Inspections (${inspections.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === k
                ? 'bg-[#176B45] text-white'
                : 'bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/60 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'escalations' && (
        <DataCard title="Farmer Queries & Low-Confidence AI Escalations">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading escalations...</div>
          ) : reviews.length === 0 ? (
            <EmptyState
              icon={<Bot className="w-6 h-6" />}
              title="No agronomy escalations yet"
              description="Low-confidence AI consultations escalated by farmers appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-950">
              {reviews.map(rev => (
                <div key={rev.id} className="p-5 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {rev.farmerName} • {rev.cropName}
                        </span>
                        <StatusBadge
                          tone={
                            rev.status === 'Resolved'
                              ? 'emerald'
                              : rev.status === 'In Progress'
                              ? 'sky'
                              : 'amber'
                          }
                        >
                          {rev.status}
                        </StatusBadge>
                        <StatusBadge tone={rev.confidenceScore < 75 ? 'rose' : 'emerald'}>
                          AI Confidence: {rev.confidenceScore}%
                        </StatusBadge>
                      </div>
                      <div className="text-slate-500 mt-0.5">{rev.farmerPhone}</div>
                    </div>
                    {canResolve && (
                      <button
                        onClick={() => openResolve(rev)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#176B45] text-white font-bold shrink-0"
                      >
                        {rev.status === 'Resolved' ? 'Update Advisory' : 'Assign & Prescribe'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#09120E] border border-slate-200 dark:border-emerald-900/50">
                      <strong className="block mb-1">Farmer Question:</strong>
                      {rev.question}
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50">
                      <strong className="block mb-1">AI Preliminary Draft:</strong>
                      {rev.aiSuggestedAnswer}
                    </div>
                  </div>
                  {rev.expertResponse && (
                    <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-sky-900 dark:text-sky-200">
                      <strong>Certified Expert Prescription:</strong> {rev.expertResponse}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </DataCard>
      )}

      {tab === 'experts' && (
        <DataCard title="Authorized Agricultural Experts">
          {experts.length === 0 ? (
            <EmptyState
              icon={<GraduationCap className="w-6 h-6" />}
              title="No agricultural experts assigned"
              description="Assign the agricultural_expert role to staff in Roles & Permissions."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-5">
              {experts.map(exp => (
                <div
                  key={exp.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-emerald-900/50 space-y-1.5 text-xs"
                >
                  <div className="flex justify-between items-start">
                    <div className="font-bold text-sm">{exp.name}</div>
                    <StatusBadge tone={exp.status === 'active' ? 'emerald' : 'rose'}>{exp.status}</StatusBadge>
                  </div>
                  <div className="text-slate-500">{exp.email}</div>
                  <div className="text-slate-500">{exp.organization || 'Pure Krishi Agronomy Board'}</div>
                </div>
              ))}
            </div>
          )}
        </DataCard>
      )}

      {tab === 'inspections' && (
        <DataCard title="Harvest Batch Quality Lab Inspections">
          {inspections.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-6 h-6" />}
              title="No quality inspections logged"
              description="Quality inspections for harvest batches will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-950">
              {inspections.map(insp => (
                <div key={insp.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold">
                      Batch {insp.harvestBatchId.slice(0, 8)} • {insp.assignedGrade}
                    </div>
                    <div className="text-slate-500">
                      Residue: {insp.chemicalResidueStatus} • Defect: {insp.visualDefectPercentage}% •{' '}
                      {insp.observations}
                    </div>
                  </div>
                  <StatusBadge tone={insp.status === 'Approved' ? 'emerald' : 'rose'}>
                    {insp.status}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </DataCard>
      )}

      <AdminModal
        isOpen={Boolean(selectedReview)}
        onClose={() => setSelectedReview(null)}
        title={`Expert Prescription: ${selectedReview?.cropName || ''}`}
      >
        <form onSubmit={handleSaveResolution} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Assign Agronomist</label>
              <select
                value={assignedExpertId}
                onChange={e => setAssignedExpertId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="">Self / Current User</option>
                {experts.map(ex => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Resolution Status</label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value as ExpertReviewCase['status'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="Pending Review">Pending Review</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-bold mb-1">Certified Prescription / Advice *</label>
            <textarea
              rows={5}
              required
              value={expertResponse}
              onChange={e => setExpertResponse(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold inline-flex items-center gap-1"
            >
              <CheckCircle2 className="w-4 h-4" /> Save & Certify
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
