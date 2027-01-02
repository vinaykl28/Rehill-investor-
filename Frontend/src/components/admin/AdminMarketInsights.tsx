import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Globe, RefreshCw, CheckCircle2, XCircle, ExternalLink, MapPin,
  AlertTriangle, Building2, Clock, ShieldCheck
} from 'lucide-react';
import { apiFetch } from '../../api/client';
import { formatDate } from '../../utils/formatters';
import { useToast } from '../Toast';

interface SourcedMetric {
  min?: number;
  max?: number;
  avg?: number;
  unit?: string;
  summary: string;
  source_name: string;
  source_url: string;
  publication_date: string;
}

interface LocalityPayload {
  asking_price_range_sqft: SourcedMetric | null;
  transaction_price_range_sqft: SourcedMetric | null;
  historical_trends: {
    period: string;
    avg_price_sqft: number;
    price_type: 'asking' | 'transaction';
    source_name: string;
    source_url: string;
    publication_date: string;
  }[];
  rental_trends: {
    monthly_range?: string;
    yield_percent?: string;
    summary: string;
    source_name: string;
    source_url: string;
    publication_date: string;
  } | null;
  infrastructure: {
    title: string;
    status: 'proposed' | 'approved' | 'under_construction' | 'completed';
    summary: string;
    source_name: string;
    source_url: string;
    publication_date: string;
  }[];
  nearby_projects: {
    name: string;
    category: string;
    developer: string;
    distance_or_area: string;
    source_name: string;
    source_url: string;
    publication_date: string;
  }[];
  connectivity: {
    name: string;
    type: string;
    detail: string;
    source_name: string;
    source_url: string;
    publication_date: string;
  }[];
  news: {
    title: string;
    summary: string;
    source_name: string;
    source_url: string;
    publication_date: string;
  }[];
  government_approvals: {
    title: string;
    authority: string;
    summary: string;
    source_name: string;
    source_url: string;
    publication_date: string;
  }[];
}

interface AdminLocalityEntry {
  locality_key: string;
  locality_name: string;
  city: string;
  projects: { id: number; name: string; location: string }[];
  record: {
    status: 'pending_review' | 'approved' | 'rejected';
    latitude?: number | null;
    longitude?: number | null;
    formatted_address?: string | null;
    draft_payload: LocalityPayload | null;
    approved_payload: LocalityPayload | null;
    last_fetched_at?: string | null;
    last_approved_at?: string | null;
    fetch_error?: string | null;
  } | null;
}

