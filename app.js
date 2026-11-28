(function () {
  'use strict';
  var C = window.DPCore, RANKS = C.RANKS, PER = C.PER_RANK;
  var storage = null;
  try { storage = window.localStorage; storage.getItem('dp.probe'); } catch (e) { storage = null; }
  var core = C.createCore({ storage: storage });
  var S = function () { return core.state; };

  var QUESTS = ['Wake up on time', 'Move your body', 'One phone-free hour'];
  var TITLES = { home: 'Home', path: 'Path', gifts: 'Gifts', profile: 'Profile' };
  var $ = function (s) { return document.querySelector(s); };
  var mql = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var pillShown = S().xp, rafId = 0, tab = 'home', busy = false, justDone = -1;

  function reduced() { return S().motion === 'reduce' || !!(mql && mql.matches); }
  function hexRgb(h) { var n = parseInt(h.slice(1), 16); return (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255); }
  function setAccent(el, color) { el.style.setProperty('--accent', color); el.style.setProperty('--acc-rgb', hexRgb(color)); }
  function fmt(ms) { var s = Math.ceil(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }

  var toastT = 0;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  /* ---------- render ---------- */
  function render() {
    var s = S(), xp = s.xp, r = C.rankOf(xp), rk = RANKS[r];
    setAccent(document.documentElement, rk.color);
    document.documentElement.classList.toggle('reduce', reduced());
    if (!rafId) $('#pillNum').textContent = xp;

    var inRank = r === RANKS.length - 1 ? PER : xp - r * PER;
    $('#orbRank').textContent = rk.name;
    $('#orbXp').textContent = xp + ' / ' + C.MAX_XP + ' XP';
    $('#orbLine').textContent = r === RANKS.length - 1 ? 'Max rank reached. Beast mode on.'
      : (PER - inRank) + ' XP to ' + RANKS[r + 1].name;
    $('#rankBar').style.width = (inRank / PER * 100) + '%';
    var off = 339.3 * (1 - Math.min(1, s.day.xp / C.DAILY_CAP));
    $('#dayRing').style.strokeDashoffset = off; $('#dayRing2').style.strokeDashoffset = off;
    $('#chipDay').textContent = 'Today ' + s.day.xp + '/' + C.DAILY_CAP + ' XP';
    var st = core.streakNow();
    $('#chipStreak').textContent = st ? st + '-day streak' : 'No streak yet';
    $('#screenSub').textContent = tab === 'home' ? new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) : '';

    $('#questList').innerHTML = QUESTS.map(function (q, i) {
      var d = s.day.quests[i];
      return '<li><button class="q glass' + (d ? ' done' : '') + (i === justDone ? ' just' : '') + '" data-action="quest" data-i="' + i + '"' + (d ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' +
        '<span class="box"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></span><span class="t">' + q + '</span><span class="xp">+10 XP</span></button></li>';
    }).join('');

    renderFocus();

    $('#pathList').innerHTML = RANKS.map(function (k, i) {
      var cls = xp >= i * PER ? (i === r ? 'current' : 'done') : 'locked';
      var detail = cls === 'locked' ? 'Needs ' + i * PER + ' XP, ' + (i * PER - xp) + ' to go'
        : cls === 'done' ? 'Unlocked at ' + i * PER + ' XP' : (i === 10 ? 'Final rank, you made it' : 'Current rank, ' + (PER - inRank) + ' XP to next');
      var bar = cls === 'current' && i < 10 ? '<div class="bar"><i style="width:' + (inRank / PER * 100) + '%"></i></div>' : '';
      return '<li class="rk glass ' + cls + (i === 10 ? ' beast' : '') + '" style="--c:' + k.color + ';--acc-rgb:' + hexRgb(k.color) + '"><span class="dot">' +
        (cls === 'locked' ? '&#128274;' : i + 1) + '</span><div class="info"><div class="nm"><strong>' + k.name + '</strong></div><div class="muted">' + detail + '</div>' + bar + '</div></li>';
    }).join('');

    var prev = core.giftPreview();
    var cycleDay = prev ? prev.day : (((s.giftStreak - 1) % 7) + 1);
    var w = '';
    for (var d = 1; d <= 7; d++) {
      var got = prev ? d < prev.day : d <= cycleDay;
      w += '<div class="wd' + (prev && d === prev.day ? ' on' : '') + (got ? ' got' : '') + '"><b>' + d + '</b>' + (d === 7 ? '+15' : '+5') + '</div>';
    }
    $('#giftWeek').innerHTML = w;
    $('#giftNote').textContent = prev ? 'Day ' + prev.day + ' gift is ready: +' + prev.xp + ' XP. Skip a day and the cycle restarts.' : 'Aaj ka gift le liya. Come back tomorrow.';
    $('#giftBtn').disabled = !prev;
    $('#giftBtn').textContent = prev ? 'Claim +' + prev.xp + ' XP' : 'Claimed today';
    $('#giftHistory').innerHTML = s.gifts.length ? s.gifts.map(function (g) {
      return '<li class="h glass"><span>' + g.date + ', day ' + g.day + '</span><strong>+' + g.xp + ' XP</strong></li>';
    }).join('') : '<li class="empty glass">No gifts claimed yet. Your first one is waiting.</li>';

    var stats = [[xp, 'Total XP'], [rk.name, 'Current rank'], [s.day.xp + (s.day.bonus ? ' (+' + s.day.bonus + ')' : ''), 'XP today'],
      [s.totalQuests, 'Quests done'], [s.focusDone, 'Focus sessions'], [st, 'Day streak']];
    $('#stats').innerHTML = stats.map(function (x) { return '<div class="st glass"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('');
    $('#motionSwitch').setAttribute('aria-checked', s.motion === 'reduce');
    $('#acctName').textContent = s.adminIn ? 'Admin mode' + (s.account ? ' (' + s.account.user + ')' : '') : s.account ? 'Signed in as ' + s.account.user : 'Account';
    $('#admFab').hidden = !s.adminIn;
  }

  function renderFocus() {
    var s = S(), rem = core.focusRemaining(), btn = $('#focusBtn');
    $('#focusTime').textContent = fmt(rem === null ? 25 * 60000 : rem);
    if (s.day.focus) { btn.textContent = 'Done today'; btn.disabled = true; $('#focusNote').textContent = 'Focus XP claimed. Next one tomorrow.'; }
    else if (rem !== null) { btn.textContent = 'Cancel'; btn.disabled = false; $('#focusNote').textContent = 'Stay on this screen or come back later. Timer keeps running.'; }
    else { btn.textContent = 'Start'; btn.disabled = false; $('#focusNote').textContent = '25 minutes, +20 XP once a day'; }
  }

  /* ---------- XP feedback ---------- */
  function countTo(to) {
    cancelAnimationFrame(rafId);
    var from = pillShown, t0 = performance.now(), dur = reduced() ? 0 : 600, el = $('#pillNum');
    function step(t) {
      var p = dur ? Math.min(1, (t - t0) / dur) : 1;
      pillShown = Math.round(from + (to - from) * p); el.textContent = pillShown;
      if (p < 1) rafId = requestAnimationFrame(step); else { rafId = 0; pillShown = to; }
    }
    rafId = requestAnimationFrame(step);
    var pill = $('#xpPill'); pill.classList.remove('bump'); void pill.offsetWidth; if (!reduced()) pill.classList.add('bump');
  }
  function floatXp(n, origin) {
    var pr = $('#xpPill').getBoundingClientRect(), o = origin ? origin.getBoundingClientRect() : null;
    var x = o ? o.left + o.width / 2 : innerWidth / 2, y = o ? o.top + o.height / 2 : innerHeight / 2;
    var el = document.createElement('div'); el.className = 'float'; el.textContent = '+' + n;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.setProperty('--dx', (reduced() ? 0 : pr.left + pr.width / 2 - x) + 'px');
    el.style.setProperty('--dy', (reduced() ? -30 : pr.top + pr.height / 2 - y) + 'px');
    $('#fx').appendChild(el);
    var rm = function () { if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener('animationend', rm); setTimeout(rm, 1400);
  }
  function afterGain(res, origin) {
    if (!res) return;
    render();
    if (res.gained > 0) { countTo(res.after); floatXp(res.gained, origin); }
    res.rankUps.forEach(function (i) { queue.push(i); });
    if (queue.length) setTimeout(runQueue, 750);
  }

  /* ---------- rank-up queue ---------- */
  var queue = [], playing = false;
  function runQueue() {
    if (playing) return;
    playing = true;
    (function next() {
      if (!queue.length) { playing = false; render(); return; }
      playRank(queue.shift()).then(next);
    })();
  }
  function confetti(gold, delay) {
    var host = $('#confetti'), accent = RANKS[0].color; host.textContent = '';
    var cols = gold ? ['#ffc933', '#ffe27a', '#fff3c4', '#e0a100'] : [getComputedStyle($('#rankOv')).getPropertyValue('--accent').trim() || accent, '#ffffff', '#cfe2ff'];
    for (var i = 0; i < 40; i++) {
      var e = document.createElement('i');
      e.style.setProperty('--x', ((Math.random() * 2 - 1) * 170).toFixed(0) + 'px');
      e.style.setProperty('--y', (-(110 + Math.random() * 230)).toFixed(0) + 'px');
      e.style.setProperty('--r', ((Math.random() * 2 - 1) * 540).toFixed(0) + 'deg');
      e.style.setProperty('--d', (delay + Math.random() * 0.3).toFixed(2) + 's');
      e.style.background = cols[i % cols.length];
      host.appendChild(e);
    }
  }
  function playRank(idx) {
    return new Promise(function (resolve) {
      var ov = $('#rankOv'), rk = RANKS[idx], gold = idx === RANKS.length - 1, rm = reduced();
      setAccent(ov, rk.color);
      $('#rKick').textContent = gold ? 'Final rank unlocked' : 'Rank up';
      $('#rName').textContent = rk.name;
      $('#rSub').textContent = gold ? 'You hit 1000 XP. Seriously beast.' : 'Level ' + (idx + 1) + ' of ' + RANKS.length;
      $('#rBadge').innerHTML = gold ? '<svg viewBox="0 0 24 24"><path d="M12 2l3 7 7 .6-5.3 4.6 1.7 7.3L12 17.8 5.6 21.5l1.7-7.3L2 9.6 9 9z"/></svg>' : String(idx + 1);
      ov.className = 'rank-ov' + (gold ? ' gold' : '') + (rm ? ' rm' : '');
      ov.hidden = false; void ov.offsetWidth;
      var app = $('#app');
      if (!rm) { confetti(gold, 1.1); app.classList.add('shake'); setTimeout(function () { app.classList.remove('shake'); }, 400); }
      ov.classList.add('play'); ov.focus();
      var ready = false, closing = false;
      var timer = setTimeout(function () { ready = true; }, rm ? 600 : 2300);
      function act() {
        if (closing) return;
        if (!ready) { clearTimeout(timer); ready = true; ov.classList.add('fin'); return; }
        closing = true; ov.classList.add('out');
        setTimeout(function () { ov.hidden = true; ov.onclick = null; ov.onkeydown = null; resolve(); }, 260);
      }
      ov.onclick = act;
      ov.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } };
    });
  }

  /* ---------- dialogs ---------- */
  var confirmRes = null;
  function ask(title, text, ok) {
    return new Promise(function (res) {
      $('#cTitle').textContent = title; $('#cText').textContent = text; $('#cOk').textContent = ok;
      $('#confirm').hidden = false; confirmRes = res;
    });
  }
  function closeConfirm(v) { $('#confirm').hidden = true; if (confirmRes) { confirmRes(v); confirmRes = null; } }

  /* ---------- account (local only) + admin gate ---------- */
  var authMode = null;
  function showAuth(mode) {
    authMode = mode;
    var signup = mode === 'signup', admin = mode === 'admin';
    $('#lTitle').textContent = signup ? 'Create your account' : admin ? 'Admin access' : 'Log in';
    $('#lText').textContent = signup ? 'Pick a username and password. You stay signed in on this device.' : admin ? 'Admin username and password.' : 'Welcome back.';
    $('#authUser').hidden = false; $('#authUser').value = signup || admin ? '' : (S().account ? S().account.user : '');
    $('#authPass').value = ''; $('#authPass').autocomplete = signup ? 'new-password' : 'current-password';
    $('#lOk').textContent = signup ? 'Create account' : admin ? 'Open' : 'Log in';
    $('#lCancel').hidden = !admin; $('#lErr').textContent = '';
    $('#lock').hidden = false;
    setTimeout(function () { (signup || admin ? $('#authUser') : $('#authPass')).focus(); }, 30);
  }
  function submitAuth() {
    var u = $('#authUser').value.trim(), p = $('#authPass').value, err = $('#lErr');
    // admin credentials work from any auth screen (login, signup, admin gate)
    if (authMode !== 'admin' && u && core.adminLogin(u, p)) { $('#lock').hidden = true; render(); toast('Admin mode on. App works like normal, tap Admin for tools.'); return; }
    if (authMode === 'signup') {
      if (!/^[A-Za-z0-9_.-]{3,20}$/.test(u)) { err.textContent = 'Username: 3 to 20 letters, numbers, . _ -'; return; }
      if (p.length < 6) { err.textContent = 'Password needs at least 6 characters.'; return; }
      core.signup(u, p); $('#lock').hidden = true; render(); toast('Account ready. Welcome, ' + u + '.');
    } else if (authMode === 'admin') {
      if (core.adminLogin(u, p)) { $('#lock').hidden = true; render(); openAdmin(); } else { err.textContent = 'Admin username ya password galat hai.'; $('#authPass').value = ''; }
    } else if (core.login(u, p)) { $('#lock').hidden = true; render(); }
    else { err.textContent = 'Username ya password galat hai.'; $('#authPass').value = ''; }
  }

  /* ---------- Your website, embedded ---------- */
  var SITE_URL = 'https://atulyaraj4358-cmd.github.io/Writer/', siteT = 0, siteOk = false;
  function loadSite() {
    siteOk = false; $('#siteLoad').hidden = false; $('#siteMsg').textContent = 'Opening Inkwell...';
    clearTimeout(siteT);
    siteT = setTimeout(function () { if (!siteOk) $('#siteMsg').textContent = 'Taking a while. If it stays blank, open it in the browser.'; }, 9000);
    $('#siteFrame').src = SITE_URL;
  }
  $('#siteFrame').addEventListener('load', function () {
    if (!this.getAttribute('src')) return;
    siteOk = true; clearTimeout(siteT); $('#siteLoad').hidden = true;
  });

  /* ---------- Angul Gyan (claims from the shared video summary) ---------- */
  var GY_BASICS = [
    ['Kumbhak', 'Video ka claim: 1 minute saans rokne se aayu 12 minute badhti hai.'],
    ['Normal saans', 'Shiva Swarodaya ke hisaab se: andar jaati saans 10 angul, bahar jaati saans 12 angul.'],
    ['Saans ki lambai', 'Chalte, daudte aur sote waqt saans ki lambai badalti hai.'],
    ['Aatm-gyan', 'Speaker ke hisaab se jeevan ki sabse badi uplabdhi. Aatma ko sharir se jodna rukawat, bhagwan se jodna rukawat door karta hai.']
  ];
  var GY_CLAIMS = [
    ['1', 'Nishkamta', 'निष्कामता'], ['2', 'Anand', 'आनंद'], ['3', 'Kavita likhne ki shakti', 'कविता'],
    ['4', 'Vani siddhi', 'वाणी सिद्धि'], ['5', 'Door-drishti', 'दूरदृष्टि'], ['6', 'Aakash gaman', 'आकाश गमन'],
    ['7', 'Prachand veg', 'प्रचंड वेग'], ['8', 'Anima jaisi siddhiyan', 'अणिमा'], ['9', 'Nau nidhiyan', 'नौ निधियाँ'],
    ['10 to 12', 'Alag roop dharan karna, sharir ki chhaya khatam, hans gati', 'हंस गति']
  ];
  var gyBuilt = false;
  function openGyan() {
    if (!gyBuilt) {
      $('#gyBasics').innerHTML = GY_BASICS.map(function (r) { return '<li><b>' + r[0] + '</b><span>' + r[1] + '</span></li>'; }).join('');
      $('#gyList').innerHTML = GY_CLAIMS.map(function (r) { return '<li><b>-' + r[0] + ' angul</b><span>' + r[1] + ' <span class="hi">' + r[2] + '</span></span></li>'; }).join('');
      gyBuilt = true;
    }
    paceStop(); $('#gyan').hidden = false; $('#gyan').scrollTop = 0;
  }
  var pace = { t: 0, run: false };
  function paceStop() {
    clearTimeout(pace.t); pace.run = false;
    var d = $('#paceDot'); d.style.transition = 'none'; d.style.transform = 'scale(.6)';
    $('#paceTxt').textContent = 'Ready'; $('#paceBtn').textContent = 'Start';
  }
  function paceStart() {
    pace.run = true; $('#paceBtn').textContent = 'Stop';
    var cycles = 0;
    function phase(name, secs, scale, next) {
      if (!pace.run) return;
      var d = $('#paceDot'); $('#paceTxt').textContent = name;
      d.style.transition = reduced() ? 'none' : 'transform ' + secs + 's ease-in-out'; d.style.transform = 'scale(' + scale + ')';
      pace.t = setTimeout(next, secs * 1000);
    }
    (function loop() {
      if (cycles >= 6) { paceStop(); $('#paceTxt').textContent = 'Done. Ab normal saans lo.'; return; }
      cycles++;
      phase('Breathe in', 4, 1, function () { phase('Hold softly', 2, 1, function () { phase('Breathe out', 6, 0.6, loop); }); });
    })();
  }

  /* ---------- admin panel ---------- */
  function gate() { if (S().adminIn) return; if (!S().account) showAuth('signup'); else if (!S().loggedIn) showAuth('login'); }
  function openAdmin() {
    var sel = $('#admRank');
    if (!sel.options.length) RANKS.forEach(function (k, i) { var o = document.createElement('option'); o.value = i; o.textContent = (i + 1) + '. ' + k.name; sel.appendChild(o); });
    sel.value = Math.min(10, C.rankOf(S().xp) + 1);
    $('#admin').hidden = false; admStatus();
  }
  function admStatus() {
    var s = S();
    $('#admStatus').textContent = 'XP ' + s.xp + ' / ' + C.MAX_XP + ', rank ' + RANKS[C.rankOf(s.xp)].name + ', app date ' + core.today() + (s.devDays ? ' (shifted ' + s.devDays + ' days)' : '');
  }
  function admNum() { var v = parseInt($('#admXp').value, 10); return isFinite(v) ? v : null; }
  function adminAction(a, el) {
    if (a === 'adm-close') { $('#admin').hidden = true; return; }
    if (a === 'adm-logout-admin') { core.adminLogout(); $('#admin').hidden = true; render(); toast('Admin mode off'); gate(); return; }
    if (a === 'adm-logout-user') {
      ask('Log out of account?', 'Your progress stays saved. You will need your password to get back in.', 'Log out').then(function (ok) {
        if (ok) { core.logout(); core.adminLogout(); $('#admin').hidden = true; render(); gate(); }
      });
      return;
    }
    if (a === 'adm-add') afterGain(core.adminAddXp(+el.dataset.n), el);
    else if (a === 'adm-add-custom') { var n = admNum(); if (n === null || n < 1) return toast('Enter an amount'); afterGain(core.adminAddXp(n), el); }
    else if (a === 'adm-set') { var m = admNum(); if (m === null || m < 0) return toast('Enter an amount'); var r = core.adminSetXp(m); if (r.gained > 0) afterGain(r, null); else { render(); countTo(r.after); } }
    else if (a === 'adm-play') { queue.push(+$('#admRank').value); runQueue(); }
    else if (a === 'adm-chain') { var s = Math.min(8, C.rankOf(S().xp) + 1); queue.push(s, s + 1, s + 2); runQueue(); }
    else if (a === 'adm-beast') { queue.push(10); runQueue(); }
    else if (a === 'adm-float') floatXp(10, el);
    else if (a === 'adm-toast') toast('Badhiya, done.');
    else if (a === 'adm-resetday') { core.adminResetDay(); render(); toast('Today reset'); }
    else if (a === 'adm-resetgift') { core.adminResetGift(); render(); toast('Gift can be claimed again'); }
    else if (a === 'adm-focus') { core.adminFinishFocus(); tick(); }
    else if (a === 'adm-nextday') { core.adminShiftDay(1); render(); toast('Moved to ' + core.today()); }
    else if (a === 'adm-realday') { core.adminShiftDay(0); render(); toast('Back to real date'); }
    else if (a === 'adm-export') {
      var t = core.exportJson(); $('#admData').value = t;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Copied to clipboard'); }, function () { toast('Select the text and copy it'); });
      else toast('Select the text and copy it');
    }
    else if (a === 'adm-import') {
      var txt = $('#admData').value.trim(); if (!txt) return toast('Paste a backup first');
      ask('Import backup?', 'This replaces ALL current data, including the account.', 'Import').then(function (ok) {
        if (!ok) return;
        if (core.importJson(txt)) { queue = []; pillShown = S().xp; render(); admStatus(); toast('Backup imported'); } else toast('That is not a valid backup');
      });
    }
    admStatus();
  }

  /* ---------- actions (single delegated listener) ---------- */
  var MSG = ['Badhiya, done.', 'Solid. Ek aur ho gaya.', 'Mast, chalte raho.'];
  function setTab(t) {
    tab = t;
    ['home', 'path', 'gifts', 'profile'].forEach(function (n) { $('#tab-' + n).hidden = n !== t; });
    document.querySelectorAll('.nav button').forEach(function (b) {
      if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('#screenTitle').textContent = TITLES[t]; window.scrollTo(0, 0); render();
    var idx = ['home', 'path', 'gifts', 'profile'].indexOf(t), sec = $('#tab-' + t);
    $('.nav').style.setProperty('--i', idx); document.body.style.setProperty('--bx', (-idx * 16) + 'px');
    sec.classList.remove('enter'); void sec.offsetWidth; sec.classList.add('enter');
    setTimeout(function () { sec.classList.remove('enter'); }, 1200);
  }
  document.addEventListener('click', function (e) {
    var tb = e.target.closest('[data-tab]'); if (tb) return setTab(tb.dataset.tab);
    var el = e.target.closest('[data-action]'); if (!el || el.disabled) return;
    var a = el.dataset.action;
    if (a === 'open-profile') setTab('profile');
    else if (a === 'quest') { var res = core.completeQuest(+el.dataset.i); if (res) { justDone = +el.dataset.i; setTimeout(function () { justDone = -1; }, 800); toast(MSG[Math.floor(Math.random() * MSG.length)]); afterGain(res, el); } }
    else if (a === 'focus') {
      if (core.focusRemaining() !== null) core.cancelFocus(); else core.startFocus();
      renderFocus();
    }
    else if (a === 'claim') { var g = core.claimGift(); if (g) { toast('Aaj ka gift mil gaya.'); afterGain(g, el); } }
    else if (a === 'motion') { core.setMotion(S().motion === 'reduce' ? 'auto' : 'reduce'); render(); }
    else if (a === 'reset') {
      ask('Reset all progress?', 'XP, rank, streak, quests and gifts will be erased. Your account stays. This cannot be undone.', 'Reset')
        .then(function (ok) { if (ok) { core.reset(); queue = []; pillShown = 0; cancelAnimationFrame(rafId); rafId = 0; render(); toast('Fresh start.'); } });
    }
    else if (a === 'confirm-yes') closeConfirm(true);
    else if (a === 'confirm-no') closeConfirm(false);
    else if (a === 'logout') ask('Log out?', 'Your progress stays saved. You will need your password to get back in.', 'Log out').then(function (ok) { if (ok) { core.logout(); core.adminLogout(); render(); gate(); } });
    else if (a === 'site-open') { $('#site').hidden = false; if (!$('#siteFrame').getAttribute('src')) loadSite(); }
    else if (a === 'site-close') $('#site').hidden = true;
    else if (a === 'site-reload') loadSite();
    else if (a === 'game-open') window.DPGame.open();
    else if (a === 'game-close') window.DPGame.close();
    else if (a === 'game-sound') window.DPGame.toggleSound();
    else if (a === 'gyan-open') openGyan();
    else if (a === 'gyan-close') { paceStop(); $('#gyan').hidden = true; }
    else if (a === 'pace-toggle') { if (pace.run) paceStop(); else paceStart(); }
    else if (a === 'admin-open') { if (S().adminIn) openAdmin(); else showAuth('admin'); }
    else if (a === 'auth-submit') submitAuth();
    else if (a === 'auth-cancel') $('#lock').hidden = true;
    else if (a.indexOf('adm-') === 0) adminAction(a, el);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !$('#lock').hidden && (e.target.id === 'authUser' || e.target.id === 'authPass')) submitAuth(); });

  /* ---------- clock: focus timer, midnight rollover ---------- */
  function tick() {
    var changed = core.ensureToday();
    var res = core.checkFocus();
    if (res) { toast('Focus done. Mast kaam.'); afterGain(res, $('#focusBtn')); }
    else if (changed) render();
    else if (!$('#tab-home').hidden) renderFocus();
  }
  setInterval(tick, 1000);
  // touch / pointer light: highlight follows the finger across glass
  var plRaf = 0, plEl = null, plX = 0, plY = 0;
  function pl(e) {
    var g = e.target.closest && e.target.closest('.glass'); if (!g) return;
    plEl = g; plX = e.clientX; plY = e.clientY;
    if (!plRaf) plRaf = requestAnimationFrame(function () {
      plRaf = 0; var r = plEl.getBoundingClientRect();
      plEl.style.setProperty('--mx', (plX - r.left) + 'px'); plEl.style.setProperty('--my', (plY - r.top) + 'px');
    });
  }
  document.addEventListener('pointermove', pl, { passive: true });
  document.addEventListener('pointerdown', pl, { passive: true });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  if (mql && mql.addEventListener) mql.addEventListener('change', render);

  core.ensureToday();
  setTab('home');
  if (!core.persistent && !storage) toast('Storage is blocked, progress will not be saved.');
  gate();
  tick();
  window.__dp = { core: core };
})();
