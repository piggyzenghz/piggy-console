#!/usr/bin/env python3
"""
piggy-console — 控制台仪表盘聚合后端 (零依赖 · pure stdlib)
Zero-dependency aggregation backend for the console dashboard.

- 静态托管前端 / serves the static frontend
- GET /api/snapshot.json : 实时聚合主机/容器/服务/证书/天气/行情
  live aggregate of host / docker / services / TLS certs / weather / markets,
  shaped to match window.DASH in data.js
- 后台线程持续采样 CPU/RAM/NET 维护 sparkline 历史
  background thread keeps CPU/RAM/NET sparkline history

部署 / deploy: run under systemd on a Linux host, bind 127.0.0.1:<port>,
expose via your reverse proxy or Cloudflare Tunnel.

⚙️ 把下面 "CONFIG" 区改成你自己的服务清单和域名。
   Edit the CONFIG section below with your own services and domain.
"""
import json, os, re, ssl, socket, subprocess, threading, time, urllib.request, datetime
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# ============================ CONFIG ============================
PORT = int(os.environ.get("DASH_PORT", "3020"))
HERE = os.path.dirname(os.path.abspath(__file__))
DOMAIN = "example.com"                  # 你的根域名 / your root domain

# 主机标识（仅展示用）/ host identity (display only)
NODE_NAME = "MY-NODE-01"
NODE_PROVIDER = "Self-hosted VPS"
NODE_IP = "x.x.x.x"                     # 展示用，可打码 / display only, mask as you like

# met.no 天气 API 要求 UA 里带联系方式 / met.no requires a contact in the UA
CONTACT = "you@example.com"

# ---- 服务清单：url 为公网地址，探测经反代真实往返 ----
# ---- service list: public URLs, probed end-to-end through your proxy ----
SERVICES_CFG = [
    {"name": "Open WebUI",  "tag": "AI Chat",    "port": 3012, "url": f"https://chat.{DOMAIN}",     "mono": "OI",  "color": "#6366f1"},
    {"name": "Vaultwarden", "tag": "密码库",     "port": 3013, "url": f"https://vault.{DOMAIN}",    "mono": "V",   "color": "#2563eb"},
    {"name": "Karakeep",    "tag": "稍后读",     "port": 3000, "url": f"https://bookmark.{DOMAIN}", "mono": "K",   "color": "#0ea5e9"},
    {"name": "Miniflux",    "tag": "RSS 阅读",   "port": 3015, "url": f"https://reader.{DOMAIN}",   "mono": "M",   "color": "#1f2937"},
    {"name": "Stirling PDF","tag": "PDF 工具",   "port": 3016, "url": f"https://pdf.{DOMAIN}",      "mono": "PDF", "color": "#ef4444"},
    {"name": "SearXNG",     "tag": "元搜索",     "port": 3017, "url": f"https://search.{DOMAIN}",   "mono": "S",   "color": "#3b82f6"},
    {"name": "Uptime Kuma", "tag": "监控",       "port": 3001, "url": f"https://uptime.{DOMAIN}",   "mono": "U",   "color": "#22c55e"},
    {"name": "Beszel",      "tag": "监控",       "port": 8090, "url": f"https://status.{DOMAIN}",   "mono": "B",   "color": "#16a34a"},
    {"name": "Dockge",      "tag": "容器管理",   "port": 5001, "url": f"https://dockge.{DOMAIN}",   "mono": "D",   "color": "#0ea5e9"},
    {"name": "Seafile",     "tag": "网盘",       "port": 3018, "url": f"https://files.{DOMAIN}",    "mono": "SF",  "color": "#f59e0b"},
]
# 要监控证书到期的子域 / subdomains whose TLS expiry you want to watch
CERT_DOMAINS = ["chat", "vault", "bookmark", "reader", "pdf", "search",
                "uptime", "status", "dockge", "files"]
