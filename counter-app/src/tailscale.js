'use strict';

// Best-effort: if Tailscale is already installed AND already signed in on
// this machine, enable Funnel on the relay's port automatically so there's
// nothing to run by hand. This does NOT install Tailscale and does NOT
// sign it in — both are one-time, interactive, human steps (a real
// VPN/auth flow) that no installer can safely automate. On a counter PC
// that's never had Tailscale set up before, this is a no-op (logged, not
// thrown) and that one-time setup still has to happen by hand once. See
// CLAUDE.md's "Merging relay-server into counter-app" section.
//
// Funnel is (re)applied at startup AND re-checked on a timer afterwards
// (see startFunnelKeepAlive): Tailscale can come up after this app does, or
// drop Funnel while the app keeps running, and enabling it once at launch
// left phones unable to connect until someone restarted the app by hand.

const fs = require('fs');
const { execFile, spawn } = require('child_process');
const logger = require('./logger');

const CANDIDATES = [
  'C:\\Program Files\\Tailscale\\tailscale.exe',
  'C:\\Program Files (x86)\\Tailscale\\tailscale.exe',
];

const RECHECK_MS = 60 * 1000;
const STARTUP_RETRY_MS = 10 * 1000;

function findTailscale() {
  return CANDIDATES.find((p) => fs.existsSync(p)) || null;
}

function run(exe, args) {
  return new Promise((resolve, reject) => {
    execFile(exe, args, { timeout: 15000, windowsHide: true }, (err, stdout, stderr) =>
      err ? reject(new Error(stderr || err.message)) : resolve(stdout)
    );
  });
}

// If the Tailscale tray client isn't running (e.g. it was stopped by hand),
// start it — it brings the tunnel back up using the saved sign-in.
function launchClient(exe) {
  const gui = exe.replace(/tailscale\.exe$/i, 'tailscale-ipn.exe');
  if (!fs.existsSync(gui)) return;
  try {
    spawn(gui, [], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    logger.info('[tailscale] Started the Tailscale client.');
  } catch (err) {
    logger.warn(`[tailscale] Could not start the Tailscale client: ${err.message}`);
  }
}

let lastOk = null;

// Idempotent: `funnel --bg` on an already-enabled port is a no-op. Returns
// true on success so callers can retry.
async function enableOnce(exe, port) {
  try {
    await run(exe, ['funnel', '--bg', String(port)]);
    if (lastOk !== true) logger.info(`[tailscale] Funnel enabled on :${port}.`);
    lastOk = true;
    return true;
  } catch (err) {
    // Log only on a state change so a long outage doesn't flood the log.
    if (lastOk !== false) {
      logger.warn(`[tailscale] Could not enable Funnel (is Tailscale running and signed in?): ${err.message}`);
    }
    lastOk = false;
    return false;
  }
}

async function ensureFunnel(port) {
  const exe = findTailscale();
  if (!exe) {
    logger.warn('[tailscale] Not installed on this machine — skipping Funnel setup. ' +
      'Install Tailscale and sign in once, then this will pick it up on next launch.');
    return;
  }

  // Clear any stale/half-applied serve config left from before a restart.
  try { await run(exe, ['funnel', 'reset']); } catch (_) { /* nothing to reset / not up yet */ }

  // Tailscale may still be starting (or not running at all) right after
  // sign-in: retry for a while, starting the client once if it never comes up.
  let launched = false;
  for (let attempt = 1; attempt <= 12; attempt++) {
    if (await enableOnce(exe, port)) break;
    if (attempt === 2 && !launched) { launchClient(exe); launched = true; }
    await new Promise((r) => setTimeout(r, STARTUP_RETRY_MS));
  }

  // Keep it alive for the life of the app: re-apply every minute.
  const timer = setInterval(() => enableOnce(exe, port), RECHECK_MS);
  timer.unref();
}

module.exports = { ensureFunnel };
