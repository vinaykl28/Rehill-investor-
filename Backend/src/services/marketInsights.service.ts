import db from '../db.js';
import config from '../config/env.js';

export interface SourcedMetric {
  min?: number;
  max?: number;
  avg?: number;
  unit?: string;
  summary: string;
  source_name: string;
  source_url: string;
  publication_date: string;
}

export interface HistoricalTrendPoint {
  period: string;
  avg_price_sqft: number;
  price_type: 'asking' | 'transaction';
  source_name: string;
  source_url: string;
  publication_date: string;
}

export interface RentalTrend {
  monthly_range?: string;
  yield_percent?: string;
  summary: string;
  source_name: string;
  source_url: string;
  publication_date: string;
}

export interface InfrastructureItem {
  title: string;
  status: 'proposed' | 'approved' | 'under_construction' | 'completed';
  summary: string;
  source_name: string;
  source_url: string;
  publication_date: string;
}

export interface NearbyProjectItem {
  name: string;
  category: 'residential' | 'commercial' | 'mixed_use';
  developer: string;
  distance_or_area: string;
  source_name: string;
  source_url: string;
  publication_date: string;
}

export interface ConnectivityItem {
  name: string;
  type: 'employment_hub' | 'transit' | 'highway';
  detail: string;
  source_name: string;
  source_url: string;
  publication_date: string;
}

export interface NewsItem {
  title: string;
  summary: string;
  source_name: string;
  source_url: string;
  publication_date: string;
}

export interface GovernmentApprovalItem {
  title: string;
  authority: string;
  summary: string;
  source_name: string;
  source_url: string;
  publication_date: string;
}

export interface LocalityInsightsPayload {
  asking_price_range_sqft: SourcedMetric | null;
  transaction_price_range_sqft: SourcedMetric | null;
  historical_trends: HistoricalTrendPoint[];
  rental_trends: RentalTrend | null;
  infrastructure: InfrastructureItem[];
  nearby_projects: NearbyProjectItem[];
  connectivity: ConnectivityItem[];
  news: NewsItem[];
  government_approvals: GovernmentApprovalItem[];
}

export interface GroundingSource {
  title: string;
  url: string;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function normalizeLocality(rawLocation: string): {
  localityKey: string;
  localityName: string;
  city: string;
} {
  const cleaned = (rawLocation || '')
    .replace(/\bbangalore\b/gi, 'Bengaluru')
    .replace(/\s+/g, ' ')
    .trim();

  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const localityName = parts[0] || cleaned || 'Bengaluru';
  const city = parts.length > 1 ? parts[parts.length - 1] : 'Bengaluru';

  const localityKey = `${localityName}_${city}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return { localityKey, localityName, city };
}

async function fetchGoogleMapsContext(localityName: string, city: string): Promise<{
  latitude: number;
  longitude: number;
  formatted_address: string;
  nearby_landmarks: string[];
} | null> {
  if (!config.googleMaps.apiKey) return null;

  try {
    const query = encodeURIComponent(`${localityName}, ${city}, India`);
    const geoRes = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${query}&key=${encodeURIComponent(config.googleMaps.apiKey)}`
    );
    if (!geoRes.ok) return null;
    const geoData: any = await geoRes.json();
    const first = geoData?.results?.[0];
    if (!first?.geometry?.location) return null;

    const latitude = Number(first.geometry.location.lat);
    const longitude = Number(first.geometry.location.lng);
    const formatted_address = String(first.formatted_address || `${localityName}, ${city}`);
    const nearby_landmarks: string[] = [];

    try {
      const placesRes = await fetch(
        `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${latitude},${longitude}&radius=5000&type=transit_station&key=${encodeURIComponent(config.googleMaps.apiKey)}`
      );
      if (placesRes.ok) {
        const placesData: any = await placesRes.json();
        if (Array.isArray(placesData?.results)) {
          placesData.results.slice(0, 5).forEach((pl: any) => {
            if (pl?.name) nearby_landmarks.push(String(pl.name));
          });
        }
      }
    } catch {
      // Places lookup is supplementary; continue with geocode result
    }

