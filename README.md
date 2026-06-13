# piggy-console

> A zero-dependency, self-hosted server console & homelab dashboard.
> 零依赖、单文件后端的自托管服务器控制台 / Homelab 仪表盘。

![dashboard](docs/screenshots/dashboard-light.png)

**piggy-console** is a personal server console that shows everything about your VPS / homelab on one page — live host metrics, Docker containers, service health, TLS certificate expiry, weather and market data — plus a bookmark launcher with a ⌘K command palette.

It is deliberately boring in the best way:

- **Backend: one file, pure Python stdlib.** No pip install, no venv, no framework. `python3 dash_server.py` is the whole deployment.
- **Frontend: no build step.** Vanilla JS + CSS, no node_modules, no bundler. Edit `data.js`, refresh, done.
- **Degrades gracefully.** If the backend is unreachable the page falls back to demo data and clearly labels itself `DEMO`. Your bookmarks and service links keep working.

## Features

| Panel | What it shows | Source |
|---|---|---|
| 🖥️ Host | CPU / RAM / disk / load / net with 40-point sparklines | `/proc`, `df`, background sampler thread |
| 🐳 Containers | Per-container state, CPU%, memory | `docker ps` + `docker stats` |
| 🩺 Services | End-to-end health & latency of your public URLs (probed through your reverse proxy / CDN, so it measures what *users* see) | concurrent `HEAD` probes |
| 🔐 Certificates | Days until TLS expiry for each subdomain, sorted by urgency | `ssl` handshake |
| 🌤️ Weather | Current + 24 h hourly forecast | [met.no](https://api.met.no) (free, no key) |
| 📈 Markets | Indices & commodities with 1-month daily history | Yahoo Finance chart API (free, no key) |
| 📚 Bookmarks | Grouped launcher for all your sites | pure front-end config |
| ⌨️ Command palette | `⌘K` fuzzy search across services + bookmarks | front-end |

Light & dark themes, fully responsive, auto-refreshes every 30 s.

| | |
|---|---|
| ![dark](docs/screenshots/dashboard-dark.png) | ![services](docs/screenshots/services.png) |

![markets](docs/screenshots/markets.png)

## Architecture

```
┌────────────────────────── browser ──────────────────────────┐
│  index.html + styles.css + app.js   (vanilla JS, no build)  │
│  data.js  →  window.DASH (fallback) + DASH_BRAND + BOOKMARKS│
│        fetch /api/snapshot.json every 30 s ──────────┐      │
└──────────────────────────────────────────────────────┼──────┘
                                                       ▼
┌───────────────────── dash_server.py (stdlib) ───────────────┐
│  static file server  +  GET /api/snapshot.json (cached)     │
│  snapshot_worker thread rebuilds every 30 s:                │
│    /proc · docker CLI · URL probes · ssl certs              │
│    met.no weather · Yahoo Finance (each with try/except)    │
│  sampler thread: CPU/RAM/NET sparkline history              │
└─────────────────────────────────────────────────────────────┘
```

The snapshot is built in a background thread and served from memory, so `/api/snapshot.json` responds in ~1 ms regardless of how slow the upstream sources are.

## Quick start

### Demo mode (any OS, 10 seconds)

The repo ships with a fake `api/snapshot.json`, so any static server shows a fully rendered dashboard:

```bash
git clone https://github.com/piggyzenghz/piggy-console.git
cd piggy-console
python3 -m http.server 3920
# open http://localhost:3920
```

### Production (Linux host)

1. **Configure the backend** — edit the `CONFIG` section at the top of `dash_server.py`:
   - `DOMAIN`, `SERVICES_CFG` (your services & public URLs)
   - `CERT_DOMAINS` (subdomains to watch for TLS expiry)
   - `NODE_NAME / NODE_PROVIDER / NODE_IP` (display only)
   - `WEATHER_LAT / WEATHER_LON / WEATHER_CITY`, `MARKET_CFG`
   - `CONTACT` (met.no asks for a contact address in the User-Agent)

2. **Configure the frontend** — edit `data.js`:
   - `DASH_BRAND` (your name, greeting, optional logo)
   - `SERVICES` fallback list (keep it aligned with `SERVICES_CFG`)
   - `BOOKMARKS`, `QUICK_ACCESS`

3. **Run it**:

   ```bash
   DASH_PORT=3020 python3 dash_server.py
   ```

4. **Keep it running** — install the systemd unit:

   ```bash
   sudo cp deploy/dash.service /etc/systemd/system/
   sudo systemctl enable --now dash
   ```

5. **Expose it** behind your reverse proxy (Caddy / nginx) or a Cloudflare Tunnel pointing at `127.0.0.1:3020`. The dashboard is a window into your whole infrastructure — put authentication (e.g. Cloudflare Access, basic auth) in front of it.

> The backend reads `/proc` and the `docker` CLI, so it must run on the Linux host it monitors. The frontend (demo mode) runs anywhere.

## Configuration notes

- **Cache busting** — if you serve through Cloudflare or another CDN, `.js`/`.css` may be edge-cached for hours regardless of origin headers. Whenever you edit `data.js`, `app.js` or `styles.css`, bump the version query in `index.html` (`data.js?v=2` → `?v=3`). HTML itself is typically not cached, so this is enough — no manual purge needed.
- **Adding a service** — add one line to `SERVICES_CFG` in `dash_server.py` (and the mirror entry in `data.js` so links work even when the API is down). `mono` + `color` render a fallback monogram tile; `icon` is optional.
- **Services with a secret path** (admin panels with a `webBasePath` etc.) — the `url` is what the probe hits *and* what the tile links to, so it must include the full path. Keep in mind it is then visible to anyone who can view the dashboard.
- **Latency thresholds** — a probe under 1500 ms counts as `ok`, anything slower as `warn`, no response as `bad`. Tune in `get_services()`.

## FAQ

**Why not Glance / Homepage / Dashy / Homarr?**
They're great. This exists because I wanted (a) a backend with literally zero dependencies that I can read in one sitting, (b) end-to-end probes through the CDN rather than localhost port checks, and (c) market data with real history charts. If you want plugin ecosystems, use the big ones.

**Does it support multiple hosts?**
Not yet — it's a single-node console by design. PRs welcome.

**Is the UI English?**
The UI is currently Chinese-first (labels like 服务/导航/市场 with English subtitles). An i18n pass is on the roadmap.

## License

[MIT](LICENSE)
