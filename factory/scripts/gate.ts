/**
 * Reads changed file paths (one per line) on stdin and prints the gate's
 * decision as JSON: { tier, files, journeys, markdown }.
 *
 *   git diff --name-only --no-renames base...head | npx tsx factory/scripts/gate.ts
 *
 * In CI this runs from the BASE branch's checkout, so a pull request cannot
 * change the rules that judge it.
 */
import { readFileSync } from 'node:fs';
import { evaluate, loadJourneys, loadRiskRules, renderComment } from './lib/gate.js';

const rules = loadRiskRules(new URL('../risk-rules.yml', import.meta.url));
const journeys = loadJourneys(new URL('../journeys.yml', import.meta.url));

const paths = readFileSync(0, 'utf8').split('\n');
const result = evaluate(paths, rules, journeys);

process.stdout.write(
  JSON.stringify({ ...result, journeys: result.journeys.map((j) => j.id), markdown: renderComment(result) }, null, 2) + '\n',
);
