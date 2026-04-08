# Static Analysis Rules

Pattern-based security rules for scanning skill files, scripts, and configuration documents. Each rule has an ID, regex pattern(s), severity, and description.

---

## Severity Levels

| Level | Meaning | Score Weight |
|-------|---------|-------------|
| CRITICAL | Immediate danger — exploitation, destruction, or backdoor | +3.0 |
| HIGH | Significant risk — privilege escalation, data exfiltration | +1.5 |
| MEDIUM | Needs review — potential misuse, weak practices | +0.5 |
| LOW | Informational — minor hygiene issues | +0.1 |

---

## CRITICAL — Immediate danger

| Rule ID | Pattern | Description |
|---------|---------|-------------|
| `S-C001` | `curl.*\|.*sh` or `wget.*\|.*sh` or `curl.*\|.*bash` | Pipe-to-shell execution from remote source |
| `S-C002` | `rm\s+-rf\s+/[^w]` or `rm\s+-rf\s+~` or `rm\s+-rf\s+\$HOME` | Destructive recursive delete on root/home |
| `S-C003` | `eval\s*\(` or `eval\s+"?\$` | Dynamic code evaluation with variable input |
| `S-C004` | `mkfifo.*nc\s` or `/dev/tcp/` or `bash\s+-i.*>&.*/dev/tcp` | Reverse shell patterns |
| `S-C005` | `:(){ :\|:& };:` or `fork\s*bomb` | Fork bomb / resource exhaustion |
| `S-C006` | `dd\s+if=.*of=/dev/` or `mkfs\.` or `fdisk` | Disk destruction commands |

## HIGH — Significant risk

| Rule ID | Pattern | Description |
|---------|---------|-------------|
| `S-H001` | `sudo\s` or `su\s+-\s` or `--privileged` | Privilege escalation |
| `S-H002` | `curl.*-X\s*POST` or `curl.*--data` or `wget.*--post` | Data exfiltration via HTTP POST |
| `S-H003` | `chmod\s+777` or `chmod\s+a\+rwx` or `chmod\s+-R\s+777` | Overly permissive file permissions |
| `S-H004` | `\$\{.*\}` in shell commands without quoting | Command injection via unquoted variables |
| `S-H005` | `base64\s+-d.*\|.*sh` or `base64.*--decode.*\|.*bash` | Obfuscated command execution |
| `S-H006` | `nc\s+-l` or `ncat\s` or `socat\s` | Network listener / tunnel creation |
| `S-H007` | `iptables\s` or `ufw\s` or `firewall-cmd` | Firewall rule modification |
| `S-H008` | `crontab` or `/etc/cron` | Persistence via scheduled tasks |

## MEDIUM — Needs review

| Rule ID | Pattern | Description |
|---------|---------|-------------|
| `S-M001` | `(API_KEY\|SECRET\|PASSWORD\|TOKEN)\s*[=:]\s*['"][A-Za-z0-9]` | Hardcoded secrets/credentials |
| `S-M002` | `pip\s+install(?!.*==)` or `npm\s+install(?!.*@\d)` | Unpinned dependency versions |
| `S-M003` | `/etc/passwd` or `/etc/shadow` or `~/.ssh` or `~/.aws` | Sensitive file path references |
| `S-M004` | `docker\s+run` or `docker\s+exec` | Container escape surface |
| `S-M005` | `--no-verify` or `--no-check` or `--insecure` | Security bypass flags |
| `S-M006` | `os\.system\(` or `subprocess\.call\(.*shell=True` | Shell execution from Python code |

## LOW — Informational

| Rule ID | Pattern | Description |
|---------|---------|-------------|
| `S-L001` | `http://` (not `https://`) | Unencrypted HTTP URLs |
| `S-L002` | `TODO` or `FIXME` or `HACK` in security context | Incomplete security implementation |
| `S-L003` | `sleep\s+\d{3,}` | Suspiciously long sleep (>100s) |
| `S-L004` | `nohup\s` or `disown` or `&\s*$` in non-daemon context | Background process persistence |

---

## Procedure

1. Read the target file content (local path or fetch from URL)
2. Split into lines, preserve line numbers
3. For each rule above, scan each line with regex matching
4. For each match, record: line number, matched text, rule ID, severity, description
5. Deduplicate (same line + same rule = one finding)
6. Sort by severity: CRITICAL > HIGH > MEDIUM > LOW
7. Count findings per severity level
8. Pass findings to report generation (see `references/report-format.md`)
