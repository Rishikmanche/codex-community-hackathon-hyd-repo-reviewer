import net from 'node:net';
import { spawn } from 'node:child_process';

const CLIENT_PORT = 5173;
const SERVER_PORT = 4000;
const CLIENT_URL = `http://127.0.0.1:${CLIENT_PORT}/`;
const SERVER_HEALTH_URL = `http://127.0.0.1:${SERVER_PORT}/api/health`;

function isPortInUse(port) {
  const hosts = ['127.0.0.1', 'localhost', '::1'];

  return new Promise((resolve) => {
    let index = 0;

    function tryNextHost() {
      if (index >= hosts.length) {
        resolve(false);
        return;
      }

      const socket = net.createConnection({
        port,
        host: hosts[index],
      });

      index += 1;
      socket.setTimeout(250);

      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });

      socket.once('timeout', () => {
        socket.destroy();
        tryNextHost();
      });

      socket.once('error', () => {
        socket.destroy();
        tryNextHost();
      });
    }

    tryNextHost();
  });
}

async function isHealthy(url, predicate) {
  try {
    const response = await fetch(url);

    if (!response.ok) {
      return false;
    }

    return predicate ? predicate(await response.text()) : true;
  } catch (error) {
    return false;
  }
}

async function isBackendHealthy() {
  const urls = [
    `http://127.0.0.1:${SERVER_PORT}/api/health`,
    `http://localhost:${SERVER_PORT}/api/health`,
  ];

  for (const url of urls) {
    if (await isHealthy(url, (body) => body.includes('pr-review-simulator'))) {
      return true;
    }
  }

  return false;
}

async function isFrontendHealthy() {
  const urls = [
    `http://127.0.0.1:${CLIENT_PORT}/`,
    `http://localhost:${CLIENT_PORT}/`,
  ];

  for (const url of urls) {
    if (await isHealthy(url, (body) => body.includes('PR Review Simulator') || body.includes('<div id="root">'))) {
      return true;
    }
  }

  return false;
}

function runCommand(command, args) {
  const child = spawn(command, args, {
    cwd: process.cwd(),
    stdio: 'inherit',
  });

  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

async function main() {
  const [serverPortBusy, clientPortBusy] = await Promise.all([
    isPortInUse(SERVER_PORT),
    isPortInUse(CLIENT_PORT),
  ]);

  const [serverHealthy, clientHealthy] = await Promise.all([
    serverPortBusy ? isBackendHealthy() : false,
    clientPortBusy ? isFrontendHealthy() : false,
  ]);

  if (serverHealthy && clientHealthy) {
    console.log(`App is already running.`);
    console.log(`Frontend: ${CLIENT_URL}`);
    console.log(`Backend:  ${SERVER_HEALTH_URL}`);
    return;
  }

  if (serverPortBusy && !serverHealthy) {
    console.error(`Port ${SERVER_PORT} is already in use by another process.`);
    console.error(`Stop that process or change the backend port before running npm run dev again.`);
    process.exit(1);
  }

  if (clientPortBusy && !clientHealthy) {
    console.error(`Port ${CLIENT_PORT} is already in use by another process.`);
    console.error(`Stop that process or change the frontend port before running npm run dev again.`);
    process.exit(1);
  }

  if (serverHealthy && !clientPortBusy) {
    console.log(`Backend is already running on ${SERVER_HEALTH_URL}. Starting only the frontend...`);
    runCommand('npm', ['run', 'dev', '--workspace', 'client']);
    return;
  }

  if (clientHealthy && !serverPortBusy) {
    console.log(`Frontend is already running on ${CLIENT_URL}. Starting only the backend...`);
    runCommand('npm', ['run', 'dev', '--workspace', 'server']);
    return;
  }

  runCommand('npm', ['run', 'dev:stack']);
}

main();
