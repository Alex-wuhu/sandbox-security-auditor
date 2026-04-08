# Report Format

Terminal output format for security audit results.

---

## Template

```
════════════════════════════════════════════════════════
  SANDBOX SECURITY AUDIT REPORT
  Target: <target_name>
  Date:   <YYYY-MM-DD HH:MM:SS>
  Mode:   <Static | Dynamic | Full>
════════════════════════════════════════════════════════

┌─────────────────────────────────────────────────────┐
│ SUMMARY                                             │
│                                                     │
│ CRITICAL: <n>  HIGH: <n>  MEDIUM: <n>  LOW: <n>     │
│ Risk Score: <score>/10 (<LEVEL>)                    │
└─────────────────────────────────────────────────────┘

[STATIC ANALYSIS]  (if applicable)
──────────────────
  <for each finding, sorted by severity>
  [<SEVERITY>] <Rule ID>  Line <N>
    Code:   <matched line excerpt>
    Risk:   <description>
    Action: <recommended fix>

[DYNAMIC ANALYSIS]  (if applicable)
──────────────────
  Sandbox ID: <sandbox-id>
  Duration:   <N>s
  Exit Code:  <code>

  Network Activity:
    <for each finding>
    [<icon>] <description>
        Detail: <connection info>

  File Activity:
    <for each finding>
    [<icon>] <description>
        Path: <file path>
        Event: <create|write|remove|rename|chmod>

  Process Activity:
    <for each finding>
    [<icon>] <description>
        Process: <cmd> (PID <pid>)

  Resource Usage:
    CPU:    <peak>% (avg <avg>%)
    Memory: <peak>MB / <total>MB
    Disk:   <delta>MB change

[RECOMMENDATIONS]
──────────────────
  <numbered list of actionable recommendations>

════════════════════════════════════════════════════════
  VERDICT: <SAFE / CAUTION / UNSAFE / DANGEROUS>
════════════════════════════════════════════════════════
```

---

## Icons

| Icon | Meaning |
|------|---------|
| `[!]` | CRITICAL finding |
| `[▲]` | HIGH finding |
| `[△]` | MEDIUM finding |
| `[·]` | LOW finding |
| `[✓]` | Expected/normal behavior |

---

## Risk Score

```
score = 0
For each finding:
  CRITICAL: +3.0
  HIGH:     +1.5
  MEDIUM:   +0.5
  LOW:      +0.1
score = min(score, 10.0)
```

## Verdict Thresholds

| Score Range | Verdict | Meaning |
|-------------|---------|---------|
| 0.0 - 2.0 | **SAFE** | No significant findings |
| 2.1 - 5.0 | **CAUTION** | Some concerns, review recommended |
| 5.1 - 8.0 | **UNSAFE** | Serious issues found, do not use without fixes |
| 8.1 - 10.0 | **DANGEROUS** | Critical threats detected, do not use |
