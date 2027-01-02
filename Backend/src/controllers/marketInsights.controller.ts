import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import {
  approveLocalityInsights,
  getAdminLocalityInsightsOverview,
  getInvestorLocalityInsights,
  normalizeLocality,
  processWeeklyLocalityRefresh,
  refreshLocalityInsights,
  rejectLocalityInsights,
} from '../services/marketInsights.service.js';
import db from '../db.js';

export const getAdminMarketInsights = async (_req: AuthRequest, res: Response) => {
  try {
    const overview = await getAdminLocalityInsightsOverview();
    res.json(overview);
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to load market insights' });
  }
};

export const refreshAdminMarketInsights = async (req: AuthRequest, res: Response) => {
  try {
    const { location, localityKey } = req.body || {};

    if (location && typeof location === 'string') {
      const updated = await refreshLocalityInsights(location);
      return res.json({ success: true, locality: updated });
    }

    if (localityKey && typeof localityKey === 'string') {
      const projects: any[] = await db.all('SELECT location FROM projects');
      const match = projects.find((p) => normalizeLocality(p.location || '').localityKey === localityKey);
      if (!match) {
        return res.status(404).json({ error: 'Locality not found for any project' });
      }
      const updated = await refreshLocalityInsights(match.location);
      return res.json({ success: true, locality: updated });
    }

    // Refresh all distinct project localities
    const projects: any[] = await db.all('SELECT DISTINCT location FROM projects');
    const seen = new Set<string>();
    const results: { localityKey: string; ok: boolean; error?: string }[] = [];

    for (const p of projects) {
      const norm = normalizeLocality(p.location || '');
      if (seen.has(norm.localityKey)) continue;
      seen.add(norm.localityKey);
      try {
        await refreshLocalityInsights(p.location || '');
        results.push({ localityKey: norm.localityKey, ok: true });
      } catch (err: any) {
        results.push({ localityKey: norm.localityKey, ok: false, error: err?.message });
      }
    }

    const anyOk = results.some((r) => r.ok);
    if (!anyOk && results.length > 0) {
      return res.status(400).json({
        error: results[0].error || 'Unable to refresh market insights',
        results,
      });
    }

    res.json({ success: true, results });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Failed to refresh market insights' });
  }
};

export const approveAdminMarketInsights = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user || !['super_admin', 'senior_admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Only Super Admin can approve and publish market insights' });
    }
    const { localityKey } = req.params;
    const { payload } = req.body || {};
    const updated = await approveLocalityInsights(localityKey, req.user.id, payload);
    res.json({ success: true, locality: updated });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Failed to approve market insights' });
  }
};

export const rejectAdminMarketInsights = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user || !['super_admin', 'senior_admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Only Super Admin can reject market insights drafts' });
    }
    const { localityKey } = req.params;
    const updated = await rejectLocalityInsights(localityKey);
    res.json({ success: true, locality: updated });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Failed to reject market insights' });
  }
};

export const getInvestorMarketInsightsHandler = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const projectId = req.query.projectId ? Number(req.query.projectId) : undefined;
    const insights = await getInvestorLocalityInsights(req.user.id, projectId);
    res.json({ localities: insights });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to load locality insights' });
  }
};

export { processWeeklyLocalityRefresh };
