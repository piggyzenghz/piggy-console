/* ============ DASH 配置层 / config layer ============
   - window.DASH_BRAND : 品牌（owner 名 / 问候语 / logo）— 改成你自己的
   - window.DASH       : 数据 fallback（被 /api/snapshot.json 实时覆盖）
   - BOOKMARKS         : 纯前端书签导航（后端不提供）
   - DASH_CONFIG       : 聚合端点 + 轮询间隔
   加书签 / 改服务清单 → 只动这个文件，改完 bump index.html 里 data.js?v=N
   （CF/CDN 会缓存 .js，版本 query 是强制刷新的开关）
====================================== */
(function () {
  // ---- 品牌 / branding（改成你自己的）----
  window.DASH_BRAND = {
    owner: "admin",                 // 顶栏右上角用户名
    greeting: "欢迎回来！",          // 首页问候语
    logo: "",                       // 自定义 logo 路径（如 /icons/logo.png），留空用默认图标
  };

  function spark(n, base, amp, seed) {
    let s = seed || 1, out = [], v = base;
    for (let i = 0; i < n; i++) {
      s = (s * 9301 + 49297) % 233280;
      v += (s / 233280 - 0.5) * amp;
      v = Math.max(base - amp * 2, Math.min(base + amp * 2, v));
      out.push(+v.toFixed(2));
    }
    return out;
  }

  // ---- fallback：仅在后端快照不可达时显示（顶栏会标"演示数据"） ----
  const HOST = {
    name: "MY-NODE-01", provider: "Self-hosted VPS",
    ip: "x.x.x.x", os: "Ubuntu 24.04 LTS", kernel: "6.8.0",
    uptimeDays: 0, uptimeText: "—", cores: 4, ramTotal: 24, diskTotal: 192,
    cpu: 0, ramUsed: 0, diskUsed: 0, load: [0, 0, 0],
    netUp: 0, netDown: 0, temp: 0,
    cpuHist: spark(40, 8, 5, 7), ramHist: spark(40, 6, 2, 13), netHist: spark(40, 3, 2, 21),
  };

  // 服务清单（与 dash_server.py 的 SERVICES_CFG 对齐）：API 挂掉时导航跳转依然可用
  const SERVICES = [
    { name: "Open WebUI", tag: "AI Chat", url: "https://chat.example.com", status: "ok", latency: 0, mono: "OI", color: "#6366f1" },
    { name: "Vaultwarden", tag: "密码库", url: "https://vault.example.com", status: "ok", latency: 0, mono: "V", color: "#2563eb" },
    { name: "Karakeep", tag: "稍后读", url: "https://bookmark.example.com", status: "ok", latency: 0, mono: "K", color: "#0ea5e9" },
    { name: "Miniflux", tag: "RSS 阅读", url: "https://reader.example.com", status: "ok", latency: 0, mono: "M", color: "#1f2937" },
    { name: "Stirling PDF", tag: "PDF 工具", url: "https://pdf.example.com", status: "ok", latency: 0, mono: "PDF", color: "#ef4444" },
    { name: "SearXNG", tag: "元搜索", url: "https://search.example.com", status: "ok", latency: 0, mono: "S", color: "#3b82f6" },
    { name: "Uptime Kuma", tag: "监控", url: "https://uptime.example.com", status: "ok", latency: 0, mono: "U", color: "#22c55e" },
    { name: "Beszel", tag: "监控", url: "https://status.example.com", status: "ok", latency: 0, mono: "B", color: "#16a34a" },
    { name: "Dockge", tag: "容器管理", url: "https://dockge.example.com", status: "ok", latency: 0, mono: "D", color: "#0ea5e9" },
    { name: "Seafile", tag: "网盘", url: "https://files.example.com", status: "ok", latency: 0, mono: "SF", color: "#f59e0b" },
  ];

  const CONTAINERS = [];   // 空 → 面板显示"等待快照"
  const CERTS = [];

  const MARKETS = [
    { name: "道琼斯", sym: "DOW", price: 0, chg: 0, cls: "idx", hist: spark(21, 100, 4, 14) },
    { name: "标普 500", sym: "S&P 500", price: 0, chg: 0, cls: "idx", hist: spark(21, 100, 4, 3) },
    { name: "纳斯达克", sym: "NASDAQ", price: 0, chg: 0, cls: "idx", hist: spark(21, 100, 4, 9) },
    { name: "上证指数", sym: "SSE", price: 0, chg: 0, cls: "idx", hist: spark(21, 100, 4, 5) },
    { name: "恒生指数", sym: "HSI", price: 0, chg: 0, cls: "idx", hist: spark(21, 100, 4, 11) },
    { name: "黄金", sym: "XAU/USD", price: 0, chg: 0, cls: "cmd", hist: spark(21, 100, 4, 2) },
    { name: "WTI 原油", sym: "CL", price: 0, chg: 0, cls: "cmd", hist: spark(21, 100, 4, 8) },
    { name: "布伦特原油", sym: "BRENT", price: 0, chg: 0, cls: "cmd", hist: spark(21, 100, 4, 17) },
  ];

  const WEATHER = {
    city: "北京", cond: "—", condCN: "—", temp: 0, feels: 0, hi: 0, lo: 0,
    humidity: 0, wind: 0,
    hours: Array.from({ length: 12 }, (_, i) => ({ t: String(i * 2).padStart(2, "0"), c: 0 })),
  };

  const UPTIME = { overall: 100, monitors: [], events: [] };

  // ---- 书签导航（纯前端配置，按需增删） ----
  const BOOKMARKS = [
    {
      group: "AI", links: [
        { name: "Claude", mono: "C", color: "#d97757", url: "https://claude.ai" },
        { name: "ChatGPT", mono: "G", color: "#10a37f", url: "https://chatgpt.com" },
        { name: "Gemini", mono: "G", color: "#4285f4", url: "https://gemini.google.com" },
        { name: "Grok", mono: "X", color: "#111827", url: "https://grok.com" },
        { name: "DeepSeek", mono: "D", color: "#4d6bfe", url: "https://chat.deepseek.com" },
      ]
    },
    {
      group: "常用", links: [
        { name: "Google", mono: "G", color: "#4285f4", url: "https://www.google.com" },
        { name: "Gmail", mono: "M", color: "#ea4335", url: "https://mail.google.com" },
        { name: "YouTube", mono: "▶", color: "#ff0000", url: "https://www.youtube.com" },
        { name: "GitHub", mono: "GH", color: "#111827", url: "https://github.com" },
        { name: "X", mono: "X", color: "#111827", url: "https://x.com" },
      ]
    },
    {
      group: "云 & 运维", links: [
        { name: "Cloudflare", mono: "CF", color: "#f38020", url: "https://dash.cloudflare.com" },
        { name: "Oracle Cloud", mono: "O", color: "#c74634", url: "https://cloud.oracle.com" },
        { name: "AWS", mono: "A", color: "#ff9900", url: "https://console.aws.amazon.com" },
      ]
    },
  ];

  // sidebar 快捷直达（按名字从 SERVICES 里挑）
  const QUICK_ACCESS = ["Open WebUI", "Vaultwarden", "Seafile", "Miniflux"];

  window.DASH = { HOST, SERVICES, CONTAINERS, MARKETS, WEATHER, BOOKMARKS, UPTIME, CERTS, QUICK_ACCESS, spark };

  // ---- 实时数据接入：/api/snapshot.json 覆盖同名字段，30s 轮询 ----
  window.DASH_CONFIG = { endpoint: "/api/snapshot.json", refreshMs: 30000 };
  window.DASH_META = { live: false, lastUpdated: null, error: null };

  function emit() { window.dispatchEvent(new CustomEvent("dash-data", { detail: window.DASH_META })); }

  function loadLive() {
    const ep = window.DASH_CONFIG.endpoint;
    if (!ep) return Promise.resolve();
    return fetch(ep, { cache: "no-store" })
      .then(r => r.ok ? r.json() : Promise.reject("HTTP " + r.status))
      .then(live => {
        Object.assign(window.DASH, live);
        window.DASH_META = { live: true, lastUpdated: new Date().toISOString(), error: null };
        emit();
      })
      .catch(err => {
        window.DASH_META = { live: false, lastUpdated: window.DASH_META.lastUpdated, error: String(err) };
        emit();
      });
  }
  window.DASH_loadLive = loadLive;

  if (window.DASH_CONFIG.endpoint) {
    loadLive();
    setInterval(loadLive, window.DASH_CONFIG.refreshMs);
  }
})();