    return { latitude, longitude, formatted_address, nearby_landmarks };
  } catch {
    return null;
  }
}

function extractJsonFromText(text: string): any {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Gemini response did not contain a valid JSON object');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

function isValidHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  return /^https?:\/\/[^\s]+$/i.test(url.trim());
}

function sanitizePayload(raw: any): LocalityInsightsPayload {
  const sanitizeMetric = (m: any): SourcedMetric | null => {
    if (!m || typeof m !== 'object' || !isValidHttpUrl(m.source_url)) return null;
    return {
      min: typeof m.min === 'number' && Number.isFinite(m.min) ? m.min : undefined,
      max: typeof m.max === 'number' && Number.isFinite(m.max) ? m.max : undefined,
      avg: typeof m.avg === 'number' && Number.isFinite(m.avg) ? m.avg : undefined,
      unit: typeof m.unit === 'string' && m.unit ? m.unit : 'INR/sq.ft.',
      summary: String(m.summary || '').trim(),
      source_name: String(m.source_name || 'Verified Source').trim(),
      source_url: m.source_url.trim(),
      publication_date: String(m.publication_date || 'Date not stated').trim(),
    };
  };

  const sanitizeArray = <T>(arr: any, mapper: (item: any) => T | null): T[] => {
    if (!Array.isArray(arr)) return [];
    return arr.map(mapper).filter((x): x is T => x !== null);
  };

  return {
    asking_price_range_sqft: sanitizeMetric(raw?.asking_price_range_sqft),
    transaction_price_range_sqft: sanitizeMetric(raw?.transaction_price_range_sqft),
    historical_trends: sanitizeArray(raw?.historical_trends, (pt) => {
      if (!pt || !isValidHttpUrl(pt.source_url) || typeof pt.avg_price_sqft !== 'number') return null;
      return {
        period: String(pt.period || '').trim(),
        avg_price_sqft: pt.avg_price_sqft,
        price_type: pt.price_type === 'transaction' ? 'transaction' : 'asking',
        source_name: String(pt.source_name || 'Verified Source').trim(),
        source_url: pt.source_url.trim(),
        publication_date: String(pt.publication_date || 'Date not stated').trim(),
      };
    }),
    rental_trends:
      raw?.rental_trends && isValidHttpUrl(raw.rental_trends.source_url)
        ? {
            monthly_range: raw.rental_trends.monthly_range ? String(raw.rental_trends.monthly_range) : undefined,
            yield_percent: raw.rental_trends.yield_percent ? String(raw.rental_trends.yield_percent) : undefined,
            summary: String(raw.rental_trends.summary || '').trim(),
            source_name: String(raw.rental_trends.source_name || 'Verified Source').trim(),
            source_url: raw.rental_trends.source_url.trim(),
            publication_date: String(raw.rental_trends.publication_date || 'Date not stated').trim(),
          }
        : null,
    infrastructure: sanitizeArray(raw?.infrastructure, (item) => {
      if (!item || !item.title || !isValidHttpUrl(item.source_url)) return null;
      const allowedStatus = ['proposed', 'approved', 'under_construction', 'completed'];
      const status = allowedStatus.includes(item.status) ? item.status : 'proposed';
      return {
        title: String(item.title).trim(),
        status,
        summary: String(item.summary || '').trim(),
        source_name: String(item.source_name || 'Verified Source').trim(),
        source_url: item.source_url.trim(),
        publication_date: String(item.publication_date || 'Date not stated').trim(),
      };
    }),
    nearby_projects: sanitizeArray(raw?.nearby_projects, (item) => {
      if (!item || !item.name || !isValidHttpUrl(item.source_url)) return null;
      const allowedCat = ['residential', 'commercial', 'mixed_use'];
      return {
        name: String(item.name).trim(),
        category: allowedCat.includes(item.category) ? item.category : 'residential',
        developer: String(item.developer || 'Developer').trim(),
        distance_or_area: String(item.distance_or_area || '').trim(),
        source_name: String(item.source_name || 'Verified Source').trim(),
        source_url: item.source_url.trim(),
        publication_date: String(item.publication_date || 'Date not stated').trim(),
      };
    }),
    connectivity: sanitizeArray(raw?.connectivity, (item) => {
      if (!item || !item.name || !isValidHttpUrl(item.source_url)) return null;
      const allowedType = ['employment_hub', 'transit', 'highway'];
      return {
        name: String(item.name).trim(),
        type: allowedType.includes(item.type) ? item.type : 'transit',
        detail: String(item.detail || '').trim(),
        source_name: String(item.source_name || 'Verified Source').trim(),
        source_url: item.source_url.trim(),
        publication_date: String(item.publication_date || 'Date not stated').trim(),
      };
    }),
    news: sanitizeArray(raw?.news, (item) => {
      if (!item || !item.title || !isValidHttpUrl(item.source_url)) return null;
      return {
        title: String(item.title).trim(),
        summary: String(item.summary || '').trim(),
        source_name: String(item.source_name || 'News Source').trim(),
        source_url: item.source_url.trim(),
        publication_date: String(item.publication_date || 'Date not stated').trim(),
      };
    }),
    government_approvals: sanitizeArray(raw?.government_approvals, (item) => {
      if (!item || !item.title || !isValidHttpUrl(item.source_url)) return null;
      return {
        title: String(item.title).trim(),
        authority: String(item.authority || 'Government Authority').trim(),
        summary: String(item.summary || '').trim(),
        source_name: String(item.source_name || 'Government Source').trim(),
        source_url: item.source_url.trim(),
        publication_date: String(item.publication_date || 'Date not stated').trim(),
      };
    }),
  };
}