# 天气坐标 / weather location (Open-Meteo style lat/lon + display name)
WEATHER_LAT, WEATHER_LON, WEATHER_CITY = 39.90, 116.40, "北京"
# 行情：腾讯财经 qt.gtimg.cn 代码 -> 展示
MARKET_CFG = [
    {"q": "^DJI",      "name": "道琼斯",     "sym": "DOW",     "cls": "idx"},
    {"q": "^GSPC",     "name": "标普 500",   "sym": "S&P 500", "cls": "idx"},
    {"q": "^IXIC",     "name": "纳斯达克",   "sym": "NASDAQ",  "cls": "idx"},
    {"q": "000001.SS", "name": "上证指数",   "sym": "SSE",     "cls": "idx"},
    {"q": "^HSI",      "name": "恒生指数",   "sym": "HSI",     "cls": "idx"},
    {"q": "GC=F",      "name": "黄金",       "sym": "XAU/USD", "cls": "cmd"},
    {"q": "CL=F",      "name": "WTI 原油",   "sym": "CL",      "cls": "cmd"},
    {"q": "BZ=F",      "name": "布伦特原油", "sym": "BRENT",   "cls": "cmd"},
]

# ---- 后台采样：CPU / RAM / NET 历史 ----
HIST_LEN = 40
_hist = {"cpu": deque([0]*HIST_LEN, maxlen=HIST_LEN),
         "ram": deque([0]*HIST_LEN, maxlen=HIST_LEN),
         "net": deque([0]*HIST_LEN, maxlen=HIST_LEN)}
_live = {"cpu": 0.0, "ramUsed": 0.0, "netUp": 0.0, "netDown": 0.0}
_lock = threading.Lock()


def _read_cpu_idle_total():
    with open("/proc/stat") as f:
        parts = f.readline().split()[1:]
    vals = list(map(int, parts))
    idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
    return idle, sum(vals)


def _read_net_bytes():
    rx = tx = 0
    with open("/proc/net/dev") as f:
        for line in f.readlines()[2:]:
            iface, data = line.split(":", 1)
            if iface.strip() in ("lo",):
                continue
            d = data.split()
            rx += int(d[0]); tx += int(d[8])
    return rx, tx


def _read_ram_used_gb():
    info = {}
    with open("/proc/meminfo") as f:
        for line in f:
            k, v = line.split(":")
            info[k] = int(v.strip().split()[0])  # kB
    total = info["MemTotal"]; avail = info.get("MemAvailable", info["MemFree"])
    return round((total - avail) / 1024 / 1024, 2)


def sampler():
    last_idle, last_total = _read_cpu_idle_total()
    last_rx, last_tx = _read_net_bytes()
    last_t = time.time()
    while True:
        time.sleep(8)
        try:
            idle, total = _read_cpu_idle_total()
            didle, dtotal = idle - last_idle, total - last_total
            cpu = round(100 * (1 - didle / dtotal), 1) if dtotal > 0 else 0
            last_idle, last_total = idle, total

            rx, tx = _read_net_bytes()
            now = time.time(); dt = now - last_t or 1
            net_down = round((rx - last_rx) / dt / 1024 / 1024, 2)
            net_up = round((tx - last_tx) / dt / 1024 / 1024, 2)
            last_rx, last_tx, last_t = rx, tx, now

            ram = _read_ram_used_gb()
            with _lock:
                _live.update({"cpu": max(0, cpu), "ramUsed": ram,
                              "netUp": max(0, net_up), "netDown": max(0, net_down)})
                _hist["cpu"].append(max(0, cpu))
                _hist["ram"].append(ram)
                _hist["net"].append(max(0, net_down))
        except Exception:
            pass


