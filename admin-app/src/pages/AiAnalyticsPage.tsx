import React, { useEffect, useMemo, useState } from 'react';
import { BrainCircuit, Bot, AlertTriangle, Sparkles, Activity, Search } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { adminApi } from '../lib/adminApi';
import { aiServiceUrl } from '../lib/supabase';
import { DataCard, EmptyState, FeedbackBanner, KpiCard, PageHeader, StatusBadge } from '../components/ui/Primitives';
import type { AiConversation, AiMessage, ExpertReviewCase } from '../types/admin';

export const AiAnalyticsPage: React.FC = () => {
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [reviews, setReviews] = useState<ExpertReviewCase[]>([]);
  const [aiHealthy, setAiHealthy] = useState(false);
  const [cropQuery, setCropQuery] = useState('Tomato');
  const [locationQuery, setLocationQuery] = useState('Nashik');
  const [marketIntel, setMarketIntel] = useState<Record<string, unknown> | null>(null);
  const [querying, setQuerying] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminApi
      .fetchAiAnalytics()
      .then(res => {
        setConversations(res.conversations);
        setMessages(res.messages);
        setReviews(res.reviews);
        setAiHealthy(res.aiServiceHealthy);
      })
      .catch(err => setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load AI metrics' }))
      .finally(() => setLoading(false));
  }, []);

  const scoredMessages = messages.filter(m => m.confidenceScore != null);
  const avgConfidence =
    scoredMessages.length > 0
      ? (scoredMessages.reduce((s, m) => s + (m.confidenceScore || 0), 0) / scoredMessages.length).toFixed(1)
      : '—';
  const escalatedCount = messages.filter(m => m.needsExpertReview).length;

  const confidenceBuckets = useMemo(() => {
    const buckets = [
      { range: '90-100%', count: 0 },
      { range: '75-89%', count: 0 },
      { range: '50-74%', count: 0 },
      { range: '<50%', count: 0 },
    ];
    scoredMessages.forEach(m => {
      const s = m.confidenceScore || 0;
      if (s >= 90) buckets[0].count += 1;
      else if (s >= 75) buckets[1].count += 1;
      else if (s >= 50) buckets[2].count += 1;
      else buckets[3].count += 1;
    });
    return buckets;
  }, [scoredMessages]);

  const handleMarketProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuerying(true);
    setBanner(null);
    try {
      const res = await adminApi.queryMarketIntelligence(cropQuery, locationQuery);
      setMarketIntel(res);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'AI service query failed' });
    } finally {
      setQuerying(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Agronomy & Market Intelligence Analytics"
        subtitle="Monitor Gemini AI consultation confidence, human-in-the-loop expert escalations, and live AI service health."
        actions={
          <StatusBadge tone={aiHealthy ? 'emerald' : aiServiceUrl ? 'amber' : 'slate'}>
            <Activity className="w-3 h-3" />
            {aiHealthy
              ? 'FastAPI AI Online'
              : aiServiceUrl
              ? 'AI Service Unreachable'
              : 'Database Telemetry Mode'}
          </StatusBadge>
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiCard label="AI Conversations" value={conversations.length} icon={<BrainCircuit className="w-5 h-5" />} />
        <KpiCard
          label="Avg AI Confidence"
          value={avgConfidence === '—' ? '—' : `${avgConfidence}%`}
          hint={`${scoredMessages.length} scored outputs`}
          icon={<Bot className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        />
        <KpiCard
          label="Escalated to Experts"
          value={escalatedCount}
          hint={`${reviews.filter(r => r.status === 'Resolved').length} resolved by humans`}
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
        <KpiCard
          label="Total AI Messages"
          value={messages.length}
          icon={<Sparkles className="w-5 h-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DataCard title="AI Confidence Score Distribution" subtitle="Messages below 75% automatically escalate to agricultural experts">
          <div className="p-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={confidenceBuckets}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Messages" fill="#176B45" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </DataCard>

        <DataCard
          title="Live AI Market Price Intelligence Probe"
          subtitle="Connects to existing FastAPI AI service (/api/ai/market-prices)"
        >
          <div className="p-5 space-y-4 text-xs">
            <form onSubmit={handleMarketProbe} className="flex flex-wrap gap-2">
              <input
                value={cropQuery}
                onChange={e => setCropQuery(e.target.value)}
                placeholder="Crop (e.g. Tomato)"
                className="flex-1 min-w-[120px] px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              />
              <input
                value={locationQuery}
                onChange={e => setLocationQuery(e.target.value)}
                placeholder="Region (e.g. Nashik)"
                className="flex-1 min-w-[120px] px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              />
              <button
                type="submit"
                disabled={querying}
                className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold inline-flex items-center gap-1"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{querying ? 'Analyzing...' : 'Query AI'}</span>
              </button>
            </form>
            {marketIntel ? (
              <pre className="p-3 rounded-xl bg-slate-900 text-emerald-300 text-[11px] overflow-x-auto max-h-44">
                {JSON.stringify(marketIntel, null, 2)}
              </pre>
            ) : (
              <p className="text-slate-500">
                Run a live market intelligence query when <code>VITE_AI_URL</code> is connected to the FastAPI AI service.
              </p>
            )}
          </div>
        </DataCard>
      </div>

      <DataCard title="Recent AI Agronomy Transcripts" subtitle="Auditing farmer prompts, AI confidence, and expert review status">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading AI transcripts...</div>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<Bot className="w-6 h-6" />}
            title="No AI consultation logs yet"
            description="Farmer interactions with the AI Agronomist will be tracked here."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-emerald-950">
            {messages.slice(0, 15).map(m => (
              <div key={m.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={m.sender === 'expert' ? 'emerald' : m.sender === 'ai' ? 'sky' : 'slate'}>
                      {m.sender.toUpperCase()}
                    </StatusBadge>
                    {m.confidenceScore != null && (
                      <StatusBadge tone={m.confidenceScore < 75 ? 'rose' : 'emerald'}>
                        Confidence: {m.confidenceScore}%
                      </StatusBadge>
                    )}
                    {m.needsExpertReview && <StatusBadge tone="amber">Escalated</StatusBadge>}
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{m.content}</p>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {new Date(m.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </DataCard>
    </div>
  );
};
