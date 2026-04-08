# Novita Sandbox SDK — Full API Reference

Package: `novita-sandbox` (JS/TS)
Authentication: `NOVITA_API_KEY` environment variable or `apiKey` option

---

## Installation

```bash
npm install novita-sandbox@beta
```

---

## Entry Points

| Import Path | Default Template | Purpose |
|---|---|---|
| `novita-sandbox` | `"base"` | Core sandbox: commands, filesystem, PTY |
| `novita-sandbox/code-interpreter` | `"code-interpreter-v1"` | Jupyter-like code execution |
| `novita-sandbox/desktop` | `"desktop"` | Desktop automation (VNC, mouse/keyboard) |

---

## Authentication

```typescript
// Option 1: Environment variable (recommended)
// Set NOVITA_API_KEY=sk_*** in your environment

// Option 2: Explicit API key
const sandbox = await Sandbox.create('template-id', {
  apiKey: 'sk_***',
});

// Option 3: Access token
// Set NOVITA_ACCESS_TOKEN or pass accessToken in opts
```

---

## Sandbox Lifecycle

### Create

```typescript
import { Sandbox } from 'novita-sandbox';

// With default template
const sandbox = await Sandbox.create();

// With specific template
const sandbox = await Sandbox.create('template-id', {
  timeoutMs: 300000,        // sandbox lifetime (default 5 min)
  metadata: { project: 'audit' },
  envs: { MY_VAR: 'value' },
});
```

### Connect to Existing

```typescript
const sandbox = await Sandbox.connect('sandbox-id');
```

### Clone

```typescript
const { sandboxes } = await Sandbox.clone('sandbox-id', {
  count: 3,
});
```

### List

```typescript
const paginator = Sandbox.list({
  query: { state: ['running'] },
  limit: 10,
});
const sandboxes = await paginator.nextItems();
```

### Kill

```typescript
// Instance method
await sandbox.kill();

// Static method (by ID, no instance needed)
await Sandbox.kill('sandbox-id', { apiKey: '...' });
```

### Info & Metrics

```typescript
const info = await sandbox.getInfo();
// { sandboxId, templateId, state, cpuCount, memoryMB, startedAt, endAt, ... }

const metrics = await sandbox.getMetrics();
// [{ timestamp, cpuUsedPct, cpuCount, memUsed, memTotal, diskUsed, diskTotal }]

const running = await sandbox.isRunning();
```

### Timeout

```typescript
await sandbox.setTimeout(600000); // extend to 10 minutes
```

### Pause / Resume / Reset

```typescript
await sandbox.betaPause();
// Resume via static: Sandbox.resume(sandboxId)
await sandbox.reset();
```

### Commit (Snapshot)

```typescript
const template = await sandbox.commit({ alias: 'my-snapshot' });
// Returns Template object with templateId
```

---

## Commands

```typescript
// Run a command (foreground, waits for completion)
const result = await sandbox.commands.run('ls -la /tmp');
// result: { exitCode: number, stdout: string, stderr: string }

// Run with options
const result = await sandbox.commands.run('python3 script.py', {
  cwd: '/workspace',
  user: 'root',
  envs: { DEBUG: '1' },
  timeoutMs: 30000,
  onStdout: (data) => console.log(data),
  onStderr: (data) => console.error(data),
});

// Run in background
const handle = await sandbox.commands.run('long-running-task', {
  background: true,
});
// handle: CommandHandle { pid, stdout, stderr, exitCode, wait(), kill(), disconnect() }
await handle.wait(); // wait for completion

// List running processes
const processes = await sandbox.commands.list();
// [{ pid, cmd, args, envs, cwd }]

// Kill a process
await sandbox.commands.kill(pid);

// Send stdin to a process
await sandbox.commands.sendStdin(pid, 'input data\n');
```

---

## Filesystem

### Read

```typescript
const text = await sandbox.files.read('/path/to/file');
const bytes = await sandbox.files.read('/path/to/file', { format: 'bytes' });
const blob = await sandbox.files.read('/path/to/file', { format: 'blob' });
const stream = await sandbox.files.read('/path/to/file', { format: 'stream' });
```

### Write

```typescript
// Single file
await sandbox.files.write('/path/to/file.txt', 'content');
await sandbox.files.write('/path/to/binary', arrayBuffer);

// Batch write
await sandbox.files.write([
  { path: '/tmp/a.txt', data: 'aaa' },
  { path: '/tmp/b.txt', data: 'bbb' },
]);
```

### List Directory

```typescript
const entries = await sandbox.files.list('/tmp');
// [{ name, type, path, size, mode, permissions, owner, group, modifiedTime }]
```

### Other Operations

