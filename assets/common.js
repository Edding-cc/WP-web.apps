/* Gemeinsame Funktionen. Reines ES5 für IE11 Mobile (Windows Phone 8.1). */
(function (w, d) {
  "use strict";
  var PREFIX = "wp.";

  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  function closest(el, sel) {
    var m = Element.prototype.matches || Element.prototype.msMatchesSelector || Element.prototype.webkitMatchesSelector;
    while (el && el.nodeType === 1) { if (m.call(el, sel)) { return el; } el = el.parentNode; }
    return null;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function assign(t) {
    for (var i = 1; i < arguments.length; i++) {
      var s = arguments[i];
      for (var k in s) { if (Object.prototype.hasOwnProperty.call(s, k)) { t[k] = s[k]; } }
    }
    return t;
  }
  var store = {
    get: function (k, def) {
      try { var v = w.localStorage.getItem(PREFIX + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
    },
    set: function (k, v) { try { w.localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch (e) {} },
    wipe: function () {
      try {
        var del = [], i, k;
        for (i = 0; i < w.localStorage.length; i++) { k = w.localStorage.key(i); if (k && k.indexOf(PREFIX) === 0) { del.push(k); } }
        for (i = 0; i < del.length; i++) { w.localStorage.removeItem(del[i]); }
      } catch (e) {}
    }
  };

  var toastTimer;
  function toast(msg) {
    var t = $("#toast"); if (!t) { return; }
    t.firstChild.textContent = msg;
    t.className = "toast show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast"; }, 2200);
  }
  function copy(text) {
    var ok = false;
    try { if (w.clipboardData && w.clipboardData.setData) { ok = !!w.clipboardData.setData("Text", text); } } catch (e) {}
    if (!ok) {
      try {
        var ta = d.createElement("textarea");
        ta.value = text; ta.style.cssText = "position:fixed;left:0;top:0;opacity:0";
        d.body.appendChild(ta); ta.focus(); ta.select();
        if (ta.setSelectionRange) { ta.setSelectionRange(0, text.length); }
        ok = d.execCommand("copy");
        d.body.removeChild(ta);
      } catch (e2) { ok = false; }
    }
    toast(ok ? "Kopiert" : "Kopieren nicht möglich");
  }

  /* Zahl deutsch formatieren: 1.234,5 */
  function nf(n, dec) {
    n = Number(n);
    if (!isFinite(n)) { return "–"; }
    dec = dec == null ? 1 : dec;
    var a = Math.abs(n).toFixed(dec);
    var neg = n < 0 && parseFloat(a) > 0;
    var p = a.split(".");
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (neg ? "-" : "") + p.join(",");
  }
  function kv(pairs) {
    var h = "<dl class='kv'>";
    for (var i = 0; i < pairs.length; i++) {
      var v = pairs[i][1];
      h += "<dt>" + esc(pairs[i][0]) + "</dt><dd>" + (v == null || v === "" ? "–" : esc(v)) + "</dd>";
    }
    return h + "</dl>";
  }

  /* ---------- Farben ---------- */
  function hexToRgb(h) {
    h = h.replace("#", "");
    if (h.length === 3) { h = h.replace(/(.)/g, "$1$1"); }
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    function x(v) { v = Math.round(Math.max(0, Math.min(255, v))); return (v < 16 ? "0" : "") + v.toString(16); }
    return "#" + x(r) + x(g) + x(b);
  }
  function luminance(hex) {
    var c = hexToRgb(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  }
  /* p = Anteil von a (0..1), Rest b */
  function mix(a, b, p) {
    var A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A[0] * p + B[0] * (1 - p), A[1] * p + B[1] * (1 - p), A[2] * p + B[2] * (1 - p));
  }
  function rgbToHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0;
    if (mx !== mn) {
      var dd = mx - mn;
      s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }
  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    function f(n) {
      var k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
      return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    }
    return rgbToHex(f(0), f(8), f(4));
  }

  /* ---------- Theme (Hell/Dunkel/Akzent) ---------- */
  var settings = assign({}, store.get("settings", {}));
  var T = {};
  var extraCss = [];
  /* Design (Holo, Neutral, Metro), Akzentfarbe und Hell/Dunkel kommen zentral aus assets/design.js
     und werden auf der edding-Startseite eingestellt. Spiele lesen die Farben über getTheme(). */
  var DESIGN = w.UI ? w.UI.design : "neutral";
  function isDark() { return w.UI ? w.UI.c.dark : true; }
  function applyTheme() {
    var t = {}, k, c = w.UI ? w.UI.c : { bg: "#111316", sf: "#1b1e22", sf2: "#24282d", tx: "#e6e8eb", mu: "#9aa1aa", bd: "#30353b", ok: "#7bc47f", err: "#f08a80",
      ac: "#93b3dc", onac: "#111111", acs: "#384351", link: "#c4d5eb", dark: true };
    for (k in c) { if (Object.prototype.hasOwnProperty.call(c, k)) { t[k] = c[k]; } }
    t.design = DESIGN;
    T = t;
    var css =
      "body{background:" + t.bg + ";color:" + t.tx + "}" +
      "a{color:" + t.link + "}" +
      ".iconbtn{color:" + t.tx + "}.iconbtn:active{background:" + t.sf2 + "}" +
      ".sub,.muted,.tool .d,h2,.kv dt,.badge,label.fld,.list-item small,.nope li{color:" + t.mu + "}" +
      ".nope b{color:" + t.tx + "}" +
      ".search,input[type=text],input[type=url],input[type=search],input[type=number],input[type=tel],input[type=password],select,textarea{background:" + t.sf + ";border:1px solid " + t.bd + ";color:" + t.tx + "}" +
      ".search:focus,input:focus,select:focus,textarea:focus{border-color:" + t.act + "}" +
      ".tool{background:" + t.sf + ";border:1px solid " + t.bd + ";color:" + t.tx + "}.tool:active{border-color:" + t.act + "}" +
      ".tool .ic{background:" + t.acs + ";color:" + t.tx + "}" +
      ".card{background:" + t.sf + ";border:1px solid " + t.bd + "}" +
      ".hint{background:" + t.sf2 + ";color:" + t.mu + "}" +
      ".btn{background:" + t.ac + ";color:" + t.onac + "}.btn.tonal{background:" + t.acs + ";color:" + t.tx + "}" +
      ".btn.text{background:none;color:" + t.tx + "}.btn.danger{background:" + t.err + ";color:#fff}.btn[disabled]{opacity:.5}" +
      ".seg{border:1px solid " + t.bd + ";background:" + t.sf + "}.seg button{color:" + t.tx + "}.seg button[aria-pressed=\"true\"]{background:" + t.acs + ";font-weight:600}" +
      ".list-item{border-top:1px solid " + t.bd + "}" +
      ".badge{background:" + t.sf2 + "}.badge.ok{color:" + t.ok + "}.badge.err,.err{color:" + t.err + "}" +
      ".tg{background:" + t.bd + "}.tg:after{background:#fff}.tg[aria-pressed=\"true\"]{background:" + t.ac + "}" +
      ".toast span{background:" + t.tx + ";color:" + t.bg + "}" +
      ".calc-display{background:" + t.sf2 + "}.calc-display input{color:" + t.tx + "}" +
      ".keys button{background:" + t.sf2 + ";color:" + t.tx + "}.keys button.op{background:" + t.acs + "}.keys button.eq{background:" + t.ac + ";color:" + t.onac + ";font-weight:700}" +
      ".hist .h{border-top:1px solid " + t.bd + "}.hist .h:first-child{border-top:0}" +
      ".sw{border:2px solid " + t.bd + "}.sw[aria-pressed=\"true\"]{outline:3px solid " + t.tx + ";outline-offset:2px}" +
      ".tone{box-shadow:inset 0 0 0 1px " + t.bd + "}" +
      "canvas.chart{background:" + t.sf2 + "}" +
      "#iconOv{background:" + t.ac + ";color:" + t.onac + "}" +
      ".pos-grid button{border:1px solid " + t.bd + ";background:" + t.sf + ";color:" + t.tx + "}" +
      ".pos-grid button[aria-pressed=\"true\"]{background:" + t.ac + ";color:" + t.onac + ";border-color:" + t.ac + "}" +
      ".stats>div,.result{background:" + t.sf2 + "}.stats span{color:" + t.mu + "}" +
      ".ctl button{background:" + t.sf2 + ";color:" + t.tx + "}.ctl button.ac{background:" + t.ac + ";color:" + t.onac + "}.ctl button.tonal{background:" + t.acs + "}" +
      ".ctl button:active,.ctl button.down{background:" + t.acs + "}" +
      ".chips button{border:1px solid " + t.bd + ";background:" + t.sf + ";color:" + t.tx + "}.chips button[aria-pressed=\"true\"]{background:" + t.acs + ";border-color:" + t.act + "}" +
      ".cb{border:2px solid " + t.mu + ";background:none;color:" + t.onac + "}.cb[aria-pressed=\"true\"]{background:" + t.ac + ";border-color:" + t.ac + "}" +
      ".tbl td,.tbl th{border-top:1px solid " + t.bd + "}.tbl th{color:" + t.mu + "}" +
      ".ok{color:" + t.ok + "}.bg-sf2{background:" + t.sf2 + "}.bg-acs{background:" + t.acs + "}" +
      "body.alarm{background:" + t.ac + "}" +
      "#fsExit{background:" + t.sf2 + ";color:" + t.tx + ";box-shadow:0 0 0 1px " + t.bd + "}" +
      ".areas a{background:" + t.sf + ";border-color:" + t.bd + ";color:" + t.tx + "}.areas a.on{background:" + t.ac + ";border-color:" + t.ac + ";color:" + t.onac + "}" + FS_CSS;
    css += switchCss(t) + (DESIGN === "metro" ? metroCss(t) : DESIGN === "holo" ? holoCss(t) : "");
    for (var xi = 0; xi < extraCss.length; xi++) { css += extraCss[xi](t); }
    var el = d.getElementById("themecss");
    if (!el) { el = d.createElement("style"); el.id = "themecss"; d.getElementsByTagName("head")[0].appendChild(el); }
    if (el.styleSheet) { el.styleSheet.cssText = css; } else { el.textContent = css; }
    var m = $('meta[name="theme-color"]'); if (m) { m.setAttribute("content", t.bg); }
  }
  /* Design-Umschalter (design.js) und Ranglisten-Fenster (rangliste.js) */
  function switchCss(t) {
    return ".ui-switch{display:inline-block;white-space:nowrap;border:1px solid " + t.bd + ";border-radius:999px;overflow:hidden;background:" + t.sf + "}" +
      ".ui-switch button{border:0;background:none;padding:8px 14px;min-height:40px;color:" + t.tx + ";cursor:pointer}" +
      ".ui-switch button[aria-pressed=\"true\"]{background:" + t.acs + ";font-weight:600}" +
      ".ui-std{color:" + t.mu + ";font-size:13px;font-weight:400}.ui-switch button[aria-pressed=\"true\"] .ui-std{color:" + t.tx + "}" +
      ".ui-note{font-size:14px;color:" + t.mu + ";margin:10px 0 0}#lbPanel .lb-x{color:" + t.tx + "}#lbChip{background:" + t.acs + ";color:" + t.tx + "}" +
      ".switch input[type=checkbox]{width:22px;height:22px;-ms-flex:0 0 22px;flex:0 0 22px}";
  }
  /* Metro (Windows Phone 8.1): eckig, flach, Segoe in dünnen Schnitten. Muss im IE11 laufen. */
  function metroCss(t) {
    var sq = "button,.btn,input,select,textarea,.card,.tool,.hint,.badge,.search,.seg,.ic,.stats>div,.result,.calc-display,.toast span,.keys button,.chips button,.ctl button,.tone,.cb,canvas.chart";
    var inBg = t.dark ? "#d9d9d9" : "#ffffff";
    return sq.replace(/,/g, "{border-radius:0}") + "{border-radius:0}" + ".iconbtn{border-radius:50%}" +
      "body{font-family:\"Segoe UI\",\"Segoe WP\",Tahoma,sans-serif}" +
      "header.top h1{font-family:\"Segoe UI Light\",\"Segoe WP Light\",\"Segoe UI\",sans-serif;font-weight:300;font-size:30px;text-transform:lowercase}" +
      "header.top h1.brand{font-size:22px}" +
      "h2{font-family:\"Segoe UI Light\",\"Segoe WP Light\",\"Segoe UI\",sans-serif;font-weight:300;font-size:24px;text-transform:lowercase;color:" + t.tx + ";letter-spacing:0}" +
      ".card{border:0;background:" + t.sf2 + "}.card h3{font-weight:400;font-size:19px}" +
      ".btn,.btn.tonal,.btn.text{background:transparent;color:" + t.tx + ";border:2px solid " + t.tx + ";padding:8px 18px}" +
      ".btn.text{border-color:transparent}.btn:active,.btn.tonal:active{background:" + t.ac + ";border-color:" + t.ac + ";color:" + t.onac + "}" +
      ".btn.danger{background:transparent;border-color:" + t.err + ";color:" + t.err + "}" +
      ".search,input[type=text],input[type=url],input[type=search],input[type=number],input[type=tel],input[type=password],select,textarea{background:" + inBg + ";color:#000;border:2px solid " + (t.dark ? inBg : "#999999") + "}" +
      ".search:focus,input:focus,select:focus,textarea:focus{background:#fff;border-color:" + t.act + "}" +
      ".seg{border:0;background:none;overflow:visible}.seg button{border:2px solid " + t.tx + ";margin:0 8px 8px 0;text-transform:lowercase}" +
      ".seg button[aria-pressed=\"true\"]{background:" + t.ac + ";border-color:" + t.ac + ";color:" + t.onac + ";font-weight:400}" +
      ".tg{border-radius:0;background:transparent;border:2px solid " + t.tx + ";width:50px;height:24px;-ms-flex:0 0 50px;flex:0 0 50px}" +
      ".tg:after{border-radius:0;top:2px;left:2px;width:12px;height:16px;background:" + t.tx + "}" +
      ".tg[aria-pressed=\"true\"]{background:" + t.ac + "}.tg[aria-pressed=\"true\"]:after{left:32px}" +
      ".hint{background:none;border-left:3px solid " + t.act + ";padding:6px 12px}" +
      ".ui-switch{border:0;background:none;overflow:visible;white-space:normal}.ui-switch button{border:2px solid " + t.tx + ";margin:0 8px 8px 0;text-transform:lowercase}" +
      ".ui-switch button[aria-pressed=\"true\"]{background:" + t.ac + ";border-color:" + t.ac + ";color:" + t.onac + ";font-weight:400}.ui-std{display:none}" +
      /* Bereiche wie ein Pivot unter Windows Phone */
      ".areas a{-ms-flex:none;flex:none;padding:0;margin-right:22px;border:0;background:none;color:" + t.mu + ";font-family:\"Segoe UI Light\",\"Segoe WP Light\",\"Segoe UI\",sans-serif;font-weight:300;font-size:26px;text-transform:lowercase}" +
      ".areas a.on{background:none;color:" + t.tx + "}" +
      "a#lbChip{border-radius:0;background:" + t.ac + ";color:" + t.onac + "}#lbPanel{background:" + t.ac + ";color:" + t.onac + "}#lbPanel .btn{border-color:" + t.onac + ";color:" + t.onac + "}#lbPanel .lb-x{color:" + t.onac + "}" +
      /* Startseite: Kacheln (float statt Grid für IE11) */
      ".home-group:after{content:\"\";display:block;clear:both}.home-group h2{clear:both}" +
      ".home-group .tool{display:block;position:relative;float:left;width:48%;width:calc(50% - 8px);height:0;padding:0 0 48%;padding:0 0 calc(50% - 8px);margin:0 8px 8px 0;border:0;background:" + t.ac + ";color:" + t.onac + "}" +
      ".home-group .tool:active{-ms-transform:scale(.96);transform:scale(.96)}" +
      /* Computer: Startseite über die ganze Breite (nur neue Browser, :has) */
      "@media (min-width:900px){html:not(.dev-legacy) body:has(.home-group) .wrap{max-width:none;padding-left:4vw;padding-right:4vw}" +
      "html:not(.dev-legacy) .home-group .tool{width:calc(16.666% - 8px);padding-bottom:calc(16.666% - 8px)}" +
      "html:not(.dev-legacy) .home-group .tool .ic svg{width:40px;height:40px}html:not(.dev-legacy) .home-group .tool b{font-size:16px}}" +
      "@media (min-width:1300px){html:not(.dev-legacy) .home-group .tool{width:calc(12.5% - 8px);padding-bottom:calc(12.5% - 8px)}}" +
      ".home-group .tool .ic{position:absolute;left:10px;top:10px;width:auto;height:auto;margin:0;background:none;color:" + t.onac + ";display:block}" +
      ".home-group .tool .ic svg{width:32px;height:32px}" +
      ".home-group .tool .tx{position:absolute;left:10px;right:10px;bottom:8px}.home-group .tool b{font-weight:400;font-size:15px;line-height:1.2}.home-group .tool .d{display:none}" +
      "@media (min-width:560px){.home-group .tool{width:23%;width:calc(25% - 8px);padding-bottom:23%;padding-bottom:calc(25% - 8px)}}";
  }
  /* Holo: Tintenblau, Glas, Regenbogen-Licht. Nur in neuen Browsern (design.js erlaubt es dem IE11 nicht). */
  function holoCss(t) {
    var holo = "linear-gradient(100deg,var(--h-hc),var(--h-hv2) 50%,var(--h-hp2))";
    var frame = "linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.015)) padding-box,linear-gradient(" + t.sf + "," + t.sf + ") padding-box," +
      "linear-gradient(140deg,rgba(var(--h-hc-rgb),.34),rgba(255,255,255,.06) 38%,rgba(var(--h-hp-rgb),.28)) border-box";
    return "html{color-scheme:dark}body{font-family:\"Segoe UI Variable Text\",\"Segoe UI\",system-ui,-apple-system,Roboto,sans-serif;" +
      "background:radial-gradient(900px 420px at 50% -180px,var(--h-hi2) 0%,transparent 70%),radial-gradient(700px 420px at 110% 105%,var(--h-hi3) 0%,transparent 60%)," + t.bg + ";background-attachment:fixed}" +
      "header.top h1{padding-bottom:.15em;margin-bottom:-.15em;font-weight:800;color:transparent;background:linear-gradient(180deg,#fff 0%,var(--h-ht) 35%,#a9acdf 55%,#e3e6ff 80%,#fff 100%);-webkit-background-clip:text;background-clip:text}" +
      ".tool,.card{border:1px solid transparent;background:" + frame + ";box-shadow:0 18px 40px -28px rgba(0,0,0,.9),inset 0 1px 0 rgba(255,255,255,.07)}" +
      ".tool{transition:transform .25s cubic-bezier(.2,.8,.2,1),box-shadow .25s}" +
      ".tool .ic{background:linear-gradient(145deg,rgba(255,255,255,.2),rgba(255,255,255,.04));border:1px solid rgba(255,255,255,.16);color:#fff}" +
      ".tool .ic svg{filter:drop-shadow(0 0 5px rgba(var(--h-hc-rgb),.55))}" +
      "@media (hover:hover){.tool:hover{transform:translateY(-2px);background:linear-gradient(160deg,rgba(255,255,255,.1),rgba(255,255,255,.02)) padding-box,linear-gradient(" + t.sf + "," + t.sf + ") padding-box,linear-gradient(120deg,var(--h-hc),var(--h-hp) 40%,#ffe27a 70%,var(--h-hv)) border-box;" +
      "box-shadow:0 22px 44px -26px rgba(var(--h-hc-rgb),.55),0 0 30px -12px rgba(var(--h-hp-rgb),.5)}.btn:hover{filter:brightness(1.08)}.iconbtn:hover{background:rgba(255,255,255,.08)}}" +
      ".tool:active{transform:scale(.98)}" +
      ".areas a{border-radius:999px;background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.12)}" +
      ".areas a.on{background:linear-gradient(100deg,var(--h-hc),var(--h-hv2) 50%,var(--h-hp2));color:var(--h-hi);border-color:transparent;box-shadow:0 0 22px -6px rgba(var(--h-hc-rgb),.8)}" +
      ".btn{background:" + holo + ";color:var(--h-hi);box-shadow:0 0 18px -8px rgba(var(--h-hc-rgb),.7)}.btn:active{filter:brightness(.88)}" +
      ".btn.tonal{background:rgba(255,255,255,.07);color:" + t.tx + ";box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}.btn.text{box-shadow:none}" +
      ".btn.danger{background:linear-gradient(100deg,#ff6b8b,var(--h-hp2));color:#2a0716}" +
      ".search,input[type=text],input[type=url],input[type=search],input[type=number],input[type=tel],input[type=password],select,textarea{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.12)}" +
      ".search:focus,input:focus,select:focus,textarea:focus{border-color:var(--h-hc);box-shadow:0 0 0 3px rgba(var(--h-hc-rgb),.18)}select option{background:" + t.sf + "}" +
      ".seg,.ui-switch{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.12)}.ui-switch{padding:4px}.ui-switch button{border-radius:999px}" +
      ".seg button[aria-pressed=\"true\"],.ui-switch button[aria-pressed=\"true\"],.chips button[aria-pressed=\"true\"]{background:" + holo + ";color:var(--h-hi);border-color:transparent}" +
      ".ui-switch button[aria-pressed=\"true\"] .ui-std{color:var(--h-hi)}" +
      ".tg{background:rgba(255,255,255,.14)}.tg[aria-pressed=\"true\"]{background:" + holo + ";box-shadow:0 0 14px -4px rgba(var(--h-hc-rgb),.8)}" +
      ".hint{background:rgba(var(--h-hc-rgb),.07);border:1px solid rgba(var(--h-hc-rgb),.14)}" +
      "#lbChip{background:#2b2660;color:#ffe27a}#lbChip span{color:#e3e6ff}#lbPanel{box-shadow:0 20px 60px -10px rgba(0,0,0,.8),0 0 40px -14px rgba(var(--h-hc-rgb),.6)}" +
      "#lbPanel .lb-rank{display:inline-block;padding-bottom:.15em;margin-bottom:-.15em;color:transparent;background:linear-gradient(180deg,#fff,#ffe27a 60%,#c9961f);-webkit-background-clip:text;background-clip:text}";
  }
  function saveSettings() { store.set("settings", settings); }
  /* Seiten können eigene Farbregeln ergänzen: themeCss(function (t) { return "..."; }) */
  function themeCss(fn) { extraCss.push(fn); applyTheme(); }

  /* ---------- Zufall: crypto.getRandomValues, im IE11 msCrypto ---------- */
  var cryptoObj = w.crypto || w.msCrypto;
  var secureRandom = !!(cryptoObj && cryptoObj.getRandomValues);
  function randU32() {
    if (secureRandom) {
      try { var a = new Uint32Array(1); cryptoObj.getRandomValues(a); return a[0]; } catch (e) {}
    }
    return Math.floor(Math.random() * 4294967296);
  }
  /* gleichverteilte Ganzzahl 0 … n-1 (Ablehnungsverfahren gegen Modulo-Verzerrung) */
  function rnd(n) {
    var lim = 4294967296 - (4294967296 % n), x;
    do { x = randU32(); } while (x >= lim);
    return x % n;
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ---------- Touch: Pointer Events (IE11), MSPointer (IE10), Touch/Maus ---------- */
  var PE = w.PointerEvent ? ["pointerdown", "pointerup", "pointercancel"] :
    w.MSPointerEvent ? ["MSPointerDown", "MSPointerUp", "MSPointerCancel"] : null;
  function on(el, ev, fn) { el.addEventListener(ev, fn, false); }
  /* löst sofort beim Antippen aus; mit repeat (ms) wiederholt beim Halten */
  function onPress(el, fn, repeat) {
    var t1, t2;
    function stop() { clearTimeout(t1); clearInterval(t2); }
    function start(e) {
      if (e.preventDefault) { e.preventDefault(); }
      stop(); fn(e);
      if (repeat) { t1 = setTimeout(function () { t2 = setInterval(fn, repeat); }, 280); }
    }
    el.style.msTouchAction = "none"; el.style.touchAction = "none";
    if (PE) { on(el, PE[0], start); on(d, PE[1], stop); on(d, PE[2], stop); }
    else { on(el, "touchstart", start); on(d, "touchend", stop); on(d, "touchcancel", stop); on(el, "mousedown", start); on(d, "mouseup", stop); }
  }
  /* Wischgeste: fn("left" | "right" | "up" | "down") */
  function onSwipe(el, fn, minDist) {
    var sx = 0, sy = 0, active = false;
    minDist = minDist || 24;
    function start(x, y) { sx = x; sy = y; active = true; }
    function end(x, y) {
      if (!active) { return; }
      active = false;
      var dx = x - sx, dy = y - sy, ax = Math.abs(dx), ay = Math.abs(dy);
      if (Math.max(ax, ay) < minDist) { return; }
      fn(ax > ay ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
    }
    el.style.msTouchAction = "none"; el.style.touchAction = "none";
    if (PE) {
      on(el, PE[0], function (e) { start(e.clientX, e.clientY); });
      on(d, PE[1], function (e) { end(e.clientX, e.clientY); });
      on(d, PE[2], function () { active = false; });
    } else {
      on(el, "touchstart", function (e) { var p = e.touches[0]; start(p.clientX, p.clientY); });
      on(el, "touchmove", function (e) { if (active) { e.preventDefault(); } });
      on(d, "touchend", function (e) { var p = e.changedTouches[0]; end(p.clientX, p.clientY); });
      on(el, "mousedown", function (e) { start(e.clientX, e.clientY); });
      on(d, "mouseup", function (e) { end(e.clientX, e.clientY); });
    }
  }
  /* Pfeiltasten und WASD: fn("left" | ...) – für Tastatur und Emulator */
  function onArrows(fn) {
    var K = { 37: "left", 38: "up", 39: "right", 40: "down", 65: "left", 87: "up", 68: "right", 83: "down" };
    on(d, "keydown", function (e) {
      var t = e.target && e.target.tagName;
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT") { return; }
      if (K[e.keyCode]) { e.preventDefault(); fn(K[e.keyCode], e); }
    });
  }

  /* Nutzbare Inhaltsbreite für Spielfelder (Breite von <main> ohne Innenabstand).
     Fallback auf die Fensterbreite, falls <main> wie im alten IE 0 meldet. */
  function contentWidth() {
    var m = d.getElementsByTagName("main")[0], cw = m ? m.clientWidth : 0;
    if (!cw) { cw = Math.min(d.documentElement.clientWidth || w.innerWidth || 352, 760); }
    return Math.max(160, cw - 32);
  }

  /* ---------- Vollbild ----------
     Auf App-Seiten blendet der Vollbildmodus Kopfzeile und Hilfetexte (.help) aus; Spiele passen ihr
     Feld mit fitWidth/availHeight an die Fensterhöhe an. In Browsern mit Fullscreen-API zusätzlich echtes Vollbild.
     Dort folgt die Ansicht dem echten Vollbild (Wunsch vom 21.12.2026): Beendet das Gerät es, kommt sofort die normale Ansicht
     zurück, und jede Seite startet normal, weil der Browser es bei jedem Seitenwechsel beendet.
     Ohne echtes Vollbild (IE11, siehe toggleFs) bleibt die Ansicht wie gewählt und gilt für alle Apps (Schlüssel fs). */
  /* Regeln stehen hier statt in style.css: so passen sie immer zur Logik, auch wenn der
     Offline-Speicher oder ein Zwischenspeicher eine ältere style.css liefert */
  var FS_CSS = "#fsExit{float:right;margin:0 0 6px 8px;width:38px;height:38px;border-radius:50%;border:0;padding:0;cursor:pointer;display:none}" +
    "#fsExit svg{width:20px;height:20px;vertical-align:middle}html.fs #fsExit{display:block}" +
    "html.fs header.top,html.fs .help{display:none}html.fs main.wrap{padding-top:6px;padding-bottom:8px}" +
    "html.fs h2{margin-top:12px}html.fs .stats{margin-bottom:6px}html.fs .stats>div{padding:3px 4px}html.fs .stats b{font-size:17px}html.fs .stats span{font-size:11px}" +
    "html.fs .chips button{min-height:32px;padding:4px 12px;font-size:13px;margin-bottom:4px}html.fs .ctl button{height:48px}";
  var isApp = w.ROOT === "../../", canFs = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled),
    fsOn = isApp && !canFs && !!store.get("fs", false), fsReal = false;
  var FS_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>';
  var FS_EXIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"/></svg>';
  function isFs() { return fsOn; }
  function setFsClass() {
    var el = d.documentElement;
    el.className = el.className.replace(/\s*\bfs\b/g, "") + (fsOn ? " fs" : "");
  }
  /* Höhe, die ein Spielfeld bekommen darf: Fensterhöhe minus alles andere auf der Seite */
  function availHeight(board) {
    var vh = w.innerHeight || d.documentElement.clientHeight || 640;
    if (!board || !d.body) { return vh; }
    /* Bereiche mit .fsx (z. B. Einstellungen unter dem Spiel) dürfen unterhalb des Bildschirms liegen */
    var other = d.body.offsetHeight - board.offsetHeight, xs = $$(".fsx"), k, cs;
    for (k = 0; k < xs.length; k++) {
      cs = w.getComputedStyle ? w.getComputedStyle(xs[k], null) : null;
      other -= xs[k].offsetHeight + (cs ? (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0) : 0);
    }
    return Math.max(120, vh - other - 4);
  }
  /* Breite eines Spielfelds mit Seitenverhältnis aspect (Höhe/Breite); im Vollbild zusätzlich höhenbegrenzt */
  function fitWidth(maxW, aspect, board, minW) {
    var W = Math.min(contentWidth(), maxW || 100000);
    /* Breite Seite (Verwaltung → Seitenbreite): nicht höher als das Fenster, aber nie kleiner als minW (sonst: als bei normaler Breite) */
    var wide = W > 728 && /(^|\s)breit(\s|$)/.test(d.documentElement.className);
    if (!board || !(fsOn || wide)) { return W; }
    return Math.max(fsOn ? 160 : minW || 728, Math.min(W, Math.floor(availHeight(board) / aspect)));
  }
  function relayout() { if (typeof w.onresize === "function") { try { w.onresize(); } catch (e) {} } }
  function setFs(on) { fsOn = on; if (!canFs) { store.set("fs", on); } setFsClass(); }
  /* Echtes Vollbild ist zu Ende (Gerät, Esc, Zurück-Taste): Ansicht zurückschalten */
  function syncFs() {
    if (d.fullscreenElement || d.webkitFullscreenElement) { fsReal = true; return; }
    if (!fsReal) { return; }
    fsReal = false;
    if (fsOn) { setFs(false); relayout(); setTimeout(relayout, 350); }
  }
  if (isApp && canFs) {
    d.addEventListener("fullscreenchange", syncFs, false);
    d.addEventListener("webkitfullscreenchange", syncFs, false);
    d.addEventListener("visibilitychange", syncFs, false);
  }
  function toggleFs() {
    var el = d.documentElement;
    setFs(!fsOn);
    try {
      /* bewusst ohne msRequestFullscreen: im IE11 auf Windows Phone sperrt das Scrollen und verschiebt die Breite */
      if (fsOn) { if (el.requestFullscreen) { el.requestFullscreen(); } else if (el.webkitRequestFullscreen) { el.webkitRequestFullscreen(); } }
      else if (d.fullscreenElement && d.exitFullscreen) { d.exitFullscreen(); }
      else if (d.webkitFullscreenElement && d.webkitExitFullscreen) { d.webkitExitFullscreen(); }
    } catch (e) {}
    w.scrollTo(0, 0); relayout(); setTimeout(relayout, 350);
  }
  function initFs() {
    var hd = $("header.top .wrap"), set, b, x;
    if (!isApp || !hd) { return; }
    set = hd.querySelector('a[href$="einstellungen/"]');
    b = d.createElement("button"); b.className = "iconbtn"; b.id = "fsBtn"; b.setAttribute("aria-label", "Vollbild"); b.innerHTML = FS_ICON;
    hd.insertBefore(b, set || null);
    x = d.createElement("button"); x.id = "fsExit"; x.setAttribute("aria-label", "Vollbild beenden"); x.innerHTML = FS_EXIT;
    /* oben rechts in die Seite, der Inhalt fließt darum herum (kein fester Knopf über dem Inhalt) */
    set = $("main"); if (set) { set.insertBefore(x, set.firstChild); } else { d.body.appendChild(x); }
    b.onclick = toggleFs; x.onclick = toggleFs;
    if (fsOn) { relayout(); }
  }
  if (isApp) { setFsClass(); }

  /* ---------- Favoriten ----------
     Apps und Tools mit dem Stern als Favorit markieren (Schlüssel fav, nur in diesem Browser).
     Auf der Startseite stehen die Favoriten des gewählten Bereichs (Tools oder Spiele) oben; auf jeder App-/Tool-Seite gibt es den Stern in der Kopfzeile. */
  function favList() { var f = store.get("fav", []); return Object.prototype.toString.call(f) === "[object Array]" ? f : []; }
  function isFav(id) { return favList().indexOf(id) >= 0; }
  function toggleFav(id) {
    var f = favList(), i = f.indexOf(id);
    if (i >= 0) { f.splice(i, 1); } else { f.push(id); }
    store.set("fav", f);
    return i < 0;
  }
  function starSvg(on) { return '<svg viewBox="0 0 24 24" fill="' + (on ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>'; }
  function initFavBtn() {
    var m = /\/(apps|tools)\/([^\/]+)\/(index\.html)?$/.exec(w.location.pathname), hd = $("header.top .wrap"), b, id;
    if (!m || !hd || $("#favBtn")) { return; }
    id = decodeURIComponent(m[2]);
    b = d.createElement("button"); b.className = "iconbtn fav-btn"; b.id = "favBtn";
    function upd() { var on = isFav(id); b.innerHTML = starSvg(on); b.className = "iconbtn fav-btn" + (on ? " on" : ""); b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", on ? "Aus Favoriten entfernen" : "Als Favorit markieren"); }
    b.onclick = function () { toast(toggleFav(id) ? "Zu den Favoriten hinzugefügt" : "Aus den Favoriten entfernt"); upd(); };
    upd();
    hd.insertBefore(b, $("#fsBtn") || hd.querySelector('a[href$="einstellungen/"]') || null);
  }

  /* ---------- Hilfen für Zahlen und Zeiten ---------- */
  function pad(n, len) { n = String(n); while (n.length < (len || 2)) { n = "0" + n; } return n; }
  /* ms → "1:02:03" bzw. "02:03", mit tenths ",4" */
  function fmtDur(ms, tenths) {
    if (ms < 0) { ms = 0; }
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    var out = (h ? h + ":" + pad(m) : pad(m)) + ":" + pad(s % 60);
    return tenths ? out + "," + Math.floor(ms % 1000 / 100) : out;
  }
  /* "1.234,5" oder "1234.5" → Zahl, sonst NaN */
  function parseNum(v) {
    v = String(v == null ? "" : v).replace(/[\s\u00a0']/g, "");
    if (v.indexOf(",") >= 0) { v = v.replace(/\./g, "").replace(",", "."); }
    return /^[+\-]?(\d+\.?\d*|\.\d+)(e[+\-]?\d+)?$/i.test(v) ? parseFloat(v) : NaN;
  }
  /* Zahl mit bis zu sig signifikanten Stellen, deutsch formatiert (sehr groß/klein: 1,23e-9) */
  function fmtG(v, sig) {
    v = Number(v);
    if (!isFinite(v)) { return "–"; }
    if (v === 0) { return "0"; }
    var a = Math.abs(v);
    if (a >= 1e15 || a < 1e-6) { return v.toExponential((sig || 10) - 1).replace(/\.?0+e/, "e").replace(".", ","); }
    var str = String(Number(v.toPrecision(sig || 10)));
    if (/e/i.test(str)) { str = Number(str).toFixed(12).replace(/0+$/, ""); }
    var p = str.replace("-", "").split(".");
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (v < 0 ? "-" : "") + p[0] + (p[1] ? "," + p[1] : "");
  }
  /* Signal am Ende eines Timers: Vibration, Ton (wenn der Browser es kann), Blinken */
  var audioCtx = null;
  function beep(times) {
    times = times || 3;
    try { if (navigator.vibrate) { navigator.vibrate([300, 150, 300, 150, 300]); } } catch (e) {}
    try {
      var AC = w.AudioContext || w.webkitAudioContext;
      if (AC) {
        audioCtx = audioCtx || new AC();
        for (var i = 0; i < times; i++) {
          var o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + i * 0.45;
          o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
          g.gain.setValueAtTime(0.25, t0); g.gain.setValueAtTime(0, t0 + 0.3);
          o.start(t0); o.stop(t0 + 0.32);
        }
      }
    } catch (e2) {}
    var n = 0, b = d.body;
    var iv = setInterval(function () {
      b.className = n % 2 ? b.className.replace(/\s*alarm/g, "") : b.className + " alarm";
      if (++n >= times * 2) { clearInterval(iv); b.className = b.className.replace(/\s*alarm/g, ""); }
    }, 350);
  }

  /* ---------- Töne (Paket 6) ----------
     Der IE11 auf Windows Phone 8.1 kennt kein WebAudio. Darum spielen hier kleine MP3-Dateien (assets/toene/<name>.mp3), die aus
     denselben Klängen wie in systemtools-web erzeugt sind (alle Töne; Würfeln mit 2+ Würfeln = wuerfel2). Nur der Zeichenblock-Stift
     und eigene Klänge (SND.fx) bleiben still. Ein/Aus und Lautstärke wie dort (Schlüssel wp.snd = {on, vol}; Standard an, Mittel).
     Gleiche Schnittstelle: SND.play(name, {delay, vol, n}), SND.end(true|false|null), SND.pen() (still), SND.fx() (still). */
  var SND_FILES = "abprall alarm aus bonus dran explosion falsch flattern generator hebel hitze karte kassette klick kommt letzte lichtan lichtaus linie los luefteran muenze nachricht niederlage platsch platteraus platterein plop pop punkt ratsche rechneraus reihe remis rochade schach schalter schlag schritt1 schritt2 schuss sekunde sieg sprung stecker stein stimme stroman tasse tick treffer tropfen ventil versenkt wand wasser wischen wuerfel wuerfel2 zisch zug", SND_LOOPS = " summen kaffee ";
  var SND_APPS = ["spieleabend", "turnier", "bluescreen", "quiz", "montagsmaler", "krakelkette", "drumherum", "funkspruch", "wortbombe", "schaetzrunde", "stadtland", "flunkern", "maumau", "luegenbecher", "schach", "dame", "reversi", "mancala", "backgammon", "ludo", "leiter", "tictactoe", "ultimate", "vierreihe",
    "kaesekaestchen", "weristes", "carrom", "stb", "fuenfwuerfel", "schiffe",
    "autoduell", "brokentiles", "gravityrun", "happybirds", "hockey", "kartoffel", "kicker", "mathe", "popitduell", "reflex",
    "saebel", "schlangen", "schleuder", "slotcars", "spikes", "sumo", "symbole", "tauziehen", "taxirennen", "western", "zielschiessen",
    "asteroiden", "snake", "tetris", "mauerbrecher", "flattervogel", "pingpong", "bubbles", "messer", "holzfaeller", "wheelie", "animaltower", "blockpuzzle",
    "minesweeper", "2048", "sudoku", "memory", "solitaer", "popit", "ringsort", "parkplatz", "tagesaufgabe", "matheheft", "zahlenpaare", "codeknacken", "galgen", "schiebepuzzle", "lichteraus", "reaktion", "wuerfel", "gluecksrad", "zaehler"];
  var SND = (function () {
    var VOL = [0.3, 0.6, 1], pool = {}, ok = !!w.Audio;
    function cfg() { var c = store.get("snd", null) || {}; return { on: c.on !== false, vol: VOL[c.vol] != null ? c.vol : 1 }; }
    function get(f) {   // drei Spieler je Datei, damit schnelle Wiederholungen nicht abbrechen
      var l = pool[f], k, a;
      if (!l) { l = pool[f] = []; for (k = 0; k < 3; k++) { try { a = new w.Audio((w.ROOT || "") + "assets/toene/" + f + ".mp3"); a.preload = "auto"; l.push(a); } catch (e) {} } l.i = 0; }
      if (!l.length) { return null; }
      l.i = (l.i + 1) % l.length; return l[l.i];
    }
    function now(f, v) {
      var a = get(f); if (!a) { return; }
      try { a.volume = Math.max(0, Math.min(1, VOL[cfg().vol] * v)); if (a.currentTime) { a.currentTime = 0; } v = a.play(); if (v && v["catch"]) { v["catch"](function () {}); } } catch (e) {}   // ohne Tippen auf der Seite sperrt der Browser den Ton
    }
    function play(name, opt) {
      var f = name === "wuerfel" && opt && opt.n > 1 ? "wuerfel2" : name, v = opt && opt.vol != null ? opt.vol : 1;
      if (!ok || !cfg().on || d.hidden || (" " + SND_FILES + " ").indexOf(" " + f + " ") < 0) { return; }
      if (opt && opt.delay) { setTimeout(function () { now(f, v); }, opt.delay * 1000); } else { now(f, v); }
    }
    function set(c) { store.set("snd", assign({}, store.get("snd", {}), c)); }
    // Dauerton -> {stop} oder null; sperrt der Browser den Ton noch, beginnt er beim nächsten Tippen
    function loop(name) {
      var a, an = true, ev = ["click", "touchend", "keydown"], k;
      if (!ok || !cfg().on || d.hidden || SND_LOOPS.indexOf(" " + name + " ") < 0) { return null; }
      function los() { var p; if (!an || d.hidden) { return; } try { p = a.play(); if (p && p["catch"]) { p["catch"](function () {}); } } catch (e) {} }
      function tipp() { if (a.paused) { los(); } }
      function sicht() { if (d.hidden) { a.pause(); } else { los(); } }
      try { a = new w.Audio((w.ROOT || "") + "assets/toene/" + name + ".mp3"); a.loop = true; a.volume = VOL[cfg().vol]; } catch (e) { return null; }
      for (k = 0; k < ev.length; k++) { d.addEventListener(ev[k], tipp, true); } d.addEventListener("visibilitychange", sicht, false); los();
      return { stop: function () { if (!an) { return; } an = false; for (k = 0; k < ev.length; k++) { d.removeEventListener(ev[k], tipp, true); } d.removeEventListener("visibilitychange", sicht, false); try { a.pause(); a.removeAttribute("src"); } catch (e) {} } };
    }
    return {
      play: play, loop: loop, cfg: cfg, set: set,
      on: function () { return cfg().on; },
      end: function (won) { play(won == null ? "remis" : won ? "sieg" : "niederlage"); },
      pen: function () { return { move: function () {}, stop: function () {} }; },
      fx: function () {}
    };
  })();
  function spkSvg(on) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/>' +
      (on ? '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>' : '<path d="M16 9l5 6M21 9l-5 6"/>') + "</svg>";
  }
  function initSndBtn() {
    var m = /\/apps\/([^\/]+)\/(index\.html)?$/.exec(w.location.pathname), hd = $("header.top .wrap"), b, i, hit = false;
    if (!m || !hd || $("#sndBtn")) { return; }
    for (i = 0; i < SND_APPS.length; i++) { if (SND_APPS[i] === decodeURIComponent(m[1])) { hit = true; } }
    if (!hit) { return; }
    b = d.createElement("button"); b.className = "iconbtn"; b.id = "sndBtn";
    function upd() { var on = SND.on(); b.innerHTML = spkSvg(on); b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", on ? "Ton aus" : "Ton an"); }
    b.onclick = function () { var on = !SND.on(); SND.set({ on: on }); upd(); if (on) { SND.play("klick"); } toast(on ? "Ton an" : "Ton aus"); };
    upd();
    hd.insertBefore(b, $("#favBtn") || $("#fsBtn") || hd.querySelector('a[href$="einstellungen/"]') || null);
  }

  /* ---------- FPS-Messung und Overlay ---------- */
  var POS = ["Oben links", "Oben Mitte", "Oben rechts", "Mitte links", "Mitte", "Mitte rechts", "Unten links", "Unten Mitte", "Unten rechts"];
  var fpsCfg = assign({ on: false, pos: 2, color: "#ffffff", bg: "#000000", bgOn: true, bgAlpha: 60, size: 16, radius: 8 }, store.get("fps", {}));
  var raf = w.requestAnimationFrame || w.msRequestAnimationFrame || w.webkitRequestAnimationFrame || function (fn) { return w.setTimeout(function () { fn(+new Date()); }, 16); };
  var caf = w.cancelAnimationFrame || w.msCancelAnimationFrame || w.webkitCancelAnimationFrame || w.clearTimeout;
  var fpsMeter = {
    frames: [], subs: [], id: 0, fps: 0,
    tick: function (t) {
      var f = fpsMeter.frames; f.push(t);
      while (f.length && t - f[0] > 1000) { f.shift(); }
      fpsMeter.fps = f.length;
      for (var i = 0; i < fpsMeter.subs.length; i++) { fpsMeter.subs[i](t); }
      fpsMeter.id = raf(fpsMeter.tick);
    },
    sub: function (fn) {
      fpsMeter.subs.push(fn);
      if (!fpsMeter.id) { fpsMeter.id = raf(fpsMeter.tick); }
      return function () {
        var i = fpsMeter.subs.indexOf(fn); if (i >= 0) { fpsMeter.subs.splice(i, 1); }
        if (!fpsMeter.subs.length) { caf(fpsMeter.id); fpsMeter.id = 0; fpsMeter.frames = []; }
      };
    }
  };
  var overlayUnsub = null;
  function applyOverlay() {
    var o = $("#fpsOverlay"); if (!o) { return; }
    store.set("fps", fpsCfg);
    if (!fpsCfg.on) { o.style.display = "none"; if (overlayUnsub) { overlayUnsub(); overlayUnsub = null; } return; }
    var col = fpsCfg.pos % 3, row = Math.floor(fpsCfg.pos / 3), rgb = hexToRgb(fpsCfg.bg), s = o.style;
    s.display = "block"; s.color = fpsCfg.color; s.fontSize = fpsCfg.size + "px"; s.borderRadius = fpsCfg.radius + "px";
    s.background = fpsCfg.bgOn ? "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + (fpsCfg.bgAlpha / 100) + ")" : "transparent";
    s.top = row === 0 ? "8px" : row === 1 ? "50%" : "auto";
    s.bottom = row === 2 ? "8px" : "auto";
    s.left = col === 0 ? "8px" : col === 1 ? "50%" : "auto";
    s.right = col === 2 ? "8px" : "auto";
    s.transform = "translate(" + (col === 1 ? "-50%" : "0") + "," + (row === 1 ? "-50%" : "0") + ")";
    s.msTransform = s.transform;
    if (!overlayUnsub) {
      var last = 0;
      overlayUnsub = fpsMeter.sub(function (t) { if (t - last > 250) { last = t; o.textContent = fpsMeter.fps + " FPS"; } });
    }
  }

  /* ---------- Werkzeugliste (Startseite, Verknüpfungen) ---------- */
  var TOOLS = [
    { id: "rechner", dir: "tools", title: "Rechner" },
    { id: "fps", dir: "tools", title: "Bildrate (FPS)" },
    { id: "bewegung", dir: "tools", title: "Bewegung" },
    { id: "geraeteinfo", dir: "tools", title: "Geräteinfo" },
    { id: "netzwerk", dir: "tools", title: "Netzwerk" },
    { id: "speedtest", dir: "tools", title: "Speedtest" },
    { id: "datenvolumen", dir: "tools", title: "Datenvolumen" },
    { id: "licht", dir: "tools", title: "Bildschirmlicht" },
    { id: "palette", dir: "tools", title: "Farbe & Palette" },
    { id: "verknuepfungen", dir: "tools", title: "Verknüpfungen" },
    { id: "minesweeper", dir: "apps", title: "Minesweeper" },
    { id: "2048", dir: "apps", title: "2048" },
    { id: "snake", dir: "apps", title: "Snake" },
    { id: "tetris", dir: "apps", title: "Tetris" },
    { id: "sudoku", dir: "apps", title: "Sudoku" },
    { id: "memory", dir: "apps", title: "Memory" },
    { id: "schiebepuzzle", dir: "apps", title: "Schiebepuzzle" },
    { id: "tictactoe", dir: "apps", title: "Tic-Tac-Toe" },
    { id: "vierreihe", dir: "apps", title: "4 Gewinnt" },
    { id: "reversi", dir: "apps", title: "Reversi" },
    { id: "asteroiden", dir: "apps", title: "Asteroiden" },
    { id: "bubbles", dir: "apps", title: "Bubble Shooter" },
    { id: "spieleabend", dir: "apps", title: "Spieleabend" },
    { id: "turnier", dir: "apps", title: "Turnier" },
    { id: "imposter", dir: "apps", title: "Imposter" },
    { id: "stadtland", dir: "apps", title: "Stadt, Land, Fluss" },
    { id: "luegenbecher", dir: "apps", title: "Lügenbecher" },
    { id: "maumau", dir: "apps", title: "Mau-Mau" },
    { id: "bluescreen", dir: "apps", title: "Bluescreen" },
    { id: "quiz", dir: "apps", title: "Live-Quiz" },
    { id: "montagsmaler", dir: "apps", title: "Montagsmaler" },
    { id: "krakelkette", dir: "apps", title: "Krakelkette" },
    { id: "flunkern", dir: "apps", title: "Flunker-Lexikon" },
    { id: "drumherum", dir: "apps", title: "Drumherum" },
    { id: "schaetzrunde", dir: "apps", title: "Schätzrunde" },
    { id: "funkspruch", dir: "apps", title: "Funkspruch" },
    { id: "wortbombe", dir: "apps", title: "Wortbombe" },
    { id: "werwolf", dir: "apps", title: "Werwolf" },
    { id: "ultimate", dir: "apps", title: "Ultimate Tic-Tac-Toe" },
    { id: "mancala", dir: "apps", title: "Mancala" },
    { id: "kaesekaestchen", dir: "apps", title: "Käsekästchen" },
    { id: "ludo", dir: "apps", title: "Mensch ärgere dich nicht" },
    { id: "backgammon", dir: "apps", title: "Backgammon" },
    { id: "ssp", dir: "apps", title: "Schere, Stein, Papier" },
    { id: "reflex", dir: "apps", title: "Reflex-Rennen" },
    { id: "mathe", dir: "apps", title: "Mathe-Duell" },
    { id: "stb", dir: "apps", title: "Shut the Box" },
    { id: "leiter", dir: "apps", title: "Leiterspiel" },
    { id: "kartoffel", dir: "apps", title: "Heiße Kartoffel" },
    { id: "tauziehen", dir: "apps", title: "Tauziehen" },
    { id: "hockey", dir: "apps", title: "Luft-Hockey" },
    { id: "schlangen", dir: "apps", title: "Schlangen-Duell" },
    { id: "zielschiessen", dir: "apps", title: "Zielschießen" },
    { id: "schleuder", dir: "apps", title: "Schleuder-Puck" },
    { id: "slotcars", dir: "apps", title: "Slot Cars" },
    { id: "autoduell", dir: "apps", title: "Auto-Duell" },
    { id: "taxirennen", dir: "apps", title: "Taxi-Rennen" },
    { id: "western", dir: "apps", title: "Western-Duell" },
    { id: "sumo", dir: "apps", title: "Sumo" },
    { id: "saebel", dir: "apps", title: "Säbel" },
    { id: "kicker", dir: "apps", title: "Tischfußball" },
    { id: "carrom", dir: "apps", title: "Carrom" },
    { id: "weristes", dir: "apps", title: "Wer ist es?" },
    { id: "messer", dir: "apps", title: "Messerwurf" },
    { id: "wheelie", dir: "apps", title: "Wheelie" },
    { id: "holzfaeller", dir: "apps", title: "Holzfäller" },
    { id: "blockpuzzle", dir: "apps", title: "Block-Puzzle" },
    { id: "ringsort", dir: "apps", title: "Ringe sortieren" },
    { id: "tagesaufgabe", dir: "apps", title: "Tagesaufgabe" },
    { id: "parkplatz", dir: "apps", title: "Parkplatzchaos" },
    { id: "matheheft", dir: "apps", title: "Matheheft-Jagd" },
    { id: "popit", dir: "apps", title: "Pop-It" },
    { id: "zahlenpaare", dir: "apps", title: "Zahlenpaare" },
    { id: "popitduell", dir: "apps", title: "Pop-It zu zweit" },
    { id: "happybirds", dir: "apps", title: "Happy Birds" },
    { id: "gravityrun", dir: "apps", title: "Gravity Run" },
    { id: "spikes", dir: "apps", title: "Spikes" },
    { id: "brokentiles", dir: "apps", title: "Broken Tiles" },
    { id: "dame", dir: "apps", title: "Dame" },
    { id: "symbole", dir: "apps", title: "Double" },
    { id: "animaltower", dir: "apps", title: "Animal Tower" },
    { id: "schach", dir: "apps", title: "Schach" },
    { id: "schiffe", dir: "apps", title: "Schiffe versenken" },
    { id: "codeknacken", dir: "apps", title: "Code knacken" },
    { id: "galgen", dir: "apps", title: "Galgenmännchen" },
    { id: "mauerbrecher", dir: "apps", title: "Mauerbrecher" },
    { id: "flattervogel", dir: "apps", title: "Flattervogel" },
    { id: "farbfolge", dir: "apps", title: "Farbfolge" },
    { id: "lichteraus", dir: "apps", title: "Lichter aus" },
    { id: "reaktion", dir: "apps", title: "Reaktionstest" },
    { id: "solitaer", dir: "apps", title: "Solitär" },
    { id: "fuenfwuerfel", dir: "apps", title: "Fünf Würfel" },
    { id: "pingpong", dir: "apps", title: "Ping-Pong" },
    { id: "zeichnen", dir: "apps", title: "Zeichenblock" },
    { id: "gluecksrad", dir: "apps", title: "Glücksrad" },
    { id: "laufschrift", dir: "apps", title: "Laufschrift" },
    { id: "social", dir: "apps", title: "Social" },
    { id: "notizen", dir: "apps", title: "Notizen" },
    { id: "todo", dir: "apps", title: "To-do-Liste" },
    { id: "listen", dir: "apps", title: "Gemeinsame Listen" },
    { id: "stoppuhr", dir: "apps", title: "Stoppuhr" },
    { id: "timer", dir: "apps", title: "Timer & Pomodoro" },
    { id: "wuerfel", dir: "apps", title: "Würfel & Münze" },
    { id: "passwort", dir: "apps", title: "Passwortgenerator" },
    { id: "einmal", dir: "apps", title: "Einmal-Nachricht" },
    { id: "qr", dir: "apps", title: "QR-Code" },
    { id: "einheiten", dir: "apps", title: "Einheitenrechner" },
    { id: "prozent", dir: "apps", title: "Prozentrechner" },
    { id: "trinkgeld", dir: "apps", title: "Trinkgeldrechner" },
    { id: "zaehler", dir: "apps", title: "Zähler" },
    { id: "datum", dir: "apps", title: "Datum & Fristen" },
    { id: "ausgaben", dir: "apps", title: "Ausgaben teilen" },
    { id: "terminfinder", dir: "apps", title: "Terminfinder" },
    { id: "text", dir: "apps", title: "Textwerkzeuge" },
    { id: "textvergleich", dir: "apps", title: "Text-Vergleich" },
    { id: "uebersetzer", dir: "apps", title: "Übersetzer" },
    { id: "subnetz", dir: "apps", title: "Subnetzrechner" },
    { id: "zahlensysteme", dir: "apps", title: "Zahlensysteme" },
    { id: "ports", dir: "apps", title: "Ports" },
    { id: "lernkarten", dir: "apps", title: "Lernkarten Netzwerk" },
    { id: "phishing", dir: "apps", title: "Phishing-Trainer" },
    { id: "befehle", dir: "apps", title: "Befehle" },
    { id: "buchstabieren", dir: "apps", title: "Buchstabieren & Morse" }
  ];
  function toolUrl(t) { return (w.ROOT || "") + (t.dir || "tools") + "/" + t.id + "/"; }

  /* Offline (Application Cache, IE10/IE11). Die Liste steht in offline.appcache. */
  var offlineSubs = [];
  var offline = {
    // "none" | "checking" | "downloading" | "ready" | "update" | "error" | "obsolete"
    state: "none", loaded: 0, total: 0,
    sub: function (fn) { offlineSubs.push(fn); },
    update: function () { var ac = w.applicationCache; if (!ac) { return false; } try { ac.update(); return true; } catch (e) { return false; } }
  };
  function offlineSet(st) {
    offline.state = st;
    for (var i = 0; i < offlineSubs.length; i++) { try { offlineSubs[i](offline); } catch (e) {} }
  }
  (function () {
    var ac = w.applicationCache; if (!ac || !ac.addEventListener) { return; }
    var S = { 1: "ready", 2: "checking", 3: "downloading", 4: "update", 5: "obsolete" };
    offline.state = S[ac.status] || "none";
    ac.addEventListener("checking", function () { offlineSet("checking"); }, false);
    ac.addEventListener("downloading", function () { offline.loaded = 0; offline.total = 0; offlineSet("downloading"); }, false);
    ac.addEventListener("progress", function (e) { if (e && e.lengthComputable) { offline.loaded = e.loaded; offline.total = e.total; } offlineSet("downloading"); }, false);
    ac.addEventListener("noupdate", function () { offlineSet("ready"); }, false);
    ac.addEventListener("cached", function () { offlineSet("ready"); toast("Alle Apps sind jetzt offline verfügbar"); }, false);
    ac.addEventListener("updateready", function () {
      try { ac.swapCache(); } catch (e) {}
      offlineSet("update"); toast("Neue Version geladen – beim nächsten Öffnen aktiv");
    }, false);
    ac.addEventListener("obsolete", function () { offlineSet("obsolete"); }, false);
    ac.addEventListener("error", function () { offlineSet(w.navigator.onLine === false && ac.status === 1 ? "ready" : "error"); }, false);
  })();

  /* Läuft in diesem Browser ein Spieleabend, führt abend.js von Spiel zu Spiel */
  try {
    if (w.UI && w.UI.onServer && w.localStorage.getItem("ab.id") && /\/apps\//.test(w.location.pathname)) {
      var ab = d.createElement("script"); ab.src = "../../assets/abend.js"; d.getElementsByTagName("head")[0].appendChild(ab);
    }
  } catch (e) {}

  w.favList = favList; w.isFav = isFav; w.toggleFav = toggleFav; w.starSvg = starSvg;
  /* Per Zurück wiederhergestellte Seiten neu laden, damit geänderte Einstellungen gelten (Design, Töne) */
  if (w.addEventListener) { w.addEventListener("pageshow", function (e) { if (e.persisted) { w.location.reload(); } }, false); }
  if (d.body) { initFavBtn(); } else { d.addEventListener("DOMContentLoaded", initFavBtn, false); }
  if (d.body) { initSndBtn(); } else { d.addEventListener("DOMContentLoaded", initSndBtn, false); }
  w.$ = $; w.$$ = $$; w.closest = closest; w.esc = esc; w.assign = assign; w.store = store;
  w.toast = toast; w.copy = copy; w.nf = nf; w.kv = kv;
  w.hexToRgb = hexToRgb; w.rgbToHex = rgbToHex; w.mix = mix; w.rgbToHsl = rgbToHsl; w.hslToHex = hslToHex;
  w.settings = settings; w.saveSettings = saveSettings; w.applyTheme = applyTheme;
  w.getTheme = function () { return T; };
  w.POS = POS; w.fpsCfg = fpsCfg; w.fpsMeter = fpsMeter; w.applyOverlay = applyOverlay;
  w.TOOLS = TOOLS; w.toolUrl = toolUrl;
  w.offline = offline;
  w.themeCss = themeCss; w.rnd = rnd; w.shuffle = shuffle; w.secureRandom = secureRandom; w.randU32 = randU32;
  w.onPress = onPress; w.onSwipe = onSwipe; w.onArrows = onArrows; w.contentWidth = contentWidth;
  w.isFs = isFs; w.availHeight = availHeight; w.fitWidth = fitWidth;
  w.pad = pad; w.fmtDur = fmtDur; w.parseNum = parseNum; w.fmtG = fmtG; w.beep = beep; w.SND = SND;

  applyTheme();
  if (w.UI) { w.UI.on(function () { applyTheme(); }); }
  if (d.addEventListener) { d.addEventListener("DOMContentLoaded", function () { applyOverlay(); initFs(); }, false); }
})(window, document);

/* ---------- Gleiten statt springen (assets/gleiten.js) ----------
   Auf Seiten mit Listen und Formularen bewegt sich alles von selbst, wenn etwas dazukommt oder wegfällt. Spiele bewegen ihre Felder selbst.
   Neue Werkzeug-App: Ordnername hier ergänzen (gleiche Liste in beiden Repos). Die Klasse „gleitet“ hält den Platz der Bildlaufleiste frei. */
(function (w, d) {
  var SEITEN = " akku bewegung fps geraete geraeteinfo netzwerk palette rechner sensoren speedtest transkription verknuepfungen datenvolumen " +
      "ausgaben datum einheiten einmal listen notizen passwort prozent qr stoppuhr terminfinder text textvergleich timer todo trinkgeld uebersetzer wuerfel zaehler " +
      "befehle buchstabieren lernkarten phishing ports subnetz zahlensysteme gluecksrad social spieleabend turnier einstellungen ",
    m = /([^\/]+)\/[^\/]*$/.exec(w.location.pathname), src = d.currentScript && d.currentScript.src, s, i;
  for (i = 0; !src && i < d.scripts.length; i++) { if (/\/common\.js/.test(d.scripts[i].src)) { src = d.scripts[i].src; } }   // IE11 kennt currentScript nicht
  if (!m || SEITEN.indexOf(" " + m[1] + " ") < 0 || !src) { return; }
  d.documentElement.className += " gleitet";
  s = d.createElement("script"); s.src = src.replace(/common\.js/, "gleiten.js"); s.async = true;
  s.onload = function () {
    function los() { setTimeout(function () { Gleiten.auto(d.querySelector("main")); }, 0); }
    if (d.readyState === "loading") { d.addEventListener("DOMContentLoaded", los, false); } else { los(); }
  };
  d.head.appendChild(s);
})(window, document);

/* ---------- Spielanleitung (Fragezeichen in der Kopfzeile, Wunsch vom 31.12.2026) ----------
   Jedes Spiel aus der Liste bekommt neben dem Stern ein Fragezeichen. Ein Tipp lädt assets/anleitung.js und die Anleitung des Spiels
   (apps/<id>/anleitung.js, Aufbau steht in assets/anleitung.js) und zeigt sie über dem Spiel.
   Neues Spiel: Ordnername hier ergänzen (gleiche Liste in beiden Repos) und anleitung.js mitliefern.
   Passt der Titel nicht neben alle Knöpfe, verschwinden in Spielen Stern und Zahnrad (Klasse „eng“); beides gibt es auch auf der Übersicht.
   Anleitung.halten(true) hält alles an, was über requestAnimationFrame läuft, bis halten(false) kommt. */
(function (w, d) {
  var SPIELE = " minesweeper 2048 snake asteroiden bubbles tetris sudoku memory schiebepuzzle tictactoe vierreihe reversi spieleabend turnier imposter flunkern " +
      "stadtland maumau luegenbecher bluescreen quiz montagsmaler krakelkette drumherum funkspruch wortbombe schaetzrunde werwolf ultimate mancala kaesekaestchen ludo backgammon ssp reflex mathe stb leiter " +
      "kartoffel tauziehen hockey schlangen zielschiessen schleuder slotcars autoduell taxirennen western sumo saebel kicker carrom weristes messer " +
      "wheelie holzfaeller blockpuzzle ringsort tagesaufgabe parkplatz matheheft popit zahlenpaare popitduell happybirds gravityrun spikes " +
      "brokentiles dame symbole animaltower schach schiffe codeknacken galgen mauerbrecher flattervogel farbfolge lichteraus reaktion solitaer " +
      "fuenfwuerfel pingpong ",
    m = /\/apps\/([^\/]+)\/(index\.html)?$/.exec(w.location.pathname), src = d.currentScript && d.currentScript.src, id, hd, b, i,
    raf = w.requestAnimationFrame, caf = w.cancelAnimationFrame, halt = false, warte = [], nr = 0, laedt = false;
  for (i = 0; !src && i < d.scripts.length; i++) { if (/\/common\.js/.test(d.scripts[i].src)) { src = d.scripts[i].src; } }   // IE11 kennt currentScript nicht
  id = m && decodeURIComponent(m[1]);
  if (!id || SPIELE.indexOf(" " + id + " ") < 0 || !src || !d.addEventListener) { return; }
  w.Anleitung = {
    offen: false,
    halten: function (an) { var l = warte, k; halt = an; if (!an) { warte = []; for (k = 0; k < l.length; k++) { raf.call(w, l[k].f); } } }
  };
  if (raf && caf) {
    w.requestAnimationFrame = function (f) { if (!halt) { return raf.call(w, f); } warte.push({ n: --nr, f: f }); return nr; };
    w.cancelAnimationFrame = function (n) { var k; if (n >= 0) { caf.call(w, n); return; } for (k = 0; k < warte.length; k++) { if (warte[k].n === n) { warte.splice(k, 1); return; } } };
  }
  function lade(url, ok) {
    var s = d.createElement("script"); s.src = url; s.onload = ok;
    s.onerror = function () { laedt = false; if (s.parentNode) { s.parentNode.removeChild(s); } toast("Die Anleitung lässt sich gerade nicht laden"); };
    d.getElementsByTagName("head")[0].appendChild(s);
  }
  function zeig() {
    if (w.Anleitung.auf) { w.Anleitung.auf(); return; }
    if (laedt) { return; }
    laedt = true;
    lade(src.replace(/common\.js/, "anleitung.js"), function () {
      var auf = w.Anleitung.auf; w.Anleitung.auf = null;   // erst freigeben, wenn auch der Text da ist
      lade("anleitung.js", function () { laedt = false; w.Anleitung.auf = auf; auf(); });
    });
  }
  function platz() {
    var h = hd.querySelector("h1");
    if (!h || !hd.clientWidth) { return; }                  // im Vollbild ist die Kopfzeile weg
    hd.className = hd.className.replace(/\s*\beng\b/, "");
    if (h.scrollWidth > h.clientWidth + 1) { hd.className += " eng"; }
  }
  function init() {
    hd = d.querySelector("header.top .wrap");
    if (!hd) { return; }
    b = d.createElement("button"); b.type = "button"; b.className = "iconbtn"; b.id = "anlBtn"; b.title = "Spielanleitung"; b.setAttribute("aria-label", "Spielanleitung");
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 1 1 4 2.6c-.9.4-1.3 1-1.3 2M12 17h.01"/></svg>';
    b.onclick = zeig;
    hd.insertBefore(b, d.getElementById("favBtn") || d.getElementById("fsBtn") || hd.querySelector('a[href$="einstellungen/"]') || null);
    platz();
    w.addEventListener("resize", platz, false); w.addEventListener("load", platz, false);
  }
  if (d.body) { init(); } else { d.addEventListener("DOMContentLoaded", init, false); }
})(window, document);
