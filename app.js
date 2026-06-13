/* ============================================================
   PIGGY CONSOLE v3 · 渲染层（零依赖 vanilla JS）
   ScaleOps 工程蓝图风：sidebar + 点阵/waffle/胶囊/平滑曲线
   数据协议不变：window.DASH + /api/snapshot.json 30s 轮询
============================================================ */
(function () {
  "use strict";

  /* ---------------- helpers ---------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function safeColor(c) { return /^#[0-9a-fA-F]{3,8}$/.test(c || "") ? c : "#64748b"; }
  function fmtPrice(p) { return Number(p || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function pctOf(u, t) { return t ? Math.min(100, Math.round((u / t) * 100)) : 0; }
  const DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const D = () => window.DASH;
  const META = () => window.DASH_META || { live: false };

  /* ---------------- icons ---------------- */
  const IC = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    trend: '<path d="M3 17l5-6 4 3 6-8"/><path d="M21 21H3V3"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/>',
    ram: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 7v10M17 7v10"/>',
    pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    disk: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    box: '<path d="M21 8L12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.6 1.6A4 4 0 0 0 7 19z"/>',
    rain: '<path d="M17.5 14a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.6 1.6A4 4 0 0 0 7 14z"/><path d="M8 18v2M12 17v3M16 18v2"/>',
    zap: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5"/>',
    arrow: '<path d="M7 17 17 7M7 7h10v10"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    link: '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M21 3l-9 9"/>',
    cmd: '<path d="M9 9V6a3 3 0 1 0-3 3h3zm0 0v6m0-6h6m-6 6v3a3 3 0 1 1-3-3h3zm6-6h3a3 3 0 1 0-3-3v3zm0 0v6m0 0h3a3 3 0 1 1-3 3v-3z"/>',
  };
  function ic(name, size, sw) {
    return '<svg width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      (sw || 1.8) + '" stroke-linecap="round" stroke-linejoin="round">' + (IC[name] || "") + "</svg>";
  }
  function wxIc(condCN, size) {
    const c = condCN || "";
    if (/雷/.test(c)) return ic("zap", size);
    if (/雨/.test(c)) return ic("rain", size);
    if (/云|阴|雾/.test(c)) return ic("cloud", size);
    return ic("sun", size);
  }

  /* ---------------- 图形工厂 ---------------- */
  function smoothPts(data, w, h, padY) {
    const min = Math.min.apply(null, data), max = Math.max.apply(null, data), rng = max - min || 1;
    const px = i => (i / (data.length - 1)) * w;
    const py = v => h - padY - ((v - min) / rng) * (h - padY * 2);
    return data.map((v, i) => [px(i), py(v)]);
  }
  function smoothPath(pts) {
    if (pts.length < 2) return "";
    let d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      d += " C" + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + " " + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) +
        "," + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + " " + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) +
        "," + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return d;
  }

  // 点阵柱状图（黑卡 CPU）
  function dotMatrix(data, w, h, color) {
    const cols = (data || []).slice(-40);
    if (!cols.length) return "";
    const max = Math.max.apply(null, cols) || 1;
    const step = w / 40, rows = 7, rstep = (h - 6) / rows;
    let out = "";
    cols.forEach((v, i) => {
      const n = Math.max(1, Math.round((v / max) * rows));
      const op = (0.45 + (v / max) * 0.55).toFixed(2);
      for (let r = 0; r < n; r++) {
        out += '<circle cx="' + (i * step + step / 2).toFixed(1) + '" cy="' + (h - 4 - r * rstep).toFixed(1) + '" r="2.5" opacity="' + op + '"/>';
      }
    });
    return '<svg width="100%" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none"><g fill="' + color + '">' + out + "</g></svg>";
  }

  // 胶囊进度条（RAM）
  function pillBar(pct, n, w, h, onCol, offCol) {
    const gap = 4, bw = (w - gap * (n - 1)) / n, filled = Math.round((pct / 100) * n);
    let out = "";
    for (let i = 0; i < n; i++) {
      out += '<rect x="' + (i * (bw + gap)).toFixed(1) + '" y="0" width="' + bw.toFixed(1) + '" height="' + h + '" rx="' + Math.min(bw / 2, 5) + '" fill="' + (i < filled ? onCol : offCol) + '"/>';
    }
    return '<svg width="100%" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none">' + out + "</svg>";
  }

  // 方块矩阵（服务 / docker）
  function waffle(colors, cols, size, gap) {
    const rows = Math.ceil(colors.length / cols);
    const w = cols * (size + gap) - gap, h = rows * (size + gap) - gap;
    let out = "";
    colors.forEach((c, i) => {
      const x = (i % cols) * (size + gap), y = Math.floor(i / cols) * (size + gap);
      out += '<rect x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '" rx="' + Math.round(size * .27) + '" fill="' + c + '"/>';
    });
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '">' + out + "</svg>";
  }

  // 瀑布方块柱（磁盘）— 确定性伪波形
  function waffleCols(usedPct, totalCols, w, h, onCol, offCol) {
    const usedCols = Math.max(1, Math.round((usedPct / 100) * totalCols));
    const cell = 12, gap = 3.5, step = w / totalCols;
    let out = "";
    for (let i = 0; i < totalCols; i++) {
      const hgt = 2 + ((i * 7 + 3) % 5);
      const col = i < usedCols ? onCol : offCol;
      for (let r = 0; r < hgt; r++) {
        out += '<rect x="' + (i * step).toFixed(1) + '" y="' + (h - (r + 1) * (cell + gap)).toFixed(1) + '" width="' + cell + '" height="' + cell + '" rx="3.5" fill="' + col + '"/>';
      }
    }
    return '<svg width="100%" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none">' + out + "</svg>";
  }

  function tile(ch, color, iconUrl, sm) {
    const col = safeColor(color);
    const cls = "tile" + (sm ? " sm" : "");
    if (iconUrl) {
      return '<span class="' + cls + ' has-icon" data-c="' + esc(col) + '" data-ch="' + esc(ch) + '">' +
        '<img src="' + esc(iconUrl) + '" alt="" loading="lazy" ' +
        'onerror="var p=this.parentNode;p.classList.remove(\'has-icon\');p.style.background=p.dataset.c;p.textContent=p.dataset.ch;"></span>';
    }
    return '<span class="' + cls + '" style="background:' + col + '">' + esc(ch) + "</span>";
  }

  /* ---------------- state ---------------- */
  let view = localStorage.getItem("dash-view") || "dash";
  if (!["dash", "services", "bookmarks", "markets"].includes(view)) view = "dash";
  let theme = localStorage.getItem("dash-theme") || "light";
  if (theme !== "dark") theme = "light";
  let mktSel = 0, svcQuery = "", bmQuery = "";
  document.documentElement.setAttribute("data-theme", theme);

  /* ---------------- sidebar ---------------- */
  function sidebarHTML() {
    const tabs = [["dash", "仪表盘", "grid"], ["services", "服务", "server"], ["bookmarks", "导航", "globe"], ["markets", "市场", "trend"]];
    const S = D().SERVICES || [];
    const qa = (D().QUICK_ACCESS || []).map(n => S.find(s => s.name === n)).filter(Boolean);
    const brand = window.DASH_BRAND || {};
    const mark = brand.logo ? '<img src="' + esc(brand.logo) + '" alt=""/>' : ic("grid", 16);
    return '<aside class="side">' +
      '<div class="logo"><div class="mark">' + mark + '</div><b>Console</b><span class="ver">V3</span></div>' +
      '<div class="grp">Main</div>' +
      tabs.map(t => {
        const badge = t[0] === "services" ? '<span class="bdg" id="nav-bdg">' + S.length + "</span>" : "";
        return '<button class="nav' + (view === t[0] ? " on" : "") + '" data-view="' + t[0] + '">' + ic(t[2], 16) + t[1] + badge + "</button>";
      }).join("") +
      '<div class="grp qa">Quick access</div>' +
      '<span class="qa" id="qa-list">' + qa.map(s =>
        '<a class="nav" href="' + esc(s.url) + '" target="_blank" rel="noopener">' + ic("link", 15) + esc(s.name) +
        '<span class="dot ' + esc(s.status) + '"></span></a>').join("") + "</span>" +
      '<div class="side-foot" id="side-foot"><span class="led led-p"></span><span class="lv">LIVE</span>&nbsp;· SNAP --:--:--</div>' +
      "</aside>";
  }
  function updateSideFoot() {
    const el = $("#side-foot"); if (!el) return;
    const m = META();
    const t = m.lastUpdated ? new Date(m.lastUpdated).toTimeString().slice(0, 8) : "--:--:--";
    el.innerHTML = m.live
      ? '<span class="led led-p"></span><span class="lv">LIVE</span>&nbsp;· SNAP ' + t
      : '<span class="led warn"></span><span style="color:#FFC833">DEMO</span>&nbsp;· 演示数据';
  }

  /* ---------------- topbar / hello / statusline ---------------- */
  function topbarHTML() {
    const alerts = ((D().UPTIME || {}).events || []).filter(e => e.type !== "ok").length;
    return '<div class="topbar">' +
      '<div class="search" id="btn-ck">' + ic("search", 15) + '<span class="ph">搜索服务、书签…</span><kbd>⌘K</kbd></div>' +
      '<div class="tb-right">' +
      '<button class="tb-btn" id="btn-bell" title="告警">' + ic("bell", 16) + (alerts ? '<span class="ndot"></span>' : "") + "</button>" +
      '<button class="tb-btn" id="btn-refresh" title="刷新"><span id="refresh-ic">' + ic("refresh", 15) + "</span></button>" +
      '<button class="tb-btn" id="btn-theme" title="主题">' + ic(theme === "light" ? "moon" : "sun", 15) + "</button>" +
      '<div class="who"><div class="av">' + ((window.DASH_BRAND || {}).logo ? '<img src="' + esc(window.DASH_BRAND.logo) + '" alt=""/>' : ic("user", 15)) + "</div>" +
      '<div><div class="n">' + esc((window.DASH_BRAND || {}).owner || "admin") + '</div><div class="h">@' + esc((D().HOST || {}).name || "NODE") + "</div></div></div>" +
      "</div></div>";
  }

  function helloHTML() {
    return '<div class="hello"><div>' +
      '<div class="date" id="hello-date"></div>' +
      "<h1>" + esc((window.DASH_BRAND || {}).greeting || "欢迎回来！") + "</h1></div>" +
      '<div class="chips" id="hello-chips"></div></div>';
  }
  function updateHelloDate() {
    const el = $("#hello-date"); if (!el) return;
    const n = new Date();
    const t = n.toTimeString().slice(0, 8);
    el.innerHTML = "<b>//</b> " + DOW[n.getDay()] + ", " + MON[n.getMonth()] + " " + String(n.getDate()).padStart(2, "0") +
      " " + n.getFullYear() + " · " + t + " CST · <b>" + esc((D().HOST || {}).name || "") + "</b>";
  }
  function updateChips() {
    const el = $("#hello-chips"); if (!el) return;
    const S = D().SERVICES || [], ok = S.filter(s => s.status === "ok").length;
    const m = META();
    const snap = m.lastUpdated ? new Date(m.lastUpdated).toTimeString().slice(0, 8) : "--:--:--";
    el.innerHTML =
      '<div class="chip-w"><span class="led' + (m.live ? " led-p" : " warn") + '"></span>' +
      (m.live ? "LIVE · " + ok + "/" + S.length + " 服务在线" : "演示数据") + "</div>" +
      '<div class="chip-w mono">SNAPSHOT ' + snap + "</div>";
  }

  function statuslineHTML() {
    const H = D().HOST || {}, S = D().SERVICES || [], C = D().CONTAINERS || [], CE = D().CERTS || [];
    const ok = S.filter(s => s.status === "ok").length;
    const run = C.filter(c => c.state === "running").length;
    const minCert = CE.length ? Math.min.apply(null, CE.map(c => c.days)) : "—";
    const m = META();
    const snap = m.lastUpdated ? new Date(m.lastUpdated).toTimeString().slice(0, 8) : "--:--:--";
    return "<em>SYS</em>&nbsp;<b>" + esc(H.name || "—") + '</b><span class="sep">//</span>' +
      "UPTIME&nbsp;<em>" + esc((H.uptimeText || "—").toUpperCase()) + '</em><span class="sep">//</span>' +
      "SERVICES&nbsp;<b>" + ok + "/" + S.length + '</b><span class="sep">//</span>' +
      "CONTAINERS&nbsp;<em>" + run + " RUN</em><span class=\"sep\">//</span>" +
      "CERTS&nbsp;<em>MIN " + minCert + "D</em><span class=\"sep\">//</span>" +
      "SNAPSHOT&nbsp;<em>" + snap + "</em>" +
      '<span class="end">PIGGY CONSOLE&nbsp;<b>V3.0</b><span class="blink"></span></span>';
  }

  /* ---------------- dash 卡片 ---------------- */
  function cardCPU() {
    const H = D().HOST || {};
    const cpu = Math.round(H.cpu || 0);
    const peak = Math.round(Math.max.apply(null, (H.cpuHist || [0]).slice(-40)));
    return '<div class="ch"><span class="ic">' + ic("cpu", 15) + "</span><b>CPU 负载</b><span class=\"code\">load.avg</span>" +
      '<span class="r"><span class="up dim">' + (cpu < 60 ? "↑ 正常" : cpu < 85 ? "△ 偏高" : "▲ 高压") + "</span></span></div>" +
      '<div class="serial">' + esc((H.name || "NODE").split("-").slice(-2).join("-")) + " // REV.3</div>" +
      '<div class="big">' + cpu + "<small>%</small> <span style=\"font-size:13px;font-weight:600;color:rgba(255,255,255,.5)\">load " +
      esc((H.load || []).map(x => Number(x).toFixed(2)).join(" ")) + " · " + esc(H.cores || "—") + " vCPU</span></div>" +
      '<div style="margin-top:13px">' + dotMatrix(H.cpuHist, 320, 84, "#22C55E") + "</div>" +
      '<div class="sub" style="margin-top:8px;display:flex;justify-content:space-between"><span>近 5 分钟 · 8s 采样 × 40</span><span>峰值 ' + peak + "%</span></div>";
  }

  function cardRAM() {
    const H = D().HOST || {};
    const pct = pctOf(H.ramUsed, H.ramTotal);
    return '<div class="ch"><span class="ic">' + ic("ram", 15) + "</span><b>内存 RAM</b><span class=\"code\">mem.used</span>" +
      '<span class="r"><span class="up' + (pct < 75 ? "" : pct < 90 ? " warn" : " bad") + '">' + (pct < 75 ? "↑ " + (100 - pct) + "% 余量" : "▲ " + pct + "% 已用") + "</span></span></div>" +
      '<div class="big">' + esc(H.ramUsed || 0) + " <small>/ " + esc(H.ramTotal || 0) + " GB</small></div>" +
      '<div style="margin-top:15px">' + pillBar(pct, 24, 320, 48, "var(--indigo)", "var(--indigo-soft)") + "</div>" +
      '<div style="display:flex;justify-content:space-between;margin-top:10px"><span class="sub">' + pct + '% used</span><span class="sub">net ↑' +
      esc(H.netUp || 0) + " ↓" + esc(H.netDown || 0) + " MB/s</span></div>";
  }

  function cardSvcHealth() {
    const S = D().SERVICES || [];
    const ok = S.filter(s => s.status === "ok").length;
    const avg = S.length ? Math.round(S.reduce((a, s) => a + (s.latency || 0), 0) / S.length) : 0;
    const stCol = s => s.status === "ok" ? "var(--green)" : s.status === "warn" ? "var(--amber)" : "var(--bad)";
    const latCol = s => (s.latency || 0) < 400 ? "var(--indigo)" : (s.latency || 0) < 900 ? "#A5B0F5" : "var(--indigo-soft)";
    const CE = D().CERTS || [];
    const minCert = CE.length ? Math.min.apply(null, CE.map(c => c.days)) : "—";
    return '<div class="ch"><span class="ic">' + ic("pulse", 15) + "</span><b>服务健康</b><span class=\"code\">probe.cf</span>" +
      '<span class="r"><span class="up' + (ok === S.length ? "" : " warn") + '">' + (ok === S.length ? "↑ 100%" : ok + "/" + S.length) + "</span></span></div>" +
      '<div style="display:flex;gap:26px;flex-wrap:wrap">' +
      '<div><div class="sub" style="margin-bottom:5px">自建服务</div><div class="big" style="font-size:24px">' + ok + "<small>/" + S.length + "</small></div>" +
      '<div style="margin-top:9px">' + waffle(S.map(stCol), 6, 16, 4) + "</div></div>" +
      '<div><div class="sub" style="margin-bottom:5px">平均延迟</div><div class="big" style="font-size:24px">' + avg + "<small>ms</small></div>" +
      '<div style="margin-top:9px">' + waffle(S.map(latCol), 6, 16, 4) + "</div></div></div>" +
      '<div class="sub" style="margin-top:12px">经 CF 公网探测 · SSL 最短 ' + minCert + " 天</div>";
  }

  const MKT_TABS = [["S&P 500", "标普 500"], ["SSE", "上证"], ["XAU/USD", "黄金"], ["CL", "原油"]];
  function cardMarkets() {
    const M = D().MARKETS || [];
    const avail = MKT_TABS.filter(t => M.some(m => m.sym === t[0]));
    const tabs = avail.length ? avail : M.slice(0, 4).map(m => [m.sym, m.name]);
    if (mktSel >= tabs.length) mktSel = 0;
    const cur = M.find(m => m.sym === (tabs[mktSel] || [])[0]) || M[0];
    if (!cur) return '<div class="ch"><span class="ic">' + ic("trend", 15) + '</span><b>市场行情</b></div><div class="sub">等待快照…</div>';
    const up = (cur.chg || 0) >= 0, col = up ? "var(--up)" : "var(--down)";
    const hist = (cur.hist || []).slice(-22);
    const pts = hist.length > 1 ? smoothPts(hist, 640, 188, 14) : [];
    const path = smoothPath(pts);
    const last = pts[pts.length - 1] || [0, 0];
    return '<div class="ch"><span class="ic">' + ic("trend", 15) + "</span><b>市场行情</b><span class=\"code\">yahoo.1mo</span>" +
      '<span class="r"><span class="seg">' + tabs.map((t, i) =>
        '<button data-mkt="' + i + '"' + (i === mktSel ? ' class="on"' : "") + ">" + esc(t[1]) + "</button>").join("") + "</span></span></div>" +
      '<div style="display:flex;align-items:baseline;gap:11px;margin-bottom:2px;flex-wrap:wrap">' +
      '<div class="big">' + fmtPrice(cur.price) + "</div>" +
      '<span class="chip ' + (up ? "up" : "down") + '">' + (up ? "▲" : "▼") + " " + Math.abs(cur.chg || 0).toFixed(2) + "%</span>" +
      '<span class="sub">' + esc(cur.name) + " · 近一月日线 · Yahoo Finance</span></div>" +
      '<div style="position:relative" id="mkt-chart-box">' +
      '<svg width="100%" height="188" viewBox="0 0 640 188" preserveAspectRatio="none" id="mkt-svg" data-n="' + hist.length + '">' +
      '<g stroke="var(--line)" stroke-dasharray="3 5"><line x1="0" y1="40" x2="640" y2="40"/><line x1="0" y1="85" x2="640" y2="85"/><line x1="0" y1="130" x2="640" y2="130"/><line x1="0" y1="175" x2="640" y2="175"/></g>' +
      (path ? '<path d="' + path + " L640 188 L0 188 Z\" fill=\"" + (up ? "rgba(34,197,94,.08)" : "rgba(224,68,92,.07)") + '"/>' +
        '<path d="' + path + '" fill="none" stroke="' + col + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line id="mkt-cross" x1="-9" y1="0" x2="-9" y2="188" stroke="' + col + '" stroke-dasharray="3 4" opacity="0"/>' +
        '<circle id="mkt-dot" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="5" fill="' + col + '" stroke="var(--card)" stroke-width="2.5"/>' : "") +
      "</svg>" +
      '<div class="tt" id="mkt-tt"></div></div>' +
      '<div class="mkt-axis"><span>T-21</span><span>T-16</span><span>T-11</span><span>T-6</span><span>NOW</span></div>';
  }
  function bindMarket(root) {
    $$("[data-mkt]", root).forEach(b => b.addEventListener("click", () => {
      mktSel = +b.dataset.mkt;
      const p = $("#p-mkt"); if (p) { p.innerHTML = cardMarkets(); bindMarket(p); }
    }));
    const box = $("#mkt-chart-box", root); if (!box) return;
    const svg = $("#mkt-svg", box), tt = $("#mkt-tt", box);
    if (!svg || !tt) return;
    const M = D().MARKETS || [];
    const tabs = MKT_TABS.filter(t => M.some(m => m.sym === t[0]));
    const cur = M.find(m => m.sym === ((tabs.length ? tabs : M.slice(0, 4).map(m => [m.sym, m.name]))[mktSel] || [])[0]) || M[0];
    if (!cur) return;
    const hist = (cur.hist || []).slice(-22);
    if (hist.length < 2) return;
    const pts = smoothPts(hist, 640, 188, 14);
    box.addEventListener("mousemove", e => {
      const r = box.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 640;
      let idx = Math.round((x / 640) * (hist.length - 1));
      idx = Math.max(0, Math.min(hist.length - 1, idx));
      const p = pts[idx];
      const cross = $("#mkt-cross", box), dot = $("#mkt-dot", box);
      if (cross) { cross.setAttribute("x1", p[0]); cross.setAttribute("x2", p[0]); cross.setAttribute("opacity", ".45"); }
      if (dot) { dot.setAttribute("cx", p[0]); dot.setAttribute("cy", p[1]); }
      tt.style.display = "block";
      tt.innerHTML = '<div class="d">T-' + (hist.length - 1 - idx) + " · 收盘</div>" + fmtPrice(hist[idx]);
      const ttw = tt.offsetWidth || 90;
      let lx = (p[0] / 640) * r.width - ttw / 2;
      lx = Math.max(4, Math.min(r.width - ttw - 4, lx));
      tt.style.left = lx + "px";
      tt.style.top = Math.max(2, (p[1] / 188) * r.height - 56) + "px";
    });
    box.addEventListener("mouseleave", () => {
      tt.style.display = "none";
      const cross = $("#mkt-cross", box); if (cross) cross.setAttribute("opacity", "0");
      const dot = $("#mkt-dot", box), last = pts[pts.length - 1];
      if (dot && last) { dot.setAttribute("cx", last[0]); dot.setAttribute("cy", last[1]); }
    });
  }

  function cardDisk() {
    const H = D().HOST || {};
    const pct = pctOf(H.diskUsed, H.diskTotal);
    const free = (H.diskTotal || 0) - (H.diskUsed || 0);
    return '<div class="ch"><span class="ic">' + ic("disk", 15) + "</span><b>磁盘存储</b><span class=\"code\">disk./</span>" +
      '<span class="r"><span class="up' + (pct < 75 ? "" : pct < 90 ? " warn" : " bad") + '">' + (pct < 75 ? "↑ " + free + " GB free" : "▲ " + pct + "% 已用") + "</span></span></div>" +
      '<div class="big">' + esc(H.diskUsed || 0) + " <small>/ " + esc(H.diskTotal || 0) + " GB</small></div>" +
      '<div style="margin-top:13px">' + waffleCols(pct, 24, 420, 112, "var(--amber)", "var(--amber-soft)") + "</div>" +
      '<div style="display:flex;justify-content:space-between;margin-top:9px" class="sub">' +
      '<span><i style="display:inline-block;width:9px;height:9px;border-radius:3px;background:var(--amber);margin-right:5px"></i>已用 ' + esc(H.diskUsed || 0) + " GB</span>" +
      '<span><i style="display:inline-block;width:9px;height:9px;border-radius:3px;background:var(--amber-soft);margin-right:5px"></i>可用 ' + free + " GB</span>" +
      "<span>" + pct + "% used</span></div>";
  }

  function cardDocker() {
    const C = D().CONTAINERS || [];
    const run = C.filter(c => c.state === "running").length;
    const rst = C.filter(c => c.state === "restarting").length;
    const oth = C.length - run - rst;
    const stCol = c => c.state === "running" ? "var(--green)" : c.state === "restarting" ? "var(--amber)" : "var(--indigo-soft)";
    const names = C.slice(0, 5).map(c => esc(c.name)).join(" · ");
    const sorted = C.slice().filter(c => c.state === "running").sort((a, b) => (b.mem || 0) - (a.mem || 0));
    const top = sorted.slice(0, 3);
    const totalMem = sorted.reduce((a, c) => a + (c.mem || 0), 0) || 1;
    const restMem = totalMem - top.reduce((a, c) => a + (c.mem || 0), 0);
    const segCols = ["#22C55E", "#F5B82E", "#818CF8", "#9A9CA6"];
    const segs = top.map((c, i) => ({ n: c.name, v: c.mem || 0, col: segCols[i] })).concat([{ n: "其他", v: restMem, col: segCols[3] }]);
    return '<div class="ch"><span class="ic">' + ic("box", 15) + "</span><b>Docker 容器</b><span class=\"code\">docker.ps</span>" +
      '<span class="r"><span class="up' + (run === C.length ? "" : " warn") + '">' + run + "/" + C.length + " RUN</span></span></div>" +
      (C.length ?
        '<div>' + waffle(C.map(stCol), 14, 17, 4.5) + "</div>" +
        '<div class="sub" style="margin-top:7px;font-family:var(--mono);font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + names + " …</div>" +
        '<div class="legend" style="margin-top:9px"><span><i style="background:var(--green)"></i>running ' + run + "</span>" +
        (rst ? '<span><i style="background:var(--amber)"></i>restarting ' + rst + "</span>" : "") +
        (oth ? '<span><i style="background:var(--indigo-soft)"></i>other ' + oth + "</span>" : "") + "</div>" +
        '<div style="height:1px;background:var(--line);margin:12px 0"></div>' +
        '<div style="display:flex;border-radius:8px;overflow:hidden;height:13px">' +
        segs.map(s => '<span style="flex:' + Math.max(1, Math.round((s.v / totalMem) * 100)) + ";background:" + s.col + '"></span>').join("") + "</div>" +
        '<div class="legend" style="margin-top:8px">' +
        segs.map(s => "<span><i style=\"background:" + s.col + '"></i>' + esc(s.n) + " " + (s.v >= 1024 ? (s.v / 1024).toFixed(1) + "G" : Math.round(s.v) + "M") + "</span>").join("") + "</div>"
        : '<div class="sub" style="padding:20px 0;text-align:center">等待快照…</div>');
  }

  function cardSys() {
    const H = D().HOST || {};
    const CE = D().CERTS || [];
    const minCert = CE.length ? Math.min.apply(null, CE.map(c => c.days)) : "—";
    return '<div class="ch"><span class="ic">' + ic("server", 15) + "</span><b>" + esc(H.name || "主机") + "</b><span class=\"code\">sys.info</span>" +
      '<span class="r"><span class="up">↑ ONLINE</span></span></div>' +
      '<div class="sysline"><span class="k">运行时间</span><span class="v">' + esc(H.uptimeText || "—") + "</span></div>" +
      '<div class="sysline"><span class="k">系统</span><span class="v">' + esc(H.os || "—") + "</span></div>" +
      '<div class="sysline"><span class="k">内核</span><span class="v">' + esc(H.kernel || "—") + "</span></div>" +
      '<div class="sysline"><span class="k">网络 ↑↓</span><span class="v">' + esc(H.netUp || 0) + " / " + esc(H.netDown || 0) + " MB/s</span></div>" +
      '<div class="sysline"><span class="k">SSL 证书</span><span class="v">' + CE.length + " 域名 · 最短 " + minCert + "d</span></div>" +
      '<div class="tagrow"><span class="tag">Oracle Cloud</span><span class="tag">ARM ' + esc(H.cores || "—") + "C/" + esc(H.ramTotal || "—") + 'G</span><span class="tag">Phoenix, US</span><span class="tag">CF Tunnel</span></div>';
  }

  function cardWeather() {
    const W = D().WEATHER || {};
    const hours = W.hours || [];
    const temps = hours.map(h => h.c);
    const pts = temps.length > 1 ? smoothPts(temps, 300, 56, 8) : [];
    const path = smoothPath(pts);
    const nowH = new Date().getHours();
    let curIdx = 0, best = 99;
    hours.forEach((h, i) => { const d = Math.abs(parseInt(h.t, 10) - nowH); if (d < best) { best = d; curIdx = i; } });
    const cp = pts[curIdx] || [150, 28];
    const labels = hours.filter((_, i) => i % 2 === 0).map(h => "<span>" + esc(h.t) + "</span>").join("");
    return '<div class="ch"><span class="ic">' + wxIc(W.condCN, 15) + "</span><b>天气 · " + esc(W.city || "—") + "</b><span class=\"code\">met.no</span>" +
      '<span class="r"><span class="up dim">体感 ' + esc(W.feels) + "°</span></span></div>" +
      '<div style="display:flex;align-items:flex-start;justify-content:space-between">' +
      '<div><div class="big" style="font-size:42px;line-height:1">' + esc(W.temp) + '<small style="color:rgba(255,255,255,.6);font-size:19px">°C</small></div>' +
      '<div style="margin-top:7px;font-size:12.5px;color:rgba(255,255,255,.75);font-weight:600">' + esc(W.condCN || "—") + " · " + esc(W.cond || "—") + "　H " + esc(W.hi) + "° L " + esc(W.lo) + "°</div></div>" +
      '<span style="opacity:.9">' + wxIc(W.condCN, 50) + "</span></div>" +
      '<svg width="100%" height="56" viewBox="0 0 300 56" preserveAspectRatio="none" style="margin-top:10px">' +
      (path ? '<path d="' + path + ' L300 56 L0 56 Z" fill="rgba(255,255,255,.14)"/>' +
        '<path d="' + path + '" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/>' +
        '<circle cx="' + cp[0].toFixed(1) + '" cy="' + cp[1].toFixed(1) + '" r="4" fill="#FDE047" stroke="#fff" stroke-width="1.5"/>' : "") + "</svg>" +
      '<div style="display:flex;justify-content:space-between;font-size:9.5px;font-weight:600;color:rgba(255,255,255,.55);margin-top:4px;font-family:var(--mono)">' + labels + "</div>" +
      '<div style="display:flex;gap:15px;margin-top:11px;padding-top:11px;border-top:1px solid rgba(255,255,255,.16)">' +
      '<span class="sub" style="color:rgba(255,255,255,.75);font-weight:600">' + ic("rain", 12) + " 湿度 " + esc(W.humidity) + "%</span>" +
      '<span class="sub" style="color:rgba(255,255,255,.75);font-weight:600">风速 ' + esc(W.wind) + " km/h</span>" +
      '<span class="sub" style="margin-left:auto;color:rgba(255,255,255,.5)">met.no</span></div>';
  }

  function dashboardHTML() {
    return '<div class="grid">' +
      '<div class="card dk c4" id="p-cpu">' + cardCPU() + "</div>" +
      '<div class="card c4" id="p-ram">' + cardRAM() + "</div>" +
      '<div class="card c4" id="p-health">' + cardSvcHealth() + "</div>" +
      '<div class="card c7" id="p-mkt">' + cardMarkets() + "</div>" +
      '<div class="card c5" id="p-disk">' + cardDisk() + "</div>" +
      '<div class="card c4" id="p-docker">' + cardDocker() + "</div>" +
      '<div class="card c4" id="p-sys">' + cardSys() + "</div>" +
      '<div class="card indigo c4" id="p-wx">' + cardWeather() + "</div>" +
      "</div>";
  }
  function updateDashPanels() {
    const map = { "#p-cpu": cardCPU, "#p-ram": cardRAM, "#p-health": cardSvcHealth, "#p-mkt": cardMarkets, "#p-disk": cardDisk, "#p-docker": cardDocker, "#p-sys": cardSys, "#p-wx": cardWeather };
    Object.keys(map).forEach(sel => { const el = $(sel); if (el) el.innerHTML = map[sel](); });
    bindMarket($("#p-mkt"));
  }

  /* ---------------- services view ---------------- */
  function svcStatText(s) {
    if (s.status === "ok") return esc(s.latency) + "ms";
    if (s.status === "warn") return "SLOW · " + esc(s.latency) + "ms";
    return "OFFLINE";
  }
  function servicesViewHTML() {
    return '<div class="fade-in">' +
      '<div class="view-head"><div><h1>服务 · Services</h1><div class="sub code" style="font-size:10.5px">probe.cf + docker.ps + uptime + ssl</div></div>' +
      '<label class="view-search">' + ic("search", 15) + '<input id="svc-q" placeholder="搜索服务…" value="' + esc(svcQuery) + '"></label></div>' +
      '<div id="svc-view-body">' + servicesViewBody() + "</div></div>";
  }
  function servicesViewBody() {
    const S = D().SERVICES || [], C = D().CONTAINERS || [], U = D().UPTIME || {}, CE = D().CERTS || [];
    const ok = S.filter(s => s.status === "ok").length;
    const avg = S.length ? Math.round(S.reduce((a, s) => a + (s.latency || 0), 0) / S.length) : 0;
    const run = C.filter(c => c.state === "running").length;
    const stTxt = { ok: "运行正常", warn: "响应缓慢", bad: "无法访问" };
    const stCls = c => c.state === "running" ? "ok" : (c.state === "restarting" ? "warn" : "bad");
    const q = svcQuery.toLowerCase();
    const list = S.filter(s => (s.name + s.tag).toLowerCase().includes(q));
    const barCol = v => v === 1 ? "var(--green)" : v >= 0.5 ? "var(--amber)" : "var(--bad)";
    const certCol = d => d > 30 ? "var(--green-tx)" : d > 7 ? "#B07F0E" : "var(--bad)";
    return '<div class="stat-row">' +
      '<div class="stat-card"><div class="k">服务总数</div><div class="v">' + S.length + "</div></div>" +
      '<div class="stat-card"><div class="k">健康</div><div class="v" style="color:var(--green-tx)">' + ok + "<small> / " + S.length + "</small></div></div>" +
      '<div class="stat-card"><div class="k">平均延迟</div><div class="v">' + avg + "<small> ms</small></div></div>" +
      '<div class="stat-card"><div class="k">容器运行</div><div class="v">' + run + "<small> / " + C.length + "</small></div></div></div>" +
      '<div class="section-label">自建服务 · ' + list.length + " 项</div>" +
      '<div class="svc-grid-lg">' + list.map(s =>
        '<a class="svc-card" href="' + esc(s.url) + '" target="_blank" rel="noopener">' +
        '<div style="display:flex;align-items:center;gap:11px;min-width:0">' + tile(s.mono, s.color, s.icon) +
        '<div style="flex:1;min-width:0"><div class="nm">' + esc(s.name) + '</div><div class="tg">' + esc(s.tag) + "</div></div>" +
        '<span class="up' + (s.status === "ok" ? "" : s.status === "warn" ? " warn" : " bad") + '">' + (stTxt[s.status] || "—") + "</span></div>" +
        '<div class="foot"><span class="lat">● ' + svcStatText(s) + '</span><span class="open">打开 ' + ic("arrow", 11) + "</span></div></a>").join("") + "</div>" +
      ((U.monitors || []).length ?
        '<div class="section-label">30 天可用率 · ' + esc(U.overall) + "%</div>" +
        '<div class="card" style="animation:none">' + (U.monitors || []).map(m =>
          '<div class="up-row"><div class="un">' + esc(m.name) + '</div><div class="up-bars">' +
          (m.days || []).map(v => '<i style="background:' + barCol(v) + ";opacity:" + (v === 1 ? ".8" : "1") + '"></i>').join("") +
          '</div><div class="up-pct" style="color:' + (m.up >= 99.9 ? "var(--green-tx)" : m.up >= 99 ? "#B07F0E" : "var(--bad)") + '">' + esc(m.up) + "%</div></div>").join("") + "</div>" : "") +
      '<div class="section-label">Docker 容器 · ' + run + "/" + C.length + " 运行</div>" +
      '<div class="cont-grid">' + (C.map(c =>
        '<div class="cont-card"><div class="chh"><span class="st-led ' + stCls(c) + '"></span>' +
        '<div class="cn"' + (c.state !== "running" ? ' style="color:var(--ink-3)"' : "") + ">" + esc(c.name) + "</div></div>" +
        '<div class="cm"><span>CPU <b>' + (c.state === "running" ? esc(c.cpu) + "%" : "—") + "</b></span>" +
        "<span>MEM <b>" + (c.state === "running" ? esc(c.mem) + "MB" : "—") + "</b></span></div></div>").join("") ||
        '<div class="sub">等待快照…</div>') + "</div>" +
      (CE.length ?
        '<div class="section-label">SSL 证书 · ' + CE.length + " 域名</div>" +
        '<div class="cert-grid">' + CE.slice().sort((a, b) => a.days - b.days).map(c =>
          '<div class="cert-card"><span class="ic" style="width:30px;height:30px;border-radius:9px;background:var(--inset);display:grid;place-items:center">' + ic("lock", 13) + "</span>" +
          '<div style="min-width:0"><div class="dn">' + esc(c.domain) + '</div><div class="di">' + esc(c.issuer) + "</div></div>" +
          '<span class="cd" style="color:' + certCol(c.days) + '">' + esc(c.days) + "<span class=\"cl\"> d</span></span></div>").join("") + "</div>" : "");
  }

  /* ---------------- bookmarks view ---------------- */
  function bookmarksViewHTML() {
    return '<div class="fade-in">' +
      '<div class="view-head"><div><h1>导航 · Bookmarks</h1><div class="sub code" style="font-size:10.5px" id="bm-sub">bookmarks.config</div></div>' +
      '<label class="view-search">' + ic("search", 15) + '<input id="bm-q" placeholder="搜索服务 / 书签…" value="' + esc(bmQuery) + '"></label></div>' +
      '<div id="bm-view-body">' + bookmarksViewBody() + "</div></div>";
  }
  function bookmarksViewBody() {
    const S = D().SERVICES || [], B = D().BOOKMARKS || [];
    const svcGroup = { group: "自建服务", links: S.map(s => ({ name: s.name, mono: s.mono, color: s.color, status: s.status, url: s.url, icon: s.icon })) };
    const all = [svcGroup].concat(B);
    const q = bmQuery.toLowerCase();
    const groups = all.map(g => ({ group: g.group, links: g.links.filter(l => l.name.toLowerCase().includes(q)) })).filter(g => g.links.length);
    return '<div class="bm-page">' + groups.map(g =>
      '<div class="bm-card"><div class="bm-title">' + esc(g.group) + " · " + g.links.length + "</div>" +
      '<div class="bm-tiles">' + g.links.map(l =>
        '<a class="bm-tile" href="' + esc(l.url || "#") + '" target="_blank" rel="noopener">' +
        '<span class="bm-rel">' + tile(l.mono, l.color, l.icon, true) +
        (l.status ? '<span class="st-led ' + esc(l.status) + '"></span>' : "") + "</span>" +
        '<span class="nm">' + esc(l.name) + "</span></a>").join("") + "</div></div>").join("") + "</div>";
  }

  /* ---------------- markets view ---------------- */
  function marketsViewHTML() {
    return '<div class="fade-in">' +
      '<div class="view-head"><div><h1>市场 · Markets</h1><div class="sub code" style="font-size:10.5px">yahoo.finance · 1mo daily</div></div></div>' +
      '<div id="mkt-view-body">' + marketsViewBody() + "</div></div>";
  }
  function marketsViewBody() {
    const M = D().MARKETS || [];
    const card = m => {
      const up = (m.chg || 0) >= 0, col = up ? "var(--up)" : "var(--down)";
      const hist = (m.hist || []).slice(-22);
      const pts = hist.length > 1 ? smoothPts(hist, 240, 54, 6) : [];
      const path = smoothPath(pts);
      return '<div class="mkt-card"><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">' +
        '<div><div class="mn">' + esc(m.name) + '</div><div class="ms">' + esc(m.sym) + "</div></div>" +
        '<span class="chip ' + (up ? "up" : "down") + '">' + (up ? "▲" : "▼") + " " + Math.abs(m.chg || 0).toFixed(2) + "%</span></div>" +
        '<div class="mp">' + fmtPrice(m.price) + "</div>" +
        '<svg width="100%" height="54" viewBox="0 0 240 54" preserveAspectRatio="none" style="margin-top:10px">' +
        (path ? '<path d="' + path + ' L240 54 L0 54 Z" fill="' + (up ? "rgba(34,197,94,.09)" : "rgba(224,68,92,.08)") + '"/>' +
          '<path d="' + path + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linecap="round"/>' : "") + "</svg></div>";
    };
    return '<div class="section-label">主要股指</div><div class="mkt-grid">' + M.filter(m => m.cls === "idx").map(card).join("") + "</div>" +
      '<div class="section-label">大宗商品</div><div class="mkt-grid">' + M.filter(m => m.cls === "cmd").map(card).join("") + "</div>";
  }

  /* ---------------- ⌘K ---------------- */
  let ckOpen = false, ckIdx = 0, ckItems = [];
  function ckHTML() {
    return '<div class="ck-overlay" id="ck-overlay"><div class="ck-panel">' +
      '<div class="ck-input-row">' + ic("cmd", 16) + '<input id="ck-input" placeholder="搜索服务、书签… 回车直达" autocomplete="off"><kbd>ESC</kbd></div>' +
      '<div class="ck-list" id="ck-list"></div>' +
      '<div class="ck-foot"><span><b>↑↓</b> 选择</span><span><b>↵</b> 打开</span><span><b>esc</b> 关闭</span><span style="margin-left:auto">PIGGY CONSOLE V3</span></div>' +
      "</div></div>";
  }
  function ckCollect(q) {
    const S = D().SERVICES || [], B = D().BOOKMARKS || [];
    const lq = (q || "").toLowerCase();
    const svc = S.filter(s => !lq || (s.name + " " + s.tag).toLowerCase().includes(lq))
      .map(s => ({ group: "自建服务", name: s.name, ds: s.tag + " · " + (s.url || "").replace(/^https?:\/\//, ""), url: s.url, mono: s.mono, color: s.color, icon: s.icon }));
    const bms = [];
    B.forEach(g => g.links.forEach(l => {
      if (!lq || (l.name + " " + g.group).toLowerCase().includes(lq))
        bms.push({ group: g.group, name: l.name, ds: (l.url || "").replace(/^https?:\/\//, ""), url: l.url, mono: l.mono, color: l.color, icon: l.icon });
    }));
    return svc.concat(bms);
  }
  function ckRender() {
    const list = $("#ck-list"); if (!list) return;
    if (!ckItems.length) { list.innerHTML = '<div class="ck-empty">没有匹配项</div>'; return; }
    let html = "", lastGroup = null;
    ckItems.forEach((it, i) => {
      if (it.group !== lastGroup) { html += '<div class="ck-group">' + esc(it.group) + "</div>"; lastGroup = it.group; }
      html += '<div class="ck-item' + (i === ckIdx ? " active" : "") + '" data-i="' + i + '">' +
        tile(it.mono, it.color, it.icon, true) +
        '<span class="nm">' + esc(it.name) + '</span><span class="ds">' + esc(it.ds) + "</span>" +
        '<span class="go">打开 ↵</span></div>';
    });
    list.innerHTML = html;
    $$(".ck-item", list).forEach(el => {
      el.addEventListener("click", () => ckGo(+el.dataset.i));
      el.addEventListener("mousemove", () => { if (ckIdx !== +el.dataset.i) { ckIdx = +el.dataset.i; ckRender(); } });
    });
    const act = $(".ck-item.active", list);
    if (act) act.scrollIntoView({ block: "nearest" });
  }
  function ckGo(i) {
    const it = ckItems[i];
    if (it && it.url) window.open(it.url, "_blank", "noopener");
    ckToggle(false);
  }
  function ckToggle(open) {
    ckOpen = open == null ? !ckOpen : open;
    const ov = $("#ck-overlay"); if (!ov) return;
    ov.classList.toggle("open", ckOpen);
    document.body.style.overflow = ckOpen ? "hidden" : "";
    if (ckOpen) {
      const inp = $("#ck-input"); inp.value = ""; ckIdx = 0; ckItems = ckCollect(""); ckRender();
      requestAnimationFrame(() => inp.focus());
    }
  }

  /* ---------------- 路由 / 数据 ---------------- */
  function renderView() {
    const root = $("#view-root"); if (!root) return;
    if (view === "dash") { root.innerHTML = dashboardHTML(); bindMarket(root); }
    else if (view === "services") {
      root.innerHTML = servicesViewHTML();
      $("#svc-q").addEventListener("input", e => { svcQuery = e.target.value; $("#svc-view-body").innerHTML = servicesViewBody(); });
    }
    else if (view === "bookmarks") {
      root.innerHTML = bookmarksViewHTML();
      $("#bm-q").addEventListener("input", e => { bmQuery = e.target.value; $("#bm-view-body").innerHTML = bookmarksViewBody(); });
    }
    else if (view === "markets") { root.innerHTML = marketsViewHTML(); }
    $$(".nav[data-view]").forEach(t => t.classList.toggle("on", t.dataset.view === view));
  }
  function setView(v) {
    if (view === v) return;
    view = v; localStorage.setItem("dash-view", v);
    renderView();
  }
  function onData() {
    updateSideFoot(); updateChips();
    const fb = $("#statusbar"); if (fb) fb.innerHTML = statuslineHTML();
    const bdg = $("#nav-bdg"); if (bdg) bdg.textContent = (D().SERVICES || []).length;
    if (view === "dash") updateDashPanels();
    else if (view === "services") { const b = $("#svc-view-body"); if (b) b.innerHTML = servicesViewBody(); }
    else if (view === "bookmarks") { const b = $("#bm-view-body"); if (b) b.innerHTML = bookmarksViewBody(); }
    else if (view === "markets") { const b = $("#mkt-view-body"); if (b) b.innerHTML = marketsViewBody(); }
  }

  /* ---------------- init ---------------- */
  function init() {
    $("#root").innerHTML =
      '<div class="frame">' + sidebarHTML() +
      '<main class="main">' + topbarHTML() + helloHTML() +
      '<div id="view-root"></div>' +
      '<footer class="statusline" id="statusbar">' + statuslineHTML() + "</footer>" +
      "</main></div>" + ckHTML();

    renderView(); updateSideFoot(); updateChips(); updateHelloDate();
    setInterval(updateHelloDate, 1000);

    $$(".nav[data-view]").forEach(t => t.addEventListener("click", () => setView(t.dataset.view)));
    $("#btn-theme").addEventListener("click", () => {
      theme = theme === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", theme);
      localStorage.setItem("dash-theme", theme);
      $("#btn-theme").innerHTML = ic(theme === "light" ? "moon" : "sun", 15);
    });
    $("#btn-refresh").addEventListener("click", () => {
      const icEl = $("#refresh-ic"); icEl.classList.add("spin");
      Promise.resolve(window.DASH_loadLive && window.DASH_loadLive()).finally(() =>
        setTimeout(() => icEl.classList.remove("spin"), 500));
    });
    $("#btn-bell").addEventListener("click", () => setView("services"));
    $("#btn-ck").addEventListener("click", () => ckToggle(true));
    $("#ck-overlay").addEventListener("click", e => { if (e.target.id === "ck-overlay") ckToggle(false); });
    $("#ck-input").addEventListener("input", e => { ckIdx = 0; ckItems = ckCollect(e.target.value); ckRender(); });

    document.addEventListener("keydown", e => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); ckToggle(); return; }
      if (!ckOpen) return;
      if (e.key === "Escape") ckToggle(false);
      else if (e.key === "ArrowDown") { e.preventDefault(); ckIdx = Math.min(ckItems.length - 1, ckIdx + 1); ckRender(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); ckIdx = Math.max(0, ckIdx - 1); ckRender(); }
      else if (e.key === "Enter") { e.preventDefault(); ckGo(ckIdx); }
    });

    window.addEventListener("dash-data", onData);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
