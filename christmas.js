/* Christmas snowfall + "Merry Christmas" banner.
   Add before </body>:  <script src="/christmas.js" defer></script>  */
(function () {
  var CONFIG = {
    message: "Merry Christmas",
    flakes: 110,            // flakes on a desktop screen; phones get fewer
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
    var w, h, flakes = [], last = 0;

    function flake(anywhere) {
      var r = 1.5 + Math.random() * 3;
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -10,
        r: r,
        speed: 18 + r * 14,
        sway: 8 + Math.random() * 18,
        phase: Math.random() * 6.28
      };
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.round(CONFIG.flakes * Math.min(1, Math.max(0.35, w / 1300)));
      while (flakes.length < count) flakes.push(flake(true));
      flakes.length = count;
    }

    function frame(now) {
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#fff";
      // soft blue edge keeps the snow visible on white pages
      ctx.strokeStyle = "rgba(90,130,180,.55)";
      ctx.lineWidth = 0.8;
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.speed * dt;
        f.phase += dt;
        f.x += Math.sin(f.phase) * f.sway * dt;
        if (f.y > h + 10 || f.x < -20 || f.x > w + 20) f = flakes[i] = flake(false);
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.2832);
        ctx.fill();
        ctx.stroke();
      }
      requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(function (t) { last = t; frame(t); });
  }

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
