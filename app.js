/* Routine tracker. Plain ES5 so it runs in Safari on iOS 12. */
(function () {
  'use strict';

  /* ---------- Settings a parent can edit ---------- */

  var GOAL_DAYS = 14;        // good days until the lion is fully grown
  var MISSES_ALLOWED = 1;    // a day is "good" with at most this many tasks missed
  var STAGE_AT = [0, 3, 6, 10, 14]; // good days needed for lion age 1..5
  var LION_HEIGHT = [170, 220, 270, 320, 370]; // px on screen for age 1..5

  var TASKS = [
    { id: 'brush_am', group: 'am', icon: 'brush', ru: 'Почистить зубы', en: 'Brush teeth', he: 'לצחצח שיניים' },
    { id: 'dress', group: 'am', icon: 'shirt', ru: 'Одеться', en: 'Get dressed', he: 'להתלבש' },
    { id: 'ready', group: 'am', icon: 'clock', ru: 'Собраться к 8:00', en: 'Be ready by 8:00', he: 'להיות מוכן עד 8:00' },
    { id: 'leave', group: 'am', icon: 'door', ru: 'Выйти до 8:15', en: 'Leave before 8:15', he: 'לצאת לפני 8:15' },
    { id: 'tidy', group: 'pm', icon: 'toys', ru: 'Убрать игрушки', en: 'Tidy up toys', he: 'לסדר צעצועים' },
    { id: 'brush_pm', group: 'pm', icon: 'brush', ru: 'Почистить зубы', en: 'Brush teeth', he: 'לצחצח שיניים' },
    { id: 'shower', group: 'pm', icon: 'shower', ru: 'Принять душ', en: 'Take a shower', he: 'להתקלח' },
    { id: 'bed', group: 'pm', icon: 'bed', ru: 'Лечь в кровать до 19:30', en: 'In bed before 19:30', he: 'במיטה לפני 19:30' }
  ];

  var TEXT = {
    ru: { title: 'Сегодня', am: 'Утро', pm: 'Вечер', days: 'Успешных дней', of: 'из', btn: 'RU' },
    en: { title: 'Today', am: 'Morning', pm: 'Evening', days: 'Successful days', of: 'of', btn: 'EN' },
    he: { title: 'היום', am: 'בוקר', pm: 'ערב', days: 'ימים מוצלחים', of: 'מתוך', btn: 'עב' }
  };
  var LANGS = ['ru', 'en', 'he'];

  /* ---------- Drawing bits ---------- */

  // Each icon is a list of shapes: 'p' = path data, 'c' = circle [cx, cy, r].
  var ICONS = {
    brush: [['p', 'M3 21l10-10'], ['p', 'M12 8l4 4 5-5-4-4z']],
    shirt: [['p', 'M8 3 3 6l2 4 2-1v11h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z']],
    clock: [['c', [12, 12, 9]], ['p', 'M12 7v5l3 2']],
    toys: [['p', 'M3 10h18l-2 10H5z'], ['p', 'M8 10V7a4 4 0 0 1 8 0v3']],
    door: [['p', 'M13 4h6v16h-6'], ['p', 'M3 12h11'], ['p', 'M10 8l4 4-4 4']],
    shower: [['p', 'M4 21V6a3 3 0 0 1 6 0v2'], ['p', 'M6 10h8'], ['p', 'M7 14v1M10 14v1M13 14v1M7 18v1M10 18v1M13 18v1']],
    bed: [['p', 'M3 19V7'], ['p', 'M3 15h18v4'], ['p', 'M21 15v-2a3 3 0 0 0-3-3h-7v5'], ['c', [7, 11.5, 1.5]]],
    sun: [['c', [12, 12, 4]], ['p', 'M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2']],
    moon: [['p', 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z']],
    check: [['p', 'M5 12l5 5 9-10']]
  };
  var GROUP_COLOR = { am: '#FFE9A8', pm: '#C9D2F5' };
  var GROUP_ICON = { am: 'sun', pm: 'moon' };
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) { node.className = cls; }
    if (text) { node.appendChild(document.createTextNode(text)); }
    return node;
  }
  function clear(node) {
    while (node.firstChild) { node.removeChild(node.firstChild); }
  }
  function icon(name, size, stroke, width) {
    var shapes = ICONS[name], i, shape, node;
    var s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size);
    s.setAttribute('height', size);
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', stroke);
    s.setAttribute('stroke-width', width);
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    for (i = 0; i < shapes.length; i++) {
      shape = shapes[i];
      if (shape[0] === 'c') {
        node = document.createElementNS(SVG_NS, 'circle');
        node.setAttribute('cx', shape[1][0]);
        node.setAttribute('cy', shape[1][1]);
        node.setAttribute('r', shape[1][2]);
      } else {
        node = document.createElementNS(SVG_NS, 'path');
        node.setAttribute('d', shape[1]);
      }
      s.appendChild(node);
    }
    return s;
  }

  /* ---------- Saved data ---------- */

  var KEY = 'routine-tracker-v1';
  var state = load();

  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') { s = {}; }
    if (!s.days || typeof s.days !== 'object') { s.days = {}; }
    if (LANGS.indexOf(s.lang) < 0) { s.lang = 'ru'; }
    return s;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or off */ }
  }

  function two(n) { return n < 10 ? '0' + n : '' + n; }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }
  function doneCount(day) {
    var n = 0, i;
    for (i = 0; i < TASKS.length; i++) { if (day && day[TASKS[i].id]) { n++; } }
    return n;
  }
  function isGood(day) { return doneCount(day) >= TASKS.length - MISSES_ALLOWED; }
  // Preview: open index.html?good=7 to see the lion after 7 good days. Nothing is saved.
  // The secret test mode sets the same number: tap the sky 5 times fast, then tap a day circle.
  var PREVIEW = /[?&]good=(\d+)/.exec(location.search);
  var testMode = !!PREVIEW;
  var testGood = PREVIEW ? Math.min(parseInt(PREVIEW[1], 10), GOAL_DAYS) : 0;
  var testDay = {}; // task ticks in test mode go here and are never saved
  // Good days before the given day (that day itself is not counted).
  function goodDaysBefore(skipKey) {
    var n = 0, k;
    if (testMode) { return testGood; }
    for (k in state.days) {
      if (k !== skipKey && state.days.hasOwnProperty(k) && isGood(state.days[k])) { n++; }
    }
    return n;
  }
  function goodDays() { return goodDaysBefore(''); }
  function today() {
    if (testMode) { return testDay; }
    return state.days[currentDay] || (state.days[currentDay] = {});
  }
  function stageFor(good) {
    var s = 0, i;
    for (i = 0; i < STAGE_AT.length; i++) { if (good >= STAGE_AT[i]) { s = i; } }
    return s;
  }

  /* ---------- Lion ---------- */

  // Ages (1..5) that have art/video/happy-N.mp4 and art/video/poster-N.png.
  // Other ages use the still pictures art/sit-N.png and art/jump-N.png.
  // If art/video/idle-N.mp4 exists too, it loops while the lion sits.
  var VIDEO_AGES = [1, 2, 3, 4, 5];

  var lion = document.getElementById('lion');
  var ground = document.getElementById('ground');
  var scene = document.getElementById('scene');
  var poster = document.getElementById('poster');
  var clip = document.getElementById('clip');
  var idle = document.getElementById('idle');
  var idleStage = -1;
  var shownStage = -1;
  var poseTimer = null;
  var clipStage = -1;

  var watchTimer = null;

  function hasVideo(stage) { return VIDEO_AGES.indexOf(stage + 1) >= 0; }
  function restart(node, cls) {
    node.className = node === scene ? 'scene' : '';
    void node.offsetWidth; // restart the CSS animation
    if (cls) { node.className += (node.className ? ' ' : '') + cls; }
  }
  function stopClip() {
    clearTimeout(watchTimer);
    // Restart the sitting loop first so the hand-over has no jump.
    try { idle.currentTime = 0; } catch (e) { /* not loaded */ }
    clip.style.display = 'none';
    try { clip.pause(); } catch (e2) { /* not started */ }
  }
  function playQuiet(video) {
    var started = video.play();
    if (started && started['catch']) { started['catch'](function () {}); }
  }
  // Still pictures: used for ages without video, and when a clip does not start.
  function showStill(stage, pose, cls) {
    stopClip();
    scene.style.display = 'none';
    lion.style.display = 'block';
    ground.style.display = 'block';
    lion.src = 'art/' + pose + '-' + (stage + 1) + '.png';
    lion.style.height = LION_HEIGHT[stage] + 'px';
    restart(lion, cls);
  }
  function stillJump(stage, grew) {
    clearTimeout(poseTimer);
    showStill(stage, 'jump', grew ? 'grow' : 'happy');
    poseTimer = setTimeout(function () { setPose(stage, 'sit', ''); }, grew ? 1800 : 1300);
  }
  // Start the happy clip. If it does not run, reload it once, then use the still jump.
  function playHappy(stage, secondTry) {
    var failed = false;
    function fail() {
      if (failed) { return; }
      failed = true;
      clearTimeout(watchTimer);
      if (secondTry) { stillJump(stage, false); return; }
      clip.load();
      playHappy(stage, true);
    }
    clearTimeout(watchTimer);
    try { clip.currentTime = 0; } catch (e) { /* not loaded yet */ }
    clip.style.display = 'block';
    var started;
    try { started = clip.play(); } catch (e2) { fail(); return; }
    if (started && started['catch']) { started['catch'](fail); }
    watchTimer = setTimeout(function () {
      if (clip.paused || clip.currentTime < 0.05) { fail(); }
    }, 2000);
  }
  function setPose(stage, pose, cls) {
    if (!hasVideo(stage)) {
      idleStage = -1;
      idle.style.display = 'none';
      try { idle.pause(); } catch (e3) { /* not started */ }
      showStill(stage, pose, cls);
      return;
    }
    scene.style.display = 'block';
    lion.style.display = 'none';
    ground.style.display = 'none';
    poster.src = 'art/video/poster-' + (stage + 1) + '.png';
    if (clipStage !== stage) {
      clipStage = stage;
      clip.src = 'art/video/happy-' + (stage + 1) + '.mp4';
      clip.load();
    }
    if (idleStage !== stage) {
      idleStage = stage;
      idle.style.display = 'none';
      idle.src = 'art/video/idle-' + (stage + 1) + '.mp4';
      idle.load();
    }
    restart(scene, cls === 'grow' ? 'grow' : '');
    if (pose === 'jump') { playHappy(stage, false); } else { stopClip(); }
  }
  function lionReact(stage, grew) {
    clearTimeout(poseTimer);
    if (hasVideo(stage)) { setPose(stage, 'jump', grew ? 'grow' : 'happy'); } else { stillJump(stage, grew); }
  }
  clip.addEventListener('ended', stopClip);
  idle.addEventListener('canplay', function () {
    if (scene.style.display !== 'block') { return; }
    idle.style.display = 'block';
    playQuiet(idle);
  });
  idle.addEventListener('error', function () { idle.style.display = 'none'; });
  // Back from the home screen: iOS may have dropped the videos, so load them again.
  function wakeLion() {
    if (document.hidden || shownStage < 0) { return; }
    clearTimeout(poseTimer);
    clipStage = -1;
    idleStage = -1;
    setPose(shownStage, 'sit', '');
  }
  document.addEventListener('visibilitychange', wakeLion);
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) { wakeLion(); } });

  /* ---------- Screen ---------- */

  var currentDay = todayKey();

  function render() {
    var t = TEXT[state.lang];
    var day = testMode ? testDay : (state.days[currentDay] || {});
    var good = goodDays();
    var todayDot = testMode ? testGood - 1 : goodDaysBefore(currentDay);
    var dot;
    var i, lastGroup = '', task, node, row, pic, mark;
    var langs = document.getElementById('langs');
    var dots = document.getElementById('dots');
    var list = document.getElementById('list');

    document.getElementById('app').className = testMode ? 'test' : '';
    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === 'he' ? 'rtl' : 'ltr';
    document.getElementById('title').textContent = t.title;
    document.getElementById('sideCount').textContent =
      t.days + ': ' + Math.min(good, GOAL_DAYS) + ' ' + t.of + ' ' + GOAL_DAYS;

    clear(langs);
    for (i = 0; i < LANGS.length; i++) {
      node = el('button', 'lang' + (LANGS[i] === state.lang ? ' on' : ''), TEXT[LANGS[i]].btn);
      node.setAttribute('data-lang', LANGS[i]);
      langs.appendChild(node);
    }

    clear(dots);
    for (i = 0; i < GOAL_DAYS; i++) {
      // The ring marks today's dot and stays on it when today turns green.
      dot = el('span', 'dot' + (i < good ? ' on' : '') + (i === todayDot ? ' next' : ''));
      dot.setAttribute('data-dot', i + 1);
      dots.appendChild(dot);
    }

    clear(list);
    for (i = 0; i < TASKS.length; i++) {
      task = TASKS[i];
      if (task.group !== lastGroup) {
        lastGroup = task.group;
        node = el('div', 'group');
        node.appendChild(icon(GROUP_ICON[task.group], 26, '#1F2A44', 2));
        node.appendChild(el('span', '', t[task.group]));
        list.appendChild(node);
      }
      row = el('button', 'row' + (day[task.id] ? ' done' : ''));
      row.setAttribute('data-task', task.id);
      pic = el('span', 'pic');
      pic.style.background = GROUP_COLOR[task.group];
      pic.appendChild(icon(task.icon, 32, '#1F2A44', 2));
      mark = el('span', 'mark');
      mark.appendChild(icon('check', 28, '#FFFFFF', 3));
      row.appendChild(pic);
      row.appendChild(el('span', 'label', task[state.lang]));
      row.appendChild(mark);
      list.appendChild(row);
    }

    if (shownStage < 0) {
      shownStage = stageFor(good);
      setPose(shownStage, 'sit', '');
    }
  }

  function closest(node, attr) {
    while (node && node !== document.body) {
      if (node.getAttribute && node.getAttribute(attr)) { return node; }
      node = node.parentNode;
    }
    return null;
  }

  document.getElementById('list').addEventListener('click', function (ev) {
    var hit = closest(ev.target, 'data-task');
    if (!hit) { return; }
    var id = hit.getAttribute('data-task');
    var day = today();
    var nowDone = !day[id];
    if (nowDone) { day[id] = 1; } else { delete day[id]; }
    if (!testMode) { save(); }
    render();
    var stage = stageFor(goodDays());
    if (nowDone) {
      lionReact(stage, stage > shownStage);
    } else if (stage !== shownStage) {
      clearTimeout(poseTimer);
      setPose(stage, 'sit', '');
    }
    shownStage = stage;
  });

  // Secret test mode: 5 fast taps on the sky switch it on or off.
  // While it is on, a tap on day circle N shows the lion after N successful days.
  var skyTaps = [];
  function showStageNow() {
    var stage = stageFor(goodDays());
    render();
    clearTimeout(poseTimer);
    if (stage > shownStage) { lionReact(stage, true); } else { setPose(stage, 'sit', ''); }
    shownStage = stage;
  }
  document.querySelector('.side').addEventListener('click', function (ev) {
    var hit = closest(ev.target, 'data-dot');
    var now = new Date().getTime();
    if (hit) {
      if (!testMode) { return; }
      var n = parseInt(hit.getAttribute('data-dot'), 10);
      testGood = (n === testGood) ? n - 1 : n; // tap the last green circle to step back
      showStageNow();
      return;
    }
    skyTaps.push(now);
    while (skyTaps.length && now - skyTaps[0] > 2000) { skyTaps.shift(); }
    if (skyTaps.length >= 5) {
      skyTaps = [];
      testMode = !testMode;
      testGood = 0;
      testDay = {};
      showStageNow();
    }
  });

  document.getElementById('langs').addEventListener('click', function (ev) {
    var hit = closest(ev.target, 'data-lang');
    if (!hit) { return; }
    state.lang = hit.getAttribute('data-lang');
    save();
    render();
  });

  // New day: show a fresh list when the date changes while the app stays open.
  function checkDay() {
    var k = todayKey();
    if (k !== currentDay) { currentDay = k; render(); }
  }
  setInterval(checkDay, 30000);
  document.addEventListener('visibilitychange', checkDay);

  // Load both poses of every age up front so reactions do not flicker.
  (function preload() {
    var i, a, b;
    for (i = 1; i <= 5; i++) {
      a = new Image(); a.src = 'art/sit-' + i + '.png';
      b = new Image(); b.src = 'art/jump-' + i + '.png';
    }
  })();

  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js');
  }
})();
