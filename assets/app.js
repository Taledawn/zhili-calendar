/* =========================================================
   值历 · 珞璜电厂 2026–2028 运行日历
   Offline interaction layer. No dependencies, no network calls.
   ========================================================= */
(function () {
  'use strict';

  var DATA = window.ZHILI_DATA;
  var byId = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var grid = byId('calendarGrid');

  if (!DATA || !Array.isArray(DATA.days) || !DATA.meta || !grid) {
    if (grid) {
      grid.innerHTML = '<div class="fatal-note">日历数据未能载入。请重新打开值历，或使用随附的「值历-单文件.html」。</div>';
    }
    return;
  }

  var meta = DATA.meta;
  var YEAR = meta.year;
  var FIRST_YEAR = typeof meta.firstYear === 'number' ? meta.firstYear : YEAR;
  var LAST_YEAR = typeof meta.lastYear === 'number' ? meta.lastYear : YEAR;
  var COVERAGE_START = meta.coverageStart || (FIRST_YEAR + '-01-01');
  var COVERAGE_END = meta.coverageEnd || (LAST_YEAR + '-12-31');
  var TOTAL_MONTHS = (LAST_YEAR - FIRST_YEAR + 1) * 12;
  var days = DATA.days;
  var dayMap = new Map();
  days.forEach(function (day) { dayMap.set(day.date, day); });

  var WEEKDAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  var SHIFT_ORDER = ['早', '中', '白', '学', '休'];
  var THEME_KEY = 'zhili-theme';
  var TEAM_KEY = 'zhili-team';
  var DEFAULT_DATE = YEAR + '-01-01';
  var MONTH_COUNT = 12;
  var MOBILE_QUERY = '(max-width: 1060px)';
  var teamNames = (meta.teamNames && meta.teamNames.length)
    ? meta.teamNames : ['一值', '二值', '三值', '四值', '五值'];

  var els = {
    app: byId('app'),
    grid: grid,
    monthViewport: byId('monthViewport'),
    monthOutgoing: byId('monthOutgoing'),
    monthNeighbor: byId('monthNeighbor'),
    calendarPanel: document.querySelector('.calendar-panel'),
    todayLine: byId('todayLine'),
    todayButton: byId('todayButton'),
    monthTrigger: byId('monthTrigger'),
    monthNumber: byId('monthNumber'),
    monthLabel: byId('monthLabel'),
    monthEnglish: byId('monthEnglish'),
    prevMonth: byId('prevMonth'),
    nextMonth: byId('nextMonth'),
    monthDialog: byId('monthDialog'),
    monthDialogYear: byId('monthDialogYear'),
    monthOptions: byId('monthOptions'),
    yearTabs: byId('yearTabs'),
    teamSegment: byId('teamSegment'),
    myMonthSummary: byId('myMonthSummary'),
    detailPanel: byId('detailPanel'),
    closeDetail: byId('closeDetail'),
    detailStatus: byId('detailStatus'),
    detailDay: byId('detailDay'),
    detailMonth: byId('detailMonth'),
    detailYear: byId('detailYear'),
    detailWeekday: byId('detailWeekday'),
    myShiftBlock: byId('myShiftBlock'),
    myShiftGlyph: byId('myShiftGlyph'),
    myShiftTitle: byId('myShiftTitle'),
    myShiftSub: byId('myShiftSub'),
    myTeamTag: byId('myTeamTag'),
    leaderSeal: byId('leaderSeal'),
    leaderNote: byId('leaderNote'),
    leaderFine: byId('leaderFine'),
    detailFootnoteText: byId('detailFootnoteText'),
    teamList: byId('teamList'),
    sheetBackdrop: byId('sheetBackdrop'),
    themeToggle: byId('themeToggle'),
    themeColor: byId('themeColor'),
    infoBtn: byId('infoBtn'),
    installBtn: byId('installBtn'),
    infoDialog: byId('infoDialog'),
    installDialog: byId('installDialog'),
    toast: byId('toast')
  };
  // The detail sheet lives inside #app; keep that container active while the
  // sheet is open, and make only the background regions inert instead.
  var backgroundRegions = Array.prototype.slice.call(
    document.querySelectorAll('.topbar, .calendar-panel, .app-footer')
  );

  var mobileQuery = window.matchMedia(MOBILE_QUERY);
  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  var standaloneQuery = window.matchMedia('(display-mode: standalone)');

  var todayKey = getTodayKey();
  var selectedDate = DEFAULT_DATE;
  var viewYear = YEAR;
  var viewMonth = 0;
  var sheetOpen = false;
  var toastTimer = 0;
  var backdropTimer = 0;
  var deferredPrompt = null;
  var explicitTheme = readSavedTheme() !== null;
  var activeTeamIndex = readSavedTeam();
  var dragState = null;
  var monthSlideToken = 0;
  var monthSlideTimer = 0;
  var monthAnimating = false;
  var dialogYear = YEAR;
  var suppressClickUntil = 0;

  /* ---------- small utilities ---------- */

  function pad2(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function isoKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function parseIso(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function getTodayKey() {
    return isoKey(new Date());
  }

  function monthLength(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  function dateInMonth(year, monthIndex, dayNumber) {
    return year + '-' + pad2(monthIndex + 1) + '-' + pad2(dayNumber);
  }

  function monthIndexFor(year, monthIndex) {
    return (year - FIRST_YEAR) * 12 + monthIndex;
  }

  function yearForMonthIndex(index) {
    return FIRST_YEAR + Math.floor(index / 12);
  }

  function monthForMonthIndex(index) {
    return ((index % 12) + 12) % 12;
  }

  function currentMonthIndex() {
    return monthIndexFor(viewYear, viewMonth);
  }

  function monthRowCount(year, monthIndex) {
    var first = new Date(year, monthIndex, 1);
    var firstOffset = (first.getDay() + 6) % 7;
    return Math.ceil((firstOffset + monthLength(year, monthIndex)) / 7);
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function addDays(key, delta) {
    var date = parseIso(key);
    date.setDate(date.getDate() + delta);
    return isoKey(date);
  }

  function shiftInfo(shift) {
    var info = meta.shiftLabels && meta.shiftLabels[shift];
    return {
      name: info && info.name ? info.name : shift,
      tone: info && info.tone ? info.tone : 'rest',
      rest: !!(info && info.rest)
    };
  }

  function myTeamIndex() {
    return activeTeamIndex;
  }

  function myTeamName() {
    return teamNames[activeTeamIndex] || teamNames[0] || '五值';
  }

  function myShift(day) {
    return day.teams[myTeamIndex()];
  }

  function isMobileView() {
    return mobileQuery.matches;
  }

  function isSheetOpen() {
    return sheetOpen;
  }

  function readSavedTeam() {
    try {
      var saved = window.localStorage.getItem(TEAM_KEY);
      if (saved !== null && /^\d+$/.test(saved)) {
        var index = Number(saved);
        if (index >= 0 && index < teamNames.length) return index;
      }
    } catch (error) {
      /* storage restrictions: fall back to the default team for this visit */
    }
    var fallback = meta.me && typeof meta.me.teamIndex === 'number' ? meta.me.teamIndex : 4;
    return fallback >= 0 && fallback < teamNames.length ? fallback : 0;
  }

  /* ---------- date state & hash ---------- */

  function readHashDate() {
    var match = /^#(\d{4}-\d{2}-\d{2})$/.exec(window.location.hash || '');
    return match && dayMap.has(match[1]) ? match[1] : null;
  }

  function writeHash(key) {
    if (window.location.hash === '#' + key) return;
    try {
      window.history.replaceState(null, '', '#' + key);
    } catch (error) {
      /* file:// pages may disallow history writes; selection still works */
    }
  }

  function syncFromHash() {
    var key = readHashDate();
    if (key && key !== selectedDate) {
      selectDate(key, { focus: false, openSheet: false, updateHash: false });
    }
  }

  function initialDate() {
    var fromHash = readHashDate();
    if (fromHash) return fromHash;
    if (dayMap.has(todayKey)) return todayKey;
    // Outside the covered years: open on the nearest edge month and let the
    // today-line explain why, instead of silently jumping to another year.
    var edge = todayKey < COVERAGE_START
      ? dateInMonth(FIRST_YEAR, 0, 1)
      : dateInMonth(LAST_YEAR, 11, 31);
    if (dayMap.has(edge)) return edge;
    if (dayMap.has(DEFAULT_DATE)) return DEFAULT_DATE;
    return days[0] ? days[0].date : DEFAULT_DATE;
  }

  /* ---------- calendar rendering ---------- */

  function dayAriaLabel(day) {
    var date = parseIso(day.date);
    var kindText = '';
    if (day.kind === 'holiday') kindText = (day.holiday || day.tag || '节假日') + '假期，';
    else if (day.kind === 'adjusted') kindText = '调休补班，';
    else if (day.kind === 'weekend') kindText = '周末，';
    var shift = shiftInfo(myShift(day));
    var label = date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日 ' +
      day.weekdayName + '，' + kindText + myTeamName() + shift.name;
    if (day.leader) label += '，值班长' + day.leader;
    return label;
  }

  function outsideAriaLabel(date) {
    var base = date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日 ' +
      WEEKDAY_NAMES[date.getDay()];
    if (dayMap.has(isoKey(date))) {
      return base + '，切换到' + date.getFullYear() + ' 年 ' + (date.getMonth() + 1) + ' 月查看排班';
    }
    return base;
  }

  function buildMonthHtml(year, month, selectedKey) {
    var first = new Date(year, month, 1);
    var firstOffset = (first.getDay() + 6) % 7; // Monday-first
    var count = monthLength(year, month);
    var total = Math.ceil((firstOffset + count) / 7) * 7;
    var html = [];

    for (var index = 0; index < total; index += 1) {
      var date = new Date(year, month, 1 - firstOffset + index);
      var key = isoKey(date);
      var inMonth = date.getFullYear() === year && date.getMonth() === month;
      var day = inMonth ? dayMap.get(key) : null;
      var number = '<span class="day-number">' + date.getDate() + '</span>';

      if (!inMonth) {
        if (dayMap.has(key)) {
          var classes = 'day-cell is-outside' + (key === todayKey ? ' is-today' : '');
          html.push(
            '<button type="button" class="' + classes + '" data-date="' + key + '" tabindex="-1" ' +
            'aria-label="' + escapeHtml(outsideAriaLabel(date)) + '" aria-pressed="false">' +
            '<span class="day-top">' + number + '</span></button>'
          );
        } else {
          html.push(
            '<span class="day-cell is-outside is-blank" aria-hidden="true">' +
            '<span class="day-top">' + number + '</span></span>'
          );
        }
        continue;
      }

      if (!day) {
        html.push(
          '<span class="day-cell is-outside is-blank" aria-hidden="true">' +
          '<span class="day-top">' + number + '</span></span>'
        );
        continue;
      }

      var mine = myShift(day);
      var info = shiftInfo(mine);
      var selected = key === selectedKey;
      var cellClasses = ['day-cell', 'tone-' + info.tone];
      if (day.kind === 'weekend') cellClasses.push('is-weekend');
      if (day.kind === 'holiday') cellClasses.push('is-holiday');
      if (day.kind === 'adjusted') cellClasses.push('is-adjusted');
      if (key === todayKey) cellClasses.push('is-today');
      if (selected) cellClasses.push('is-selected');

      var tag = day.tag
        ? '<span class="day-tag">' + escapeHtml(day.tag) + '</span>'
        : '';

      html.push(
        '<button type="button" class="' + cellClasses.join(' ') + '" data-date="' + key + '" ' +
        'tabindex="' + (selected ? '0' : '-1') + '" aria-pressed="' + (selected ? 'true' : 'false') + '" ' +
        (key === todayKey ? 'aria-current="date" ' : '') +
        'aria-label="' + escapeHtml(dayAriaLabel(day)) + '">' +
        '<span class="day-top">' + number + tag + '</span>' +
        '<span class="shift-badge" aria-hidden="true">' +
        '<span class="shift-glyph">' + escapeHtml(mine) + '</span>' +
        '<span class="shift-copy">' + escapeHtml(myTeamName()) + ' · ' + escapeHtml(mine) + '</span>' +
        '</span></button>'
      );
    }

    return html.join('');
  }

  function renderGrid() {
    grid.innerHTML = buildMonthHtml(viewYear, viewMonth, selectedDate);
    grid.dataset.rows = String(monthRowCount(viewYear, viewMonth));
    grid.dataset.year = String(viewYear);
    grid.dataset.month = String(viewMonth);
    grid.setAttribute('aria-label', viewYear + ' 年 ' + (viewMonth + 1) + ' 月日历');
  }

  function renderHeader() {
    var month = meta.months[viewMonth];
    els.monthNumber.textContent = pad2(viewMonth + 1);
    els.monthLabel.textContent = month.name;
    els.monthEnglish.textContent = viewYear + ' · ' + month.english;
    els.monthEnglish.setAttribute('data-short', String(viewYear));
    els.monthTrigger.setAttribute('aria-label', '选择月份，当前 ' + viewYear + ' 年 ' + month.name);
    var monthIndex = currentMonthIndex();
    els.prevMonth.disabled = monthIndex <= 0;
    els.nextMonth.disabled = monthIndex >= TOTAL_MONTHS - 1;
  }

  function renderMonthSummary() {
    var counts = {};
    SHIFT_ORDER.forEach(function (shift) { counts[shift] = 0; });
    var length = monthLength(viewYear, viewMonth);
    for (var dayNumber = 1; dayNumber <= length; dayNumber += 1) {
      var day = dayMap.get(dateInMonth(viewYear, viewMonth, dayNumber));
      if (!day) continue;
      var mine = myShift(day);
      if (Object.prototype.hasOwnProperty.call(counts, mine)) counts[mine] += 1;
    }
    var html = '<span class="my-month-title">' + escapeHtml(myTeamName()) + '本月</span>';
    SHIFT_ORDER.forEach(function (shift) {
      var info = shiftInfo(shift);
      html += '<span class="my-month-item tone-' + info.tone + '" aria-label="' +
        escapeHtml(info.name) + ' ' + counts[shift] + ' 次">' +
        '<i aria-hidden="true"></i>' + escapeHtml(shift) + ' <b>' + counts[shift] + '</b></span>';
    });
    els.myMonthSummary.innerHTML = html;
    els.myMonthSummary.setAttribute('aria-label',
      viewYear + ' 年 ' + (viewMonth + 1) + ' 月 ' + myTeamName() + '班次统计');
  }

  function renderDetail() {
    var day = dayMap.get(selectedDate);
    if (!day) return;
    var date = parseIso(selectedDate);
    var mine = myShift(day);
    var info = shiftInfo(mine);

    els.detailDay.textContent = pad2(date.getDate());
    els.detailMonth.textContent = meta.months[date.getMonth()].name;
    els.detailYear.textContent = String(date.getFullYear());
    els.detailWeekday.textContent = day.weekdayName;

    els.detailStatus.className = 'status-tag';
    if (day.kind === 'holiday') {
      els.detailStatus.textContent = (day.holiday || day.tag || '节假日') + '假期';
      els.detailStatus.classList.add('status-holiday');
    } else if (day.kind === 'adjusted') {
      els.detailStatus.textContent = '调休补班';
      els.detailStatus.classList.add('status-adjusted');
    } else if (day.kind === 'weekend') {
      els.detailStatus.textContent = '周末';
      els.detailStatus.classList.add('status-weekend');
    } else {
      els.detailStatus.textContent = '';
    }

    els.myShiftBlock.className = 'my-shift-block tone-' + info.tone;
    els.myShiftGlyph.textContent = mine;
    els.myShiftTitle.textContent = info.name;
    els.myShiftSub.innerHTML = '原表字「' + escapeHtml(mine) + '」<i aria-hidden="true"></i>' +
      (info.rest ? '休息' : '非休息');
    if (els.myTeamTag) {
      els.myTeamTag.innerHTML = '<i aria-hidden="true"></i>' + escapeHtml(myTeamName());
    }

    els.leaderSeal.textContent = day.leader || '—';
    els.leaderSeal.classList.toggle('is-empty', !day.leader);
    if (els.leaderNote) els.leaderNote.textContent = day.leader ? '当班负责人' : '留空';
    if (els.leaderFine) {
      els.leaderFine.textContent = day.leader
        ? '原表仅列单字姓氏，未补全名'
        : ((meta.leaderEmptyNote && meta.leaderEmptyNote[String(date.getFullYear())]) ||
          '值班负责人留空');
    }
    if (els.detailFootnoteText) {
      els.detailFootnoteText.textContent = date.getFullYear() === YEAR
        ? '班次按原表字抄录，「学」通常为学习；原表未注明起止时刻。'
        : '班次按 2027 年表规律顺延推算，非原表；值班负责人留空。「学」通常为学习；未注明起止时刻。';
    }

    var myIndex = myTeamIndex();
    var rows = [];
    teamNames.forEach(function (teamName, teamIndex) {
      var shift = day.teams[teamIndex];
      var teamInfo = shiftInfo(shift);
      var isMe = teamIndex === myIndex;
      rows.push(
        '<li class="team-row tone-' + teamInfo.tone + (isMe ? ' is-me' : '') + '">' +
        '<span class="team-name">' + escapeHtml(teamName) + '</span>' +
        (isMe ? '<span class="me-flag">我</span>' : '') +
        '<span class="shift-badge">' +
        '<span class="shift-glyph" aria-hidden="true">' + escapeHtml(shift) + '</span>' +
        '<span class="shift-copy">' + escapeHtml(teamInfo.name) + '</span>' +
        '</span></li>'
      );
    });
    els.teamList.innerHTML = rows.join('');
  }

  function renderTodayLine() {
    var now = parseIso(todayKey);
    var display = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 ' +
      WEEKDAY_NAMES[now.getDay()];
    var html = '<div class="today-left"><span class="today-kicker">今天</span>' +
      '<span class="today-date">' + escapeHtml(display) + '</span></div>';

    if (dayMap.has(todayKey)) {
      var day = dayMap.get(todayKey);
      var mine = myShift(day);
      var info = shiftInfo(mine);
      html += '<div class="today-right">' +
        '<span class="today-status">今日' + escapeHtml(myTeamName()) + '</span>' +
        '<button class="today-shift shift-badge tone-' + info.tone + '" type="button" data-today-shift ' +
        'aria-label="今天 ' + escapeHtml(myTeamName()) + escapeHtml(info.name) + '，查看今日排班">' +
        '<span class="shift-glyph" aria-hidden="true">我</span>' +
        '<span class="shift-copy">' + escapeHtml(myTeamName()) + ' · ' + escapeHtml(mine) + '</span>' +
        '</button></div>';
    } else {
      var beforeStart = todayKey < COVERAGE_START;
      var edgeYear = beforeStart ? FIRST_YEAR : LAST_YEAR;
      var statusText = beforeStart
        ? '今日不在排班范围 · ' + FIRST_YEAR + ' 年排班尚未开始'
        : '今日不在排班范围 · ' + LAST_YEAR + ' 年排班已结束';
      html += '<div class="today-right">' +
        '<span class="today-status">' + escapeHtml(statusText) + '</span>' +
        '<button class="text-button" type="button" data-today-go>查看 ' + edgeYear + ' 年' +
        '<svg class="icon" aria-hidden="true"><use href="#i-arrow"></use></svg></button></div>';
    }
    els.todayLine.innerHTML = html;
  }

  function renderAll() {
    if (monthAnimating) cancelMonthSlide();
    renderHeader();
    renderGrid();
    renderMonthSummary();
    renderDetail();
  }

  function focusDateCell(key) {
    var cell = grid.querySelector('.day-cell[data-date="' + key + '"]');
    if (cell) cell.focus({ preventScroll: true });
  }

  function finishSelection(key, opts, gridHadFocus) {
    if (opts.openSheet && isMobileView()) {
      openDetailSheet();
    } else if (opts.focus || gridHadFocus) {
      focusDateCell(key);
    }
  }

  function selectDate(key, options) {
    if (!dayMap.has(key)) return false;
    var opts = options || {};
    var active = document.activeElement;
    var gridHadFocus = !!(active && grid.contains(active));
    var date = parseIso(key);
    var targetIndex = monthIndexFor(date.getFullYear(), date.getMonth());
    var previousIndex = currentMonthIndex();
    if (opts.updateHash !== false) writeHash(key);

    if (targetIndex !== previousIndex) {
      var openSheetAfter = !!(opts.openSheet && isMobileView());
      animateMonthSlide({
        targetIndex: targetIndex,
        targetDate: key,
        dir: targetIndex > previousIndex ? 1 : -1,
        fromDrag: false,
        dx: 0,
        onDone: openSheetAfter ? function () { finishSelection(key, opts, gridHadFocus); } : null
      });
      // Focus can move to the new month's cell immediately: the main grid already
      // holds the target month, so keyboard navigation keeps working mid-slide.
      if (!openSheetAfter) finishSelection(key, opts, gridHadFocus);
      return true;
    }

    selectedDate = key;
    viewYear = date.getFullYear();
    viewMonth = date.getMonth();
    renderAll();
    finishSelection(key, opts, gridHadFocus);
    return true;
  }

  function goToMonth(monthIndex) {
    if (monthIndex < 0 || monthIndex >= TOTAL_MONTHS) return false;
    var currentDay = Number(selectedDate.slice(8, 10)) || 1;
    var year = yearForMonthIndex(monthIndex);
    var month = monthForMonthIndex(monthIndex);
    var targetDay = Math.min(currentDay, monthLength(year, month));
    return selectDate(dateInMonth(year, month, targetDay), { focus: false, openSheet: false });
  }

  function goToCoverageEdge() {
    var beforeStart = todayKey < COVERAGE_START;
    var target = beforeStart
      ? dateInMonth(FIRST_YEAR, 0, 1)
      : dateInMonth(LAST_YEAR, 11, 31);
    if (!dayMap.has(target)) target = beforeStart ? COVERAGE_START : COVERAGE_END;
    if (!dayMap.has(target)) return;
    selectDate(target, { focus: false, openSheet: false });
    toast('今天不在排班范围，已显示 ' + (beforeStart
      ? FIRST_YEAR + ' 年 1 月'
      : LAST_YEAR + ' 年 12 月'));
  }

  function goToToday() {
    if (dayMap.has(todayKey)) {
      selectDate(todayKey, { focus: false, openSheet: false });
    } else {
      goToCoverageEdge();
    }
  }

  /* ---------- my team ---------- */

  function renderTeamBar() {
    if (!els.teamSegment) return;
    var html = [];
    teamNames.forEach(function (name, index) {
      var current = index === activeTeamIndex;
      html.push(
        '<button type="button" class="team-segment-btn' + (current ? ' is-current' : '') + '" ' +
        'data-team="' + index + '" aria-pressed="' + (current ? 'true' : 'false') + '" ' +
        'aria-label="' + escapeHtml(name) + '视角' + (current ? '，当前选择' : '') + '">' +
        escapeHtml(name) + '</button>'
      );
    });
    els.teamSegment.innerHTML = html.join('');
    syncTeamBar();
  }

  function syncTeamBar() {
    if (els.teamSegment) {
      Array.prototype.forEach.call(els.teamSegment.querySelectorAll('.team-segment-btn'), function (button) {
        var buttonIndex = Number(button.getAttribute('data-team'));
        var current = buttonIndex === activeTeamIndex;
        button.classList.toggle('is-current', current);
        button.setAttribute('aria-pressed', current ? 'true' : 'false');
        button.setAttribute('aria-label', (teamNames[buttonIndex] || '') + '视角' + (current ? '，当前选择' : ''));
      });
    }
  }

  function applyTeam(index, options) {
    if (!(index >= 0 && index < teamNames.length)) return false;
    var opts = options || {};
    var changed = index !== activeTeamIndex;
    activeTeamIndex = index;
    if (opts.persist !== false) {
      try {
        window.localStorage.setItem(TEAM_KEY, String(index));
      } catch (error) {
        /* keep the choice for this visit when storage is unavailable */
      }
    }
    syncTeamBar();
    renderTodayLine();
    renderAll();
    if (changed && opts.toast !== false) toast('已切换为' + myTeamName() + '视角');
    return true;
  }

  /* ---------- month slide transition & touch drag ---------- */

  var SLIDE_MS = 280;
  var DRAG_SETTLE_MS = 240;
  var DRAG_SLOP = 8;
  var SWIPE_COMMIT_DISTANCE = 52;
  var SWIPE_FLICK_DISTANCE = 40;
  var SWIPE_FLICK_MS = 220;
  var SLIDE_EASING = 'cubic-bezier(.22,.8,.28,1)';

  function swipeBlocked() {
    return sheetOpen || !!document.querySelector('dialog[open]');
  }

  function viewportWidth() {
    return (els.monthViewport && els.monthViewport.clientWidth) || grid.offsetWidth || 1;
  }

  function resetSlideVisuals() {
    window.clearTimeout(monthSlideTimer);
    grid.style.transition = '';
    grid.style.transform = '';
    if (els.monthOutgoing) {
      els.monthOutgoing.hidden = true;
      els.monthOutgoing.innerHTML = '';
      els.monthOutgoing.style.transition = '';
      els.monthOutgoing.style.transform = '';
      els.monthOutgoing.style.height = '';
    }
    if (els.monthNeighbor) {
      els.monthNeighbor.hidden = true;
      els.monthNeighbor.innerHTML = '';
      els.monthNeighbor.style.transition = '';
      els.monthNeighbor.style.transform = '';
    }
    els.monthViewport.classList.remove('is-month-animating', 'is-dragging');
    els.monthViewport.removeAttribute('data-transitioning');
    monthAnimating = false;
  }

  function cancelMonthSlide() {
    monthSlideToken += 1;
    resetSlideVisuals();
  }

  // Slide from the current month to targetIndex. For button / keyboard / picker
  // changes the old month exits to the side and the new month enters from the
  // opposite side. For a finger drag the same motion continues from the exact
  // drag offset, so there is no jump when the finger lifts.
  function animateMonthSlide(opts) {
    var targetYear = yearForMonthIndex(opts.targetIndex);
    var targetMonth = monthForMonthIndex(opts.targetIndex);
    var targetDate = opts.targetDate;
    var dir = opts.dir >= 0 ? 1 : -1;
    var width = viewportWidth();
    var oldHtml = grid.innerHTML;
    var oldRows = grid.dataset.rows;
    var oldHeight = grid.getBoundingClientRect().height;
    var newHtml;
    var newRows;
    if (opts.fromDrag && els.monthNeighbor && !els.monthNeighbor.hidden && els.monthNeighbor.innerHTML) {
      newHtml = els.monthNeighbor.innerHTML;
      newRows = els.monthNeighbor.dataset.rows || String(monthRowCount(targetYear, targetMonth));
    } else {
      newHtml = buildMonthHtml(targetYear, targetMonth, targetDate);
      newRows = String(monthRowCount(targetYear, targetMonth));
    }
    var startOld = opts.fromDrag ? opts.dx : 0;
    var startNew = dir * width + startOld;
    cancelMonthSlide();
    var token = ++monthSlideToken;

    // The old month is kept as an aria-hidden ghost that slides out. The main
    // grid becomes the target month immediately, so state and DOM never disagree.
    els.monthOutgoing.innerHTML = oldHtml;
    els.monthOutgoing.dataset.rows = oldRows;
    els.monthOutgoing.style.height = oldHeight + 'px';
    els.monthOutgoing.hidden = false;
    els.monthOutgoing.style.transition = 'none';
    els.monthOutgoing.style.transform = 'translate3d(' + startOld + 'px,0,0)';

    grid.innerHTML = newHtml;
    grid.dataset.rows = newRows;
    grid.dataset.year = String(targetYear);
    grid.dataset.month = String(targetMonth);
    grid.setAttribute('aria-label', targetYear + ' 年 ' + (targetMonth + 1) + ' 月日历');
    grid.style.transition = 'none';
    grid.style.transform = 'translate3d(' + startNew + 'px,0,0)';

    viewYear = targetYear;
    viewMonth = targetMonth;
    selectedDate = targetDate;
    writeHash(targetDate);
    renderHeader();
    renderMonthSummary();
    renderDetail();

    var duration = prefersReducedMotion() ? 0 : (opts.duration || SLIDE_MS);
    var onDone = opts.onDone || null;
    monthAnimating = true;
    els.monthViewport.classList.add('is-month-animating');
    els.monthViewport.setAttribute('data-transitioning', 'true');
    els.monthViewport.classList.remove('is-dragging');

    var finalize = function () {
      if (token !== monthSlideToken) return;
      resetSlideVisuals();
      if (onDone) onDone();
    };

    if (duration === 0) {
      finalize();
      return;
    }
    // Read layout once so both panes start at the drag position before moving.
    void grid.offsetWidth;
    grid.style.transition = 'transform ' + duration + 'ms ' + SLIDE_EASING;
    grid.style.transform = 'translate3d(0,0,0)';
    els.monthOutgoing.style.transition = 'transform ' + duration + 'ms ' + SLIDE_EASING;
    els.monthOutgoing.style.transform = 'translate3d(' + (-dir * width) + 'px,0,0)';
    var onEnd = function (event) {
      if (event.target !== grid || event.propertyName !== 'transform') return;
      grid.removeEventListener('transitionend', onEnd);
      finalize();
    };
    grid.addEventListener('transitionend', onEnd);
    monthSlideTimer = window.setTimeout(finalize, duration + 90);
  }

  function findTouch(touchList, id) {
    for (var index = 0; index < touchList.length; index += 1) {
      if (touchList[index].identifier === id) return touchList[index];
    }
    return null;
  }

  function rubberBand(dx, width) {
    var sign = dx < 0 ? -1 : 1;
    return sign * Math.min(Math.abs(dx) * 0.3, width * 0.18);
  }

  function handleTouchStart(event) {
    if (swipeBlocked() || event.touches.length !== 1) {
      dragState = null;
      return;
    }
    if (monthAnimating) cancelMonthSlide();
    var touch = event.touches[0];
    dragState = {
      id: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      axis: null,
      locked: false,
      dx: 0,
      dir: 0,
      targetIndex: -1,
      targetDate: null,
      gridHadFocus: !!(document.activeElement && grid.contains(document.activeElement))
    };
  }

  function handleTouchMove(event) {
    var state = dragState;
    if (!state) return;
    if (event.touches.length !== 1) {
      dragState = null;
      if (state.locked) snapDragBack(state);
      return;
    }
    var touch = findTouch(event.touches, state.id);
    if (!touch) return;
    var dx = touch.clientX - state.startX;
    var dy = touch.clientY - state.startY;
    if (!state.axis) {
      if (Math.abs(dx) < DRAG_SLOP && Math.abs(dy) < DRAG_SLOP) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) state.axis = 'x';
      else {
        state.axis = 'y';
        return;
      }
    }
    if (state.axis !== 'x') return;
    if (event.cancelable) event.preventDefault();
    var width = viewportWidth();
    var dir = dx < 0 ? 1 : -1;
    var target = currentMonthIndex() + dir;
    state.dx = dx;
    if (!state.locked) {
      state.locked = true;
      els.monthViewport.classList.add('is-dragging');
      grid.style.transition = 'none';
      els.monthNeighbor.style.transition = 'none';
    }
    if (target < 0 || target >= TOTAL_MONTHS) {
      state.dir = 0;
      state.targetIndex = target;
      state.targetDate = null;
      els.monthNeighbor.hidden = true;
      grid.style.transform = 'translate3d(' + rubberBand(dx, width) + 'px,0,0)';
      return;
    }
    if (state.dir !== dir || state.targetIndex !== target) {
      state.dir = dir;
      state.targetIndex = target;
      var targetYear = yearForMonthIndex(target);
      var targetMonth = monthForMonthIndex(target);
      var currentDay = Number(selectedDate.slice(8, 10)) || 1;
      var targetDay = Math.min(currentDay, monthLength(targetYear, targetMonth));
      state.targetDate = dateInMonth(targetYear, targetMonth, targetDay);
      els.monthNeighbor.innerHTML = buildMonthHtml(targetYear, targetMonth, state.targetDate);
      els.monthNeighbor.dataset.rows = String(monthRowCount(targetYear, targetMonth));
      els.monthNeighbor.dataset.year = String(targetYear);
      els.monthNeighbor.dataset.month = String(targetMonth);
      els.monthNeighbor.hidden = false;
    }
    grid.style.transform = 'translate3d(' + dx + 'px,0,0)';
    els.monthNeighbor.style.transform = 'translate3d(' + (dir * width + dx) + 'px,0,0)';
  }

  function snapDragBack(state) {
    var width = viewportWidth();
    var duration = prefersReducedMotion() ? 0 : 210;
    var token = ++monthSlideToken;
    var dir = state.dir;
    monthAnimating = true;
    els.monthViewport.classList.remove('is-dragging');
    els.monthViewport.classList.add('is-month-animating');
    els.monthViewport.setAttribute('data-transitioning', 'true');
    var finalize = function () {
      if (token !== monthSlideToken) return;
      resetSlideVisuals();
    };
    if (duration === 0) {
      finalize();
      return;
    }
    grid.style.transition = 'transform ' + duration + 'ms ' + SLIDE_EASING;
    grid.style.transform = 'translate3d(0,0,0)';
    if (dir !== 0) {
      els.monthNeighbor.style.transition = 'transform ' + duration + 'ms ' + SLIDE_EASING;
      els.monthNeighbor.style.transform = 'translate3d(' + (dir * width) + 'px,0,0)';
    }
    var onEnd = function (event) {
      if (event.target !== grid || event.propertyName !== 'transform') return;
      grid.removeEventListener('transitionend', onEnd);
      finalize();
    };
    grid.addEventListener('transitionend', onEnd);
    monthSlideTimer = window.setTimeout(finalize, duration + 90);
  }

  function handleTouchEnd(event, cancelled) {
    var state = dragState;
    if (!state) return;
    dragState = null;
    if (state.axis !== 'x' || !state.locked) return;
    // Any horizontal drag is a gesture, not a tap on the date under the finger.
    suppressClickUntil = Date.now() + 450;
    var changed = event.changedTouches || [];
    var touch = findTouch(changed, state.id);
    var dx = touch ? touch.clientX - state.startX : state.dx;
    var elapsed = Date.now() - state.startTime;
    var dir = dx < 0 ? 1 : -1;
    if (!cancelled && state.dir !== 0 && state.dir === dir &&
      state.targetIndex >= 0 && state.targetIndex < TOTAL_MONTHS) {
      var farEnough = Math.abs(dx) >= SWIPE_COMMIT_DISTANCE ||
        (Math.abs(dx) >= SWIPE_FLICK_DISTANCE && elapsed <= SWIPE_FLICK_MS);
      if (farEnough) {
        animateMonthSlide({
          targetIndex: state.targetIndex,
          targetDate: state.targetDate,
          dir: state.dir,
          fromDrag: true,
          dx: dx,
          duration: DRAG_SETTLE_MS,
          onDone: state.gridHadFocus ? function () { focusDateCell(selectedDate); } : null
        });
        return;
      }
    }
    snapDragBack(state);
  }

  function handleSwipeClick(event) {
    if (Date.now() >= suppressClickUntil) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClickUntil = 0;
  }

  /* ---------- month picker & dialogs ---------- */

  function renderYearTabs() {
    if (!els.yearTabs) return;
    var html = [];
    for (var year = FIRST_YEAR; year <= LAST_YEAR; year += 1) {
      var current = year === dialogYear;
      html.push(
        '<button type="button" class="year-tab' + (current ? ' is-current' : '') + '" ' +
        'data-year="' + year + '" aria-pressed="' + (current ? 'true' : 'false') + '" ' +
        'aria-label="' + year + ' 年' + (current ? '，当前显示' : '') + '">' + year + ' 年</button>'
      );
    }
    els.yearTabs.innerHTML = html.join('');
  }

  function renderMonthOptions() {
    var html = [];
    meta.months.forEach(function (month, index) {
      var current = dialogYear === viewYear && index === viewMonth;
      var totalDays = monthLength(dialogYear, index);
      html.push(
        '<button type="button" class="month-option' + (current ? ' is-current' : '') + '" ' +
        'data-month="' + index + '"' + (current ? ' aria-current="true"' : '') + ' ' +
        'aria-label="' + dialogYear + ' 年 ' + escapeHtml(month.name) + '，' + totalDays + ' 天' +
        (current ? '，当前月份' : '') + '">' +
        '<span class="month-option-num">' + pad2(index + 1) + '</span>' +
        '<span class="month-option-name">' + escapeHtml(month.name) + '</span>' +
        '<span class="month-option-days">' + totalDays + ' 天</span></button>'
      );
    });
    els.monthOptions.innerHTML = html.join('');
    if (els.monthDialogYear) els.monthDialogYear.textContent = String(dialogYear);
  }

  function openMonthDialog() {
    if (els.monthDialog.open) return;
    dialogYear = viewYear;
    renderYearTabs();
    renderMonthOptions();
    els.monthDialog.showModal();
    window.requestAnimationFrame(function () {
      var focusTarget = els.monthOptions.querySelector('.month-option.is-current') ||
        els.monthOptions.querySelector('.month-option');
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    });
  }

  function chooseMonth(monthIndex) {
    if (els.monthDialog.open) els.monthDialog.close();
    goToMonth(monthIndexFor(dialogYear, monthIndex));
    window.requestAnimationFrame(function () {
      els.monthTrigger.focus({ preventScroll: true });
    });
  }

  function openInfoDialog() {
    if (!els.infoDialog.open) els.infoDialog.showModal();
  }

  function openInstallDialog() {
    if (!els.installDialog.open) els.installDialog.showModal();
  }

  function wireDialog(dialog) {
    if (!dialog) return;
    dialog.addEventListener('click', function (event) {
      if (event.target !== dialog) return;
      var rect = dialog.getBoundingClientRect();
      var inside = event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (!inside) dialog.close();
    });
  }

  /* ---------- mobile bottom sheet ---------- */

  function setBackgroundInert(flag) {
    backgroundRegions.forEach(function (region) {
      region.inert = flag;
      if (flag) region.setAttribute('aria-hidden', 'true');
      else region.removeAttribute('aria-hidden');
    });
  }

  function applyClosedSheetState() {
    window.clearTimeout(backdropTimer);
    sheetOpen = false;
    els.detailPanel.classList.remove('is-open');
    els.detailPanel.inert = true;
    els.detailPanel.setAttribute('aria-hidden', 'true');
    els.detailPanel.removeAttribute('role');
    els.detailPanel.removeAttribute('aria-modal');
    els.sheetBackdrop.classList.remove('is-visible');
    els.sheetBackdrop.hidden = true;
    els.sheetBackdrop.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('sheet-open');
    setBackgroundInert(false);
    els.app.inert = false;
    els.app.removeAttribute('aria-hidden');
  }

  function applyDesktopState() {
    window.clearTimeout(backdropTimer);
    sheetOpen = false;
    els.detailPanel.classList.remove('is-open');
    els.detailPanel.inert = false;
    els.detailPanel.removeAttribute('aria-hidden');
    els.detailPanel.removeAttribute('role');
    els.detailPanel.removeAttribute('aria-modal');
    els.sheetBackdrop.classList.remove('is-visible');
    els.sheetBackdrop.hidden = true;
    els.sheetBackdrop.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('sheet-open');
    setBackgroundInert(false);
    els.app.inert = false;
    els.app.removeAttribute('aria-hidden');
  }

  function openDetailSheet() {
    if (!isMobileView() || sheetOpen) return;
    window.clearTimeout(backdropTimer);
    sheetOpen = true;

    els.sheetBackdrop.hidden = false;
    els.sheetBackdrop.setAttribute('aria-hidden', 'true');
    document.body.classList.add('sheet-open');
    els.detailPanel.inert = false;
    els.detailPanel.removeAttribute('aria-hidden');
    els.detailPanel.setAttribute('role', 'dialog');
    els.detailPanel.setAttribute('aria-modal', 'true');
    els.detailPanel.classList.add('is-open');
    // Flush styles so visibility is visible before moving focus into the sheet.
    void els.detailPanel.offsetWidth;
    // Move focus into the sheet before making the background inert.
    els.detailPanel.focus({ preventScroll: true });
    setBackgroundInert(true);

    window.requestAnimationFrame(function () {
      if (!sheetOpen) return;
      els.sheetBackdrop.classList.add('is-visible');
      if (!els.detailPanel.contains(document.activeElement)) {
        els.detailPanel.focus({ preventScroll: true });
      }
    });
  }

  function closeDetailSheet(options) {
    if (!isMobileView() || !sheetOpen) return;
    var restoreFocus = !options || options.restoreFocus !== false;
    window.clearTimeout(backdropTimer);
    sheetOpen = false;

    els.detailPanel.classList.remove('is-open');
    els.sheetBackdrop.classList.remove('is-visible');
    document.body.classList.remove('sheet-open');
    setBackgroundInert(false);
    els.app.inert = false;
    els.app.removeAttribute('aria-hidden');

    if (restoreFocus) {
      focusDateCell(selectedDate);
    } else if (els.detailPanel.contains(document.activeElement)) {
      focusDateCell(selectedDate);
    }
    els.detailPanel.inert = true;
    els.detailPanel.setAttribute('aria-hidden', 'true');
    els.detailPanel.removeAttribute('role');
    els.detailPanel.removeAttribute('aria-modal');

    backdropTimer = window.setTimeout(function () {
      if (!sheetOpen) els.sheetBackdrop.hidden = true;
    }, 320);
  }

  function trapSheetFocus(event) {
    if (!sheetOpen || event.key !== 'Tab') return;
    var focusable = Array.prototype.slice.call(
      els.detailPanel.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')
    ).filter(function (el) {
      return el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement;
    });
    if (!focusable.length) {
      event.preventDefault();
      els.detailPanel.focus({ preventScroll: true });
      return;
    }
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    var active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || active === els.detailPanel) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleViewportChange() {
    // A layout change closes any open sheet and resets inert / aria-hidden state.
    if (isMobileView()) applyClosedSheetState();
    else applyDesktopState();
  }

  /* ---------- theme ---------- */

  function readSavedTheme() {
    try {
      var saved = window.localStorage.getItem(THEME_KEY);
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch (error) {
      return null;
    }
  }

  function currentTheme() {
    return root.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function syncThemeControls(theme) {
    var isDark = theme === 'dark';
    els.themeToggle.setAttribute('aria-checked', isDark ? 'true' : 'false');
    els.themeToggle.setAttribute('aria-label', isDark ? '当前黑夜模式，切换到白天模式' : '当前白天模式，切换到黑夜模式');
    els.themeToggle.title = isDark ? '切换到白天模式' : '切换到黑夜模式';
    if (els.themeColor) els.themeColor.setAttribute('content', isDark ? '#0B1311' : '#F2EEE4');
  }

  function applyTheme(theme, options) {
    var opts = options || {};
    root.dataset.theme = theme;
    if (opts.persist !== false) {
      explicitTheme = true;
      try {
        window.localStorage.setItem(THEME_KEY, theme);
      } catch (error) {
        /* private mode or file:// restrictions: the theme still switches for this visit */
      }
    }
    syncThemeControls(theme);
  }

  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    var apply = function () { applyTheme(next); };
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var transition = document.startViewTransition;

    if (typeof transition === 'function' && !reduceMotion) {
      var rect = els.themeToggle.getBoundingClientRect();
      root.style.setProperty('--theme-x', (rect.left + rect.width / 2) + 'px');
      root.style.setProperty('--theme-y', (rect.top + rect.height / 2) + 'px');
      try {
        var viewTransition = transition.call(document, apply);
        if (viewTransition && viewTransition.finished) {
          viewTransition.finished.then(function () {
            root.style.removeProperty('--theme-x');
            root.style.removeProperty('--theme-y');
          }, function () {
            root.style.removeProperty('--theme-x');
            root.style.removeProperty('--theme-y');
          });
        }
      } catch (error) {
        apply();
      }
    } else {
      apply();
    }
  }

  function setupSystemTheme() {
    var handler = function (event) {
      if (explicitTheme) return;
      applyTheme(event.matches ? 'dark' : 'light', { persist: false });
    };
    if (typeof darkQuery.addEventListener === 'function') darkQuery.addEventListener('change', handler);
    else if (typeof darkQuery.addListener === 'function') darkQuery.addListener(handler);
  }

  /* ---------- install / PWA ---------- */

  function isStandalone() {
    return standaloneQuery.matches || window.navigator.standalone === true;
  }

  function refreshInstallVisibility() {
    var hide = isStandalone() || window.ZHILI_SINGLE_FILE === true;
    els.installBtn.hidden = hide;
  }

  function setupInstall() {
    refreshInstallVisibility();
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredPrompt = event;
    });
    window.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      els.installBtn.hidden = true;
      toast('值历已安装到本设备');
    });
    var onDisplayModeChange = function () { refreshInstallVisibility(); };
    if (typeof standaloneQuery.addEventListener === 'function') {
      standaloneQuery.addEventListener('change', onDisplayModeChange);
    } else if (typeof standaloneQuery.addListener === 'function') {
      standaloneQuery.addListener(onDisplayModeChange);
    }
  }

  function handleInstallClick() {
    if (deferredPrompt) {
      var promptEvent = deferredPrompt;
      deferredPrompt = null;
      Promise.resolve()
        .then(function () { return promptEvent.prompt(); })
        .then(function () { return promptEvent.userChoice; })
        .then(function (choice) {
          if (choice && choice.outcome === 'accepted') {
            toast('已接受安装，请按系统提示完成');
          } else {
            toast('已取消安装，可随时再试');
          }
        })
        .catch(function () {
          openInstallDialog();
        });
      return;
    }
    openInstallDialog();
  }

  function registerServiceWorker() {
    if (window.ZHILI_SINGLE_FILE === true) return;
    if (!('serviceWorker' in navigator)) return;
    var localHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (window.location.protocol !== 'https:' && !localHost) return;
    navigator.serviceWorker.register('./sw.js').catch(function () {
      /* Running from a non-installable context should not break the calendar. */
    });
  }

  function setupServiceWorker() {
    if (document.readyState === 'complete') registerServiceWorker();
    else window.addEventListener('load', registerServiceWorker, { once: true });
  }

  /* ---------- toast ---------- */

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 3200);
  }

  /* ---------- today refresh ---------- */

  function refreshToday() {
    var next = getTodayKey();
    if (next === todayKey) return;
    todayKey = next;
    renderTodayLine();
    renderAll();
  }

  /* ---------- events ---------- */

  function bindEvents() {
    els.prevMonth.addEventListener('click', function () { goToMonth(currentMonthIndex() - 1); });
    els.nextMonth.addEventListener('click', function () { goToMonth(currentMonthIndex() + 1); });
    els.todayButton.addEventListener('click', goToToday);
    els.monthTrigger.addEventListener('click', openMonthDialog);
    els.themeToggle.addEventListener('click', toggleTheme);
    els.infoBtn.addEventListener('click', openInfoDialog);
    els.installBtn.addEventListener('click', handleInstallClick);
    els.closeDetail.addEventListener('click', function () { closeDetailSheet(); });
    els.sheetBackdrop.addEventListener('click', function () { closeDetailSheet(); });
    if (els.calendarPanel) {
      // Touch gestures belong to the month grid only, so swiping a button in
      // the header or footer never starts a month drag.
      els.monthViewport.addEventListener('touchstart', handleTouchStart, { passive: true });
      els.monthViewport.addEventListener('touchmove', handleTouchMove, { passive: false });
      els.monthViewport.addEventListener('touchend', function (event) { handleTouchEnd(event, false); }, { passive: true });
      els.monthViewport.addEventListener('touchcancel', function (event) { handleTouchEnd(event, true); }, { passive: true });
      // Capture phase on the grid only: a completed drag must never turn into
      // a date tap, while header buttons stay immediately usable after a drag.
      els.monthViewport.addEventListener('click', handleSwipeClick, true);
    }

    grid.addEventListener('click', function (event) {
      var cell = event.target.closest ? event.target.closest('.day-cell[data-date]') : null;
      if (!cell || !grid.contains(cell)) return;
      selectDate(cell.dataset.date, { focus: true, openSheet: isMobileView() });
    });

    els.todayLine.addEventListener('click', function (event) {
      var shiftButton = event.target.closest ? event.target.closest('[data-today-shift]') : null;
      if (shiftButton && dayMap.has(todayKey)) {
        selectDate(todayKey, { focus: false, openSheet: isMobileView() });
        return;
      }
      var goButton = event.target.closest ? event.target.closest('[data-today-go]') : null;
      if (goButton) goToCoverageEdge();
    });

    els.monthOptions.addEventListener('click', function (event) {
      var option = event.target.closest ? event.target.closest('.month-option[data-month]') : null;
      if (option) chooseMonth(Number(option.dataset.month));
    });

    if (els.yearTabs) {
      els.yearTabs.addEventListener('click', function (event) {
        var tab = event.target.closest ? event.target.closest('.year-tab[data-year]') : null;
        if (!tab) return;
        var year = Number(tab.dataset.year);
        if (year === dialogYear) return;
        dialogYear = year;
        renderYearTabs();
        renderMonthOptions();
        var again = els.yearTabs.querySelector('.year-tab[data-year="' + year + '"]');
        if (again) again.focus({ preventScroll: true });
      });
    }

    if (els.teamSegment) {
      els.teamSegment.addEventListener('click', function (event) {
        var button = event.target.closest ? event.target.closest('.team-segment-btn[data-team]') : null;
        if (button) applyTeam(Number(button.dataset.team));
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-close-dialog]'), function (button) {
      button.addEventListener('click', function () {
        var dialog = button.closest('dialog');
        if (dialog && dialog.open) dialog.close();
      });
    });
    wireDialog(els.monthDialog);
    wireDialog(els.infoDialog);
    wireDialog(els.installDialog);

    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('storage', function (event) {
      if (event.key === THEME_KEY) {
        if (event.newValue === 'light' || event.newValue === 'dark') {
          explicitTheme = true;
          applyTheme(event.newValue, { persist: false });
        }
        return;
      }
      if (event.key === TEAM_KEY && event.newValue !== null && /^\d+$/.test(event.newValue)) {
        var teamIndex = Number(event.newValue);
        if (teamIndex >= 0 && teamIndex < teamNames.length) {
          applyTeam(teamIndex, { persist: false, toast: false });
        }
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refreshToday();
    });
    window.addEventListener('focus', refreshToday);

    if (typeof mobileQuery.addEventListener === 'function') {
      mobileQuery.addEventListener('change', handleViewportChange);
    } else if (typeof mobileQuery.addListener === 'function') {
      mobileQuery.addListener(handleViewportChange);
    }

    document.addEventListener('keydown', handleKeydown);
  }

  function handleKeydown(event) {
    if (event.defaultPrevented) return;
    if (document.querySelector('dialog[open]')) return;
    var target = event.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' || target.isContentEditable)) return;

    if (sheetOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDetailSheet();
      } else {
        trapSheetFocus(event);
      }
      return;
    }

    var cell = target && target.closest ? target.closest('.day-cell[data-date]') : null;
    if (cell && grid.contains(cell)) {
      var delta = 0;
      if (event.key === 'ArrowLeft') delta = -1;
      else if (event.key === 'ArrowRight') delta = 1;
      else if (event.key === 'ArrowUp') delta = -7;
      else if (event.key === 'ArrowDown') delta = 7;
      if (delta !== 0 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        var nextKey = addDays(cell.dataset.date, delta);
        if (dayMap.has(nextKey)) {
          selectDate(nextKey, { focus: true, openSheet: false });
        }
        return;
      }
      if ((event.key === 'Home' || event.key === 'End') && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        var dayNumber = event.key === 'Home' ? 1 : monthLength(viewYear, viewMonth);
        var edgeKey = dateInMonth(viewYear, viewMonth, dayNumber);
        if (dayMap.has(edgeKey)) selectDate(edgeKey, { focus: true, openSheet: false });
        return;
      }
    }

    if ((event.key === 'PageUp' || event.key === 'PageDown') &&
      !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      goToMonth(currentMonthIndex() + (event.key === 'PageDown' ? 1 : -1));
      return;
    }

    if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
      typeof event.key === 'string' && event.key.toLowerCase() === 't') {
      event.preventDefault();
      goToToday();
    }
  }

  /* ---------- init ---------- */

  function init() {
    renderTeamBar();
    renderTodayLine();
    setupSystemTheme();
    setupInstall();
    bindEvents();

    if (isMobileView()) applyClosedSheetState();
    else applyDesktopState();

    syncThemeControls(currentTheme());
    selectedDate = initialDate();
    var initial = parseIso(selectedDate);
    viewYear = initial.getFullYear();
    viewMonth = initial.getMonth();
    writeHash(selectedDate);
    renderAll();
    setupServiceWorker();
  }

  init();

  // Small read-only debug surface for local verification and future maintenance.
  window.ZHILI_APP = Object.freeze({
    getState: function () {
      return {
        year: YEAR,
        viewYear: viewYear,
        viewMonth: viewMonth,
        monthIndex: currentMonthIndex(),
        selectedDate: selectedDate,
        todayKey: todayKey,
        teamIndex: activeTeamIndex,
        teamName: myTeamName(),
        sheetOpen: isSheetOpen(),
        transitioning: monthAnimating,
        coveredDays: dayMap.size,
        firstYear: FIRST_YEAR,
        lastYear: LAST_YEAR,
        coverageStart: COVERAGE_START,
        coverageEnd: COVERAGE_END
      };
    }
  });
})();
