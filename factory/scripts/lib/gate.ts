import { readFileSync } from 'node:fs';
import picomatch from 'picomatch';
import { parse } from 'yaml';

export const TIERS = ['zero', 'low', 'medium', 'high'] as const;
export type Tier = (typeof TIERS)[number];

export interface RiskRules {
  order: Tier[];
  default: Tier;
  tiers: Record<Tier, string[]>;
}

export interface Journey {
  id: string;
  name: string;
  try_it: string;
  paths: string[];
}

export interface FileRisk {
  path: string;
  tier: Tier;
  /** The pattern that matched, or null when the file fell through to the default tier. */
  pattern: string | null;
}

export interface GateResult {
  tier: Tier;
  files: FileRisk[];
  journeys: Journey[];
}

const GLOB_OPTIONS = { dot: true };

function isTier(value: unknown): value is Tier {
  return typeof value === 'string' && (TIERS as readonly string[]).includes(value);
}

export function loadRiskRules(file: string | URL): RiskRules {
  const raw = parse(readFileSync(file, 'utf8')) as Partial<RiskRules>;
  if (!Array.isArray(raw.order) || !raw.order.every(isTier) || !isTier(raw.default) || !raw.tiers) {
    throw new Error(`Invalid risk rules in ${String(file)}`);
  }
  for (const tier of raw.order) {
    if (!Array.isArray(raw.tiers[tier])) throw new Error(`Risk rules: tier "${tier}" needs a list of patterns`);
  }
  return raw as RiskRules;
}

export function loadJourneys(file: string | URL): Journey[] {
  const raw = parse(readFileSync(file, 'utf8')) as { journeys?: Journey[] };
  if (!Array.isArray(raw.journeys)) throw new Error(`Invalid journeys in ${String(file)}`);
  return raw.journeys;
}

export function classifyFile(path: string, rules: RiskRules): FileRisk {
  for (const tier of rules.order) {
    for (const pattern of rules.tiers[tier]) {
      if (picomatch.isMatch(path, pattern, GLOB_OPTIONS)) return { path, tier, pattern };
    }
  }
  return { path, tier: rules.default, pattern: null };
}

function riskier(a: Tier, b: Tier): Tier {
  return TIERS.indexOf(a) >= TIERS.indexOf(b) ? a : b;
}

export function affectedJourneys(paths: string[], journeys: Journey[]): Journey[] {
  return journeys.filter((j) => paths.some((p) => picomatch.isMatch(p, j.paths, GLOB_OPTIONS)));
}

/**
 * Risk of a change = its riskiest file. An empty change is `low`, not `zero`:
 * a pull request with no file changes is odd enough that a person should look.
 */
export function evaluate(paths: string[], rules: RiskRules, journeys: Journey[]): GateResult {
  const unique = [...new Set(paths.map((p) => p.trim()).filter(Boolean))].sort();
  const files = unique.map((p) => classifyFile(p, rules));
  const tier = files.length === 0 ? 'low' : files.map((f) => f.tier).reduce(riskier);
  return { tier, files, journeys: affectedJourneys(unique, journeys) };
}

export const COMMENT_MARKER = '<!-- factory-risk-gate -->';

const TIER_LABEL: Record<Tier, string> = {
  zero: '🟢 ZERO',
  low: '🟡 LOW',
  medium: '🟠 MEDIUM',
  high: '🔴 HIGH',
};

function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');
}

export function renderComment(result: GateResult): string {
  const lines = [COMMENT_MARKER, `## Risk gate: ${TIER_LABEL[result.tier]}`, ''];

  lines.push(
    result.tier === 'zero'
      ? 'Only zero-risk files changed. This PR is approved by the gate and will **auto-merge to `staging`** once CI passes.'
      : 'A person with write access must approve this PR before it can merge to `staging`.',
    '',
  );

  if (result.files.length === 0) {
    lines.push('_No changed files: classified LOW so a person takes a look._', '');
  } else {
    lines.push('<details><summary>Why: risk per file</summary>', '', '| File | Tier | Matched rule |', '|---|---|---|');
    const ordered = [...result.files].sort((a, b) => TIERS.indexOf(b.tier) - TIERS.indexOf(a.tier));
    for (const f of ordered) {
      const rule = f.pattern ? `\`${escapeCell(f.pattern)}\`` : '_no rule: default tier_';
      lines.push(`| \`${escapeCell(f.path)}\` | ${f.tier} | ${rule} |`);
    }
    lines.push('', '</details>', '');
  }

  lines.push('### Blast radius: customer journeys');
  if (result.journeys.length === 0) {
    lines.push('', 'No mapped customer journey depends on these files.');
  } else {
    lines.push('', '| Journey | Try it on staging |', '|---|---|');
    for (const j of result.journeys) lines.push(`| ${escapeCell(j.name)} | ${escapeCell(j.try_it)} |`);
  }

  lines.push('', '<sub>Computed from `factory/risk-rules.yml` and `factory/journeys.yml` on the base branch.</sub>');
  return lines.join('\n');
}
