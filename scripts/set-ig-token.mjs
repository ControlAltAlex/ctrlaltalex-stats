#!/usr/bin/env node
/**
 * One-time helper: turns a long-lived Facebook user token into the two GitHub
 * secrets the stats job needs (IG_USER_ID, IG_ACCESS_TOKEN). It never prints
 * a token, and the paste is hidden as you type.
 *
 *   node scripts/set-ig-token.mjs
 *
 * Paste the long-lived user token from the Access Token Debugger when asked
 * (see README, "Instagram token"). It finds the Page your Instagram is linked
 * to, takes that Page's token (which never expires when made from a long-lived
 * user token), checks it can read the follower count, then saves both secrets
 * with the GitHub CLI.
 */

import { spawnSync } from 'node:child_process';

const REPO = 'ControlAltAlex/ctrlaltalex-stats';
const IG_HANDLE = (process.env.IG_HANDLE || 'ctrlaltalex').toLowerCase();
// The "Ctrlaltalex" Facebook Page that @ctrlaltalex is linked to. It sits in a
// business portfolio, and me/accounts leaves those out unless the token also
// has business_management, so the script asks for the Page by ID instead.
const PAGE_ID = process.env.IG_PAGE_ID || '923929844129385';
const GRAPH = 'https://graph.facebook.com';

function askHidden(prompt) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(prompt);
    let value = '';
    const onData = (buf) => {
      for (const ch of buf.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          stdin.off('data', onData);
          if (stdin.isTTY) stdin.setRawMode(false);
          stdin.pause();
          process.stdout.write('\n');
          // Tokens are plain letters and digits; drop anything a paste adds.
          resolve(value.replace(/[^A-Za-z0-9]/g, ''));
          return;
        }
        if (ch === '\u0003') { process.stdout.write('\n'); process.exit(130); }
        if (ch === '\u007f' || ch === '\b') { value = value.slice(0, -1); continue; }
        value += ch;
      }
    };
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function graph(path, token) {
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${GRAPH}/${path}${sep}access_token=${encodeURIComponent(token)}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(body?.error?.message || `HTTP ${res.status}`);
  return body;
}