async function fetchGeminiGroundedInsights(
  localityName: string,
  city: string,
  mapsContext: { formatted_address: string; nearby_landmarks: string[] } | null
): Promise<{ payload: LocalityInsightsPayload; sources: GroundingSource[] }> {
  if (!config.gemini.apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment variables');
  }

  const contextHint = mapsContext
    ? `Verified address: ${mapsContext.formatted_address}. Nearby transit stations from Google Maps: ${mapsContext.nearby_landmarks.join(', ') || 'N/A'}.`
    : '';

  const prompt = `You are a real estate market research analyst compiling strictly factual, verifiable data for "${localityName}, ${city}, India". ${contextHint}

Use Google Search grounding to retrieve real, published facts. Prioritize:
1. Government websites (Karnataka RERA, BDA, BMRCL, NHAI, BBMP, Karnataka Gazette).
2. Established Indian property portals (Magicbricks, 99acres, Housing.com, Square Yards, PropTiger).
3. Credible research and news publications (Knight Frank, JLL, CBRE, ANAROCK, Economic Times, Mint, Deccan Herald, The Hindu).

STRICT RULES:
- NEVER fabricate numbers, dates, project names, or URLs.
- Every single item MUST include a real, exact "source_url" from your Google Search results and a "publication_date" (YYYY-MM-DD or Month YYYY).
- If reliable sourced data is not found for a field, return null (for objects) or [] (for arrays).
- Clearly distinguish asking prices (listed portal rates) from actual transaction/registered prices.
- Clearly classify infrastructure status as strictly one of: "proposed", "approved", "under_construction", or "completed".

Return ONLY a valid JSON object matching this exact structure:
{
  "asking_price_range_sqft": { "min": number, "max": number, "avg": number, "unit": "INR/sq.ft.", "summary": "string", "source_name": "string", "source_url": "https://...", "publication_date": "string" } | null,
  "transaction_price_range_sqft": { "min": number, "max": number, "avg": number, "unit": "INR/sq.ft.", "summary": "string", "source_name": "string", "source_url": "https://...", "publication_date": "string" } | null,
  "historical_trends": [
    { "period": "e.g. 2023 Q4", "avg_price_sqft": number, "price_type": "asking" | "transaction", "source_name": "string", "source_url": "https://...", "publication_date": "string" }
  ],
  "rental_trends": { "monthly_range": "string", "yield_percent": "string", "summary": "string", "source_name": "string", "source_url": "https://...", "publication_date": "string" } | null,
  "infrastructure": [
    { "title": "string", "status": "proposed" | "approved" | "under_construction" | "completed", "summary": "string", "source_name": "string", "source_url": "https://...", "publication_date": "string" }
  ],
  "nearby_projects": [
    { "name": "string", "category": "residential" | "commercial" | "mixed_use", "developer": "string", "distance_or_area": "string", "source_name": "string", "source_url": "https://...", "publication_date": "string" }
  ],
  "connectivity": [
    { "name": "string", "type": "employment_hub" | "transit" | "highway", "detail": "string", "source_name": "string", "source_url": "https://...", "publication_date": "string" }
  ],
  "news": [
    { "title": "string", "summary": "string", "source_name": "string", "source_url": "https://...", "publication_date": "string" }
  ],
  "government_approvals": [
    { "title": "string", "authority": "string", "summary": "string", "source_name": "string", "source_url": "https://...", "publication_date": "string" }
  ]
}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.gemini.model)}:generateContent?key=${encodeURIComponent(config.gemini.apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }],
      generationConfig: {
        temperature: 0.1,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data: any = await response.json();
  const candidate = data?.candidates?.[0];
  const rawText = candidate?.content?.parts?.map((p: any) => p.text || '').join('\n') || '';
  if (!rawText) {
    throw new Error('Gemini API returned an empty response');
  }

  const groundingChunks: GroundingSource[] = [];
  const chunks = candidate?.groundingMetadata?.groundingChunks;
  if (Array.isArray(chunks)) {
    chunks.forEach((ch: any) => {
      if (ch?.web?.uri && isValidHttpUrl(ch.web.uri)) {
        groundingChunks.push({
          title: String(ch.web.title || 'Google Search Source'),
          url: ch.web.uri,
        });
      }
    });
  }

  const parsed = extractJsonFromText(rawText);
  const payload = sanitizePayload(parsed);

  return { payload, sources: groundingChunks };
}

export async function refreshLocalityInsights(rawLocation: string) {
  const { localityKey, localityName, city } = normalizeLocality(rawLocation);
  const nowIso = new Date().toISOString();

  const existing: any = await db.get('SELECT * FROM locality_insights WHERE locality_key = ?', localityKey);
  const mapsContext = await fetchGoogleMapsContext(localityName, city);

  try {
    const { payload, sources } = await fetchGeminiGroundedInsights(localityName, city, mapsContext);
    const draftJson = JSON.stringify(payload);
    const sourcesJson = JSON.stringify(sources);

    if (existing) {
      await db.run(
        `UPDATE locality_insights
         SET locality_name = ?,
             city = ?,
             latitude = COALESCE(?, latitude),
             longitude = COALESCE(?, longitude),
             formatted_address = COALESCE(?, formatted_address),
             status = 'pending_review',
             draft_payload = ?,
             sources_json = ?,
             last_fetched_at = ?,
             fetch_error = NULL,
             updated_at = ?
         WHERE locality_key = ?`,
        localityName,
        city,
        mapsContext?.latitude ?? null,
        mapsContext?.longitude ?? null,
        mapsContext?.formatted_address ?? null,
        draftJson,
        sourcesJson,
        nowIso,
        nowIso,
        localityKey
      );
    } else {
      await db.run(
        `INSERT INTO locality_insights (
          locality_key, locality_name, city, latitude, longitude, formatted_address,
          status, draft_payload, sources_json, last_fetched_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending_review', ?, ?, ?, ?)`,
        localityKey,
        localityName,
        city,
        mapsContext?.latitude ?? null,
        mapsContext?.longitude ?? null,
        mapsContext?.formatted_address ?? null,
        draftJson,
        sourcesJson,
        nowIso,
        nowIso
      );
    }

    return await db.get('SELECT * FROM locality_insights WHERE locality_key = ?', localityKey);
  } catch (err: any) {
    const errMsg = err?.message || 'Failed to fetch market insights';
    if (existing) {
      await db.run(
        `UPDATE locality_insights SET fetch_error = ?, updated_at = ? WHERE locality_key = ?`,
        errMsg,
        nowIso,
        localityKey
      );
    } else {
      await db.run(
        `INSERT INTO locality_insights (
          locality_key, locality_name, city, latitude, longitude, formatted_address,
          status, fetch_error, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'rejected', ?, ?)`,
        localityKey,
        localityName,
        city,
        mapsContext?.latitude ?? null,
        mapsContext?.longitude ?? null,
        mapsContext?.formatted_address ?? null,
        errMsg,
        nowIso
      );
    }
    throw err;
  }
}

