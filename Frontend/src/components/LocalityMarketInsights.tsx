import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  MapPin, ExternalLink, TrendingUp, Train, Building2, Newspaper, Landmark, Clock, Home
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { apiFetch } from '../api/client';
import { formatDate } from '../utils/formatters';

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

interface LocalityInsightsData {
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
    category: 'residential' | 'commercial' | 'mixed_use';
    developer: string;
    distance_or_area: string;
    source_name: string;
    source_url: string;
    publication_date: string;
  }[];
  connectivity: {
    name: string;
    type: 'employment_hub' | 'transit' | 'highway';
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

interface LocalityRecord {
  locality_key: string;
  locality_name: string;
  city: string;
  projects: { id: number; name: string; location: string }[];
  status: 'available' | 'unavailable';
  last_updated_at: string | null;
  formatted_address: string | null;
  data: LocalityInsightsData | null;
}

const INFRA_STATUS_STYLES: Record<string, { label: string; cls: string }> = {
  proposed: { label: 'Proposed', cls: 'bg-stone-100 text-stone-700 border-stone-200' },
  approved: { label: 'Approved', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  under_construction: { label: 'Under Construction', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

function ReadSourceLink({ name, url, date }: { name: string; url: string; date: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0C2321] hover:text-[#C6A47E] transition-colors"
    >
      <span>Read Source · {name}</span>
      <span className="text-[#66645B] font-normal">({date})</span>
      <ExternalLink className="w-3 h-3 shrink-0" />
    </a>
  );
}

export default function LocalityMarketInsights({ projectId }: { projectId?: number }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ localities: LocalityRecord[] }>({
    queryKey: ['investor-market-insights', projectId || 'all'],
    queryFn: async () => {
      const url = projectId
        ? `/api/investor/market-insights?projectId=${projectId}`
        : '/api/investor/market-insights';
      const res = await apiFetch(url);
      if (!res.ok) return { localities: [] };
      return res.json();
    },
  });

  const localities = data?.localities || [];
  if (isLoading) {
    return (
      <div className="bg-white border border-rh-champagne/45 rounded-sm p-6 text-xs text-[#66645B]">
        Loading locality &amp; market insights...
      </div>
    );
  }

  if (localities.length === 0) return null;

  const active = localities.find((l) => l.locality_key === selectedKey) || localities[0];
  const d = active.data;

  return (
    <section id="market-insights" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-[#C6A47E] mb-1">Verified Local Intelligence</p>
          <h2 className="font-serif text-2xl sm:text-3xl text-rh-black font-light">
            Locality &amp; Market Insights
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {localities.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-white border border-rh-champagne/45 p-1 rounded-sm">
              {localities.map((loc) => {
                const isSel = loc.locality_key === active.locality_key;
                return (
                  <button
                    key={loc.locality_key}
                    type="button"
                    onClick={() => setSelectedKey(loc.locality_key)}
                    className={`px-3 py-1.5 text-xs rounded-sm transition-colors cursor-pointer ${
                      isSel
                        ? 'bg-[#0C2321] text-white font-medium'
                        : 'text-[#66645B] hover:text-rh-black'
                    }`}
                  >
                    {loc.locality_name}
                  </button>
                );
              })}
            </div>
          )}

          {active.last_updated_at && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#66645B] bg-white border border-rh-champagne/45 px-3 py-1.5 rounded-sm">
              <Clock className="w-3.5 h-3.5 text-[#C6A47E]" />
              Last updated: {formatDate(active.last_updated_at)}
            </span>
          )}
        </div>
      </div>

      {/* Location Header Bar */}
      <div className="bg-white border border-rh-champagne/45 rounded-sm p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-rh-champagne/30">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-[#C6A47E]" />
            <span className="font-serif text-xl text-rh-black">
              {active.locality_name}, {active.city}
            </span>
          </div>
          <span className="text-xs text-[#66645B]">
            Relevant Holdings: {active.projects.map((p) => p.name).join(' · ')}
          </span>
        </div>

        {active.status !== 'available' || !d ? (
          <div className="py-10 text-center bg-[#FAF8F0] border border-rh-champagne/35 rounded-sm px-4">
            <p className="font-serif text-lg text-rh-black">Verified data unavailable</p>
            <p className="text-xs text-[#66645B] mt-1 max-w-md mx-auto">
              Sourced locality intelligence for {active.locality_name} is awaiting verification and approval.
            </p>
          </div>
        ) : (
          <div className="space-y-7">
            {/* 1. Compact Market Indicators: Asking vs Transaction + Rental */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Asking Price */}
              <div className="p-4 rounded-sm bg-[#FAF8F0] border border-rh-champagne/35 flex flex-col justify-between space-y-3">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-sm bg-white border border-rh-champagne/50 text-[10px] uppercase tracking-[0.12em] text-[#66645B] font-medium">
                    Asking Rate · Listed
                  </span>
                  {d.asking_price_range_sqft ? (
                    <>
                      <p className="font-sans text-xl font-medium text-rh-black tabular mt-2">
                        {d.asking_price_range_sqft.min && d.asking_price_range_sqft.max
                          ? `₹${d.asking_price_range_sqft.min.toLocaleString('en-IN')} – ₹${d.asking_price_range_sqft.max.toLocaleString('en-IN')}`
                          : d.asking_price_range_sqft.avg
                          ? `₹${d.asking_price_range_sqft.avg.toLocaleString('en-IN')}`
                          : 'See summary'}
                        <span className="text-xs font-normal text-[#66645B] ml-1">/ sq.ft.</span>
                      </p>
                      <p className="text-xs text-[#66645B] mt-1.5 leading-relaxed">
                        {d.asking_price_range_sqft.summary}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#66645B] italic mt-3">Verified data unavailable</p>
                  )}
                </div>
                {d.asking_price_range_sqft && (
                  <ReadSourceLink
                    name={d.asking_price_range_sqft.source_name}
                    url={d.asking_price_range_sqft.source_url}
                    date={d.asking_price_range_sqft.publication_date}
                  />
                )}
              </div>

              {/* Actual Transaction Price */}
              <div className="p-4 rounded-sm bg-[#FAF8F0] border border-rh-champagne/35 flex flex-col justify-between space-y-3">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-sm bg-[#0C2321] text-[10px] uppercase tracking-[0.12em] text-white font-medium">
                    Actual Transaction Rate
                  </span>
                  {d.transaction_price_range_sqft ? (
                    <>
                      <p className="font-sans text-xl font-medium text-rh-black tabular mt-2">
                        {d.transaction_price_range_sqft.min && d.transaction_price_range_sqft.max
                          ? `₹${d.transaction_price_range_sqft.min.toLocaleString('en-IN')} – ₹${d.transaction_price_range_sqft.max.toLocaleString('en-IN')}`
                          : d.transaction_price_range_sqft.avg
                          ? `₹${d.transaction_price_range_sqft.avg.toLocaleString('en-IN')}`
                          : 'See summary'}
                        <span className="text-xs font-normal text-[#66645B] ml-1">/ sq.ft.</span>
                      </p>
                      <p className="text-xs text-[#66645B] mt-1.5 leading-relaxed">
                        {d.transaction_price_range_sqft.summary}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#66645B] italic mt-3">Verified data unavailable</p>
                  )}
                </div>
                {d.transaction_price_range_sqft && (
                  <ReadSourceLink
                    name={d.transaction_price_range_sqft.source_name}
                    url={d.transaction_price_range_sqft.source_url}
                    date={d.transaction_price_range_sqft.publication_date}
                  />
                )}
              </div>

              {/* Rental Market Trends */}
              <div className="p-4 rounded-sm bg-[#FAF8F0] border border-rh-champagne/35 flex flex-col justify-between space-y-3">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-sm bg-white border border-rh-champagne/50 text-[10px] uppercase tracking-[0.12em] text-[#66645B] font-medium">
                    Rental Market Trends
                  </span>
                  {d.rental_trends ? (
                    <>
                      <p className="font-sans text-lg font-medium text-rh-black tabular mt-2">
                        {d.rental_trends.monthly_range || d.rental_trends.yield_percent || 'Rental overview'}
                      </p>
                      {d.rental_trends.yield_percent && d.rental_trends.monthly_range && (
                        <p className="text-[11px] text-[#0C2321] font-medium mt-0.5">
                          Indicative Yield: {d.rental_trends.yield_percent}
                        </p>
                      )}
                      <p className="text-xs text-[#66645B] mt-1.5 leading-relaxed">
                        {d.rental_trends.summary}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#66645B] italic mt-3">Verified data unavailable</p>
                  )}
                </div>
                {d.rental_trends && (
                  <ReadSourceLink
                    name={d.rental_trends.source_name}
                    url={d.rental_trends.source_url}
                    date={d.rental_trends.publication_date}
                  />
                )}
              </div>
            </div>

            {/* 2. Historical Property Price Trends Chart */}
            <div className="p-5 rounded-sm border border-rh-champagne/35 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#C6A47E]" />
                  <h3 className="font-serif text-lg text-rh-black">Historical Property Price Trends</h3>
                </div>
                {d.historical_trends.length > 0 && (
                  <span className="text-[11px] text-[#66645B]">INR / sq.ft. (sourced historical series)</span>
                )}
              </div>

              {d.historical_trends.length >= 2 ? (
                <>
                  <div className="h-[200px] w-full">
                    <ResponsiveContainer width="100%" height={200}>
                      <AreaChart data={d.historical_trends} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="localityTrendGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0C2321" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#0C2321" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 4" stroke="#E8E3D2" vertical={false} />
                        <XAxis dataKey="period" stroke="#66645B" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis
                          stroke="#66645B"
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                        />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#FAF8F0', border: '1px solid #C6A47E', borderRadius: '4px', fontSize: '12px' }}
                          formatter={(v: any) => [`₹${Number(v).toLocaleString('en-IN')} / sq.ft.`, 'Avg. Rate']}
                        />
                        <Area type="monotone" dataKey="avg_price_sqft" stroke="#0C2321" strokeWidth={2} fill="url(#localityTrendGrad)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-2 border-t border-rh-champagne/25">
                    {d.historical_trends.slice(0, 3).map((pt, i) => (
                      <ReadSourceLink key={i} name={`${pt.period} · ${pt.source_name}`} url={pt.source_url} date={pt.publication_date} />
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-[#66645B] italic py-4">Verified data unavailable</p>
              )}
            </div>

            {/* 3. Upcoming Infrastructure Developments */}
            <div className="space-y-3">
              <h3 className="font-serif text-lg text-rh-black flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[#C6A47E]" />
                Infrastructure Developments
              </h3>
              {d.infrastructure.length === 0 ? (
                <p className="text-xs text-[#66645B] italic">Verified data unavailable</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {d.infrastructure.map((inf, idx) => {
                    const st = INFRA_STATUS_STYLES[inf.status] || INFRA_STATUS_STYLES.proposed;
                    return (
                      <div key={idx} className="p-4 rounded-sm border border-rh-champagne/40 bg-[#FAF8F0]/50 flex flex-col justify-between space-y-2.5">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-rh-black">{inf.title}</p>
                            <span className={`shrink-0 px-2 py-0.5 rounded-sm border text-[10px] font-medium uppercase tracking-wider ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                          <p className="text-xs text-[#66645B] mt-1 leading-relaxed">{inf.summary}</p>
                        </div>
                        <ReadSourceLink name={inf.source_name} url={inf.source_url} date={inf.publication_date} />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. Nearby Projects & Connectivity */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Nearby Residential & Commercial Projects */}
              <div className="space-y-3">
                <h3 className="font-serif text-lg text-rh-black flex items-center gap-2">
                  <Home className="w-4 h-4 text-[#C6A47E]" />
                  Nearby Residential &amp; Commercial Projects
                </h3>
                {d.nearby_projects.length === 0 ? (
                  <p className="text-xs text-[#66645B] italic">Verified data unavailable</p>
                ) : (
                  <div className="divide-y divide-rh-champagne/30 border border-rh-champagne/40 rounded-sm">
                    {d.nearby_projects.map((np, idx) => (
                      <div key={idx} className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium text-rh-black">{np.name}</p>
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-sm bg-[#FAF8F0] border border-rh-champagne/40 text-[#66645B]">
                            {np.category.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-[#66645B]">
                          {np.developer}{np.distance_or_area ? ` · ${np.distance_or_area}` : ''}
                        </p>
                        <ReadSourceLink name={np.source_name} url={np.source_url} date={np.publication_date} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Employment Hubs & Connectivity */}
              <div className="space-y-3">
                <h3 className="font-serif text-lg text-rh-black flex items-center gap-2">
                  <Train className="w-4 h-4 text-[#C6A47E]" />
                  Employment Hubs &amp; Connectivity
                </h3>
                {d.connectivity.length === 0 ? (
                  <p className="text-xs text-[#66645B] italic">Verified data unavailable</p>
                ) : (
                  <div className="divide-y divide-rh-champagne/30 border border-rh-champagne/40 rounded-sm">
                    {d.connectivity.map((c, idx) => (
                      <div key={idx} className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium text-rh-black">{c.name}</p>
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-sm bg-[#FAF8F0] border border-rh-champagne/40 text-[#66645B]">
                            {c.type.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-[#66645B]">{c.detail}</p>
                        <ReadSourceLink name={c.source_name} url={c.source_url} date={c.publication_date} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 5. Latest Locality News & Government Announcements */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h3 className="font-serif text-lg text-rh-black flex items-center gap-2">
                  <Newspaper className="w-4 h-4 text-[#C6A47E]" />
                  Latest Locality Real Estate News
                </h3>
                {d.news.length === 0 ? (
                  <p className="text-xs text-[#66645B] italic">Verified data unavailable</p>
                ) : (
                  <div className="space-y-2.5">
                    {d.news.map((item, idx) => (
                      <div key={idx} className="p-4 rounded-sm border border-rh-champagne/40 bg-white space-y-1.5">
                        <p className="text-sm font-medium text-rh-black">{item.title}</p>
                        <p className="text-xs text-[#66645B] leading-relaxed">{item.summary}</p>
                        <ReadSourceLink name={item.source_name} url={item.source_url} date={item.publication_date} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="font-serif text-lg text-rh-black flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#C6A47E]" />
                  Government Announcements &amp; Approvals
                </h3>
                {d.government_approvals.length === 0 ? (
                  <p className="text-xs text-[#66645B] italic">Verified data unavailable</p>
                ) : (
                  <div className="space-y-2.5">
                    {d.government_approvals.map((gov, idx) => (
                      <div key={idx} className="p-4 rounded-sm border border-rh-champagne/40 bg-white space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-rh-black">{gov.title}</p>
                          <span className="shrink-0 text-[10px] uppercase tracking-wider text-[#0C2321] bg-[#FAF8F0] border border-rh-champagne/40 px-2 py-0.5 rounded-sm">
                            {gov.authority}
                          </span>
                        </div>
                        <p className="text-xs text-[#66645B] leading-relaxed">{gov.summary}</p>
                        <ReadSourceLink name={gov.source_name} url={gov.source_url} date={gov.publication_date} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