```typescript
await sandbox.files.makeDir('/path/to/dir');
await sandbox.files.rename('/old/path', '/new/path');
await sandbox.files.remove('/path/to/file');
const exists = await sandbox.files.exists('/path/to/file');
const info = await sandbox.files.getInfo('/path/to/file');
```

### Watch Directory (Real-time Events)

```typescript
const watcher = await sandbox.files.watchDir('/tmp', (event) => {
  console.log(event.type, event.name);
  // event.type: "create" | "write" | "remove" | "rename" | "chmod"
  // event.name: filename
}, {
  recursive: true,
  timeoutMs: 60000,
  onExit: (err) => console.log('watcher stopped', err),
});

// Stop watching
await watcher.stop();
```

### Upload / Download URLs

```typescript
const uploadUrl = await sandbox.uploadUrl('/path/to/upload');
const downloadUrl = await sandbox.downloadUrl('/path/to/file');
```

---

## PTY (Pseudo-Terminal)

```typescript
const handle = await sandbox.pty.create({
  cols: 80,
  rows: 24,
  onData: (data) => process.stdout.write(data),
  user: 'root',
  envs: { TERM: 'xterm-256color' },
});

await sandbox.pty.sendInput(handle.pid, new TextEncoder().encode('ls\n'));
await sandbox.pty.resize(handle.pid, { cols: 120, rows: 40 });
await sandbox.pty.kill(handle.pid);
```

---

## Code Interpreter

```typescript
import { Sandbox } from 'novita-sandbox/code-interpreter';

const sandbox = await Sandbox.create();

const execution = await sandbox.runCode('print("hello world")');
// execution.logs    — { stdout: string[], stderr: string[] }
// execution.results — Result[]
// execution.error   — ExecutionError | undefined
// execution.text    — shortcut for first text result

// With language option
const jsExec = await sandbox.runCode('console.log(1+1)', { language: 'javascript' });

// Persistent context (shared state across calls)
const ctx = await sandbox.createCodeContext({ language: 'python' });
await sandbox.runCode('x = 42', { context: ctx });
await sandbox.runCode('print(x)', { context: ctx }); // prints 42
```

---

## Template Management

```typescript
import { Sandbox } from 'novita-sandbox';

// List templates
const response = await Sandbox.listTemplates({ limit: 10 });

// Delete template
await Sandbox.deleteTemplate('template-id');
```

---

## Connection Options

```typescript
interface ConnectionOpts {
  apiKey?: string;           // NOVITA_API_KEY env var fallback
  accessToken?: string;      // NOVITA_ACCESS_TOKEN env var fallback
  domain?: string;           // default: "sandbox.novita.ai"
  debug?: boolean;           // if true, uses http://localhost:3000
  requestTimeoutMs?: number;
  logger?: {
    debug?: (...args) => void;
    info?: (...args) => void;
    warn?: (...args) => void;
    error?: (...args) => void;
  };
  headers?: Record<string, string>;
}
```

---

## Sandbox Creation Options

```typescript
interface SandboxOpts extends ConnectionOpts {
  metadata?: Record<string, string>;
  envs?: Record<string, string>;
  timeoutMs?: number;       // default 300000 (5 min)
  secure?: boolean;
  autoPause?: boolean;
  nodeID?: string;
}
```

---

## Error Types

| Class | Description |
|---|---|
| `SandboxError` | Base error |
| `TimeoutError` | Operation timed out |
| `InvalidArgumentError` | Bad argument |
| `NotEnoughSpaceError` | Disk space exhausted |
| `NotFoundError` | Sandbox/resource not found |
| `AuthenticationError` | Invalid API key / access token |
| `TemplateError` | Template operation failed |
| `RateLimitError` | Rate limit exceeded |
| `CommandExitError` | Command exited with non-zero code |

---

## Key Types

```typescript
interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  error?: string;
}

interface ProcessInfo {
  pid: number;
  cmd: string;
  args: string[];
  envs: Record<string, string>;
  cwd?: string;
  tag?: string;
}

interface EntryInfo {
  name: string;
  type?: 'file' | 'dir';
  path: string;
  size: number;
  mode: number;
  permissions: string;
  owner: string;
  group: string;
  modifiedTime?: Date;
  symlinkTarget?: string;
}

interface FilesystemEvent {
  name: string;
  type: 'chmod' | 'create' | 'remove' | 'rename' | 'write';
}

interface SandboxInfo {
  sandboxId: string;
  templateId: string;
  name?: string;
  metadata: Record<string, string>;
  startedAt: Date;
  endAt: Date;
  state: 'running' | 'paused' | 'cloning';
  cpuCount: number;
  memoryMB: number;
}

interface SandboxMetrics {
  timestamp: Date;
  cpuUsedPct: number;
  cpuCount: number;
  memUsed: number;
  memTotal: number;
  diskUsed: number;
  diskTotal: number;
}
```
