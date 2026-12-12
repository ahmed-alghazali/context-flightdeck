export interface Session {
  session_id: string;
  worktree: string;
  agent: string;
  first_seen: number;
  last_seen: number;
  total_calls: number;
  total_raw_bytes: number;
  total_kept_bytes: number;
  savings_pct: number;
}

export interface CallMetric {
  seq: number;
  session_id: string;
  worktree: string;
  agent: string;
  kind: string;
  tool: string | null;
  key: string | null;
  path: string | null;
  ok: number | null;
  exit_code: number | null;
  raw_bytes: number;
  kept_bytes: number;
  returned_bytes: number;
  savings_pct: number;
  created_at: number;
  accessed_at: number;
  subagent: string | null;
  call_id: string | null;
}

export interface BloatCulprit {
  tool: string;
  key: string | null;
  total_raw_bytes: number;
  total_kept_bytes: number;
  total_returned_bytes: number;
  call_count: number;
  avg_savings_pct: number;
  worst_call_raw_bytes: number;
}

export interface SearchResult {
  seq: number;
  session_id: string;
  tool: string | null;
  key: string | null;
  snippet: string;
  created_at: number;
  rank: number;
}

export interface NoiseRule {
  id: string;
  pattern: string;
  threshold_bytes: number;
  action: 'trim' | 'drop' | 'redirect';
  enabled: boolean;
  description: string;
}

export interface DemoSession extends Session {
  calls: CallMetric[];
}