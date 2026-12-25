/* Christmas snowfall + "Merry Christmas" banner.
   Add before </body>:  <script src="/christmas.js" defer></script>  */
(function () {
  var CONFIG = {
    message: "Merry Christmas",
    flakes: 150,            // flakes on a desktop screen; phones get fewer
    lastDay: [2027, 1, 1]   // year, month, day: switches itself off after this
  };

  var d = CONFIG.lastDay;
  if (new Date() >= new Date(d[0], d[1] - 1, d[2] + 1)) return;
  if (window.__christmasLoaded) return;
  window.__christmasLoaded = true;

  function start() {
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var style = document.createElement("style");
    style.textContent =
      // sits below the homepage intro (z-index 2147483000) and never blocks clicks
      "#xmas-snow{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:10040}" +
      "#xmas-banner{position:fixed;left:50%;top:84px;transform:translateX(-50%);z-index:990;" +
      "display:flex;align-items:center;gap:6px;white-space:nowrap;" +
      "padding:2px 4px 2px 22px;border-radius:999px;background:#a3182b;color:#fff;" +
      "box-shadow:0 8px 28px rgba(0,0,0,.3);" +
      "font:italic 400 25px/1 'Instrument Serif','Playfair Display',Georgia,serif}" +
      "#xmas-banner button{all:unset;box-sizing:border-box;width:40px;height:40px;text-align:center;" +
      "font:400 20px/40px Arial,sans-serif;color:#fff;cursor:pointer;border-radius:50%}" +
      "#xmas-banner button:hover{background:rgba(255,255,255,.18)}" +
      "#xmas-banner button:focus-visible{outline:2px solid #fff;outline-offset:-4px}" +
      "@media(max-width:767px){#xmas-banner{top:66px;font-size:22px}}" +
      "@media print{#xmas-snow,#xmas-banner{display:none}}";
    document.head.appendChild(style);

    var closed = false;
    try { closed = sessionStorage.getItem("xmas-closed") === "1"; } catch (e) {}
    if (!closed) {
      var banner = document.createElement("div");
      banner.id = "xmas-banner";
      var text = document.createElement("span");
      text.textContent = CONFIG.message;
      var close = document.createElement("button");
      close.type = "button";
      close.setAttribute("aria-label", "Close");
      close.textContent = "\u00d7";
      close.onclick = function () {
        banner.remove();
        try { sessionStorage.setItem("xmas-closed", "1"); } catch (e) {}
      };
      banner.appendChild(text);
      banner.appendChild(close);
      document.body.appendChild(banner);
    }

    if (calm) return; // visitor asked their device for less motion

    var canvas = document.createElement("canvas");
    canvas.id = "xmas-snow";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var STEP = 2;           // width of one snow column, px
    var WIPE = 30;          // how far around the cursor snow is brushed off, px
    var w, h, flakes = [], puffs = [], ledges = [], byEl = new Map();
    var last = 0, nextScan = 0, scrolled = true;

    var mouseX = 0, viewX = 0, scrollY0 = window.scrollY;

    // ---- 3D pieces: lit snowballs and crystals, drawn once and reused ----
    function sprite(draw) {
      var c = document.createElement("canvas");
      c.width = c.height = 40; // near the size it is shown at, so it stays crisp
      var g = c.getContext("2d");
      g.scale(40 / 96, 40 / 96);
      g.translate(48, 48);
      draw(g);
      return c;
    }
    function ball(soft) {
      return sprite(function (g) {
        var body = g.createRadialGradient(-14, -16, 2, 0, 0, 42); // light from the upper left
        body.addColorStop(0, "#ffffff");
        body.addColorStop(0.45, "#f4f9ff");
        body.addColorStop(0.78, "#bdd3ec");
        body.addColorStop(1, "#86a6cf");
        g.fillStyle = body;
        g.beginPath();
        g.arc(0, 0, 42, 0, 6.2832);
        g.fill();
        g.globalCompositeOperation = "destination-in";
        var edge = g.createRadialGradient(0, 0, 42 * (1 - soft), 0, 0, 42);
        edge.addColorStop(0, "#000");
        edge.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = edge;
        g.fillRect(-48, -48, 96, 96);
      });
    }
    var BALL = ball(0.14), BLUR = ball(0.85);
    var CRYSTAL = sprite(function (g) {
      function arms(color, width) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.lineCap = "round";
        for (var i = 0; i < 6; i++) {
          g.beginPath();
          g.moveTo(0, 0); g.lineTo(0, -40);
          g.moveTo(-10, -34); g.lineTo(0, -24); g.lineTo(10, -34);
          g.moveTo(-9, -21); g.lineTo(0, -12); g.lineTo(9, -21);
          g.stroke();
          g.rotate(Math.PI / 3);
        }
      }
      g.save(); g.translate(3, 4); arms("#7d9fcb", 9); g.restore(); // thickness
      arms("#ffffff", 7);
    });

    // depth: 0.4 = far away, 1 = level with the page, 2.6 = close to the viewer
    function flake(anywhere) {
      var near = Math.random(), depth = near < 0.3 ? 0.4 + Math.random() * 0.3 : near < 0.94 ? 0.7 + Math.random() * 0.75 : 1.7 + Math.random() * 0.9;
      var crystal = depth > 0.95 && depth < 1.6 && Math.random() < 0.4;
      return { x: Math.random() * (w + 120) - 60, y: anywhere ? Math.random() * h : -30, depth: depth,
        r: (crystal ? 8 : 2.6 + Math.random() * 1.8) * depth, crystal: crystal,
        speed: 62 * depth * (0.85 + Math.random() * 0.3), sway: (8 + Math.random() * 18) * depth,
        phase: Math.random() * 6.28, spin: 0.6 + Math.random() * 1.4 };
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      // the canvas's own size: innerWidth also counts the scrollbar and would shift the snow
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingQuality = "high";
      var count = Math.round(CONFIG.flakes * Math.min(1, Math.max(0.35, w / 1300)));
      while (flakes.length < count) flakes.push(flake(true));
      flakes.length = count;
      nextScan = 0;
    }

    // ---- Finding surfaces: real letter shapes, and the top edge of buttons and cards ----
    var SKIP = "script,style,noscript,svg,select,option,textarea,iframe,#kx-intro,#xmas-snow";
    var off = document.createElement("canvas");
    var offCtx = off.getContext("2d", { willReadFrequently: true });

    function luminance(color) {
      var m = color.match(/^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
      return m ? (m[1] * 0.3 + m[2] * 0.59 + m[3] * 0.11) / 255 : 0.5;
    }
    function solid(color) {
      if (color === "transparent") return false;
      var m = color.match(/^rgba\(.*,\s*([\d.]+)\)$/);
      return !m || +m[1] > 0.12;
    }

    // Splits a skyline into runs and works out how deep snow may get in each column
    function finish(ledge, base, max) {
      var n = base.length, room = new Float32Array(n), i, run = 0, seed = Math.random() * 6.28;
      for (i = 0; i < n; i++) {
        run = base[i] < 0 ? 0 : (i && base[i - 1] >= 0 && Math.abs(base[i] - base[i - 1]) <= 3 ? run + 1 : 1);
        room[i] = run;
      }
      run = 0;
      for (i = n - 1; i >= 0; i--) {
        run = base[i] < 0 ? 0 : (i < n - 1 && base[i + 1] >= 0 && Math.abs(base[i] - base[i + 1]) <= 3 ? run + 1 : 1);
        room[i] = max * Math.min(1, Math.sqrt(Math.min(room[i], run) * STEP / (max * 1.6)));
        // uneven drifts, and nothing clings to near-vertical strokes
        room[i] *= 0.74 + 0.17 * Math.sin(i * 0.071 + seed) + 0.09 * Math.sin(i * 0.19 + seed * 2.3);
        if (i && i < n - 1 && base[i - 1] >= 0 && base[i + 1] >= 0 && Math.abs(base[i + 1] - base[i - 1]) > 5) room[i] = 0;
      }
      // how far the snow hangs over the front edge, in soft lumps
      var hang = new Float32Array(n);
      for (i = 0; i < n; i++) hang[i] = max < 3 ? 0 : 0.3 + 0.13 * Math.sin(i * 0.16 + seed) + 0.09 * Math.sin(i * 0.37 + seed * 3);
      ledge.rows.push({ base: base, room: room, hang: hang, small: max < 3, snow: new Float32Array(n), dx: ledge._dx });
    }

    function buildText(el, rect, cs) {
      var fs = parseFloat(cs.fontSize), small = fs < 26, max = small ? 1.9 : Math.min(17, fs * 0.2);
      var ledge = { rows: [] }, lines = [], range = document.createRange(), total = 0;
      for (var node = el.firstChild; node; node = node.nextSibling) {
        if (node.nodeType !== 3) continue;
        for (var i = 0; i < node.data.length && total < 700; i++) {
          var ch = node.data[i];
          if (/\s/.test(ch)) continue;
          total++;
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          var r = range.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if (cs.textTransform === "uppercase") ch = ch.toUpperCase();
          var line = lines[lines.length - 1];
          if (!line || Math.abs(line.top - r.top) > 3) lines.push(line = { top: r.top, l: r.left, r: r.right, h: r.height, g: [] });
          line.l = Math.min(line.l, r.left);
          line.r = Math.max(line.r, r.right);
          line.g.push(ch, r.left);
        }
      }
      lines.forEach(function (line) {
        var W = Math.ceil(line.r - line.l) + 12, H = Math.ceil(line.h) + 4;
        if (W > 4000 || H > 600) return;
        off.width = W;
        off.height = H;
        offCtx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
        var ascent = offCtx.measureText("H").fontBoundingBoxAscent || fs * 0.9;
        for (var k = 0; k < line.g.length; k += 2) offCtx.fillText(line.g[k], line.g[k + 1] - line.l + 4, ascent);
        var px = offCtx.getImageData(0, 0, W, H).data, n = Math.floor(W / STEP), base = new Float32Array(n);
        for (var c = 0; c < n; c++) {
          base[c] = -1;
          for (var y = 0; y < H; y++) {
            if (px[(y * W + c * STEP) * 4 + 3] > 110) { base[c] = y; break; }
          }
        }
        if (small) { // keep reading text clear: snow only on the very tops of letters
          for (c = 0; c < n; c++) if (base[c] > ascent - fs * 0.42) base[c] = -1;
        }
        var top = line.top - rect.top;
        // columns hold "distance from the element's top"; shift keeps empty columns negative
        for (c = 0; c < n; c++) if (base[c] >= 0) base[c] += 1000 + top;
        ledge._dx = line.l - rect.left - 4;
        finish(ledge, base, max);
      });
      return ledge.rows.length ? ledge : null;
    }

    function buildBox(el, rect, cs) {
      var n = Math.floor(rect.width / STEP), base = new Float32Array(n);
      var R = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, rect.height / 2, rect.width / 2);
      for (var c = 0; c < n; c++) {
        var x = c * STEP, e = Math.min(x, rect.width - x), drop = 0;
        if (e < R) drop = R - Math.sqrt(R * R - (R - e) * (R - e));
        base[c] = drop > R * 0.6 ? -1 : 1000 + drop;
      }
      var ledge = { rows: [], _dx: 0 };
      finish(ledge, base, rect.width < 80 ? 10 : Math.min(17, rect.height * 0.3));
      return ledge;
    }

    function isBox(rect, cs) {
      if (rect.width < 40 || rect.height < 26 || rect.width > w * 0.94 || (rect.width > 760 && rect.height > 140)) return false;
      return solid(cs.backgroundColor) || (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none" && parseFloat(cs.borderLeftWidth) > 0);
    }

    function covered(l) {
      var r = l.rect, x = Math.max(1, Math.min(w - 2, r.left + r.width / 2)), y = r.top + Math.min(r.height / 2, 12);
      if (y < 0 || y >= h) return false;
      var hit = document.elementFromPoint(x, y);
      return !!hit && !hit.contains(l.el) && !l.el.contains(hit) && !l.el.parentNode.contains(hit);
    }

    function seeThrough(el) {
      var o = 1;
      for (var p = el; p && p !== document.body; p = p.parentElement) {
        var cs = getComputedStyle(p);
        if (cs.visibility === "hidden") return true;
        o *= +cs.opacity;
        if (o < 0.6) return true;
      }
      return false;
    }

    function scan() {
      var all = document.body.querySelectorAll("*"), found = 0;
      for (var i = 0; i < all.length && found < 110; i++) {
        var el = all[i];
        var rect = el.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8 || rect.bottom < 0 || rect.top > h || rect.right < 0 || rect.left > w) continue;
        if (el.closest(SKIP)) continue;
        var old = byEl.get(el);
        if (old && Math.abs(old.bw - rect.width) < 2 && Math.abs(old.bh - rect.height) < 2) {
          old.hidden = seeThrough(el);
          found++;
          continue;
        }
        var text = false;
        for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.data.trim()) { text = true; break; }
        var cs = getComputedStyle(el), box = isBox(rect, cs);
        // faint outlined background lettering and vertical text stay clear
        if (parseFloat(cs.webkitTextStrokeWidth) > 0 || cs.writingMode !== "horizontal-tb") text = false;
        if (!text && !box) continue;
        // inside a button or pill, the outer shape already carries the snow
        var inside = false;
        for (var q = el.parentElement; q && q !== document.body; q = q.parentElement) {
          var outer = byEl.get(q);
          if (outer && outer.box && outer.bh < 90) { inside = true; break; }
        }
        if (inside) continue;
        if (seeThrough(el)) continue;
        var l = box ? buildBox(el, rect, cs) : buildText(el, rect, cs);
        if (!l) continue;
        l.el = el;
        l.box = box;
        l.bw = rect.width;
        l.bh = rect.height;
        l.rect = rect;
        l.light = luminance(getComputedStyle(box ? el.parentElement : el).color) < 0.42;
        for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (getComputedStyle(p).overflowX !== "visible") { l.clip = p; break; }
        }
        for (p = el; p && p !== document.body; p = p.parentElement) {
          if (getComputedStyle(p).position === "fixed") { l.fixed = true; l.round = parseFloat(cs.borderTopLeftRadius) || 0; break; }
        }
        byEl.set(el, l);
        found++;
      }
      byEl.forEach(function (l, el) { if (!el.isConnected) byEl.delete(el); });
      ledges = Array.from(byEl.values());
      ledges.sort(function (a, b) { return (a.fixed ? 1 : 0) - (b.fixed ? 1 : 0); });
      scrolled = true;
    }

    // ---- Brushing snow away ----
    var px = null, py = null;
    function brush(x, y) {
      var x0 = px === null ? x : px, y0 = py === null ? y : py;
      px = x;
      py = y;
      var vx = x - x0, vy = y - y0, len2 = vx * vx + vy * vy;
      ledges.forEach(function (l) {
        if (!l.on) return;
        var r = l.rect;
        if (Math.max(x, x0) < r.left - WIPE || Math.min(x, x0) > r.right + WIPE ||
            Math.max(y, y0) < r.top - WIPE || Math.min(y, y0) > r.bottom + WIPE) return;
        l.rows.forEach(function (row) {
          for (var c = 0; c < row.base.length; c++) {
            var s = row.snow[c];
            if (row.base[c] < 0 || s < 0.3) continue;
            var cx = r.left + row.dx + c * STEP, cy = r.top + row.base[c] - 1000 - s / 2;
            var t = len2 ? Math.max(0, Math.min(1, ((cx - x0) * vx + (cy - y0) * vy) / len2)) : 0;
            var ddx = cx - x0 - vx * t, ddy = cy - y0 - vy * t;
            if (ddx * ddx + ddy * ddy > WIPE * WIPE) continue;
            row.snow[c] = 0;
            if (puffs.length < 260 && Math.random() < 0.12 + s * 0.04) {
              puffs.push({ x: cx, y: cy, r: 0.8 + Math.random() * Math.min(2.6, s * 0.5 + 0.6), life: 1,
                vx: Math.max(-160, Math.min(160, vx * 5)) + (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 60,
                grow: Math.random() * 1.6 - 0.2 }); // some fly towards the viewer
            }
          }
        });
      });
    }
    window.addEventListener("pointermove", function (e) { mouseX = e.clientX / w - 0.5; if (e.pointerType !== "touch") brush(e.clientX, e.clientY); }, { passive: true });
    document.addEventListener("pointerleave", function () { px = py = null; });
    window.addEventListener("touchstart", function (e) { px = py = null; brush(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    window.addEventListener("touchmove", function (e) { brush(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    window.addEventListener("scroll", function () { scrolled = true; }, { passive: true, capture: true });

    // ---- Drawing ----
    // Shades from the hollow under a drift up to its lit crest
    function ramp(stops, n) {
      return Array.from({ length: n }, function (_, i) {
        var at = i / (n - 1) * (stops.length - 1), a = Math.min(stops.length - 2, Math.floor(at)), t = at - a;
        return "rgb(" + stops[a].map(function (v, k) { return Math.round(v + (stops[a + 1][k] - v) * t); }) + ")";
      });
    }
    var DARK_PAGE = ramp([[125, 156, 200], [178, 202, 231], [220, 233, 248], [244, 249, 255], [255, 255, 255]], 13);
    var LIGHT_PAGE = ramp([[112, 147, 194], [164, 192, 225], [206, 223, 242], [234, 242, 251], [252, 254, 255]], 13);

    // One contour of a drift. t = 0 is the full shape, t = 1 only its crest; light comes from the upper left.
    function contour(row, a, z, X, Y, t) {
      var b = row.base, s = row.snow, k, x;
      ctx.beginPath();
      for (k = a; k < z; k++) {
        x = X + k * STEP - t * 1.5;
        ctx.lineTo(x, Y + b[k] - s[k] * (1 - t * 0.05));
      }
      for (k = z - 1; k >= a; k--) {
        x = X + k * STEP - t * 1.5;
        ctx.lineTo(x, Y + b[k] + 1 - t + s[k] * (row.hang[k] - t * (row.hang[k] + 0.72)));
      }
      ctx.closePath();
    }

    function drawRow(l, row, lo, hi, now) {
      var b = row.base, s = row.snow, X = l.rect.left + row.dx, Y = l.rect.top - 1000, c = 0, n = b.length;
      var shades = l.light ? LIGHT_PAGE : DARK_PAGE;
      while (c < n) {
        if (b[c] < 0 || s[c] < 0.25 || X + c * STEP < lo || X + c * STEP > hi) { c++; continue; }
        var a = c, deep = 0;
        while (c < n && b[c] >= 0 && s[c] >= 0.25 && X + c * STEP <= hi && (c === a || Math.abs(b[c] - b[c - 1]) <= 3)) {
          if (s[c] > deep) deep = s[c];
          c++;
        }
        if (c - a < 2) continue;
        if (row.small || deep < 2) {
          contour(row, a, c, X, Y, 0);
          ctx.fillStyle = shades[l.light ? 5 : 10];
          ctx.fill();
          continue;
        }
        contour(row, a, c, X + 1.5, Y + deep * 0.22, 0); // shadow the drift casts on what it lies on
        ctx.fillStyle = "rgba(12,24,54,.2)";
        ctx.fill();
        for (var k = 0; k < shades.length; k += deep < 7 ? 2 : 1) {
          contour(row, a, c, X, Y, k / (shades.length - 1));
          ctx.fillStyle = shades[k];
          ctx.fill();
        }
        if (l.light) { // a rim so the lit crest still reads on white pages
          ctx.beginPath();
          for (k = a; k < c; k++) ctx.lineTo(X + k * STEP, Y + b[k] - s[k]);
          ctx.strokeStyle = "rgba(100,140,190,.55)";
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        for (k = a + 5; k < c - 3; k += 23) { // ice glints
          var g = Math.sin(now * 0.0016 + k * 12.9 + row.dx);
          if (g < 0.8 || s[k] < 4) continue;
          var gx = X + k * STEP, gy = Y + b[k] - s[k] * (0.25 + (k * 7 % 10) / 20), q = (g - 0.8) * 13;
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.moveTo(gx, gy - q); ctx.lineTo(gx + 0.6, gy); ctx.lineTo(gx, gy + q); ctx.lineTo(gx - 0.6, gy);
          ctx.moveTo(gx - q, gy); ctx.lineTo(gx, gy + 0.6); ctx.lineTo(gx + q, gy); ctx.lineTo(gx, gy - 0.6);
          ctx.fill();
        }
      }
    }

    function frame(now) {
      var dt = Math.min((now - last) / 1000, 0.05), i, j, c;
      last = now;
      if (now > nextScan) { if (canvas.clientWidth !== w || canvas.clientHeight !== h) resize(); nextScan = now + 1000; scan(); }
      ctx.clearRect(0, 0, w, h);

      for (i = 0; i < ledges.length; i++) {
        var l = ledges[i];
        l.on = false;
        if (l.hidden) continue;
        var r = l.rect = l.el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > h || r.right < 0 || r.left > w || !r.width) continue;
        if (scrolled) l.under = covered(l);
        if (l.under) continue;
        l.on = true;
        if (l.fixed && l.box && ctx.roundRect) { // floating buttons hide the snow on the page behind them
          ctx.globalCompositeOperation = "destination-out";
          ctx.beginPath();
          ctx.roundRect(r.left, r.top, r.width, r.height, Math.min(l.round, r.height / 2));
          ctx.fill();
          ctx.globalCompositeOperation = "source-over";
        }
        var lo = -5, hi = w + 5;
        if (l.clip) { var cr = l.clip.getBoundingClientRect(); lo = Math.max(lo, cr.left); hi = Math.min(hi, cr.right); }
        for (j = 0; j < l.rows.length; j++) {
          var row = l.rows[j], b = row.base, s = row.snow, n = b.length;
          // fine powder that is too small to see falling, in uneven drifts
          for (var q = n * dt * 1.6; q > 0; q--) {
            if (q < 1 && Math.random() > q) break;
            pile(row, Math.floor(Math.random() * n), 0.35, 5);
          }
          for (c = 1; c < n - 1; c++) { // settle steep heaps
            if (b[c] < 0 || b[c - 1] < 0 || b[c + 1] < 0 || !s[c]) continue;
            var mid = (s[c - 1] + s[c + 1]) / 2;
            if (s[c] - mid > 0.5) s[c] -= (s[c] - mid) * Math.min(1, dt * 6);
          }
          drawRow(l, row, lo, hi, now);
        }
      }
      scrolled = false;

      viewX += (mouseX - viewX) * Math.min(1, dt * 3);
      var moved = window.scrollY - scrollY0;
      scrollY0 = window.scrollY;
      for (i = 0; i < flakes.length; i++) {
        var f = flakes[i], fall = f.speed * dt;
        f.y += fall - Math.max(-60, Math.min(60, moved)) * f.depth * 0.3; // nearer snow shifts more
        f.phase += dt;
        f.x += Math.sin(f.phase) * f.sway * dt;
        var sx = f.x - viewX * 46 * (f.depth - 1);
        if (f.y > h + 30 || f.y < -90 || f.x < -90 || f.x > w + 90 ||
            (f.depth > 0.7 && f.depth < 1.5 && land(f, sx, fall))) { flakes[i] = flake(false); continue; }
        if (f.crystal) crystal(f, sx);
        else {
          ctx.globalAlpha = f.depth < 0.7 ? 0.65 : f.depth > 1.6 ? 0.55 : 1;
          dot(f.depth > 1.6 ? BLUR : BALL, sx, f.y, f.r);
        }
      }
      for (i = puffs.length - 1; i >= 0; i--) {
        var p = puffs[i];
        p.life -= dt * 1.1;
        if (p.life <= 0) { puffs.splice(i, 1); continue; }
        p.vy += 260 * dt;
        p.vx *= 1 - dt * 1.5;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = Math.min(1, p.life * 2);
        dot(BALL, p.x, p.y, (p.r + 0.5) * (1 + p.grow * (1 - p.life)));
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }

    function dot(img, x, y, r) {
      var d = r * 96 / 42;
      ctx.drawImage(img, x - d / 2, y - d / 2, d, d);
    }

    // A flat crystal tumbling in space, seen in perspective from the front
    function crystal(f, x) {
      var turn = f.phase * f.spin, tilt = Math.cos(turn * 0.8 + 1), flip = Math.cos(turn);
      if (Math.abs(flip) < 0.18) flip = flip < 0 ? -0.18 : 0.18;
      ctx.save();
      ctx.globalAlpha = 0.7 + 0.3 * Math.abs(flip);
      ctx.translate(x, f.y);
      ctx.rotate(tilt);
      ctx.scale(flip, 1);
      ctx.rotate(turn * 0.5);
      dot(CRYSTAL, 0, 0, f.r);
      ctx.restore();
    }

    function pile(row, at, amount, spread) {
      for (var k = -spread; k <= spread; k++) {
        var c = at + k;
        if (row.base[c] >= 0 && Math.abs(row.base[c] - row.base[at]) < 12) {
          row.snow[c] = Math.min(row.room[c], row.snow[c] + amount * (1 - (k * k) / ((spread + 1) * (spread + 1))));
        }
      }
    }

    function land(f, x, fall) {
      for (var i = 0; i < ledges.length; i++) {
        var l = ledges[i], r = l.rect;
        if (!l.on || x < r.left - 6 || x > r.right + 6 || f.y < r.top - 20 || f.y > r.bottom + 6) continue;
        for (var j = 0; j < l.rows.length; j++) {
          var row = l.rows[j], c = Math.round((x - r.left - row.dx) / STEP);
          if (!(row.base[c] >= 0)) continue;
          var top = r.top + row.base[c] - 1000 - row.snow[c];
          if (f.y >= top && f.y < top + fall + 1 && Math.random() < 0.7) {
            pile(row, c, 2.6, 5);
            return true;
          }
        }
      }
      return false;
    }

    resize();
    window.addEventListener("resize", resize);
    function go() { requestAnimationFrame(function (t) { last = t; frame(t); }); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
  }

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
