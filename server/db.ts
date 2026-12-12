import { join } from 'node:path';
import { homedir } from 'node:os';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import {
  Session,
  CallMetric,
  BloatCulprit,
  SearchResult,
} from './types.js';

const DATA_ROOT = join(homedir(), '.context-mode', 'projects');

function listProjectHashes(): string[] {
  try {
    return readdirSync(DATA_ROOT, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);
  } catch {
    return [];
  }
}

function getProjectDbPath(projectHash: string): string {
  return join(DATA_ROOT, projectHash, 'context.db');
}

let sqliteModule: any = null;
let useSqlJs = false;
let sqliteAvailable = false;

async function loadSqlite(): Promise<boolean> {
  if (sqliteAvailable) return true;

  // Try better-sqlite3
  try {
    const betterSqlite3 = await import('better-sqlite3') as { default: any };
    const mod = betterSqlite3.default;
    // Test if it actually works - better-sqlite3 exports the class directly
    if (typeof mod === 'function') {
      const testDb = new mod(':memory:');
      testDb.close();
      sqliteModule = mod;
      useSqlJs = false;
      sqliteAvailable = true;
      return true;
    }
    // If it's an object with default property
    if (mod && typeof mod.default === 'function') {
      const testDb = new mod.default(':memory:');
      testDb.close();
      sqliteModule = mod.default;
      useSqlJs = false;
      sqliteAvailable = true;
      return true;
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.log('better-sqlite3 not available:', msg);
    // Fall through to sql.js
  }

  // Try sql.js
  try {
    const sqlJs = await import('sql.js') as { default: any };
    const initSqlJs = sqlJs.default;
    const SQL = await initSqlJs({
      locateFile: () => new URL('sql-wasm.wasm', import.meta.url).href,
    });
    sqliteModule = SQL;
    useSqlJs = true;
    sqliteAvailable = true;
    return true;
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.log('sql.js not available:', msg);
    // No SQLite backend available
  }

  return false;
}

async function openDb(projectHash: string) {
  const dbPath = getProjectDbPath(projectHash);
  if (!existsSync(dbPath)) {
    throw new Error(`Database not found: ${dbPath}`);
  }

  const ok = await loadSqlite();
  if (!ok) throw new Error('No SQLite backend available');

  if (useSqlJs) {
    const buffer = readFileSync(dbPath);
    return new sqliteModule.Database(buffer);
  } else {
    return new sqliteModule(dbPath, { readonly: true });
  }
}

async function getLatestProjectDb() {
  const hashes = listProjectHashes();
  if (hashes.length === 0) return null;
  return openDb(hashes[0]);
}

function execQuery(db: any, sql: string, params: any[] = []) {
  if (useSqlJs) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const results: any[] = [];
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
  } else {
    return db.prepare(sql).all(...params);
  }
}

function execQueryOne(db: any, sql: string, params: any[] = []) {
  if (useSqlJs) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const result = stmt.step() ? stmt.getAsObject() : undefined;
    stmt.free();
    return result;
  } else {
    return db.prepare(sql).get(...params);
  }
}

function closeDb(db: any) {
  if (useSqlJs) db.close();
}

function toSession(r: any): Session {
  return {
    session_id: r.session_id,
    worktree: r.worktree,
    agent: r.agent,
    first_seen: r.first_seen,
    last_seen: r.last_seen,
    total_calls: r.total_calls,
    total_raw_bytes: r.total_raw_bytes,
    total_kept_bytes: r.total_kept_bytes,
    savings_pct: r.total_raw_bytes > 0
      ? Math.round((1 - r.total_kept_bytes / r.total_raw_bytes) * 10000) / 100
      : 0,
  };
}

function toCallMetric(r: any): CallMetric {
  return {
    seq: r.seq,
    session_id: r.session_id,
    worktree: r.worktree,
    agent: r.agent,
    kind: r.kind,
    tool: r.tool,
    key: r.key,
    path: r.path,
    ok: r.ok,
    exit_code: r.exit_code,
    raw_bytes: r.raw_bytes,
    kept_bytes: r.kept_bytes,
    returned_bytes: r.returned_bytes,
    savings_pct: r.raw_bytes > 0
      ? Math.round((1 - r.kept_bytes / r.raw_bytes) * 10000) / 100
      : 0,
    created_at: r.created_at,
    accessed_at: r.accessed_at,
    subagent: r.subagent,
    call_id: r.call_id,
  };
}

function toBloatCulprit(r: any): BloatCulprit {
  return {
    tool: r.tool,
    key: r.key,
    total_raw_bytes: r.total_raw_bytes,
    total_kept_bytes: r.total_kept_bytes,
    total_returned_bytes: r.total_returned_bytes,
    call_count: r.call_count,
    avg_savings_pct: Math.round(r.avg_savings_pct * 100) / 100,
    worst_call_raw_bytes: r.worst_call_raw_bytes,
  };
}

export async function getSessions(projectHash?: string): Promise<Session[]> {
  const db = projectHash ? await openDb(projectHash) : await getLatestProjectDb();
  if (!db) return [];

  try {
    const rows = execQuery(db, `
      SELECT
        session_id,
        worktree,
        agent,
        MIN(created_at) as first_seen,
        MAX(created_at) as last_seen,
        COUNT(*) as total_calls,
        SUM(bytes) as total_raw_bytes,
        SUM(returned_bytes) as total_kept_bytes
      FROM events
      GROUP BY session_id, worktree, agent
      ORDER BY last_seen DESC
    `);
    return rows.map(toSession);
  } finally {
    closeDb(db);
  }
}