export async function getAdminLocalityInsightsOverview() {
  const projects: any[] = await db.all('SELECT id, name, location FROM projects ORDER BY id ASC');
  const cachedRows: any[] = await db.all('SELECT * FROM locality_insights ORDER BY updated_at DESC');

  const byKey = new Map<string, {
    locality_key: string;
    locality_name: string;
    city: string;
    projects: { id: number; name: string; location: string }[];
    record: any | null;
  }>();

  projects.forEach((p) => {
    const norm = normalizeLocality(p.location || '');
    if (!byKey.has(norm.localityKey)) {
      const record = cachedRows.find((r) => r.locality_key === norm.localityKey) || null;
      byKey.set(norm.localityKey, {
        locality_key: norm.localityKey,
        locality_name: norm.localityName,
        city: norm.city,
        projects: [],
        record,
      });
    }
    byKey.get(norm.localityKey)!.projects.push({ id: p.id, name: p.name, location: p.location });
  });

  return {
    geminiConfigured: Boolean(config.gemini.apiKey),
    mapsConfigured: Boolean(config.googleMaps.apiKey),
    localities: Array.from(byKey.values()).map((entry) => ({
      ...entry,
      record: entry.record
        ? {
            ...entry.record,
            draft_payload: entry.record.draft_payload ? JSON.parse(entry.record.draft_payload) : null,
            approved_payload: entry.record.approved_payload ? JSON.parse(entry.record.approved_payload) : null,
            sources: entry.record.sources_json ? JSON.parse(entry.record.sources_json) : [],
          }
        : null,
    })),
  };
}

