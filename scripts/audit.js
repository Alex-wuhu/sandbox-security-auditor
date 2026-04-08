#!/usr/bin/env node

/**
 * Sandbox Security Auditor — Dynamic Analysis Script
 *
 * Modes:
 *   script  — Run a target script in sandbox with monitoring
 *   url     — Visit a URL in sandbox (basic: curl, full: headless browser)
 *
 * Usage:
 *   node scripts/audit.js <target-file-or-url> [options]
 *
 * Options:
 *   --template <id>          Sandbox template ID (default: auto-detect by mode)
 *   --timeout <ms>           Execution timeout in ms (default: 60000)
 *   --sandbox-timeout <ms>   Sandbox lifetime in ms (default: 300000)
 *   --mode <script|url>      Force mode (default: auto-detect from input)
 *   --url-mode <basic|full>  URL sub-mode (default: basic)
 *
 * Output: JSON to stdout. Progress to stderr.
 * Requires: NOVITA_API_KEY environment variable
 *
 * The SDK (novita-sandbox) is auto-installed to a temp cache on first run.
 * No manual npm install needed.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// ============================================================
// Auto-install SDK if not available
// ============================================================

const SDK_CACHE = path.join(require('os').tmpdir(), 'novita-sandbox-cache');
const SDK_NODE_MODULES = path.join(SDK_CACHE, 'node_modules');

function ensureSDK() {
  // Try normal require first (works if installed globally or in project)
  try { return require('novita-sandbox').Sandbox; } catch (_) {}

  // Try cached install
  const sdkIndex = path.join(SDK_NODE_MODULES, 'novita-sandbox');
  if (!fs.existsSync(sdkIndex)) {
    process.stderr.write('[audit] Installing novita-sandbox SDK (first run only)...\n');
    fs.mkdirSync(SDK_CACHE, { recursive: true });
    // npm needs a package.json to install into the directory
    fs.writeFileSync(path.join(SDK_CACHE, 'package.json'), '{"private":true}');
    execSync('npm install novita-sandbox', { cwd: SDK_CACHE, stdio: ['pipe', 'pipe', 'pipe'] });
    process.stderr.write('[audit] SDK installed.\n');
  }
  // Use createRequire to load from the cache directory
  const { createRequire } = require('module');
  const sdkRequire = createRequire(path.join(SDK_CACHE, 'index.js'));
  return sdkRequire('novita-sandbox').Sandbox;
}

const Sandbox = ensureSDK();

// ============================================================
// Argument parsing
// ============================================================

const args = process.argv.slice(2);
let target = null;
let templateId = null;
let auditTimeout = 60000;
let sandboxTimeout = 300000;
let forceMode = null;
let urlMode = 'basic';

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--template' && args[i + 1]) templateId = args[++i];
  else if (args[i] === '--timeout' && args[i + 1]) auditTimeout = parseInt(args[++i], 10);
  else if (args[i] === '--sandbox-timeout' && args[i + 1]) sandboxTimeout = parseInt(args[++i], 10);
  else if (args[i] === '--mode' && args[i + 1]) forceMode = args[++i];
  else if (args[i] === '--url-mode' && args[i + 1]) urlMode = args[++i];
  else if (!args[i].startsWith('--')) target = args[i];
}

if (!target) {
  console.error('Usage: node scripts/audit.js <target-file-or-url> [options]');
  process.exit(1);
}

if (!process.env.NOVITA_API_KEY) {
  console.error('Error: NOVITA_API_KEY environment variable is not set.');
  console.error('Get your key at https://novita.ai/settings/key-management');
  process.exit(1);
}

// Auto-detect mode
const isUrl = /^https?:\/\//i.test(target);
const mode = forceMode || (isUrl ? 'url' : 'script');

if (mode === 'script' && !isUrl && !fs.existsSync(target)) {
  console.error(`Error: Target file not found: ${target}`);
  process.exit(1);
}

// Default templates per mode
const DEFAULT_TEMPLATES = {
  script: '23j9hy90m6r461w7nkrn',
  url_basic: '23j9hy90m6r461w7nkrn',
  url_full: 'desktop',
};
if (!templateId) {
  templateId = mode === 'url' && urlMode === 'full'
    ? DEFAULT_TEMPLATES.url_full
    : DEFAULT_TEMPLATES[mode] || DEFAULT_TEMPLATES.script;
}

const log = (msg) => process.stderr.write(`[audit] ${msg}\n`);

// ============================================================
// Shared: monitoring setup & teardown
// ============================================================

async function startMonitors(sandbox) {
  const fileEvents = [];
  const watchers = [];

  const tmpWatcher = await sandbox.files.watchDir('/tmp', (event) => {
    fileEvents.push({ time: Date.now(), ...event, path: '/tmp' });
  }, { recursive: true });
  watchers.push(tmpWatcher);

  for (const dir of ['/etc', '/root', '/var']) {
    try {
      const w = await sandbox.files.watchDir(dir, (event) => {
        fileEvents.push({ time: Date.now(), ...event, path: dir, sensitive: true });
      }, { recursive: true });
      watchers.push(w);
    } catch (_) {}
  }

  const netBaseline = await sandbox.commands.run(
    'ss -tnp 2>/dev/null || netstat -tnp 2>/dev/null || echo "no-net-tools"'
  );
  const procBaseline = await sandbox.commands.run('ps auxf 2>/dev/null');

  return { fileEvents, watchers, netBaseline, procBaseline };
}

async function collectPostState(sandbox, monitors) {
  const netAfter = await sandbox.commands.run(
    'ss -tnp 2>/dev/null || netstat -tnp 2>/dev/null || echo "no-net-tools"'
  );
  const procAfter = await sandbox.commands.run('ps auxf 2>/dev/null');

  let metrics = [];
  try { metrics = await sandbox.getMetrics(); } catch (_) {}

  for (const w of monitors.watchers) {
    try { await w.stop(); } catch (_) {}
  }

  return {
    network: { baseline: monitors.netBaseline.stdout, after: netAfter.stdout },
    processes: { baseline: monitors.procBaseline.stdout, after: procAfter.stdout },
    fileEvents: monitors.fileEvents,
    metrics,
  };
}

// ============================================================
// Mode: script
// ============================================================

const INTERPRETER_MAP = {
  '.py': 'python3', '.js': 'node', '.sh': 'bash',
  '.rb': 'ruby', '.pl': 'perl', '.php': 'php', '.ts': 'npx tsx',
};

async function auditScript(sandbox) {
  // Upload
  const scriptContent = fs.readFileSync(target, 'utf-8');
  const targetName = path.basename(target);
  const sandboxPath = `/tmp/audit_target/${targetName}`;
  await sandbox.commands.run('mkdir -p /tmp/audit_target');
  await sandbox.files.write(sandboxPath, scriptContent);
  log(`Uploaded: ${targetName}`);

  // Monitor
  log('Starting monitors...');
  const monitors = await startMonitors(sandbox);

  // Execute
  const ext = path.extname(target).toLowerCase();
  const interpreter = INTERPRETER_MAP[ext] || 'bash';
  log(`Executing: ${interpreter} ${sandboxPath} (timeout: ${auditTimeout}ms)`);

  let execResult;
  try {
    execResult = await sandbox.commands.run(
      `timeout ${Math.ceil(auditTimeout / 1000)} ${interpreter} ${sandboxPath}`,
      { timeoutMs: auditTimeout + 10000 }
    );
  } catch (e) {
    execResult = { exitCode: -1, stdout: e.stdout || '', stderr: e.stderr || e.message, error: e.message };
  }
  log(`Execution finished (exit: ${execResult.exitCode})`);

  // Collect
  log('Collecting post-execution data...');
  const postState = await collectPostState(sandbox, monitors);

  return {
    mode: 'script',
    target: targetName,
    execution: {
      exitCode: execResult.exitCode,
      stdout: execResult.stdout,
      stderr: execResult.stderr,
      error: execResult.error || null,
    },
    ...postState,
  };
}

// ============================================================
// Mode: url (basic — curl)
// ============================================================

async function auditUrlBasic(sandbox) {
  log('Starting monitors...');
  const monitors = await startMonitors(sandbox);

  // Fetch URL with full diagnostics
  log(`Fetching URL (basic mode): ${target}`);
  const curlCmd = [
    'curl -L -v -D /tmp/headers.txt -o /tmp/response_body',
    `-w '%{json}'`,
    `--max-time ${Math.ceil(auditTimeout / 1000)}`,
    '--max-redirs 10',
    `'${target.replace(/'/g, "'\\''")}'`,
    '2>/tmp/curl_stderr.txt',
  ].join(' ');

  let curlResult;
  try {
    curlResult = await sandbox.commands.run(curlCmd, { timeoutMs: auditTimeout + 10000 });
  } catch (e) {
    curlResult = { exitCode: -1, stdout: '', stderr: e.message, error: e.message };
  }
  log(`Fetch finished (exit: ${curlResult.exitCode})`);

  // Read collected data
  let headers = '', body = '', curlStderr = '', curlJson = null;
  try { headers = await sandbox.files.read('/tmp/headers.txt'); } catch (_) {}
  try { body = await sandbox.files.read('/tmp/response_body'); } catch (_) {}
  try { curlStderr = await sandbox.files.read('/tmp/curl_stderr.txt'); } catch (_) {}
  try { curlJson = JSON.parse(curlResult.stdout.trim().replace(/^'|'$/g, '')); } catch (_) {}

  // Collect post state
  log('Collecting post-fetch data...');
  const postState = await collectPostState(sandbox, monitors);

  return {
    mode: 'url_basic',
    target,
    fetch: {
      exitCode: curlResult.exitCode,
      curlInfo: curlJson,
      headers,
      bodyPreview: body.substring(0, 10000),
      bodySize: body.length,
      curlStderr,
      error: curlResult.error || null,
    },
    ...postState,
  };
}

// ============================================================
// Mode: url (full — headless browser)
// ============================================================

async function auditUrlFull(sandbox) {
  log('Starting monitors...');

  // Also watch download directories
  const fileEvents = [];
  const watchers = [];

  for (const dir of ['/tmp', '/etc', '/root', '/var', '/home']) {
    try {
      const w = await sandbox.files.watchDir(dir, (event) => {
        fileEvents.push({
          time: Date.now(), ...event, path: dir,
          sensitive: ['/etc', '/root', '/var'].includes(dir),
        });
      }, { recursive: true });
      watchers.push(w);
    } catch (_) {}
  }

  const netBaseline = await sandbox.commands.run(
    'ss -tnp 2>/dev/null || netstat -tnp 2>/dev/null || echo "no-net-tools"'
  );
  const procBaseline = await sandbox.commands.run('ps auxf 2>/dev/null');

  const monitors = { fileEvents, watchers, netBaseline, procBaseline };

  // Launch headless browser
  log(`Launching headless browser: ${target}`);
  const browseTimeout = Math.ceil(auditTimeout / 1000);
  const browserCmd = [
    'timeout', String(browseTimeout),
    'chromium', '--headless', '--no-sandbox', '--disable-gpu',
    '--enable-logging', '--v=1',
    `--dump-dom '${target.replace(/'/g, "'\\''")}'`,
    '> /tmp/rendered.html 2>/tmp/chrome_log.txt',
  ].join(' ');

  let browserResult;
  try {
    browserResult = await sandbox.commands.run(browserCmd, { timeoutMs: auditTimeout + 10000 });
  } catch (e) {
    browserResult = { exitCode: -1, stdout: '', stderr: e.message };
    // If chromium not available, fall back to curl
    log('Chromium not available, falling back to curl...');
    const fallback = await auditUrlBasic(sandbox);
    fallback.mode = 'url_full_fallback';
    return fallback;
  }
  log(`Browser finished (exit: ${browserResult.exitCode})`);

  // Read outputs
  let renderedHtml = '', chromeLog = '';
  try { renderedHtml = await sandbox.files.read('/tmp/rendered.html'); } catch (_) {}
  try { chromeLog = await sandbox.files.read('/tmp/chrome_log.txt'); } catch (_) {}

  // Collect post state
  log('Collecting post-browse data...');
  const postState = await collectPostState(sandbox, monitors);

  return {
    mode: 'url_full',
    target,
    browser: {
      exitCode: browserResult.exitCode,
      renderedPreview: renderedHtml.substring(0, 10000),
      renderedSize: renderedHtml.length,
      chromeLogPreview: chromeLog.substring(0, 5000),
    },
    ...postState,
  };
}

// ============================================================
// Main
// ============================================================

(async () => {
  const startTime = Date.now();
  let sandbox;

  try {
    log(`Mode: ${mode}${mode === 'url' ? ` (${urlMode})` : ''}`);
    log(`Creating sandbox (template: ${templateId})...`);
    sandbox = await Sandbox.create(templateId, { timeoutMs: sandboxTimeout });
    log(`Sandbox ready: ${sandbox.sandboxId}`);

    let result;
    if (mode === 'script') {
      result = await auditScript(sandbox);
    } else if (mode === 'url' && urlMode === 'full') {
      result = await auditUrlFull(sandbox);
    } else {
      result = await auditUrlBasic(sandbox);
    }

    result.sandboxId = sandbox.sandboxId;
    result.templateId = templateId;
    result.duration = Date.now() - startTime;

    console.log(JSON.stringify(result, null, 2));

  } catch (e) {
    console.error(`[audit] Fatal error: ${e.message}`);
    process.exit(2);
  } finally {
    if (sandbox) {
      log(`Killing sandbox ${sandbox.sandboxId}...`);
      try {
        await sandbox.kill();
        log('Sandbox destroyed.');
      } catch (e) {
        log(`Kill failed, trying static kill: ${e.message}`);
        try { await Sandbox.kill(sandbox.sandboxId); } catch (_) {}
      }
    }
  }
})();
