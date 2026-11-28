(function (root) {
  'use strict';
  // Admin login: username 'atulya'. Only a salted hash of the password is stored here, never the password.
  var ADMIN = { user: 'atulya', salt: '838f2b809d263f3ebbd382fb59c29c88', hash: '705c0587d77df2580d773d3a19e1386ae0c800aa97f8ae66ec9b6261d660f378' };
  var VERSION = 1, KEY = 'dp.state', MAX_XP = 1000, PER_RANK = 100;
  var QUEST_XP = 10, FOCUS_XP = 20, FOCUS_MS = 25 * 60 * 1000, DAILY_CAP = 50;
  var RANKS = [
    { name: 'Rookie', color: '#8aa4c8' }, { name: 'Starter', color: '#5fb0ff' },
    { name: 'Steady', color: '#2ee6c8' }, { name: 'Focused', color: '#5ee38a' },
    { name: 'Grinder', color: '#b6e35e' }, { name: 'Resolute', color: '#ffd24d' },
    { name: 'Warrior', color: '#ffa34d' }, { name: 'Elite', color: '#ff6b6b' },
    { name: 'Master', color: '#ff5fa8' }, { name: 'Legend', color: '#b57bff' },
    { name: 'BEAST', color: '#ffc933' }
  ];

  function pad(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function shift(key, days) {
    var p = key.split('-').map(Number);
    return dateKey(new Date(p[0], p[1] - 1, p[2] + days));
  }
  function rr(v, n) { return (v >>> n) | (v << (32 - n)); }
  function sha256(m) {
    var H = [], K = [], p = 2, n = 0, i, j;
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    for (; n < 64; p++) {
      var pr = true; for (var d = 2; d * d <= p; d++) if (p % d === 0) { pr = false; break; }
      if (pr) { if (n < 8) H[n] = frac(Math.pow(p, 0.5)); K[n] = frac(Math.pow(p, 1 / 3)); n++; }
    }
    var b = unescape(encodeURIComponent(m)), len = b.length, w = [];
    for (i = 0; i < len; i++) w[i >> 2] |= b.charCodeAt(i) << (24 - (i % 4) * 8);
    w[len >> 2] |= 0x80 << (24 - (len % 4) * 8);
    w[(((len + 8) >> 6) + 1) * 16 - 1] = len * 8;
    for (i = 0; i < w.length; i++) w[i] |= 0;
    var h = H.slice(0, 8);
    for (var o = 0; o < w.length; o += 16) {
      var x = w.slice(o, o + 16), a = h.slice();
      for (j = 0; j < 64; j++) {
        if (j >= 16) {
          var s0 = rr(x[j - 15], 7) ^ rr(x[j - 15], 18) ^ (x[j - 15] >>> 3), s1 = rr(x[j - 2], 17) ^ rr(x[j - 2], 19) ^ (x[j - 2] >>> 10);
          x[j] = (x[j - 16] + s0 + x[j - 7] + s1) | 0;
        }
        var S1 = rr(a[4], 6) ^ rr(a[4], 11) ^ rr(a[4], 25), ch = (a[4] & a[5]) ^ (~a[4] & a[6]);
        var t1 = (a[7] + S1 + ch + K[j] + x[j]) | 0;
        var S0 = rr(a[0], 2) ^ rr(a[0], 13) ^ rr(a[0], 22), mj = (a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2]);
        a = [(t1 + S0 + mj) | 0, a[0], a[1], a[2], (a[3] + t1) | 0, a[4], a[5], a[6]];
      }
      for (j = 0; j < 8; j++) h[j] = (h[j] + a[j]) | 0;
    }
    return h.map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }
  // salted SHA-256, 2000 rounds (slows guessing a little; still a casual local lock)
  function hashPw(salt, pw) {
    var h = sha256(salt + ':' + pw);
    for (var i = 0; i < 2000; i++) h = sha256(h + salt);
    return h;
  }
  function newSalt() {
    var a = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(a, function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  function rankOf(xp) { return Math.min(RANKS.length - 1, Math.floor(xp / PER_RANK)); }
  function num(v, min, max, def) {
    v = Number(v);
    return isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : def;
  }
  function dkey(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; }

  function createCore(opts) {
    opts = opts || {};
    var storage = opts.storage || null;
    var now = opts.now || function () { return new Date(); };
    var focusMs = opts.focusMs || FOCUS_MS;
    var persistent = true, S;

    function today() { var n = now(); return dateKey(new Date(n.getFullYear(), n.getMonth(), n.getDate() + (S ? S.devDays : 0))); }
    function freshDay(d) { return { date: d, quests: [0, 0, 0], focus: 0, xp: 0, bonus: 0 }; }
    function defaults() {
      return { v: VERSION, xp: 0, totalQuests: 0, focusDone: 0, streak: 0, lastActive: null,
        day: freshDay(today()), focusEnd: null, gifts: [], giftStreak: 0, lastGift: null,
        account: null, loggedIn: false, adminIn: false, devDays: 0, motion: 'auto' };
    }
    function sanitize(o) {
      var d = defaults();
      if (!o || typeof o !== 'object' || o.v !== VERSION) return d;
      d.xp = num(o.xp, 0, MAX_XP, 0);
      d.totalQuests = num(o.totalQuests, 0, 1e7, 0);
      d.focusDone = num(o.focusDone, 0, 1e7, 0);
      d.streak = num(o.streak, 0, 1e5, 0);
      d.lastActive = dkey(o.lastActive);
      d.giftStreak = num(o.giftStreak, 0, 1e5, 0);
      d.lastGift = dkey(o.lastGift);
      d.focusEnd = typeof o.focusEnd === 'number' && isFinite(o.focusEnd) ? o.focusEnd : null;
      d.motion = o.motion === 'reduce' ? 'reduce' : 'auto';
      if (o.day && typeof o.day === 'object') {
        var q = Array.isArray(o.day.quests) ? o.day.quests : [];
        d.day = { date: dkey(o.day.date) || today(), quests: [0, 1, 2].map(function (i) { return q[i] ? 1 : 0; }),
          focus: o.day.focus ? 1 : 0, xp: num(o.day.xp, 0, DAILY_CAP, 0), bonus: num(o.day.bonus, 0, 1000, 0) };
      }
      if (Array.isArray(o.gifts)) {
        d.gifts = o.gifts.filter(function (g) { return g && dkey(g.date); }).slice(0, 30).map(function (g) {
          return { date: g.date, xp: num(g.xp, 0, 100, 0), day: num(g.day, 1, 7, 1) };
        });
      }
      if (o.account && typeof o.account.user === 'string' && typeof o.account.hash === 'string' && typeof o.account.salt === 'string')
        d.account = { user: o.account.user.slice(0, 20), hash: o.account.hash, salt: o.account.salt };
      d.loggedIn = !!(o.loggedIn && d.account);
      d.adminIn = !!o.adminIn;
      d.devDays = num(o.devDays, -3650, 3650, 0);
      return d;
    }
    function load() {
      try {
        var raw = storage && storage.getItem(KEY);
        S = raw ? sanitize(JSON.parse(raw)) : defaults();
      } catch (e) { S = defaults(); }
    }
    function save() {
      try { if (storage) storage.setItem(KEY, JSON.stringify(S)); persistent = !!storage; }
      catch (e) { persistent = false; }
    }
    function ensureToday() {
      var t = today();
      if (S.day.date !== t) { S.day = freshDay(t); save(); return true; }
      return false;
    }
    function markActive() {
      var t = today();
      if (S.lastActive === t) return;
      S.streak = S.lastActive === shift(t, -1) ? S.streak + 1 : 1;
      S.lastActive = t;
    }
    function grant(n) {
      var before = S.xp, ups = [];
      S.xp = Math.min(MAX_XP, S.xp + n);
      for (var r = rankOf(before) + 1; r <= rankOf(S.xp); r++) ups.push(r);
      return { before: before, after: S.xp, gained: S.xp - before, rankUps: ups };
    }

    function completeQuest(i) {
      ensureToday();
      if (!(i >= 0 && i < 3) || S.day.quests[i]) return null;
      S.day.quests[i] = 1; S.totalQuests++; markActive();
      var res = grant(QUEST_XP); S.day.xp += res.gained; save();
      return res;
    }
    function startFocus() {
      ensureToday();
      if (S.day.focus || S.focusEnd) return false;
      S.focusEnd = now().getTime() + focusMs; save(); return true;
    }
    function cancelFocus() { if (S.focusEnd) { S.focusEnd = null; save(); } }
    function focusRemaining() { return S.focusEnd ? Math.max(0, S.focusEnd - now().getTime()) : null; }
    function checkFocus() {
      if (!S.focusEnd || now().getTime() < S.focusEnd) return null;
      ensureToday(); S.focusEnd = null;
      if (S.day.focus) { save(); return null; }
      S.day.focus = 1; S.focusDone++; markActive();
      var res = grant(FOCUS_XP); S.day.xp += res.gained; save();
      return res;
    }
    function giftPreview() {
      var t = today();
      if (S.lastGift === t) return null;
      var n = S.lastGift === shift(t, -1) ? S.giftStreak + 1 : 1;
      var d = ((n - 1) % 7) + 1;
      return { day: d, xp: d === 7 ? 15 : 5 };
    }
    function claimGift() {
      ensureToday();
      var p = giftPreview();
      if (!p) return null;
      var t = today();
      S.giftStreak = S.lastGift === shift(t, -1) ? S.giftStreak + 1 : 1;
      S.lastGift = t;
      var res = grant(p.xp); S.day.bonus += res.gained;
      S.gifts.unshift({ date: t, xp: res.gained, day: p.day });
      S.gifts.length = Math.min(S.gifts.length, 30);
      save(); res.day = p.day; return res;
    }
    function streakNow() {
      var t = today();
      return S.lastActive === t || S.lastActive === shift(t, -1) ? S.streak : 0;
    }
    function reset() {
      var keep = { account: S.account, loggedIn: S.loggedIn, motion: S.motion, adminIn: S.adminIn };
      S = defaults(); S.account = keep.account; S.loggedIn = keep.loggedIn; S.motion = keep.motion; S.adminIn = keep.adminIn; save();
    }
    function signup(user, pw) {
      var salt = newSalt();
      S.account = { user: user, salt: salt, hash: hashPw(salt, pw) }; S.loggedIn = true; save();
    }
    function verify(pw) { return !!S.account && hashPw(S.account.salt, pw) === S.account.hash; }
    function login(user, pw) {
      if (!S.account || S.account.user.toLowerCase() !== String(user).trim().toLowerCase() || !verify(pw)) return false;
      S.loggedIn = true; save(); return true;
    }
    function logout() { S.loggedIn = false; save(); }
    function adminLogin(user, pw) {
      if (String(user).trim().toLowerCase() !== ADMIN.user) return false;
      // tolerate keyboard autocapitalize / stray spaces on a phone
      var p = String(pw), tries = [p, p.trim(), p.trim().toLowerCase()], ok = false;
      for (var i = 0; i < tries.length && !ok; i++) ok = hashPw(ADMIN.salt, tries[i]) === ADMIN.hash;
      if (!ok) return false;
      S.adminIn = true; save(); return true;
    }
    function adminLogout() { S.adminIn = false; save(); }
    // ---- admin / testing tools ----
    function adminAddXp(n) { ensureToday(); var r = grant(num(n, 0, MAX_XP, 0)); save(); return r; }
    function adminSetXp(n) {
      var before = S.xp, to = num(n, 0, MAX_XP, before), ups = [];
      for (var r = rankOf(before) + 1; r <= rankOf(to); r++) ups.push(r);
      S.xp = to; save(); return { before: before, after: to, gained: Math.max(0, to - before), rankUps: ups };
    }
    function adminResetDay() { S.day = freshDay(today()); S.focusEnd = null; save(); }
    function adminResetGift() { S.lastGift = null; save(); }
    function adminFinishFocus() { if (!S.focusEnd) startFocus(); if (S.focusEnd) { S.focusEnd = now().getTime() - 1; save(); } }
    function adminShiftDay(n) { S.devDays = n === 0 ? 0 : num(S.devDays + n, -3650, 3650, 0); ensureToday(); save(); }
    function exportJson() { return JSON.stringify(S); }
    function importJson(text) {
      var o; try { o = JSON.parse(text); } catch (e) { return false; }
      if (!o || o.v !== VERSION) return false;
      var wasAdmin = S.adminIn;
      S = sanitize(o); S.adminIn = wasAdmin; ensureToday(); save(); return true;
    }
    function setMotion(m) { S.motion = m === 'reduce' ? 'reduce' : 'auto'; save(); }

    load();
    return {
      get state() { return S; }, get persistent() { return persistent; },
      today: today, ensureToday: ensureToday, completeQuest: completeQuest,
      startFocus: startFocus, cancelFocus: cancelFocus, focusRemaining: focusRemaining, checkFocus: checkFocus,
      giftPreview: giftPreview, claimGift: claimGift, streakNow: streakNow,
      reset: reset, setMotion: setMotion, reload: load,
      signup: signup, login: login, logout: logout, verify: verify, adminLogin: adminLogin, adminLogout: adminLogout,
      adminAddXp: adminAddXp, adminSetXp: adminSetXp, adminResetDay: adminResetDay, adminResetGift: adminResetGift,
      adminFinishFocus: adminFinishFocus, adminShiftDay: adminShiftDay, exportJson: exportJson, importJson: importJson
    };
  }

  var api = { createCore: createCore, RANKS: RANKS, rankOf: rankOf, MAX_XP: MAX_XP, PER_RANK: PER_RANK,
    DAILY_CAP: DAILY_CAP, KEY: KEY, sha256: sha256, hashPw: hashPw, shift: shift, dateKey: dateKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DPCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
