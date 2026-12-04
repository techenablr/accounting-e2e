#!/usr/bin/env node
// Runs a named suite from suites.config.mjs:  npm run test:suite -- <suite> [playwright args...]
//                                           npm run suites            (list available suites)
import { spawnSync } from 'node:child_process';
import { suites, resolveSuite } from '../suites.config.mjs';

const [first, ...rest] = process.argv.slice(2);

if (!first || first === '--list' || first === '-l') {
  console.log('Available suites:');
  for (const [name, def] of Object.entries(suites)) {
    console.log(`  ${name.padEnd(12)} ${def.description}`);
  }
  console.log('\nUsage: npm run test:suite -- <suite> [playwright options]');
  process.exit(first ? 0 : 1);
}

let suite;
try {
  suite = resolveSuite(first);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const result = spawnSync('npx', ['playwright', 'test', ...rest], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, SUITE: suite.name },
});
process.exit(result.status ?? 1);
