# ClawHub Skill Audit

Audit skills hosted on [ClawHub](https://clawhub.ai) by downloading full source before analysis. ClawHub pages are React SPAs — curl/browser only sees the shell, not actual skill code. This mode ensures complete coverage.

---

## Prerequisites

- `clawhub` CLI installed: `npm i -g clawhub`
- No login needed for public skills

## Detect ClawHub Input

- URL: `clawhub.ai/<owner>/<slug>` → extract `<slug>`
- Direct slug: e.g., `polymarket-trade`

## Current Workflow

1. Download skill to a temp directory:
   ```bash
   clawhub install <slug> --workdir /tmp/clawhub-audit-<random> --force
   ```
   Files land in `/tmp/clawhub-audit-<random>/skills/<slug>/`.
2. List all files in the downloaded skill directory.
3. Run **static analysis** on every file (SKILL.md, scripts, configs) using rules from `static-rules.md`.
4. Identify executable scripts (`.py`, `.js`, `.sh`, `.rb`, `.pl`, `.php`, `.ts`).
5. For each script, run **dynamic analysis** via `scripts/audit.js` in sandbox.
6. Combine all findings into a single report per `report-format.md`.
7. Clean up: `rm -rf /tmp/clawhub-audit-<random>`.

## Security Considerations

`clawhub install` only writes files to disk and does not execute them. However, running it on the host has residual risks:

- **Path traversal** — malicious skill could include filenames like `../../.bashrc`
- **Symlinks** — downloaded files could symlink to sensitive host paths
- **Large files** — a skill could contain huge files to exhaust disk
- **npm postinstall** — clawhub CLI's own dependency chain could run hooks

---

## TODO: Sandbox-Isolated Download

> **Planned improvement**: move `clawhub install` into the sandbox to eliminate all host-side risks.

Target architecture:

```
Host                              Sandbox
  │                                 │
  │  create sandbox ──────────────► │
  │                                 │  clawhub install <slug>
  │                                 │  (download stays in sandbox)
  │  ◄── file contents (text) ────  │  sandbox.files.read() each file
  │                                 │  execute scripts + monitor
  │  ◄── JSON results ────────────  │
  │                                 │
  │  destroy sandbox ─────────────► ×
  │
  │  static analysis (local, pure text)
  │  generate report
```

Requirements:
- Sandbox template with `clawhub` CLI pre-installed (node + npm + clawhub)
- New `clawhub` mode in `scripts/audit.js`: install inside sandbox, then audit
- `sandbox.files.read()` to transfer file contents back to host for static analysis
- Single sandbox handles both download and dynamic analysis

Benefits:
- Zero host-side risk from malicious skills
- Path traversal, symlinks, large files all contained
- Network requests (download) isolated from host
