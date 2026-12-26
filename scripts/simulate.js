/** Runs the 10,000-game simulation in four processes at once. Usage: npm run test:sim */
import { spawn } from 'node:child_process';

const PARTS = 4;
const total = Number(process.env.SIM_GAMES ?? 10_000);
const runs = Array.from({ length: PARTS }, (_, part) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['--test', 'test/simulation/games.test.js'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, SIM_PART: String(part), SIM_GAMES: String(total / PARTS) },
  });
  let output = '';
  child.stdout.on('data', (data) => (output += data));
  child.on('exit', (code) => {
    console.log(`--- part ${part + 1} of ${PARTS} ---\n${output}`);
    resolve(code);
  });
}));
process.exit((await Promise.all(runs)).some(Boolean) ? 1 : 0);
