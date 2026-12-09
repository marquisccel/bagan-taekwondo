import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  applyWeightClassOverrides,
  parseWeightClassOverrides,
  type RuleSet,
  type WeightClassOverrides,
} from '@bagantkd/rules';

/** The rule set every tournament is bootstrapped with. */
const RULE_SET_FIXTURE = join(
  __dirname,
  '../../../../fixtures/rulesets/piala-gubernur-2026.provisional.json',
);

/** Weight-class edits made by the committee live in this file (local to this machine). */
export function overridesFile(): string {
  return (
    process.env['WEIGHT_CLASS_OVERRIDES_FILE'] ??
    join(__dirname, '../../../../data/weight-class-overrides.json')
  );
}

export function loadBaseRuleSet(): RuleSet {
  return JSON.parse(readFileSync(RULE_SET_FIXTURE, 'utf-8')) as RuleSet;
}

export function readOverrides(base: RuleSet): WeightClassOverrides {
  const file = overridesFile();
  if (!existsSync(file)) return {};
  return parseWeightClassOverrides(JSON.parse(readFileSync(file, 'utf-8')) as unknown, base);
}

/** The rule set with the committee's saved weight-class edits applied. */
export function loadRuleSet(): RuleSet {
  const base = loadBaseRuleSet();
  return applyWeightClassOverrides(base, readOverrides(base));
}

/** Validates and saves the full set of edits; an empty object removes every edit. Atomic write. */
export function saveOverrides(input: unknown): WeightClassOverrides {
  const base = loadBaseRuleSet();
  const overrides = parseWeightClassOverrides(input, base);
  const file = overridesFile();
  if (Object.keys(overrides).length === 0) {
    rmSync(file, { force: true });
    return overrides;
  }
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(overrides, null, 2)}\n`, 'utf-8');
  renameSync(tmp, file);
  return overrides;
}
