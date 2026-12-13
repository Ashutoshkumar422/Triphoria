import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmCommand = isWindows ? 'npm.cmd' : 'npm';

const services = [
  { name: 'backend', color: '\x1b[36m', args: ['run', 'dev:backend'] },
  { name: 'worker', color: '\x1b[33m', args: ['run', 'dev:worker'] },
  { name: 'frontend', color: '\x1b[35m', args: ['run', 'dev:frontend'] },
];

const reset = '\x1b[0m';
const children = [];
let shuttingDown = false;

function prefixStream(stream, prefix) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) {
        process.stdout.write(`${prefix} ${line}\n`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      process.stdout.write(`${prefix} ${buffer}\n`);
    }
  });
}

function shutdown(exitCode = 0) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(exitCode), 500);
}

for (const svc of services) {
  const child = spawn(npmCommand, svc.args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWindows,
    env: process.env,
  });

  const tag = `${svc.color}[${svc.name}]${reset}`;
  prefixStream(child.stdout, tag);
  prefixStream(child.stderr, tag);

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`${tag} exited with code ${code ?? 0}`);
      shutdown(code ?? 1);
    }
  });

  children.push(child);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