export default function AdminMarketInsights() {
  const { showToast } = useToast();
  const [refreshingKey, setRefreshingKey] = useState<string | null>(null);
  const [actionKey, setActionKey] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery<{
    geminiConfigured: boolean;
    mapsConfigured: boolean;
    localities: AdminLocalityEntry[];
  }>({
    queryKey: ['admin-market-insights'],
    queryFn: async () => {
      const res = await apiFetch('/api/admin/market-insights');
      if (!res.ok) throw new Error('Failed to load market insights');
      return res.json();
    },
  });

  const localities = data?.localities || [];
  const activeEntry = localities.find((l) => l.locality_key === selectedKey) || localities[0] || null;
  const reviewPayload: LocalityPayload | null =
    activeEntry?.record?.draft_payload || activeEntry?.record?.approved_payload || null;

  const handleRefresh = async (localityKey?: string) => {
    setRefreshingKey(localityKey || 'all');
    try {
      const res = await apiFetch('/api/admin/market-insights/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(localityKey ? { localityKey } : {}),
      });
      const body = await res.json();
      if (!res.ok) {
        showToast(body.error || 'Failed to refresh market data', 'error');
      } else {
        showToast('Market insights fetched via Google Search Grounding. Ready for review.', 'success');
        await refetch();
      }
    } catch {
      showToast('Network error refreshing market insights', 'error');
    } finally {
      setRefreshingKey(null);
    }
  };

  const handleApprove = async (localityKey: string) => {
    setActionKey(localityKey);
    try {
      const res = await apiFetch(`/api/admin/market-insights/${encodeURIComponent(localityKey)}/approve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const body = await res.json();
      if (!res.ok) {
        showToast(body.error || 'Failed to approve market data', 'error');
      } else {
        showToast('Locality insights approved & published to Investor Portal.', 'success');
        await refetch();
      }
    } catch {
      showToast('Network error approving insights', 'error');
    } finally {
      setActionKey(null);
    }
  };

  const handleReject = async (localityKey: string) => {
    setActionKey(localityKey);
    try {
      const res = await apiFetch(`/api/admin/market-insights/${encodeURIComponent(localityKey)}/reject`, {
        method: 'PATCH',
      });
      const body = await res.json();
      if (!res.ok) {
        showToast(body.error || 'Failed to discard draft', 'error');
      } else {
        showToast('Draft discarded.', 'info');
        await refetch();
      }
    } catch {
      showToast('Network error discarding draft', 'error');
    } finally {
      setActionKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-redhill-line">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-redhill-muted font-medium mb-1">
            Google Search Grounding · 7-Day Auto-Refresh
          </p>
          <h1 className="text-2xl sm:text-3xl font-normal text-redhill-charcoal tracking-tight">
            Locality &amp; Market Insights
          </h1>
          <p className="text-redhill-muted mt-1 text-xs sm:text-sm">
            Review, approve and publish real-world market prices, infrastructure and news per project locality.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleRefresh()}
          disabled={refreshingKey !== null}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0C2321] hover:bg-[#133330] text-white text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#C6A47E] ${refreshingKey === 'all' ? 'animate-spin' : ''}`} />
          <span>{refreshingKey === 'all' ? 'Fetching Grounded Data...' : 'Refresh All Market Data'}</span>
        </button>
      </div>

      {/* API Configuration Notice */}
      {data && !data.geminiConfigured && (
        <div className="bg-amber-50 border border-amber-200 rounded-md p-4 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">GEMINI_API_KEY is not configured in Backend environment variables.</p>
            <p className="mt-0.5 text-amber-800">
              Set <code className="font-mono bg-amber-100 px-1 rounded">GEMINI_API_KEY</code> (and optionally{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">GOOGLE_MAPS_API_KEY</code>) in your backend{' '}
              <code className="font-mono">.env</code> or Render environment to enable live Google Search Grounding.
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="bg-white border border-redhill-line rounded-md p-8 text-center text-xs text-redhill-muted">
          Loading project localities...
        </div>
      ) : localities.length === 0 ? (
        <div className="bg-white border border-redhill-line rounded-md p-8 text-center text-xs text-redhill-muted">
          No project localities found. Create a project first to track its locality insights.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Locality List */}
          <div className="lg:col-span-4 space-y-3">
            {localities.map((loc) => {
              const isSelected = activeEntry?.locality_key === loc.locality_key;
              const status = loc.record?.status || 'not_fetched';
              const hasDraft = Boolean(loc.record?.draft_payload);
              return (
                <button
                  key={loc.locality_key}
                  type="button"
                  onClick={() => setSelectedKey(loc.locality_key)}
                  className={`w-full text-left p-4 rounded-md border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#0C2321] text-white border-[#0C2321]'
                      : 'bg-white text-redhill-charcoal border-redhill-line hover:border-[#0C2321]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className={`text-sm font-medium flex items-center gap-1.5 ${isSelected ? 'text-white' : 'text-redhill-charcoal'}`}>
                        <MapPin className={`w-3.5 h-3.5 ${isSelected ? 'text-[#C6A47E]' : 'text-redhill-gold'}`} />
                        {loc.locality_name}, {loc.city}
                      </p>
                      <p className={`text-[11px] mt-1 ${isSelected ? 'text-white/70' : 'text-redhill-muted'}`}>
                        {loc.projects.map((p) => p.name).join(' · ')}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider shrink-0 ${
                        hasDraft
                          ? 'bg-amber-100 text-amber-800'
                          : status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {hasDraft ? 'Pending Review' : status === 'approved' ? 'Published' : 'Unfetched'}
                    </span>
                  </div>

                  {loc.record?.last_fetched_at && (
                    <p className={`text-[10px] mt-2.5 flex items-center gap-1 ${isSelected ? 'text-white/60' : 'text-redhill-muted'}`}>
                      <Clock className="w-3 h-3" />
                      Fetched {formatDate(loc.record.last_fetched_at)}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: Review & Publish Detail */}
          {activeEntry && (
            <div className="lg:col-span-8 bg-white border border-redhill-line rounded-md p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-redhill-line">
                <div>
                  <h2 className="font-serif text-2xl text-redhill-charcoal">
                    {activeEntry.locality_name}, {activeEntry.city}
                  </h2>
                  <p className="text-xs text-redhill-muted mt-0.5 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-redhill-gold" />
                    Shared across {activeEntry.projects.length}{' '}
                    {activeEntry.projects.length === 1 ? 'project' : 'projects'}:{' '}
                    {activeEntry.projects.map((p) => p.name).join(', ')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRefresh(activeEntry.locality_key)}
                    disabled={refreshingKey !== null}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-redhill-line hover:bg-redhill-ivory text-xs font-medium text-redhill-charcoal rounded-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingKey === activeEntry.locality_key ? 'animate-spin' : ''}`} />
                    Refresh Market Data
                  </button>

                  {activeEntry.record?.draft_payload && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleReject(activeEntry.locality_key)}
                        disabled={actionKey === activeEntry.locality_key}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium rounded-md transition-colors cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Discard Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(activeEntry.locality_key)}
                        disabled={actionKey === activeEntry.locality_key}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve &amp; Publish
                      </button>
                    </>
                  )}
                </div>
              </div>

              {activeEntry.record?.fetch_error && (
                <div className="bg-red-50 border border-red-200 rounded-md p-3 text-xs text-red-800">
                  Last fetch error: {activeEntry.record.fetch_error}
                </div>
              )}

              {activeEntry.record?.draft_payload && (
                <div className="bg-amber-50 border border-amber-200 rounded-md px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                  Showing newly fetched draft awaiting Super Admin approval before publishing to investors.
                </div>
              )}

              {!reviewPayload ? (
                <div className="py-12 text-center space-y-3 bg-redhill-ivory/50 border border-redhill-line rounded-md">
                  <Globe className="w-8 h-8 text-redhill-gold mx-auto" />
                  <p className="text-sm font-medium text-redhill-charcoal">No market insights retrieved yet</p>
                  <p className="text-xs text-redhill-muted max-w-md mx-auto">
                    Click &ldquo;Refresh Market Data&rdquo; to retrieve grounded property rates, infrastructure updates, and news via Google Search.
                  </p>
                </div>
              ) : (
                <div className="space-y-6 text-xs">
                  {/* Asking vs Transaction Prices */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                      { title: 'Asking Price Range (Listed)', item: reviewPayload.asking_price_range_sqft },
                      { title: 'Actual Transaction Price Range', item: reviewPayload.transaction_price_range_sqft },
                    ].map((box) => (
                      <div key={box.title} className="p-4 rounded-md bg-redhill-ivory/60 border border-redhill-line space-y-2">
                        <p className="text-[10px] uppercase tracking-[0.14em] text-redhill-muted font-semibold">{box.title}</p>
                        {box.item ? (
                          <>
                            <p className="font-sans text-lg font-semibold text-redhill-charcoal tabular">
                              {box.item.min && box.item.max
                                ? `₹${box.item.min.toLocaleString('en-IN')} – ₹${box.item.max.toLocaleString('en-IN')} / sq.ft.`
                                : box.item.avg
                                ? `₹${box.item.avg.toLocaleString('en-IN')} / sq.ft.`
                                : 'Reported in summary'}
                            </p>
                            <p className="text-redhill-muted leading-relaxed">{box.item.summary}</p>
                            <a
                              href={box.item.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#0C2321] font-medium hover:underline"
                            >
                              {box.item.source_name} ({box.item.publication_date})
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </>
                        ) : (
                          <p className="text-redhill-muted italic">Verified data unavailable</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Infrastructure */}
                  <div className="space-y-2">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-redhill-muted font-semibold">
                      Infrastructure Developments ({reviewPayload.infrastructure.length})
                    </p>
                    {reviewPayload.infrastructure.length === 0 ? (
                      <p className="text-redhill-muted italic">Verified data unavailable</p>
                    ) : (
                      <div className="divide-y divide-redhill-line border border-redhill-line rounded-md">
                        {reviewPayload.infrastructure.map((inf, idx) => (
                          <div key={idx} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-redhill-charcoal">{inf.title}</span>
                                <span className="px-2 py-0.5 rounded bg-redhill-sand text-[10px] uppercase tracking-wider text-redhill-charcoal">
                                  {inf.status.replace(/_/g, ' ')}
                                </span>
                              </div>
                              <p className="text-redhill-muted mt-0.5">{inf.summary}</p>
                            </div>
                            <a
                              href={inf.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 inline-flex items-center gap-1 text-[#0C2321] hover:underline"
                            >
                              {inf.source_name} · {inf.publication_date}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* News & Government Approvals */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <p className="text-[10px] uppercase tracking-[0.14em] text-redhill-muted font-semibold">
                        Real Estate News ({reviewPayload.news.length})
                      </p>
                      {reviewPayload.news.length === 0 ? (
                        <p className="text-redhill-muted italic">Verified data unavailable</p>
                      ) : (
                        <div className="space-y-2">
                          {reviewPayload.news.map((n, idx) => (
                            <div key={idx} className="p-3 border border-redhill-line rounded-md">
                              <p className="font-medium text-redhill-charcoal">{n.title}</p>
                              <p className="text-redhill-muted mt-0.5">{n.summary}</p>
                              <a
                                href={n.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1.5 inline-flex items-center gap-1 text-[#0C2321] hover:underline"
                              >
                                {n.source_name} · {n.publication_date}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-[10px] uppercase tracking-[0.14em] text-redhill-muted font-semibold">
                        Government Approvals &amp; Notices ({reviewPayload.government_approvals.length})
                      </p>
                      {reviewPayload.government_approvals.length === 0 ? (
                        <p className="text-redhill-muted italic">Verified data unavailable</p>
                      ) : (
                        <div className="space-y-2">
                          {reviewPayload.government_approvals.map((g, idx) => (
                            <div key={idx} className="p-3 border border-redhill-line rounded-md">
                              <p className="font-medium text-redhill-charcoal">{g.title}</p>
                              <p className="text-[10px] text-redhill-gold uppercase tracking-wider">{g.authority}</p>
                              <p className="text-redhill-muted mt-0.5">{g.summary}</p>
                              <a
                                href={g.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1.5 inline-flex items-center gap-1 text-[#0C2321] hover:underline"
                              >
                                {g.source_name} · {g.publication_date}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
