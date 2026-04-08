---
name: sandbox-security-auditor
version: 2.1.0
description: |
  Security auditor for skills, scripts, and URLs. Combines static pattern analysis with
  dynamic sandbox execution to detect dangerous commands, data exfiltration, privilege
  escalation, phishing, and suspicious runtime behavior. Use this skill whenever the user
  wants to audit a skill, check if a script is safe, scan a URL before visiting, run a
  security audit, or generate a security report — even if they don't explicitly say "audit".
  If the user is evaluating whether to trust or install a third-party skill, script, or
  visit an unfamiliar URL, this skill should trigger.
keywords:
  - security audit
  - sandbox audit
  - skill audit
  - script analysis
  - dynamic analysis
  - vulnerability scan
  - url audit
  - phishing detection
---

# Sandbox Security Auditor

Detect security risks through static analysis, dynamic sandbox execution, and URL inspection. Produces a structured report with severity-rated findings and a risk verdict (SAFE / CAUTION / UNSAFE / DANGEROUS).

## Prerequisites

For dynamic/URL/ClawHub modes, check before running:

```bash
[ -z "$NOVITA_API_KEY" ] && echo "MISSING" || echo "OK"
```

If missing, tell the user to set `NOVITA_API_KEY`. Get a key at https://novita.ai/settings/key-management.

Static analysis has zero dependencies.

## Configuration

| Key | Default | Description |
|-----|---------|-------------|
| `TEMPLATE_ID` | `23j9hy90m6r461w7nkrn` | Sandbox template |
| `AUDIT_TIMEOUT` | `60000` | Script execution timeout (ms) |
| `SANDBOX_TIMEOUT` | `300000` | Sandbox lifetime (ms) |

## Mode Selection

| Input | Mode | Reference |
|-------|------|-----------|
| SKILL.md or markdown file | **Static** | `references/static-rules.md` |
| Script or code file | **Dynamic** | `references/dynamic-analysis.md` |
| `http://` or `https://` URL | **URL Audit** | `references/url-rules.md` |
| ClawHub URL or skill slug | **ClawHub Audit** | `references/clawhub-audit.md` |
| Multiple inputs or "full audit" | **Full** | Combine applicable modes |

## How Each Mode Works

**Static** — Scan file content line-by-line against 24 regex rules. No sandbox needed. Read `references/static-rules.md` for rules and procedure.

**Dynamic** — Execute script in sandbox with network/file/process monitoring. Run via:
```bash
node <skill-path>/scripts/audit.js <target-file> [--template <id>] [--timeout <ms>]
```
Read `references/dynamic-analysis.md` for detection rules and output format.

**URL Audit** — Visit URL in sandbox via curl (basic) or headless Chromium (full). Run via:
```bash
node <skill-path>/scripts/audit.js <url> [--url-mode basic|full]
```
Read `references/url-rules.md` for detection rules.

**ClawHub Audit** — Download skill via `clawhub install`, then run static + dynamic on all files. Read `references/clawhub-audit.md` for the full workflow.

## Report

All modes output a terminal report: finding counts by severity, risk score (0-10), detailed findings with evidence, and a final verdict. Read `references/report-format.md` for the template and scoring formula.

## Error Handling

| Error | Action |
|-------|--------|
| `NOVITA_API_KEY` not set | Prompt user, abort dynamic analysis |
| Node.js not available | Tell user to install Node.js |
| SDK auto-install fails | Check network, retry |
| Sandbox creation fails | Fall back to static-only |
| Script timeout | Collect partial data, note in report |

## Security

- Scripts run inside sandbox — cannot affect host
- `NOVITA_API_KEY` is never passed into the sandbox
- Sandbox is always destroyed after analysis, even on error

## Reference Files

| File | When to read |
|------|-------------|
| `references/static-rules.md` | Static analysis — 24 pattern rules |
| `references/dynamic-analysis.md` | Dynamic analysis — detection rules, data format |
| `references/url-rules.md` | URL audit — redirect, header, body, runtime rules |
| `references/clawhub-audit.md` | ClawHub skill audit — download + full audit workflow |
| `references/report-format.md` | Report template, icons, scoring |
| `references/sdk-reference.md` | Novita Sandbox SDK API reference |
| `scripts/audit.js` | Bundled audit script — handles script + URL modes, auto-installs SDK |