export async function getCallMetrics(
  sessionId?: string,
  limit = 500,
  projectHash?: string
): Promise<CallMetric[]> {
  const db = projectHash ? await openDb(projectHash) : await getLatestProjectDb();
  if (!db) return [];

  try {
    const where = sessionId ? 'WHERE session_id = ?' : '';
    const params = sessionId ? [sessionId, limit] : [limit];

    const rows = execQuery(db, `
      SELECT
        seq,
        session_id,
        worktree,
        agent,
        kind,
        tool,
        key,
        path,
        ok,
        exit_code,
        bytes as raw_bytes,
        returned_bytes as kept_bytes,
        sandbox_bytes as returned_bytes,
        created_at,
        accessed_at,
        subagent,
        call_id
      FROM events
      ${where}
      ORDER BY seq DESC
      LIMIT ?
    `, params);
    return rows.map(toCallMetric);
  } finally {
    closeDb(db);
  }
}

export async function getBloatCulprits(
  sessionId?: string,
  limit = 20,
  projectHash?: string
): Promise<BloatCulprit[]> {
  const db = projectHash ? await openDb(projectHash) : await getLatestProjectDb();
  if (!db) return [];

  try {
    const where = sessionId ? 'WHERE session_id = ?' : '';
    const params = sessionId ? [sessionId, limit] : [limit];

    const rows = execQuery(db, `
      SELECT
        COALESCE(tool, kind) as tool,
        key,
        SUM(bytes) as total_raw_bytes,
        SUM(returned_bytes) as total_kept_bytes,
        SUM(sandbox_bytes) as total_returned_bytes,
        COUNT(*) as call_count,
        AVG(CASE WHEN bytes > 0 THEN (1.0 - returned_bytes * 1.0 / bytes) * 100 ELSE 0 END) as avg_savings_pct,
        MAX(bytes) as worst_call_raw_bytes
      FROM events
      ${where}
      GROUP BY tool, key
      ORDER BY total_raw_bytes DESC
      LIMIT ?
    `, params);
    return rows.map(toBloatCulprit);
  } finally {
    closeDb(db);
  }
}

export async function searchCalls(
  query: string,
  sessionId?: string,
  limit = 50,
  projectHash?: string
): Promise<SearchResult[]> {
  if (!query || query.trim().length === 0) return [];

  const db = projectHash ? await openDb(projectHash) : await getLatestProjectDb();
  if (!db) return [];

  try {
    const hasFts5 = execQueryOne(db, `
      SELECT 1 FROM sqlite_master WHERE name = 'chunks_content' AND type = 'table'
    `);

    if (!hasFts5) {
      return searchCallsFallback(db, query, sessionId, limit);
    }

    const where = sessionId ? 'AND e.session_id = ?' : '';
    const params = sessionId ? [query, sessionId, limit] : [query, limit];

    try {
      const rows = execQuery(db, `
        SELECT
          e.seq,
          e.session_id,
          e.tool,
          e.key,
          e.created_at,
          snippet(chunks_content, 0, '<b>', '</b>', '...', 32) as snippet,
          rank
        FROM chunks_content
        JOIN events e ON chunks_content.id = e.seq
        WHERE chunks_content MATCH ?
        ${where}
        ORDER BY rank
        LIMIT ?
      `, params);

      return rows.map((r: any) => ({
        seq: r.seq,
        session_id: r.session_id,
        tool: r.tool,
        key: r.key,
        snippet: r.snippet,
        created_at: r.created_at,
        rank: r.rank ?? 0,
      }));
    } catch {
      return searchCallsFallback(db, query, sessionId, limit);
    }
  } finally {
    closeDb(db);
  }
}

function searchCallsFallback(
  db: any,
  query: string,
  sessionId?: string,
  limit = 50
): SearchResult[] {
  const where = sessionId ? 'WHERE session_id = ? AND ' : 'WHERE ';
  const like = `%${query}%`;
  const params = sessionId ? [sessionId, like, like, limit] : [like, like, limit];

  const rows = execQuery(db, `
    SELECT
      seq,
      session_id,
      tool,
      key,
      created_at,
      SUBSTR(COALESCE(key, ''), 1, 200) as snippet,
      0 as rank
    FROM events
    ${where}(key LIKE ? OR tool LIKE ?)
    ORDER BY seq DESC
    LIMIT ?
  `, params);

  return rows.map((r: any) => ({ ...r, rank: 0 }));
}

export async function getCallDetail(
  seq: number,
  projectHash?: string
): Promise<CallMetric | null> {
  const db = projectHash ? await openDb(projectHash) : await getLatestProjectDb();
  if (!db) return null;

  try {
    const row = execQueryOne(db, `
      SELECT
        seq,
        session_id,
        worktree,
        agent,
        kind,
        tool,
        key,
        path,
        ok,
        exit_code,
        bytes as raw_bytes,
        returned_bytes as kept_bytes,
        sandbox_bytes as returned_bytes,
        created_at,
        accessed_at,
        subagent,
        call_id,
        body
      FROM events
      WHERE seq = ?
    `, [seq]);

    if (!row) return null;
    return toCallMetric(row);
  } finally {
    closeDb(db);
  }
}

export async function getProjectHashes(): Promise<string[]> {
  return listProjectHashes();
}

export async function getDbInfo(projectHash?: string) {
  const db = projectHash ? await openDb(projectHash) : await getLatestProjectDb();
  if (!db) return { tables: [], counts: {} };

  try {
    const tables = execQuery(db, `
      SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name
    `) as Array<{ name: string }>;

    const info = { tables: tables.map(t => t.name), counts: {} as Record<string, number> };
    for (const t of info.tables) {
      try {
        const count = execQueryOne(db, `SELECT COUNT(*) as c FROM ${t}`) as { c: number };
        info.counts[t] = count.c;
      } catch {
        info.counts[t] = -1;
      }
    }
    return info;
  } finally {
    closeDb(db);
  }
}