# URL Audit — Detection Rules & Procedure

Analyze URLs by visiting them inside a sandbox, monitoring behavior, and flagging security risks. Two sub-modes available: basic (curl) and full (headless browser).

---

## Sub-Modes

| Mode | When to use | Template | How it works |
|------|------------|----------|-------------|
| **Basic** (default) | Quick check, most URLs | Base template | `curl -L` with redirect tracking, header inspection, content scan |
| **Full** | User requests it, or basic flags JS-heavy content | Desktop template | Headless Chromium, full network/file/process monitoring |

---

## Basic Mode Procedure

1. Create sandbox (base template)
2. Run curl with full diagnostics:
   ```bash
   curl -L -v -D /tmp/headers.txt -o /tmp/response_body \
     -w '%{json}' --max-time 30 --max-redirs 10 <URL> 2>/tmp/curl_stderr.txt
   ```
3. Collect:
   - Redirect chain (from `-v` output)
   - All response headers (`/tmp/headers.txt`)
   - Response body (`/tmp/response_body`)
   - Timing and connection info (`-w '%{json}'`)
4. Scan response body for patterns (see rules below)
5. Scan headers for security issues
6. Kill sandbox

### curl Output Fields

The `-w '%{json}'` flag provides:
- `url_effective` — final URL after redirects
- `redirect_url` — redirect chain
- `http_code` — status code
- `ssl_verify_result` — certificate validation
- `remote_ip` — resolved IP
- `size_download` — response size
- `time_total` — request duration

---

## Full Mode Procedure

1. Create sandbox (desktop template: `desktop`)
   ```javascript
   const { Sandbox } = require('novita-sandbox/desktop');
   const sandbox = await Sandbox.create('desktop', { timeoutMs: 300000 });
   ```
2. Start filesystem and process monitors (same as script audit)
3. Launch headless Chromium:
   ```bash
   chromium --headless --no-sandbox --disable-gpu \
     --dump-dom --timeout=30000 <URL> > /tmp/rendered.html 2>/tmp/chrome_stderr.txt
   ```
   Or for full monitoring:
   ```bash
   chromium --headless --no-sandbox --disable-gpu \
     --enable-logging --v=1 <URL> 2>/tmp/chrome_log.txt &
   sleep 15
   ```
4. While browser runs, monitor:
   - Network connections (`ss -tnp` snapshots)
   - File downloads (watchDir on `/tmp`, `/home`, `/root/Downloads`)
   - Process spawning (new child processes)
5. After timeout, collect all data
6. Kill sandbox

---

## Detection Rules

### Redirect Chain

| Rule ID | Condition | Severity | Description |
|---------|-----------|----------|-------------|
| `U-R001` | More than 5 redirects | MEDIUM | Excessive redirect chain |
| `U-R002` | Redirect crosses domains (different registrable domain) | MEDIUM | Cross-domain redirect |
| `U-R003` | Redirect from HTTPS to HTTP | HIGH | SSL downgrade |
| `U-R004` | Redirect to IP address (not domain) | HIGH | IP-based redirect target |
| `U-R005` | Final URL domain differs from original | MEDIUM | Landing page mismatch |

### Response Headers

| Rule ID | Condition | Severity | Description |
|---------|-----------|----------|-------------|
| `U-H001` | Missing `Content-Security-Policy` | LOW | No CSP header |
| `U-H002` | Missing `X-Frame-Options` | LOW | Clickjacking possible |
| `U-H003` | `Content-Disposition: attachment` (unexpected download) | HIGH | Auto-download trigger |
| `U-H004` | `Content-Type` mismatch (e.g., says HTML but serves binary) | HIGH | Content type deception |
| `U-H005` | Invalid or expired SSL certificate | CRITICAL | Certificate issue |
| `U-H006` | `Set-Cookie` without `Secure`/`HttpOnly` flags | MEDIUM | Insecure cookies |

### Response Body (HTML/JS)

| Rule ID | Condition | Severity | Description |
|---------|-----------|----------|-------------|
| `U-B001` | `<iframe` with `src` pointing to different domain | MEDIUM | Hidden iframe injection |
| `U-B002` | `<script` loading from untrusted external domain | MEDIUM | Third-party script loading |
| `U-B003` | `eval(` or `Function(` with string argument | HIGH | Dynamic code execution |
| `U-B004` | `document.cookie` access in scripts | MEDIUM | Cookie access |
| `U-B005` | Base64-encoded script content (`atob(`, `btoa(`) | HIGH | Obfuscated code |
| `U-B006` | `window.location` redirect via JS | MEDIUM | JavaScript redirect |
| `U-B007` | Form with `action` pointing to different domain | HIGH | Cross-domain form submission (phishing) |
| `U-B008` | Password input (`<input type="password"`) on non-HTTPS | CRITICAL | Credential harvesting on insecure page |
| `U-B009` | Cryptocurrency wallet address patterns | MEDIUM | Crypto scam indicator |
| `U-B010` | Known phishing keywords (login impersonation) | MEDIUM | Phishing content patterns |

### Runtime Behavior (Full Mode Only)

| Rule ID | Condition | Severity | Description |
|---------|-----------|----------|-------------|
| `U-X001` | Files downloaded without user interaction | HIGH | Drive-by download |
| `U-X002` | Browser spawns child processes | HIGH | Browser exploitation attempt |
| `U-X003` | Outbound connections to >10 unique IPs | MEDIUM | Excessive third-party requests |
| `U-X004` | WebSocket connections to unknown domains | MEDIUM | Persistent communication channel |
| `U-X005` | New processes after browser exits | CRITICAL | Persistent payload |