function when(unix) {
  if (!unix) return 'never';
  return new Date(unix * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

function fail(msg) {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
}

/** Saves a secret with the GitHub CLI. Returns false if gh is missing or not signed in. */
function setSecret(name, value) {
  const args = ['secret', 'set', name, '-R', REPO];
  const opts = { input: value, stdio: ['pipe', 'ignore', 'pipe'], encoding: 'utf8' };
  let r = spawnSync('gh', args, opts);
  if (r.error && r.error.code === 'ENOENT') {
    r = spawnSync('C:/Program Files/GitHub CLI/gh.exe', args, opts);
  }
  return !r.error && r.status === 0;
}

/** Fallback when gh can't save it: token to the clipboard, secrets page in the browser. */
function handOver(name, value) {
  spawnSync('powershell', ['-NoProfile', '-Command', 'Set-Clipboard -Value ([Console]::In.ReadToEnd().Trim())'], { input: value });
  const url = `https://github.com/${REPO}/settings/secrets/actions/new`;
  spawnSync('cmd', ['/c', 'start', '', url]);
  console.log(`\n  The GitHub CLI isn't signed in here, so ${name} is on your clipboard instead`);
  console.log('  and GitHub\'s "New secret" page is opening in your browser:');
  console.log(`    Name:   ${name}`);
  console.log('    Secret: paste (Ctrl+V), then click "Add secret".');
  console.log('  Afterwards copy something else so the token isn\'t left on the clipboard.');
}

function readClipboard() {
  const r = spawnSync('powershell', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8' });
  return (r.stdout || '').replace(/[^A-Za-z0-9]/g, '');
}

// Some terminals won't paste into a hidden prompt, so Enter on its own takes
// the token from the clipboard instead. Either way it is never shown.
let userToken = await askHidden('Copy the long-lived token, then press Enter here (or paste it first; it stays hidden): ');
if (userToken.length < 50) {
  userToken = readClipboard();
  if (userToken.length >= 50) console.log('  read the token from the clipboard');
}
if (userToken.length < 50) fail('No token found. Copy the whole long-lived token from the debugger and run this again.');

// 1. Is it a long-lived user token?
let info;
try {
  info = (await graph(`debug_token?input_token=${userToken}`, userToken)).data;
} catch (err) {
  fail(`Meta rejected that token: ${err.message}`);
}
if (!info?.is_valid) fail('Meta says that token is not valid. Make a fresh one and try again.');
if (info.type !== 'USER') fail(`That is a ${info.type} token; paste the user token from the debugger.`);
const hoursLeft = info.expires_at ? (info.expires_at * 1000 - Date.now()) / 36e5 : Infinity;
if (hoursLeft < 48) {
  fail('That is a short-lived token (it runs out within the hour). In the Access Token Debugger click "Extend Access Token" and paste the new one.');
}
console.log(`  user token ok  · expires ${when(info.expires_at)}`);

// 2. Find the Page linked to the Instagram account: the known Page first,
//    then any other Page the token can list.
const FIELDS = 'name,access_token,instagram_business_account{id,username}';
const linked = [];
try {
  const p = await graph(`${PAGE_ID}?fields=${FIELDS}`, userToken);
  if (p.instagram_business_account && p.access_token) linked.push(p);
} catch { /* not reachable with this token; fall back to the list */ }
if (!linked.length) {
  try {
    const pages = (await graph(`me/accounts?fields=${FIELDS}&limit=100`, userToken)).data || [];
    linked.push(...pages.filter((p) => p.instagram_business_account));
  } catch (err) {
    fail(`Couldn't list your Pages: ${err.message}`);
  }
}
if (!linked.length) {
  fail('No Page with a linked Instagram account is reachable with that token. When making the token, tick the Ctrlaltalex Page and @ctrlaltalex.');
}
const page =
  linked.find((p) => (p.instagram_business_account.username || '').toLowerCase() === IG_HANDLE) ||
  (linked.length === 1 ? linked[0] : null);
if (!page) {
  fail(`Several Pages have Instagram linked and none is @${IG_HANDLE}: ${linked.map((p) => `${p.name} → @${p.instagram_business_account.username}`).join(', ')}`);
}
const igId = page.instagram_business_account.id;
const pageToken = page.access_token;
console.log(`  page           · ${page.name} → @${page.instagram_business_account.username}`);

// 3. Check the Page token's lifetime.
try {
  const p = (await graph(`debug_token?input_token=${pageToken}`, userToken)).data;
  console.log(`  page token     · expires ${when(p.expires_at)}` +
    (p.data_access_expires_at ? ` · data access until ${when(p.data_access_expires_at)}` : ''));
  if (p.expires_at) console.log('    (a Page token that expires means the user token was short-lived)');
} catch (err) {
  console.log(`  page token     · couldn't check its lifetime (${err.message})`);
}

// 4. Make sure it reads the follower count, the one thing the job needs.
let ig;
try {
  ig = await graph(`${igId}?fields=username,followers_count`, pageToken);
} catch (err) {
  fail(`The Page token can't read Instagram: ${err.message}`);
}
if (!Number.isFinite(ig.followers_count)) fail('Instagram returned no follower count.');
console.log(`  instagram      · @${ig.username} has ${ig.followers_count.toLocaleString('en-GB')} followers`);

// 5. Save both secrets. Values go to gh on stdin, never on the command line.
//    The account ID isn't a credential, so it's printed for reference.
if (setSecret('IG_USER_ID', igId) && setSecret('IG_ACCESS_TOKEN', pageToken)) {
  console.log(`\n✓ Saved IG_USER_ID (${igId}) and IG_ACCESS_TOKEN to ${REPO}.`);
  console.log('  The next run of "Refresh social counts" will use them.');
} else {
  console.log(`\n  IG_USER_ID is ${igId} (not secret; set it too if it isn't already).`);
  handOver('IG_ACCESS_TOKEN', pageToken);
}
