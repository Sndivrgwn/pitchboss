import { execFileSync } from 'node:child_process';
import path from 'node:path';

const SUITES = [
  'scripts/test_milestone1.ts',
  'scripts/test_universal_competition.ts',
  'scripts/test_phase1_foundation.ts',
  'scripts/test_phase2_uefa_top6.ts',
  'scripts/test_phase3_uefa_continental.ts',
  'scripts/test_afc_phase3.ts',
  'scripts/test_phase4_global_endgame.ts',
  'scripts/test_multi_season_invariants.ts',
];

const tsxCli = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');

console.log('===============================================================');
console.log(`PitchBoss Unified Verification Runner (${SUITES.length} Suites)`);
console.log('===============================================================\n');

const results: { suite: string; ms: number }[] = [];
const totalStart = Date.now();

for (const suite of SUITES) {
  const start = Date.now();
  console.log(`>>> Running ${suite} ...`);
  execFileSync(process.execPath, [tsxCli, suite], {
    stdio: 'inherit',
    cwd: process.cwd(),
  });
  const ms = Date.now() - start;
  results.push({ suite, ms });
  console.log(`<<< PASS: ${suite} (${(ms / 1000).toFixed(2)}s)\n`);
}

const totalSec = ((Date.now() - totalStart) / 1000).toFixed(2);
console.log('===============================================================');
console.log(`ALL ${SUITES.length} SUITES PASSED IN ${totalSec}s`);
for (const r of results) {
  console.log(`  [PASS] ${r.suite.padEnd(44)} ${(r.ms / 1000).toFixed(2)}s`);
}
console.log('===============================================================');
