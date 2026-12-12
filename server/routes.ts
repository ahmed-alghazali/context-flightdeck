import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  getSessions,
  getCallMetrics,
  getBloatCulprits,
  searchCalls,
  getCallDetail,
  getProjectHashes,
  getDbInfo,
} from './db.js';
import { getDemoSessions, getDemoCalls, getAllDemoCalls } from '../fixtures/demo-data.js';
import { defaultNoiseRules, evaluateRules } from '../fixtures/noise-rules.js';
import { Session, CallMetric, BloatCulprit, SearchResult, NoiseRule } from './types.js';

const QuerySchema = z.object({
  session_id: z.string().optional(),
  limit: z.coerce.number().int().positive().max(1000).default(500),
  query: z.string().optional(),
  project: z.string().optional(),
});

function toSessionOutput(s: Session) {
  return {
    session_id: s.session_id,
    worktree: s.worktree,
    agent: s.agent,
    first_seen: s.first_seen,
    last_seen: s.last_seen,
    total_calls: s.total_calls,
    total_raw_bytes: s.total_raw_bytes,
    total_kept_bytes: s.total_kept_bytes,
    savings_pct: s.savings_pct,
  };
}

export async function registerRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => ({ ok: true, ts: Date.now() }));

  app.get('/api/projects', async () => {
    const projects = await getProjectHashes();
    return { projects };
  });

  app.get('/api/sessions', async (req) => {
    const { project } = QuerySchema.parse(req.query);
    const sessions = await getSessions(project);

    if (sessions.length === 0) {
      return { sessions: getDemoSessions().map(toSessionOutput), demo: true };
    }

    return { sessions: sessions.map(toSessionOutput), demo: false };
  });

  app.get('/api/calls', async (req) => {
    const { session_id, limit, project } = QuerySchema.parse(req.query);
    const calls = await getCallMetrics(session_id, limit, project);

    if (calls.length === 0) {
      const demoCalls = session_id ? getDemoCalls(session_id) : getAllDemoCalls();
      return { calls: demoCalls.slice(0, limit), demo: true };
    }

    return { calls, demo: false };
  });

  app.get('/api/bloat', async (req) => {
    const { session_id, limit, project } = QuerySchema.parse(req.query);
    const culprits = await getBloatCulprits(session_id, limit, project);

    if (culprits.length === 0) {
      const calls = session_id ? getDemoCalls(session_id) : getAllDemoCalls();
      const byTool = new Map<string, { tool: string; key: string | null; raw: number; kept: number; returned: number; count: number; maxRaw: number; savingsSum: number }>();

      for (const c of calls) {
        const k = `${c.tool || c.kind}|${c.key || ''}`;
        const existing = byTool.get(k) || {
          tool: c.tool || c.kind,
          key: c.key,
          raw: 0, kept: 0, returned: 0, count: 0, maxRaw: 0, savingsSum: 0,
        };
        existing.raw += c.raw_bytes;
        existing.kept += c.kept_bytes;
        existing.returned += c.returned_bytes;
        existing.count += 1;
        existing.maxRaw = Math.max(existing.maxRaw, c.raw_bytes);
        existing.savingsSum += c.savings_pct;
        byTool.set(k, existing);
      }

      const demoCulprits = Array.from(byTool.values())
        .map(v => ({
          tool: v.tool,
          key: v.key,
          total_raw_bytes: v.raw,
          total_kept_bytes: v.kept,
          total_returned_bytes: v.returned,
          call_count: v.count,
          avg_savings_pct: v.count > 0 ? Math.round((v.savingsSum / v.count) * 100) / 100 : 0,
          worst_call_raw_bytes: v.maxRaw,
        }))
        .sort((a, b) => b.total_raw_bytes - a.total_raw_bytes)
        .slice(0, limit);

      return { culprits: demoCulprits, demo: true };
    }

    return { culprits, demo: false };
  });

  app.get('/api/search', async (req) => {
    const { query, session_id, limit, project } = QuerySchema.parse(req.query);

    if (!query || query.trim().length === 0) {
      return { results: [] as SearchResult[] };
    }

    const results = await searchCalls(query, session_id, limit, project);

    if (results.length === 0) {
      const calls = session_id ? getDemoCalls(session_id) : getAllDemoCalls();
      const q = query.toLowerCase();
      const demoResults = calls
        .filter(c => (c.key?.toLowerCase().includes(q) ?? false) || (c.tool?.toLowerCase().includes(q) ?? false))
        .slice(0, limit)
        .map((c, i) => ({
          seq: c.seq,
          session_id: c.session_id,
          tool: c.tool,
          key: c.key,
          snippet: c.key?.slice(0, 200) ?? '',
          created_at: c.created_at,
          rank: i,
        }));
      return { results: demoResults, demo: true };
    }

    return { results, demo: false };
  });

  app.get('/api/calls/:seq', async (req) => {
    const { seq } = z.object({ seq: z.coerce.number().int().positive() }).parse(req.params);
    const { project } = QuerySchema.parse(req.query);
    const call = await getCallDetail(seq, project);

    if (!call) {
      const calls = getAllDemoCalls();
      const demoCall = calls.find(c => c.seq === seq);
      if (!demoCall) return { error: 'Not found' };
      return { call: demoCall, demo: true };
    }

    return { call, demo: false };
  });

  app.get('/api/noise-rules', async () => {
    return { rules: defaultNoiseRules };
  });

  app.post('/api/noise-rules/evaluate', async (req) => {
    const body = z.object({
      tool: z.string().nullable(),
      key: z.string().nullable(),
      raw_bytes: z.number().int().nonnegative(),
    }).parse(req.body);

    const result = evaluateRules(body.tool, body.key, body.raw_bytes);
    return { match: result };
  });

  app.get('/api/db-info', async (req) => {
    const { project } = QuerySchema.parse(req.query);
    const info = await getDbInfo(project);

    if (!info || info.tables.length === 0) {
      return { info: null, demo: true };
    }

    return { info, demo: false };
  });

  app.get('/api/stats/summary', async (req) => {
    const { session_id, project } = QuerySchema.parse(req.query);
    const sessions = await getSessions(project);

    if (sessions.length === 0) {
      const demoSessions = getDemoSessions();
      const target = session_id ? demoSessions.find(s => s.session_id === session_id) : demoSessions[0];
      return { summary: target ? toSessionOutput(target) : null, demo: true };
    }

    const target = session_id ? sessions.find(s => s.session_id === session_id) : sessions[0];
    return { summary: target ? toSessionOutput(target) : null, demo: false };
  });
}