export async function approveLocalityInsights(
  localityKey: string,
  adminUserId: number,
  editedPayload?: LocalityInsightsPayload
) {
  const existing: any = await db.get('SELECT * FROM locality_insights WHERE locality_key = ?', localityKey);
  if (!existing) throw new Error('Locality record not found');

  const payloadToApprove = editedPayload
    ? sanitizePayload(editedPayload)
    : existing.draft_payload
    ? JSON.parse(existing.draft_payload)
    : existing.approved_payload
    ? JSON.parse(existing.approved_payload)
    : null;

  if (!payloadToApprove) {
    throw new Error('No fetched market insights available to approve');
  }

  const nowIso = new Date().toISOString();
  await db.run(
    `UPDATE locality_insights
     SET approved_payload = ?,
         draft_payload = NULL,
         status = 'approved',
         last_approved_at = ?,
         approved_by_user_id = ?,
         updated_at = ?
     WHERE locality_key = ?`,
    JSON.stringify(payloadToApprove),
    nowIso,
    adminUserId,
    nowIso,
    localityKey
  );

  return await db.get('SELECT * FROM locality_insights WHERE locality_key = ?', localityKey);
}

export async function rejectLocalityInsights(localityKey: string) {
  const existing: any = await db.get('SELECT * FROM locality_insights WHERE locality_key = ?', localityKey);
  if (!existing) throw new Error('Locality record not found');

  const nextStatus = existing.approved_payload ? 'approved' : 'rejected';
  const nowIso = new Date().toISOString();
  await db.run(
    `UPDATE locality_insights
     SET draft_payload = NULL,
         status = ?,
         updated_at = ?
     WHERE locality_key = ?`,
    nextStatus,
    nowIso,
    localityKey
  );

  return await db.get('SELECT * FROM locality_insights WHERE locality_key = ?', localityKey);
}