# ---- 各数据源 ----
def get_host():
    try:
        with open("/proc/uptime") as f:
            up = float(f.read().split()[0])
        days = int(up // 86400); hrs = int((up % 86400) // 3600); mins = int((up % 3600) // 60)
        with open("/proc/loadavg") as f:
            load = [float(x) for x in f.read().split()[:3]]
        df = subprocess.run(["df", "-BG", "/"], capture_output=True, text=True, timeout=5).stdout.splitlines()[1].split()
        disk_total = int(df[1].rstrip("G")); disk_used = int(df[2].rstrip("G"))
        with open("/proc/meminfo") as f:
            ram_total = round(int(f.readline().split()[1]) / 1024 / 1024)
        cores = os.cpu_count()
        try:
            kernel = subprocess.run(["uname", "-r"], capture_output=True, text=True, timeout=3).stdout.strip()
        except Exception:
            kernel = ""
        with _lock:
            live = dict(_live); hist = {k: list(v) for k, v in _hist.items()}
        return {
            "name": NODE_NAME, "provider": NODE_PROVIDER,
            "ip": NODE_IP, "os": "Ubuntu 24.04 LTS", "kernel": kernel,
            "uptimeDays": days, "uptimeText": f"{days}d {hrs}h {mins:02d}m",
            "cores": cores, "ramTotal": ram_total, "diskTotal": disk_total,
            "cpu": round(live["cpu"]), "ramUsed": live["ramUsed"], "diskUsed": disk_used,
            "load": load, "netUp": live["netUp"], "netDown": live["netDown"], "temp": 0,
            "cpuHist": hist["cpu"], "ramHist": hist["ram"], "netHist": hist["net"],
        }
    except Exception as e:
        return None


def probe_url(url):
    """探公网域名(经 CF)，返回 (在线, 真实往返毫秒)。响应任何状态码即视为在线。"""
    t0 = time.time()
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "dash-probe/1.0"})
        urllib.request.urlopen(req, timeout=8, context=ctx)
        return True, int((time.time() - t0) * 1000)
    except urllib.error.HTTPError:
        return True, int((time.time() - t0) * 1000)   # 3xx/401/403/405 等也算在线
    except Exception:
        return False, 0


def get_services():
    from concurrent.futures import ThreadPoolExecutor

    def one(s):
        ok, lat = probe_url(s["url"])
        status = "ok" if (ok and lat < 1500) else ("warn" if ok else "bad")
        return {"name": s["name"], "tag": s["tag"], "url": s["url"], "status": status,
                "latency": lat, "mono": s["mono"], "color": s["color"], "icon": s.get("icon")}

    with ThreadPoolExecutor(max_workers=12) as ex:
        return list(ex.map(one, SERVICES_CFG))


def get_containers():
    try:
        ps = subprocess.run(["docker", "ps", "-a", "--format", "{{.Names}}|{{.State}}"],
                            capture_output=True, text=True, timeout=8).stdout.strip().splitlines()
        states = {}
        for line in ps:
            name, state = line.split("|", 1)
            states[name] = state
        stats = subprocess.run(["docker", "stats", "--no-stream", "--format", "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}"],
                              capture_output=True, text=True, timeout=12).stdout.strip().splitlines()
        out = []
        seen = set()
        for line in stats:
            name, cpu, mem = line.split("|")
            seen.add(name)
            cpu_v = float(cpu.rstrip("%")) if cpu.rstrip("%") else 0
            mem_v = mem.split("/")[0].strip()
            m = re.match(r"([\d.]+)([A-Za-z]+)", mem_v)
            mb = 0
            if m:
                n, u = float(m.group(1)), m.group(2).lower()
                mb = round(n * 1024 if u.startswith("g") else (n if u.startswith("m") else n / 1024))
            out.append({"name": name, "state": states.get(name, "running"), "cpu": round(cpu_v, 1), "mem": mb})
        for name, state in states.items():
            if name not in seen:
                out.append({"name": name, "state": state, "cpu": 0, "mem": 0})
        out.sort(key=lambda x: x["name"])
        return out
    except Exception:
        return None


