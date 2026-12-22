/* Canvas animados para los modales de proyectos de IA (ia-modal-1 a ia-modal-4).
   Cada <canvas class="ia-modal-canvas" data-anim="..."> se anima solo mientras su <dialog> está abierto.
   El color de acento se toma de --ia-c del modal. */
(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var INK = '240,248,255';
  var GREEN = '#21b57a', AMBER = '#ffaf03', RED = '#e0475c';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- helpers ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function rgba(hex, a) {
    var h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function ink(a) { return 'rgba(' + INK + ',' + a + ')'; }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* ---------- 1) Gemelo Digital de Seguridad: ciudad + radar de alertas ---------- */
  var POINTS = [
    [0.3, 0.55], [1.2, 0.8], [2.0, 0.4], [2.9, 0.7], [3.8, 0.55], [4.6, 0.85], [5.5, 0.35]
  ];
  function twin(c, W, H, t, C) {
    var cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.44;
    var n = 7, s = Math.min(W, H) * 0.82, g = s / n, x0 = cx - s / 2, y0 = cy - s / 2;
    var i, j, k;

    for (i = 0; i < n; i++) {
      for (j = 0; j < n; j++) {
        rr(c, x0 + i * g + g * 0.13, y0 + j * g + g * 0.13, g * 0.74, g * 0.74, 4);
        c.fillStyle = ink(0.05);
        c.fill();
        c.strokeStyle = ink(0.1);
        c.lineWidth = 1;
        c.stroke();
      }
    }

    c.strokeStyle = ink(0.14);
    for (k = 1; k <= 3; k++) {
      c.beginPath();
      c.arc(cx, cy, R * k / 3, 0, TAU);
      c.stroke();
    }

    var a = (t * 0.9) % TAU;
    for (k = 0; k < 26; k++) {
      var aa = a - k * 0.035;
      c.beginPath();
      c.moveTo(cx, cy);
      c.arc(cx, cy, R, aa - 0.04, aa + 0.005);
      c.closePath();
      c.fillStyle = rgba(C.acc, (1 - k / 26) * 0.3);
      c.fill();
    }
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    c.strokeStyle = rgba(C.acc, 0.9);
    c.lineWidth = 2;
    c.stroke();

    for (k = 0; k < POINTS.length; k++) {
      var p = POINTS[k], px = cx + Math.cos(p[0]) * R * p[1], py = cy + Math.sin(p[0]) * R * p[1];
      var diff = (((a - p[0]) % TAU) + TAU) % TAU;
      var alive = Math.max(0, 1 - diff / (TAU * 0.7));
      c.beginPath();
      c.arc(px, py, 4, 0, TAU);
      c.fillStyle = ink(0.25);
      c.fill();
      if (alive > 0) {
        c.beginPath();
        c.arc(px, py, 5, 0, TAU);
        c.fillStyle = rgba(C.acc, alive);
        c.fill();
      }
      if (diff < 1.2) {
        c.beginPath();
        c.arc(px, py, 5 + diff * 16, 0, TAU);
        c.strokeStyle = rgba(C.acc, (1 - diff / 1.2) * 0.8);
        c.lineWidth = 2;
        c.stroke();
      }
    }

    c.beginPath();
    c.arc(cx, cy, 5, 0, TAU);
    c.fillStyle = '#fff';
    c.fill();
  }

  /* ---------- 2) Ausentismo en CAPS: turnos que se clasifican por riesgo ---------- */
  function health(c, W, H, t, C) {
    var cols = 7, rows = 4, period = 8;
    var u = Math.min(W / 7.6, H / 5.6);
    var gap = u * 0.16, cw = u * 0.84;
    var gw = cols * u, gh = rows * u;
    var x0 = (W - gw) / 2 + gap / 2, y0 = (H - gh) / 2 - u * 0.2;
    var tt = t % period;
    var p = clamp(tt / 5, 0, 1);
    var fade = tt > 6.6 ? 1 - (tt - 6.6) / 1.4 : 1;
    var i, j;

    for (j = 0; j < rows; j++) {
      for (i = 0; i < cols; i++) {
        var idx = j * cols + i;
        var r = (idx * 37 + 11) % 10;
        var col = r < 6 ? GREEN : r < 8 ? AMBER : RED;
        var x = x0 + i * u, y = y0 + j * u;
        var rev = clamp(p * cols - i, 0, 1) * fade;

        rr(c, x, y, cw, cw, u * 0.2);
        c.fillStyle = ink(0.08);
        c.fill();
        if (rev > 0) {
          rr(c, x, y, cw, cw, u * 0.2);
          c.fillStyle = rgba(col, 0.85 * ease(rev));
          c.fill();
        }
        if (col === RED && rev >= 1) {
          var ph = ((tt * 0.9) + idx * 0.37) % 1.6;
          if (ph < 1) {
            c.beginPath();
            c.arc(x + cw / 2, y + cw / 2, cw * 0.4 + ph * u * 0.5, 0, TAU);
            c.strokeStyle = rgba(RED, (1 - ph) * 0.7 * fade);
            c.lineWidth = 2;
            c.stroke();
          }
        }
      }
    }

    if (p < 1) {
      var sx = x0 + p * cols * u - gap / 2;
      var gr = c.createLinearGradient(sx - u * 0.8, 0, sx, 0);
      gr.addColorStop(0, rgba(C.acc, 0));
      gr.addColorStop(1, rgba(C.acc, 0.35));
      c.fillStyle = gr;
      c.fillRect(sx - u * 0.8, y0 - gap, u * 0.8, gh + gap);
      c.fillStyle = rgba(C.acc, 1);
      c.fillRect(sx - 1.5, y0 - gap, 3, gh + gap);
    }

    var ly = y0 + gh + u * 0.55, items = [['Riesgo bajo', GREEN], ['Medio', AMBER], ['Alto', RED]];
    c.font = '600 ' + Math.max(11, u * 0.2) + 'px Raleway, sans-serif';
    c.textBaseline = 'middle';
    var total = 0, widths = [];
    for (i = 0; i < items.length; i++) { widths[i] = c.measureText(items[i][0]).width + 28; total += widths[i] + 16; }
    var lx = (W - total + 16) / 2;
    for (i = 0; i < items.length; i++) {
      c.beginPath();
      c.arc(lx + 5, ly, 5, 0, TAU);
      c.fillStyle = items[i][1];
      c.fill();
      c.fillStyle = ink(0.75);
      c.textAlign = 'left';
      c.fillText(items[i][0], lx + 18, ly);
      lx += widths[i] + 16;
    }
  }

  /* ---------- 3) Inteligencia urbana: cámara que detecta vehículos ---------- */
  var CARS = [
    { lane: 0, speed: 70, off: 0, conf: '0.97' },
    { lane: 0, speed: 70, off: 260, conf: '0.94' },
    { lane: 1, speed: 55, off: 120, conf: '0.96' },
    { lane: 1, speed: 55, off: 380, conf: '0.92' }
  ];
  function urban(c, W, H, t, C) {
    var u = Math.min(W / 520, H / 440);
    var cx = W / 2;
    var roadY = H * 0.62, roadH = H * 0.3;
    var camY = H * 0.14;
    var zone = Math.min(W * 0.2, 130 * u * 1.6);
    var span = W + 140 * u;

    rr(c, 0, roadY, W, roadH, 0);
    c.fillStyle = ink(0.06);
    c.fill();
    c.setLineDash([14 * u, 12 * u]);
    c.lineDashOffset = -t * 30 * u;
    c.beginPath();
    c.moveTo(0, roadY + roadH / 2);
    c.lineTo(W, roadY + roadH / 2);
    c.strokeStyle = ink(0.2);
    c.lineWidth = 2;
    c.stroke();
    c.setLineDash([]);

    c.beginPath();
    c.moveTo(cx, camY + 16 * u);
    c.lineTo(cx - zone, roadY + roadH);
    c.lineTo(cx + zone, roadY + roadH);
    c.closePath();
    c.fillStyle = rgba(C.acc, 0.1);
    c.fill();
    c.setLineDash([6, 6]);
    c.strokeStyle = rgba(C.acc, 0.45);
    c.lineWidth = 1;
    c.stroke();
    c.setLineDash([]);

    rr(c, cx - 26 * u, camY - 12 * u, 52 * u, 28 * u, 8 * u);
    c.fillStyle = ink(0.85);
    c.fill();
    c.beginPath();
    c.arc(cx, camY + 2 * u, 8 * u, 0, TAU);
    c.fillStyle = '#242424';
    c.fill();
    c.beginPath();
    c.arc(cx, camY + 2 * u, 3.5 * u, 0, TAU);
    c.fillStyle = rgba(C.acc, 0.6 + 0.4 * Math.sin(t * 4));
    c.fill();

    var cw = 56 * u, ch = 26 * u, detected = 0;
    CARS.forEach(function (car) {
      var dir = car.lane === 0 ? 1 : -1;
      var d = ((t * car.speed * u + car.off * u) % span);
      var x = dir === 1 ? d - 70 * u : W + 70 * u - d;
      var y = car.lane === 0 ? roadY + roadH * 0.16 : roadY + roadH * 0.56;
      rr(c, x - cw / 2, y, cw, ch, 7 * u);
      c.fillStyle = ink(0.55);
      c.fill();
      rr(c, x - cw * 0.22 + dir * cw * 0.06, y + 4 * u, cw * 0.44, ch * 0.4, 3 * u);
      c.fillStyle = 'rgba(36,36,36,0.55)';
      c.fill();

      if (Math.abs(x - cx) < zone * 0.75) {
        detected++;
        var bx = x - cw / 2 - 6 * u, by = y - 6 * u, bw = cw + 12 * u, bh = ch + 12 * u, L = 10 * u;
        c.strokeStyle = C.acc;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(bx, by + L); c.lineTo(bx, by); c.lineTo(bx + L, by);
        c.moveTo(bx + bw - L, by); c.lineTo(bx + bw, by); c.lineTo(bx + bw, by + L);
        c.moveTo(bx + bw, by + bh - L); c.lineTo(bx + bw, by + bh); c.lineTo(bx + bw - L, by + bh);
        c.moveTo(bx + L, by + bh); c.lineTo(bx, by + bh); c.lineTo(bx, by + bh - L);
        c.stroke();
        var label = 'vehículo ' + car.conf;
        c.font = '700 ' + Math.max(10, 11 * u) + 'px Raleway, sans-serif';
        var lw = c.measureText(label).width + 12 * u;
        rr(c, bx, by - 20 * u, lw, 18 * u, 5 * u);
        c.fillStyle = C.acc;
        c.fill();
        c.fillStyle = '#242424';
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        c.fillText(label, bx + 6 * u, by - 11 * u);
      }
    });

    c.font = '700 ' + Math.max(11, 12 * u) + 'px Raleway, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = ink(0.7);
    c.fillText('Detecciones en cuadro: ' + detected, 18 * u, H - 22 * u);
  }

  /* ---------- 4) Gestión documental: búsqueda semántica ---------- */
  var QUERIES = ['ordenanza de residuos', 'expediente de obras', 'decreto 832/2024'];
  function docs(c, W, H, t, C) {
    var period = 8, cyc = Math.floor(t / period), tt = t % period;
    var q = QUERIES[cyc % QUERIES.length], target = cyc % 3;
    var u = Math.min(W / 520, H / 440);
    var typed = Math.floor(clamp(tt / 2.2, 0, 1) * q.length);
    var hl = clamp((tt - 3) / 0.6, 0, 1) * (tt > 6.6 ? clamp(1 - (tt - 6.6) / 1.2, 0, 1) : 1);
    var i, l;

    var bx = W * 0.1, by = H * 0.1, bw = W * 0.8, bh = Math.max(40, H * 0.12);
    rr(c, bx, by, bw, bh, bh / 2);
    c.fillStyle = ink(0.08);
    c.fill();
    c.strokeStyle = rgba(C.acc, 0.7);
    c.lineWidth = 2;
    c.stroke();

    var ix = bx + bh * 0.55, iy = by + bh / 2, ir = bh * 0.14;
    c.beginPath();
    c.arc(ix, iy - 1, ir, 0, TAU);
    c.moveTo(ix + ir * 0.7, iy - 1 + ir * 0.7);
    c.lineTo(ix + ir * 1.6, iy - 1 + ir * 1.6);
    c.strokeStyle = ink(0.85);
    c.lineWidth = 2;
    c.lineCap = 'round';
    c.stroke();

    c.font = '600 ' + Math.max(13, bh * 0.34) + 'px Raleway, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    var shown = q.slice(0, typed);
    var tx = bx + bh * 1.05;
    c.fillText(shown, tx, by + bh / 2 + 1);
    if (Math.floor(t * 2) % 2 === 0 && tt < 3) {
      var cw = c.measureText(shown).width;
      c.fillRect(tx + cw + 2, by + bh * 0.28, 2, bh * 0.44);
    }

    var cardW = W * 0.25, gap = W * 0.035;
    var cardsX = (W - (cardW * 3 + gap * 2)) / 2;
    var cardY = H * 0.34, cardH = H * 0.54;
    for (i = 0; i < 3; i++) {
      var x = cardsX + i * (cardW + gap);
      var lift = i === target ? ease(hl) * 10 * u : 0;
      var y = cardY - lift;
      var dim = hl > 0 && i !== target ? 1 - 0.55 * ease(hl) : 1;

      c.globalAlpha = dim;
      rr(c, x, y, cardW, cardH, 12 * u);
      c.fillStyle = ink(i === target && hl > 0 ? 0.14 : 0.08);
      c.fill();
      c.strokeStyle = i === target && hl > 0 ? rgba(C.acc, 0.9 * hl) : ink(0.12);
      c.lineWidth = i === target && hl > 0 ? 2 : 1;
      c.stroke();

      rr(c, x + cardW * 0.12, y + cardH * 0.1, cardW * 0.4, 6 * u, 3 * u);
      c.fillStyle = rgba(C.acc, 0.8);
      c.fill();
      for (l = 0; l < 7; l++) {
        var ly = y + cardH * 0.22 + l * cardH * 0.095;
        var lw = cardW * (l % 3 === 2 ? 0.5 : 0.76);
        var marked = i === target && (l === 2 || l === 3);
        rr(c, x + cardW * 0.12, ly, lw, 5 * u, 2.5 * u);
        c.fillStyle = marked && hl > 0 ? rgba(C.acc, 0.25 + 0.65 * hl) : ink(0.2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  var ANIMS = { twin: twin, health: health, urban: urban, docs: docs };

  /* ---------- runner ---------- */
  function setup(dialog) {
    var cv = dialog.querySelector('.ia-modal-canvas');
    if (!cv) return;
    var fn = ANIMS[cv.getAttribute('data-anim')];
    if (!fn) return;

    var c = cv.getContext('2d');
    var W = 0, H = 0, raf = 0, t0 = 0, running = false, C = { acc: '#ffaf03' };

    function resize() {
      var w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return false;
      var d = Math.min(window.devicePixelRatio || 1, 2);
      W = w; H = h;
      cv.width = Math.round(W * d);
      cv.height = Math.round(H * d);
      c.setTransform(d, 0, 0, d, 0, 0);
      return true;
    }
    function paint(t) {
      c.clearRect(0, 0, W, H);
      fn(c, W, H, t, C);
    }
    function frame(now) {
      if (!running) return;
      paint(Math.max(0, (now - t0) / 1000));
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (running) return;
      if (!resize()) return;
      var acc = getComputedStyle(dialog).getPropertyValue('--ia-c');
      C = { acc: (acc || '#ffaf03').trim() };
      if (reduce) { paint(3.6); return; }
      running = true;
      t0 = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    new MutationObserver(function () {
      if (dialog.open) start(); else stop();
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });

    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (dialog.open && resize() && reduce) paint(3.6);
      }).observe(cv);
    }

    if (dialog.open) start();
  }

  function init() {
    var list = document.querySelectorAll('dialog.ia-modal--visual');
    for (var i = 0; i < list.length; i++) setup(list[i]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
