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
    { id: 'ready', group: 'am', icon: 'clock', ru: 'Собраться вовремя', en: 'Be ready on time', he: 'להתארגן בזמן' },
    { id: 'tidy', group: 'pm', icon: 'toys', ru: 'Убрать игрушки', en: 'Tidy up toys', he: 'לסדר צעצועים' },
    { id: 'brush_pm', group: 'pm', icon: 'brush', ru: 'Почистить зубы', en: 'Brush teeth', he: 'לצחצח שיניים' }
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
  var PREVIEW = /[?&]good=(\d+)/.exec(location.search);
  // Good days before the given day (that day itself is not counted).
  function goodDaysBefore(skipKey) {
    var n = PREVIEW ? parseInt(PREVIEW[1], 10) : 0, k;
    for (k in state.days) {
      if (k !== skipKey && state.days.hasOwnProperty(k) && isGood(state.days[k])) { n++; }
    }
    return n;
  }
  function goodDays() { return goodDaysBefore(''); }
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

  function hasVideo(stage) { return VIDEO_AGES.indexOf(stage + 1) >= 0; }
  function restart(node, cls) {
    node.className = node === scene ? 'scene' : '';
    void node.offsetWidth; // restart the CSS animation
    if (cls) { node.className += (node.className ? ' ' : '') + cls; }
  }
  function stopClip() {
    // Restart the sitting loop first so the hand-over has no jump.
    try { idle.currentTime = 0; } catch (e) { /* not loaded */ }
    clip.style.display = 'none';
    try { clip.pause(); } catch (e2) { /* not started */ }
  }
  function playQuiet(video) {
    var started = video.play();
    if (started && started['catch']) { started['catch'](function () {}); }
  }
  function setPose(stage, pose, cls) {
    var video = hasVideo(stage);
    scene.style.display = video ? 'block' : 'none';
    lion.style.display = video ? 'none' : 'block';
    ground.style.display = video ? 'none' : 'block';
    if (video) {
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
      if (pose === 'jump') {
        try {
          clip.currentTime = 0;
        } catch (e) { /* not loaded yet */ }
        clip.style.display = 'block';
        var started = clip.play();
        if (started && started['catch']) { started['catch'](stopClip); }
      } else {
        stopClip();
      }
      return;
    }
    stopClip();
    idleStage = -1;
    idle.style.display = 'none';
    try { idle.pause(); } catch (e3) { /* not started */ }
    lion.src = 'art/' + pose + '-' + (stage + 1) + '.png';
    lion.style.height = LION_HEIGHT[stage] + 'px';
    restart(lion, cls);
  }
  function lionReact(stage, grew) {
    clearTimeout(poseTimer);
    setPose(stage, 'jump', grew ? 'grow' : 'happy');
    if (!hasVideo(stage)) {
      poseTimer = setTimeout(function () { setPose(stage, 'sit', ''); }, grew ? 1800 : 1300);
    }
  }
  clip.addEventListener('ended', stopClip);
  idle.addEventListener('canplay', function () {
    idle.style.display = 'block';
    playQuiet(idle);
  });
  idle.addEventListener('error', function () { idle.style.display = 'none'; });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && idle.style.display === 'block') { playQuiet(idle); }
  });
  clip.addEventListener('error', function () {
    // Clip missing or not playable: use the still pictures for this age.
    var i = VIDEO_AGES.indexOf(clipStage + 1);
    if (i >= 0) { VIDEO_AGES.splice(i, 1); }
    clipStage = -1;
    if (shownStage >= 0) { setPose(shownStage, 'sit', ''); }
  });

  /* ---------- Screen ---------- */

  var currentDay = todayKey();

  function render() {
    var t = TEXT[state.lang];
    var day = state.days[currentDay] || {};
    var good = goodDays();
    var todayDot = goodDaysBefore(currentDay);
    var i, lastGroup = '', task, node, row, pic, mark;
    var langs = document.getElementById('langs');
    var dots = document.getElementById('dots');
    var list = document.getElementById('list');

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
      dots.appendChild(el('span', 'dot' + (i < good ? ' on' : '') + (i === todayDot ? ' next' : '')));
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
      pic.appendChild(icon(task.icon, 40, '#1F2A44', 2));
      mark = el('span', 'mark');
      mark.appendChild(icon('check', 34, '#FFFFFF', 3));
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
    var day = state.days[currentDay] || (state.days[currentDay] = {});
    var nowDone = !day[id];
    if (nowDone) { day[id] = 1; } else { delete day[id]; }
    save();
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
