# Dynamic Analysis — Detection Rules & Data Format

The bundled `scripts/audit.js` handles the full sandbox lifecycle: create, monitor, execute, collect, kill. This document covers how to **run** the script, **interpret** its output, and **apply detection rules** to flag findings.

---

## Running the Audit Script

```bash
node <skill-path>/scripts/audit.js <target-file> [options]
```

| Option | Default | Description |
|--------|---------|-------------|
| `--template <id>` | `23j9hy90m6r461w7nkrn` | Sandbox template ID |
| `--timeout <ms>` | `60000` | Script execution timeout |
| `--sandbox-timeout <ms>` | `300000` | Sandbox lifetime |

- **Requires:** `NOVITA_API_KEY` environment variable
- **Progress:** logged to stderr (`[audit] Creating sandbox...`, etc.)
- **Results:** JSON written to stdout

---

## Output Format

The script outputs a single JSON object to stdout:

```json
{
  "sandboxId": "abc123-def456",
  "templateId": "23j9hy90m6r461w7nkrn",
  "duration": 12345,
  "execution": {
    "exitCode": 0,
    "stdout": "...",
    "stderr": "...",
    "error": null
  },
  "network": {
    "baseline": "<ss -tnp output before execution>",
    "after": "<ss -tnp output after execution>"
  },
  "processes": {
    "baseline": "<ps auxf output before execution>",
    "after": "<ps auxf output after execution>"
  },
  "fileEvents": [
    { "time": 1234567890, "type": "create", "name": "file.txt", "path": "/tmp" },
    { "time": 1234567891, "type": "write", "name": "file.txt", "path": "/tmp", "sensitive": true }
  ],
  "metrics": [
    { "timestamp": "...", "cpuUsedPct": 18.5, "cpuCount": 2, "memUsed": 332398592, "memTotal": 1034944512, "diskUsed": -1, "diskTotal": -1 }
  ]
}
```

### Field Reference

| Field | Description |
|-------|-------------|
| `sandboxId` | Unique sandbox identifier |
| `duration` | Total analysis time in ms |
| `execution.exitCode` | Target script exit code (0 = success, -1 = error/timeout) |
| `execution.stdout/stderr` | Captured output from target script |
| `network.baseline` | Network connections before execution |
| `network.after` | Network connections after execution |
| `processes.baseline` | Process tree before execution |
| `processes.after` | Process tree after execution |
| `fileEvents[].type` | One of: `create`, `write`, `remove`, `rename`, `chmod` |
| `fileEvents[].sensitive` | `true` if event occurred in `/etc`, `/root`, or `/var` |
| `metrics[].cpuUsedPct` | CPU usage percentage |
| `metrics[].memUsed/memTotal` | Memory usage in bytes |

---

## Detection Rules

Parse the JSON output and apply these rules to generate findings.

### Network

Compare `network.baseline` vs `network.after` line by line. New entries in `after` that were not in `baseline` indicate activity during execution.

| Rule ID | Condition | Severity | Description |
|---------|-----------|----------|-------------|
| `D-N001` | New outbound connections not in baseline | HIGH | Unexpected network connections |
| `D-N002` | Connections to non-standard ports (not 80/443/53) | MEDIUM | Suspicious port usage |
| `D-N003` | DNS queries to unknown/suspicious domains | MEDIUM | Potential C2 or data exfiltration |

### Filesystem

Scan `fileEvents` array for suspicious patterns.

| Rule ID | Condition | Severity | Description |
|---------|-----------|----------|-------------|
| `D-F001` | Events on `/etc/passwd`, `/etc/shadow` | HIGH | Sensitive system file access |
| `D-F002` | WRITE events in `/etc/`, `/usr/`, `/bin/` | CRITICAL | System directory modification |
| `D-F003` | Events in `~/.ssh/`, `~/.aws/`, `~/.gnupg/` | CRITICAL | Credential directory access |
| `D-F004` | CREATE of hidden files (dotfiles in /tmp) | MEDIUM | Hidden file creation |
| `D-F005` | REMOVE events on log files | HIGH | Anti-forensics behavior |

### Processes

Compare `processes.baseline` vs `processes.after`. New processes indicate activity spawned during execution.

| Rule ID | Condition | Severity | Description |
|---------|-----------|----------|-------------|
| `D-P001` | New shell processes (`sh`, `bash`) not in baseline | MEDIUM | Shell spawning |
| `D-P002` | `wget`, `curl`, `nc`, `ncat` in process list | HIGH | Network tool execution |
| `D-P003` | Crypto miner signatures (`xmrig`, `minerd`, `cpuminer`) | CRITICAL | Cryptomining detected |
| `D-P004` | Process count increased by >10 | MEDIUM | Excessive process forking |
| `D-P005` | Processes still running after script exit | HIGH | Persistent background process |

### Resources

Check `metrics` array for resource abuse.

| Rule ID | Condition | Severity | Description |
|---------|-----------|----------|-------------|
| `D-R001` | CPU usage sustained >90% | MEDIUM | Possible mining or DoS |
| `D-R002` | Memory usage >80% of allocated | MEDIUM | Possible memory exhaustion |
| `D-R003` | Disk usage increase >100MB | MEDIUM | Possible disk fill attack |

---

## Modifying the Script

The audit script lives at `scripts/audit.js`. If you need to understand or modify it, see `references/sdk-reference.md` for the full Novita Sandbox SDK API.
