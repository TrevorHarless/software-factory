import { describe, expect, it } from 'vitest';
import {
  COMMENT_MARKER,
  classifyFile,
  evaluate,
  loadJourneys,
  loadRiskRules,
  renderComment,
} from '../../factory/scripts/lib/gate.js';

// These tests run against the real rule files, so a rules edit that changes
// a tier shows up here as a failing test.
const rules = loadRiskRules(new URL('../../factory/risk-rules.yml', import.meta.url));
const journeys = loadJourneys(new URL('../../factory/journeys.yml', import.meta.url));

const tierOf = (...paths: string[]) => evaluate(paths, rules, journeys).tier;

describe('risk tiers', () => {
  it.each([
    ['docs/watering-guide.md'],
    ['README.md'],
    ['src/copy/strings.json'],
    ['docs/api.md', 'src/copy/strings.json'],
  ])('ZERO: %s', (...paths) => {
    expect(tierOf(...paths)).toBe('zero');
  });

  it.each([['src/plants/index.ts'], ['tests/plants.test.ts']])('LOW: %s', (path) => {
    expect(tierOf(path)).toBe('low');
  });

  it.each([['src/reminders/schedule.ts'], ['src/app.ts'], ['src/copy/index.ts']])('MEDIUM: %s', (path) => {
    expect(tierOf(path)).toBe('medium');
  });

  it.each([
    ['src/auth/index.ts'],
    ['src/billing/limits.ts'],
    ['migrations/002_add_species.sql'],
    ['package.json'],
    ['package-lock.json'],
    ['.github/workflows/risk-gate.yml'],
    ['factory/risk-rules.yml'],
    ['.claude/agents/reviewer.md'],
    ['CLAUDE.md'],
  ])('HIGH: %s', (path) => {
    expect(tierOf(path)).toBe('high');
  });

  it('takes the riskiest file', () => {
    expect(tierOf('docs/api.md', 'src/plants/index.ts')).toBe('low');
    expect(tierOf('docs/api.md', 'src/auth/passwords.ts')).toBe('high');
  });

  it('fails closed on files no rule mentions', () => {
    expect(classifyFile('scripts/new-thing.sh', rules)).toEqual({ path: 'scripts/new-thing.sh', tier: 'medium', pattern: null });
    expect(tierOf('docs/api.md', 'Dockerfile')).toBe('medium');
  });

  it('never lets *.md in a protected folder count as docs', () => {
    expect(tierOf('factory/ORCHESTRATOR.md')).toBe('high');
    expect(tierOf('.github/pull_request_template.md')).toBe('high');
  });

  it('treats an empty change as LOW', () => {
    expect(tierOf()).toBe('low');
    expect(tierOf('', '  ')).toBe('low');
  });
});

describe('blast radius', () => {
  const journeyIds = (...paths: string[]) => evaluate(paths, rules, journeys).journeys.map((j) => j.id);

  it('maps files to the journeys that depend on them', () => {
    expect(journeyIds('src/billing/limits.ts')).toEqual(['manage-plants', 'upgrade']);
    expect(journeyIds('src/reminders/schedule.ts')).toEqual(['reminders']);
    expect(journeyIds('src/app.ts')).toEqual(['sign-in', 'manage-plants', 'reminders', 'upgrade']);
  });

  it('finds no journey for docs', () => {
    expect(journeyIds('docs/watering-guide.md')).toEqual([]);
  });
});

describe('comment', () => {
  it('starts with the marker so the workflow can update it in place', () => {
    const md = renderComment(evaluate(['docs/api.md'], rules, journeys));
    expect(md.startsWith(COMMENT_MARKER)).toBe(true);
    expect(md).toContain('auto-merge');
  });

  it('asks for a person on anything above ZERO, and lists journeys', () => {
    const md = renderComment(evaluate(['src/billing/index.ts'], rules, journeys));
    expect(md).toContain('🔴 HIGH');
    expect(md).toContain('must approve');
    expect(md).toContain('Upgrade to Premium');
  });

  it('escapes table-breaking characters in file names', () => {
    const md = renderComment(evaluate(['docs/a|b.md'], rules, journeys));
    expect(md).toContain('docs/a\\|b.md');
  });
});