def get_certs():
    ts, val = _cache.get("certs", (0, None))
    if time.time() - ts < 3600 and val:   # 证书天数缓存 1 小时
        return val
    out = []
    for sub in CERT_DOMAINS:
        host = f"{sub}.{DOMAIN}"
        try:
            ctx = ssl.create_default_context()
            with ctx.wrap_socket(socket.create_connection((host, 443), timeout=6), server_hostname=host) as ss:
                cert = ss.getpeercert()
            exp = datetime.datetime.strptime(cert["notAfter"], "%b %d %H:%M:%S %Y %Z")
            days = (exp - datetime.datetime.utcnow()).days
            issuer = dict(x[0] for x in cert.get("issuer", []))
            org = issuer.get("organizationName", "")
            iss = "Let's Encrypt" if "Let's Encrypt" in org else ("Google Trust" if "Google" in org else (org or "—"))
            out.append({"domain": host, "days": days, "issuer": iss})
        except Exception:
            continue
    out.sort(key=lambda x: x["days"])
    result = out or None
    _cache["certs"] = (time.time(), result)
    return result


_cache = {"weather": (0, None), "markets": (0, None)}
_mkt_hist = {}  # sym -> deque(32) 价格历史，给 sparkline


def get_weather():
    # 天气源 = 挪威气象局 met.no（免费免 key，要求 UA 带联系方式）/ weather via met.no (free, no key)
    ts, val = _cache["weather"]
    if time.time() - ts < 1800 and val:
        return val
    try:
        url = f"https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={WEATHER_LAT}&lon={WEATHER_LON}"
        req = urllib.request.Request(url, headers={"User-Agent": f"piggy-console/1.0 {CONTACT}"})
        with urllib.request.urlopen(req, timeout=8) as r:
            d = json.load(r)
        series = d["properties"]["timeseries"][:24]   # 前 24 点 = 逐小时
        if not series:
            return None
        cur = series[0]["data"]["instant"]["details"]
        nxt = series[0]["data"].get("next_1_hours") or series[0]["data"].get("next_6_hours") or {}
        sym = (nxt.get("summary") or {}).get("symbol_code", "")
        base = sym.split("_")[0]
        sym_map = {"clearsky": ("Clear", "晴"), "fair": ("Fair", "晴"), "partlycloudy": ("Partly Cloudy", "多云"),
                   "cloudy": ("Overcast", "阴"), "fog": ("Fog", "雾"),
                   "lightrain": ("Light Rain", "小雨"), "rain": ("Rain", "中雨"), "heavyrain": ("Heavy Rain", "大雨"),
                   "lightrainshowers": ("Showers", "阵雨"), "rainshowers": ("Showers", "阵雨"),
                   "heavyrainshowers": ("Showers", "强阵雨"), "sleet": ("Sleet", "雨夹雪"),
                   "lightsnow": ("Snow", "小雪"), "snow": ("Snow", "雪"), "heavysnow": ("Snow", "大雪")}
        if "thunder" in base:
            cond, condCN = "Thunderstorm", "雷雨"
        else:
            cond, condCN = sym_map.get(base, ("Rain", "雨") if "rain" in base else ("—", "—"))
        temps = [s["data"]["instant"]["details"].get("air_temperature", 0) for s in series]
        hours = []
        for i in range(0, len(series), 2):
            t_utc = datetime.datetime.strptime(series[i]["time"], "%Y-%m-%dT%H:%M:%SZ")
            lh = (t_utc + datetime.timedelta(hours=8)).hour   # 东八区
            hours.append({"t": f"{lh:02d}", "c": round(temps[i])})
        val = {"city": WEATHER_CITY, "cond": cond, "condCN": condCN,
               "temp": round(cur.get("air_temperature", 0)),
               "feels": round(cur.get("air_temperature", 0)),
               "hi": round(max(temps)), "lo": round(min(temps)),
               "humidity": round(cur.get("relative_humidity", 0)),
               "wind": round(cur.get("wind_speed", 0) * 3.6),   # m/s -> km/h
               "hours": hours}
        _cache["weather"] = (time.time(), val)
        return val
    except Exception:
        return None