export async function getInvestorLocalityInsights(userId: number, projectIdFilter?: number) {
  const projects: any[] = projectIdFilter
    ? await db.all(
        `SELECT p.id, p.name, p.location
         FROM projects p
         JOIN investor_projects ip ON p.id = ip.project_id
         WHERE ip.user_id = ? AND p.id = ?`,
        userId,
        projectIdFilter
      )
    : await db.all(
        `SELECT p.id, p.name, p.location
         FROM projects p
         JOIN investor_projects ip ON p.id = ip.project_id
         WHERE ip.user_id = ?`,
        userId
      );

  const approvedRows: any[] = await db.all(
    `SELECT * FROM locality_insights WHERE approved_payload IS NOT NULL`
  );

  const grouped = new Map<string, {
    locality_key: string;
    locality_name: string;
    city: string;
    projects: { id: number; name: string; location: string }[];
    status: 'available' | 'unavailable';
    last_updated_at: string | null;
    latitude: number | null;
    longitude: number | null;
    formatted_address: string | null;
    data: LocalityInsightsPayload | null;
    sources: GroundingSource[];
  }>();

  projects.forEach((p) => {
    const norm = normalizeLocality(p.location || '');
    if (!grouped.has(norm.localityKey)) {
      const row = approvedRows.find((r) => r.locality_key === norm.localityKey);
      const parsedData = row?.approved_payload ? JSON.parse(row.approved_payload) : null;
      const parsedSources = row?.sources_json ? JSON.parse(row.sources_json) : [];
      grouped.set(norm.localityKey, {
        locality_key: norm.localityKey,
        locality_name: row?.locality_name || norm.localityName,
        city: row?.city || norm.city,
        projects: [],
        status: parsedData ? 'available' : 'unavailable',
        last_updated_at: row?.last_approved_at || row?.last_fetched_at || null,
        latitude: row?.latitude ?? null,
        longitude: row?.longitude ?? null,
        formatted_address: row?.formatted_address ?? null,
        data: parsedData,
        sources: parsedSources,
      });
    }
    grouped.get(norm.localityKey)!.projects.push({ id: p.id, name: p.name, location: p.location });
  });

  return Array.from(grouped.values());
}

export async function processWeeklyLocalityRefresh(): Promise<{ refreshed: number; skipped: number; errors: number }> {
  if (!config.gemini.apiKey) {
    return { refreshed: 0, skipped: 0, errors: 0 };
  }

  const projects: any[] = await db.all('SELECT DISTINCT location FROM projects');
  const seenKeys = new Set<string>();
  let refreshed = 0;
  let skipped = 0;
  let errors = 0;

  for (const p of projects) {
    const { localityKey } = normalizeLocality(p.location || '');
    if (seenKeys.has(localityKey)) continue;
    seenKeys.add(localityKey);

    const existing: any = await db.get('SELECT last_fetched_at FROM locality_insights WHERE locality_key = ?', localityKey);
    const lastTs = existing?.last_fetched_at ? new Date(existing.last_fetched_at).getTime() : 0;
    if (lastTs && Date.now() - lastTs < SEVEN_DAYS_MS) {
      skipped++;
      continue;
    }

    try {
      await refreshLocalityInsights(p.location || '');
      refreshed++;
    } catch {
      errors++;
    }
  }

  return { refreshed, skipped, errors };
}
