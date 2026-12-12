import { NoiseRule } from '../server/types.js';

export const defaultNoiseRules: NoiseRule[] = [
  {
    id: 'rule-1',
    pattern: 'cat package-lock.json',
    threshold_bytes: 100_000,
    action: 'trim',
    enabled: true,
    description: 'Lock files are large but rarely need full content',
  },
  {
    id: 'rule-2',
    pattern: 'cat yarn.lock',
    threshold_bytes: 100_000,
    action: 'trim',
    enabled: true,
    description: 'Lock files are large but rarely need full content',
  },
  {
    id: 'rule-3',
    pattern: 'npm run build',
    threshold_bytes: 500_000,
    action: 'redirect',
    enabled: true,
    description: 'Build output often verbose; redirect to file',
  },
  {
    id: 'rule-4',
    pattern: 'find . -name',
    threshold_bytes: 50_000,
    action: 'trim',
    enabled: true,
    description: 'File listings can be huge; keep only first N lines',
  },
  {
    id: 'rule-5',
    pattern: 'ls -laR node_modules',
    threshold_bytes: 100_000,
    action: 'drop',
    enabled: true,
    description: 'Node modules listings are never useful in context',
  },
  {
    id: 'rule-6',
    pattern: 'cat node_modules/',
    threshold_bytes: 10_000,
    action: 'drop',
    enabled: true,
    description: 'Vendor code should not be in context',
  },
  {
    id: 'rule-7',
    pattern: 'grep -r',
    threshold_bytes: 100_000,
    action: 'trim',
    enabled: false,
    description: 'Recursive grep can produce large output',
  },
  {
    id: 'rule-8',
    pattern: 'cat *.log',
    threshold_bytes: 50_000,
    action: 'trim',
    enabled: true,
    description: 'Log files can be verbose; keep tail only',
  },
];

export function evaluateRules(
  tool: string | null,
  key: string | null,
  rawBytes: number
): { matched: NoiseRule; action: string } | null {
  if (!key) return null;

  for (const rule of defaultNoiseRules) {
    if (!rule.enabled) continue;
    if (key.includes(rule.pattern) && rawBytes >= rule.threshold_bytes) {
      return { matched: rule, action: rule.action };
    }
  }
  return null;
}