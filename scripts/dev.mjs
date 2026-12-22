import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webDir = path.join(rootDir, 'apps', 'web');
const isWin = process.platform === 'win32';

function runStep(label, command, args, options = {}) {
  console.log(`[dev] ${label}...`);
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: false,
    ...options,
  });
  if (result.status !== 0) {
    console.error(`[dev] Error en "${label}" (exit ${result.status ?? 1}).`);
    if (command === 'docker') {
      console.error('[dev] Asegúrate de tener Docker Desktop iniciado.');
    }
    process.exit(result.status ?? 1);
  }
}

function prefixStream(stream, tag, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${tag} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${tag} ${buffer}\n`);
    }
  });
}

runStep('Levantando PostgreSQL (Docker)', 'docker', [
  'compose',
  'up',
  '-d',
  '--wait',
]);
runStep(
  'Compilando @sgrh/domain y @sgrh/api',
  isWin ? 'cmd.exe' : 'pnpm',
  isWin ? ['/d', '/s', '/c', 'pnpm api:build'] : ['api:build'],
);

console.log('[dev] Iniciando API (http://localhost:3001/api) y Web (http://localhost:3000)...');
console.log('[dev] Primera vez en una BD vacía: ejecuta `pnpm db:migrate` y `pnpm db:seed`.');

const children = [];
let shuttingDown = false;

function stopAll(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.pid && !child.killed && child.exitCode === null) {
      try {
        child.kill('SIGTERM');
      } catch {
        // Ignorar si ya finalizó
      }
    }
  }
  setTimeout(() => {
    for (const child of children) {
      if (child.pid && child.exitCode === null) {
        try {
          child.kill('SIGKILL');
        } catch {
          // Ignorar si ya finalizó
        }
      }
    }
    process.exit(exitCode);
  }, 300).unref();
}

function startService(tag, args, cwd) {
  const child = spawn(process.execPath, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  prefixStream(child.stdout, tag, process.stdout);
  prefixStream(child.stderr, tag, process.stderr);
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`${tag} Se detuvo con código ${code ?? 0}. Cerrando servicios...`);
      stopAll(code ?? 1);
    }
  });
  children.push(child);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

startService('[api]', ['--watch', 'apps/api/dist/main.js'], rootDir);
startService(
  '[web]',
  ['node_modules/next/dist/bin/next', 'dev', '--port', '3000'],
  webDir,
);
