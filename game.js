(function () {
  'use strict';
  var root = document.getElementById('game'), cv = document.getElementById('gameCv'), ctx = cv.getContext('2d');
  var elScore = document.getElementById('gScore'), elBest = document.getElementById('gBest'),
      elHint = document.getElementById('gHint'), btnSnd = document.getElementById('gSnd');
  var BEST_KEY = 'dp.game.best', SCALE = [0, 2, 4, 7, 9];
  var W = 0, H = 0, dpr = 1, raf = 0, last = 0, running = false, frames = 0;
  var bubbles = [], parts = [], rings = [], texts = [], pointers = {};
  var score = 0, best = 0, combo = 0, comboT = -9999, shake = 0, sound = true, reduce = false, acc = '138,164,200';
  var gx = 0, gy = 0, audio = null, noteWin = [], target = 12;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function loadBest() { try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; } }
  function saveBest() { try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ } }
  function hud() { elScore.textContent = score; elBest.textContent = 'Best ' + best; }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = root.clientWidth; H = root.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    target = clamp(Math.round(W * H / 26000), 10, 18);
  }

  function make(initial) {
    var k = clamp(Math.min(W, H) / 400, 0.8, 1.4), r = rnd(20, 48) * k;
    return { x: rnd(r, Math.max(r + 1, W - r)), y: rnd(r, Math.max(r + 1, H - r)), vx: rnd(-40, 40), vy: rnd(-45, -15), r: r,
      hue: rnd(165, 300), ph: rnd(0, 6.28), sp: rnd(1.5, 3), born: performance.now() - (initial ? 400 : 0), popAt: 0, dead: false };
  }

  /* ---------- audio: pentatonic notes that climb with combo ---------- */
  function ensureAudio() {
    if (audio) { if (audio.state === 'suspended') audio.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { try { audio = new AC(); } catch (e) { audio = null; } }
  }
  function note(i) {
    if (!sound || !audio) return;
    var t = audio.currentTime; noteWin = noteWin.filter(function (x) { return t - x < 0.12; });
    if (noteWin.length >= 5) return; noteWin.push(t);
    var o = Math.min(i, 12), f = 392 * Math.pow(2, (SCALE[o % 5] + 12 * Math.floor(o / 5)) / 12);
    var osc = audio.createOscillator(), g = audio.createGain();
    osc.type = 'sine'; osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(g); g.connect(audio.destination); osc.start(t); osc.stop(t + 0.32);
  }

  /* ---------- pop + chain reaction ---------- */
  function pop(b) {
    if (b.dead) return;
    b.dead = true;
    var now = performance.now();
    combo = now - comboT < 1400 ? combo + 1 : 1; comboT = now;
    score += combo; if (score > best) best = score;
    hud();
    var n = reduce ? 6 : 12;
    for (var i = 0; i < n; i++) {
      var a = rnd(0, 6.283), s = rnd(60, 220);
      parts.push({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rnd(0.4, 0.8), h: b.hue, r: rnd(1.5, 3.5) });
    }
    if (parts.length > 90) parts.splice(0, parts.length - 90);
    rings.push({ x: b.x, y: b.y, age: 0, max: 0.5, r: b.r, h: b.hue });
    if (combo >= 3 && texts.length < 6) texts.push({ x: b.x, y: b.y - b.r, age: 0, s: 'x' + combo });
    note(combo - 1);
    if (navigator.vibrate) { try { navigator.vibrate(combo > 5 ? 14 : 7); } catch (e) { /* ignore */ } }
    if (combo >= 8 && !reduce) shake = 1;
    for (var j = 0; j < bubbles.length; j++) {          // chain: nearby bubbles pop in a ripple
      var o = bubbles[j]; if (o.dead || o.popAt) continue;
      var d = Math.hypot(o.x - b.x, o.y - b.y);
      if (d < b.r + o.r + 90 && Math.random() < 0.8) o.popAt = now + 70 + d * 1.6;
    }
    if (elHint.style.opacity !== '0') elHint.style.opacity = '0';
  }

  /* ---------- physics ---------- */
  function step(dt, now) {
    var i, j, b, o;
    for (i = 0; i < bubbles.length; i++) {
      b = bubbles[i];
      if (b.popAt && now >= b.popAt) { pop(b); continue; }
      b.vx += (gx * 260 + Math.sin(now / 700 + b.ph) * 10) * dt;
      b.vy += (gy * 260 - 7) * dt;
      b.vx *= 1 - 0.18 * dt; b.vy *= 1 - 0.18 * dt;
      var sp = Math.hypot(b.vx, b.vy); if (sp > 180) { b.vx *= 180 / sp; b.vy *= 180 / sp; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.8; } else if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.8; }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * 0.8; } else if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * 0.8; }
    }
    for (i = 0; i < bubbles.length; i++) for (j = i + 1; j < bubbles.length; j++) {   // soft collisions
      b = bubbles[i]; o = bubbles[j];
      var dx = o.x - b.x, dy = o.y - b.y, min = b.r + o.r, d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (min - d) / 2;
      b.x -= nx * push; b.y -= ny * push; o.x += nx * push; o.y += ny * push;
      var vn = (o.vx - b.vx) * nx + (o.vy - b.vy) * ny;
      if (vn < 0) { var jn = -(1 + 0.6) * vn / 2; b.vx -= jn * nx; b.vy -= jn * ny; o.vx += jn * nx; o.vy += jn * ny; }
    }
    bubbles = bubbles.filter(function (x) { return !x.dead; });
    while (bubbles.length < target) bubbles.push(make(false));
    for (i = 0; i < parts.length; i++) { var p = parts[i]; p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 3 * dt; p.vy *= 1 - 3 * dt; }
    parts = parts.filter(function (p) { return p.life < p.max; });
    for (i = 0; i < rings.length; i++) rings[i].age += dt;
    rings = rings.filter(function (r) { return r.age < r.max; });
    for (i = 0; i < texts.length; i++) texts[i].age += dt;
    texts = texts.filter(function (t) { return t.age < 0.9; });
    if (shake > 0) shake = Math.max(0, shake - dt * 5);
  }

  /* ---------- render ---------- */
  function back(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function drawBubble(b, now) {
    var t = (now - b.born) / 350, sc = t >= 1 ? 1 : back(Math.max(0, t));
    var w = 1 + Math.sin(now / 1000 * b.sp * 2 + b.ph) * 0.04, rx = b.r * sc * w, ry = b.r * sc / w, h = b.hue | 0;
    ctx.save(); ctx.translate(b.x, b.y);
    var g = ctx.createRadialGradient(-rx * 0.25, -ry * 0.3, rx * 0.1, 0, 0, rx);
    g.addColorStop(0, 'hsla(' + h + ',90%,85%,.10)'); g.addColorStop(0.7, 'hsla(' + h + ',90%,65%,.16)'); g.addColorStop(1, 'hsla(' + h + ',95%,70%,.5)');
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 6.283); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'hsla(' + h + ',100%,90%,.6)'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-rx * 0.35, -ry * 0.4, rx * 0.28, ry * 0.16, -0.6, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
    ctx.beginPath(); ctx.arc(rx * 0.4, ry * 0.45, rx * 0.08, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fill();
    ctx.restore();
  }
  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a1433'); g.addColorStop(1, '#050914');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W * 0.5, H * 0.35, 0, W * 0.5, H * 0.35, Math.max(W, H) * 0.7);
    rg.addColorStop(0, 'rgba(' + acc + ',.24)'); rg.addColorStop(1, 'rgba(' + acc + ',0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 9, (Math.random() - 0.5) * shake * 9);
    var i;
    for (i = 0; i < bubbles.length; i++) drawBubble(bubbles[i], now);
    for (i = 0; i < rings.length; i++) {
      var r = rings[i], k = r.age / r.max;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + k * 70, 0, 6.283); ctx.lineWidth = 2.5 * (1 - k);
      ctx.strokeStyle = 'hsla(' + (r.h | 0) + ',100%,85%,' + (0.7 * (1 - k)).toFixed(2) + ')'; ctx.stroke();
    }
    for (i = 0; i < parts.length; i++) {
      var p = parts[i], a = 1 - p.life / p.max;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fillStyle = 'hsla(' + (p.h | 0) + ',100%,85%,' + a.toFixed(2) + ')'; ctx.fill();
    }
    ctx.textAlign = 'center'; ctx.font = '800 22px system-ui,sans-serif';
    for (i = 0; i < texts.length; i++) {
      var t = texts[i]; ctx.fillStyle = 'rgba(255,255,255,' + (1 - t.age / 0.9).toFixed(2) + ')'; ctx.fillText(t.s, t.x, t.y - t.age * 40);
    }
  }
  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.033, (now - last) / 1000); last = now; frames++;
    step(dt, now); draw(now);
  }

  /* ---------- input: swipe to pop ---------- */
  function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hit(x, y) {
    for (var i = 0; i < bubbles.length; i++) {
      var b = bubbles[i]; if (b.dead || b.popAt) continue;
      var dx = x - b.x, dy = y - b.y, rr = b.r + 8;
      if (dx * dx + dy * dy <= rr * rr) pop(b);
    }
  }
  function seg(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 12));
    for (var i = 1; i <= n; i++) hit(a.x + dx * i / n, a.y + dy * i / n);
  }
  cv.addEventListener('pointerdown', function (e) {
    ensureAudio(); var p = pos(e); pointers[e.pointerId] = p; hit(p.x, p.y);
    try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
  });
  cv.addEventListener('pointermove', function (e) { var o = pointers[e.pointerId]; if (!o) return; var p = pos(e); seg(o, p); pointers[e.pointerId] = p; });
  function up(e) { delete pointers[e.pointerId]; }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  function tilt(e) {
    if (e.gamma == null || e.beta == null) return;
    gx = clamp(e.gamma / 45, -1, 1); gy = clamp((e.beta - 50) / 40, -1, 1);
  }

  function open() {
    if (running) return;
    root.hidden = false; running = true;
    reduce = document.documentElement.classList.contains('reduce');
    acc = getComputedStyle(document.documentElement).getPropertyValue('--acc-rgb').trim() || acc;
    resize(); loadBest(); score = 0; combo = 0; comboT = -9999; shake = 0; gx = gy = 0;
    bubbles = []; parts = []; rings = []; texts = []; pointers = {};
    for (var i = 0; i < target; i++) bubbles.push(make(true));
    hud(); elHint.style.opacity = '1';
    btnSnd.textContent = sound ? 'Sound on' : 'Sound off'; btnSnd.setAttribute('aria-pressed', String(sound));
    window.addEventListener('resize', resize); window.addEventListener('deviceorientation', tilt);
    last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function close() {
    running = false; cancelAnimationFrame(raf); saveBest(); root.hidden = true;
    window.removeEventListener('resize', resize); window.removeEventListener('deviceorientation', tilt);
  }
  function toggleSound() {
    sound = !sound; ensureAudio();
    btnSnd.textContent = sound ? 'Sound on' : 'Sound off'; btnSnd.setAttribute('aria-pressed', String(sound));
  }

  window.DPGame = { open: open, close: close, toggleSound: toggleSound,
    _dbg: function () { return { running: running, frames: frames, bubbles: bubbles.length, score: score, combo: combo, w: W, h: H }; },
    _bubbles: function () { return bubbles.map(function (b) { return { x: b.x, y: b.y, r: b.r }; }); } };
})();