def _fetch_yahoo(m):
    import urllib.parse
    sym = urllib.parse.quote(m["q"], safe="")
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=1mo&interval=1d"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        d = json.load(urllib.request.urlopen(req, timeout=10))
        r = d["chart"]["result"][0]
        meta = r["meta"]
        price = meta.get("regularMarketPrice")
        closes = [c for c in r["indicators"]["quote"][0]["close"] if c is not None]
        if price is None:
            return None
        # 昨收：优先历史序列倒数第二个点（闭市时 closes[-1]=今收=price，[-2]=昨收）
        prev = closes[-2] if len(closes) >= 2 else (meta.get("chartPreviousClose") or price)
        chg = round((price - prev) / prev * 100, 2) if prev else 0
        hist = [round(c, 2) for c in closes[-30:]] or [round(price, 2)] * 8
        return {"name": m["name"], "sym": m["sym"], "price": round(price, 2),
                "chg": chg, "cls": m["cls"], "hist": hist}
    except Exception:
        return None


def get_markets():
    ts, val = _cache["markets"]
    if time.time() - ts < 300 and val:   # 行情缓存 5 分钟
        return val
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=8) as ex:
        out = [r for r in ex.map(_fetch_yahoo, MARKET_CFG) if r]
    if out:
        _cache["markets"] = (time.time(), out)
        return out
    return None


def get_uptime(services):
    monitors, events = [], []
    for s in services:
        st = s["status"]
        up = 100.0 if st == "ok" else (99.2 if st == "warn" else 96.0)
        days = [1] * 30 if st == "ok" else ([1] * 29 + [0.5] if st == "warn" else [1] * 29 + [0])
        monitors.append({"name": s["name"], "up": up, "days": days})
        if st != "ok":
            events.append({"svc": s["name"], "type": "warn" if st == "warn" else "bad",
                           "msg": "响应慢/需授权" if st == "warn" else "探测无响应", "ago": "刚刚"})
    overall = round(sum(m["up"] for m in monitors) / len(monitors), 2) if monitors else 100.0
    if not events:
        events = [{"svc": "系统", "type": "ok", "msg": "所有服务探测正常", "ago": "刚刚"}]
    return {"overall": overall, "monitors": monitors, "events": events[:6]}


def build_snapshot():
    snap = {}
    try:
        services = get_services()           # 先探测服务
        snap["SERVICES"] = services
        snap["UPTIME"] = get_uptime(services)  # 可用率基于实时探测
    except Exception:
        pass
    for key, fn in [("HOST", get_host), ("CONTAINERS", get_containers),
                    ("CERTS", get_certs), ("WEATHER", get_weather), ("MARKETS", get_markets)]:
        try:
            v = fn()
            if v is not None:
                snap[key] = v
        except Exception:
            pass
    return snap


_snapshot = {}


def snapshot_worker():
    global _snapshot
    while True:
        try:
            _snapshot = build_snapshot()
        except Exception:
            pass
        time.sleep(30)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/api/snapshot.json":
            body = json.dumps(_snapshot or build_snapshot()).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/healthz":
            self.send_response(200); self.end_headers(); self.wfile.write(b"ok"); return
        # 静态文件
        rel = path.lstrip("/") or "index.html"
        fp = os.path.normpath(os.path.join(HERE, rel))
        if not fp.startswith(HERE) or not os.path.isfile(fp):
            self.send_response(404); self.end_headers(); return
        ctype = ({"html": "text/html", "css": "text/css", "js": "application/javascript",
                  "jsx": "text/babel", "json": "application/json", "svg": "image/svg+xml",
                  "png": "image/png", "ico": "image/x-icon", "webp": "image/webp"}
                 .get(fp.rsplit(".", 1)[-1], "text/plain")) + "; charset=utf-8"
        with open(fp, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        _ext = fp.rsplit(".", 1)[-1]
        self.send_header("Cache-Control",
                         "public, max-age=86400" if _ext in ("svg", "png", "ico", "webp")
                         else "no-store, no-cache, must-revalidate")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    threading.Thread(target=sampler, daemon=True).start()
    threading.Thread(target=snapshot_worker, daemon=True).start()
    print(f"dash_server on 127.0.0.1:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
