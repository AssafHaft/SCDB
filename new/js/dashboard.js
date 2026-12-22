/* ---------------------------------------------------------------------------
 * SRF club TV dashboard.
 * Read-only display: schedule from data/sessions.json (written by the
 * GitHub Actions parser), weather from Open-Meteo, time from the browser.
 *
 * render() runs every second. Everything it calls writes to the page only
 * when the content really changed (setText / setHTML), because rewriting
 * identical content restarts the animations inside it on every tick.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";

  let T = window.T; // re-pointed by applyLanguage() when rotating
  const CONFIG = window.CONFIG;

  // ---- state ---------------------------------------------------------------
  let data = null;          // last successfully loaded sessions.json
  let weather = null;       // last weather reading
  let eventsData = null;    // last successfully loaded events.json
  let fontsReady = false;   // text is re-measured once the webfonts are in

  // ---- page helpers --------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  // Both remember what they wrote rather than reading it back, so they can
  // be mixed on one element and a browser's own rewriting of markup (quotes,
  // self-closing tags) never looks like a change.
  const setHTML = (el, html) => { if (el._html !== html) el.innerHTML = el._html = html; };
  const setText = (el, text) => setHTML(el, esc(text));
  const setClass = (el, cls) => { if (el.className !== cls) el.className = cls; };
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // The headline face has no Hebrew letters, so any name that contains
  // Hebrew is set whole in the text face (.he) instead of switching fonts
  // halfway through the line. Short brackets stay in one piece: "Expert /
  // (T2 Only)", never "Expert (T2 / Only)".
  const HEBREW = /[\u05D0-\u05EA]/;
  const words = (text, cls) => {
    const c = [cls, HEBREW.test(text) && "he"].filter(Boolean).join(" ");
    return `<span${c ? ` class="${c}"` : ""}>${
      esc(text).replace(/\([^()]{1,16}\)/g, (m) => m.replace(/ /g, "\u00A0"))}</span>`;
  };

  // Names vary a lot in length ("Pro (T2+B2)" vs "2B Or Not 2B (B2+B3) -
  // Barrel Fest"). Rather than cut one short, step the size down from `max`
  // only as far as it takes for box's one child to fit inside it. The names
  // themselves (.fit) may wrap, but never through the middle of a word.
  // Sizes in uh. Measured only when the text or the box changes.
  function fit(box, max, min) {
    const inner = box.firstElementChild;
    const key = [inner.textContent, box.clientWidth, box.clientHeight, fontsReady].join("|");
    if (box._fit === key) return;
    box._fit = key;
    const names = box.querySelectorAll(".fit");
    for (let s = max; s >= min; s -= 0.2) {
      box.style.fontSize = `calc(var(--uh) * ${s.toFixed(1)})`;
      let ok = inner.offsetHeight <= box.clientHeight;
      for (let i = 0; ok && i < names.length; i++) ok = names[i].scrollWidth <= names[i].clientWidth;
      if (ok) return;
    }
  }

  // ---- time helpers --------------------------------------------------------
  const pad = (n) => String(n).padStart(2, "0");
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  // Wrap numbers in bidi isolates (LRI…PDI) so "06:00-07:00" never renders
  // reversed inside RTL text.
  const iso = (s) => "\u2066" + s + "\u2069";
  const range = (s) => iso(`${s.start}-${s.end}`);
  const todayStr = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const nextDay = (d) => {
    const t = new Date(d);
    t.setDate(t.getDate() + 1);
    return t;
  };
  // minutes since midnight for "HH:MM"
  const toMin = (s) => {
    const [h, m] = s.split(":").map(Number);
    return h * 60 + m;
  };
  const nowMin = (d) => d.getHours() * 60 + d.getMinutes();

  // ---- 16:9 stage ----------------------------------------------------------
  // The layout is designed for 16:9. --uw/--uh are 1/100 of the largest
  // 16:9 box that fits the window (CSS falls back to 1vw/1vh), so on a
  // 16:9 TV this is a no-op and on anything else the dashboard letterboxes
  // instead of stretching.
  let uh = 0; // px, for the few things that have to be placed by script
  function sizeStage() {
    const w = Math.min(window.innerWidth, (window.innerHeight * 16) / 9);
    const h = Math.min(window.innerHeight, (window.innerWidth * 9) / 16);
    const st = document.documentElement.style;
    st.setProperty("--uw", w / 100 + "px");
    st.setProperty("--uh", h / 100 + "px");
    uh = h / 100;
  }

  // ---- hidden full-screen toggle -------------------------------------------
  // A transparent corner button (see #fs-toggle in the CSS) so staff can put
  // the TV browser into full screen without a keyboard. The Fullscreen API
  // only works from a real user gesture, which the click provides. Prefixed
  // variants are here because smart-TV browsers are often several years
  // behind desktop.
  function toggleFullscreen() {
    const doc = document;
    const el = doc.documentElement;
    const isFull =
      doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement;
    try {
      if (isFull) {
        const exit =
          doc.exitFullscreen || doc.webkitExitFullscreen || doc.msExitFullscreen;
        if (exit) exit.call(doc);
      } else {
        const req =
          el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
        if (req) req.call(el);
      }
    } catch (e) {
      // Kiosk browsers may block or already be full screen; never let this
      // throw into the render loop.
      console.warn("fullscreen toggle failed:", e.message);
    }
  }

  // ---- drawings ------------------------------------------------------------
  // The brand's wavy line, `n` waves long and 120 units a wave. The CSS
  // draws a wave 14.4uh wide (@keyframes roll slides by exactly one), so a
  // unit is 0.12uh. `fill` closes the shape downwards into a body of water.
  const WAVE_UH = 14.4;
  function waveSVG(n, fill) {
    let d = "M0 10c20-10 40-10 60 0s";
    for (let i = 1; i < n * 2; i++) d += i % 2 ? "40 10 60 0 " : "40-10 60 0 ";
    return `<svg class="wave" viewBox="0 0 ${n * 120} 20" style="width:calc(var(--uh) * ${n * WAVE_UH})">` +
      (fill
        ? `<path fill="currentColor" d="${d}V20H0Z"/>`
        : `<path fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" d="${d}"/>`) +
      "</svg>";
  }

  // The language-change wave: wavy left and right edges, solid in between.
  const WASH_SVG =
    '<svg viewBox="0 0 1300 1000" preserveAspectRatio="none"><path d="M75 0' +
    "c-100 67-100 133 0 200s100 133 0 200-100 133 0 200 100 133 0 200-100 133 0 200" +
    'H1225c100-67 100-133 0-200s-100-133 0-200 100-133 0-200-100-133 0-200 100-133 0-200Z"/></svg>';

  const ARROW = {
    left: '<svg viewBox="0 0 50 32"><path d="M16 3L3 16L16 29M3 16H47"/></svg>',
    right: '<svg viewBox="0 0 50 32"><path d="M34 3L47 16L34 29M47 16H3"/></svg>',
  };

  // The surfer who rides through the session in the water.
  const SURFER =
    '<svg viewBox="0 0 90 70" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
    '<path fill="currentColor" stroke="none" d="M1 57C20 60 60 60 89 52C74 66 28 70 1 57Z"/>' +
    '<circle fill="currentColor" stroke="none" cx="58" cy="13" r="7"/>' +
    '<path stroke-width="10" d="M49 25L36 38"/>' +
    '<path stroke-width="6" d="M50 25L65 32L78 27M48 24L34 19L23 9"/>' +
    '<path stroke-width="7" d="M37 40L56 42L61 55M35 40L34 50L22 57"/></svg>';

  // ---- language rotation ---------------------------------------------------
  // Wall-clock driven so every TV switches in the same second. The swap
  // happens behind a wave that washes over the screen (#wash in the CSS).
  let langIdx = 0;
  let langSwitching = false;

  function desiredLangIdx(now) {
    const langs = CONFIG.languages || ["en"];
    if (langs.length < 2) return 0;
    const interval = CONFIG.languageIntervalSeconds || 30;
    return Math.floor(now.getTime() / 1000 / interval) % langs.length;
  }

  function applyLanguage(idx) {
    langIdx = idx;
    const code = (CONFIG.languages || ["en"])[idx];
    T = window.STRINGS[code] || window.STRINGS.en;
    document.documentElement.lang = code;
    document.documentElement.dir = T.dir || "ltr";
    // static labels that render() never rewrites
    $("lbl-next").textContent = T.nextSession;
    $("lbl-spots").textContent = T.spotsLeft;
    $("lbl-now").textContent = T.now;
    $("lbl-more").textContent = T.moreOpen;
    $("events-title").textContent = T.eventsTitle;
  }

  function maybeSwitchLanguage(now) {
    const want = desiredLangIdx(now);
    if (want === langIdx || langSwitching) return;
    langSwitching = true;
    const wash = $("wash");
    // Rolls in the reading direction of the language it brings.
    const code = CONFIG.languages[want];
    const flip = window.STRINGS[code] && window.STRINGS[code].dir === "rtl" ? " is-flipped" : "";
    wash.className = "is-in" + flip;
    setTimeout(() => {
      applyLanguage(want);
      render(new Date());
      // Two frames on, the new text has been painted and the wave can leave.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => { wash.className = "is-out" + flip; }));
      setTimeout(() => { wash.className = ""; langSwitching = false; }, 1200);
    }, 800);
  }

  // ---- schedule lookups ----------------------------------------------------
  function sessionsFor(dateStr) {
    if (!data || !data.days) return [];
    const day = data.days.find((d) => d.date === dateStr);
    return day ? day.sessions : [];
  }

  // What one side of the water runs in one slot. Several fields are newer
  // than the oldest sessions.json a TV may still hold, hence the fallbacks.
  function sideOf(s, side) {
    const names = s.sideNames || {}, namesEn = s.sideNamesEn || {};
    return {
      start: s.start,
      end: s.end,
      level: s.level,
      levelName: s.levelName || "",
      name: side in names ? names[side] : s.name,
      nameEn: side in namesEn ? namesEn[side] : s.nameEn,
      gear: (s.gear && s.gear[side]) || [],
      free: s.places[side],
      capacity: s.capacity ? s.capacity[side] : null,
      closed: !!s.disabled || (s.disabledSides || []).indexOf(side) !== -1,
    };
  }

  // The Reef's day as time slots with a left and a right. The two sides
  // often run the same session, but not always: a competition can have the
  // left while the regular session runs on the right. So nothing on this
  // screen may assume "the" session of a slot; it reads slot.sides.
  function reefSlots(sessions) {
    const slots = [];
    for (const s of sessions) {
      if (s.zone !== "reef" || !s.places) continue;
      let slot = slots.find((x) => x.start === s.start);
      if (!slot) slots.push(slot = { start: s.start, end: s.end, sides: {} });
      for (const side of ["left", "right"]) {
        // First one wins: the file lists the regular program before specials.
        if (s.places[side] != null && !slot.sides[side]) slot.sides[side] = sideOf(s, side);
      }
    }
    return slots.sort((a, b) => toMin(a.start) - toMin(b.start));
  }

  // Bay lessons, one entry each: two can run at once (adults and kids).
  function bayLessons(sessions) {
    return sessions
      .filter((s) => s.zone === "bay" && s.places)
      .map((s) => sideOf(s, "bay"))
      .sort((a, b) => toMin(a.start) - toMin(b.start));
  }

  const sidesOf = (slot) => [slot.sides.left, slot.sides.right].filter(Boolean);
  // Do these sides run different sessions?
  const isSplit = ([a, b]) => !!b && (a.level !== b.level || a.name !== b.name);
  const isRunning = (s, now) => nowMin(now) >= toMin(s.start) && nowMin(now) < toMin(s.end);

  // The next Reef slot: today's, or tomorrow's first once today is done.
  function findNext(now) {
    const today = reefSlots(sessionsFor(todayStr(now))).find((s) => toMin(s.start) > nowMin(now));
    if (today) return { slot: today, date: todayStr(now), tomorrow: false };
    const date = todayStr(nextDay(now));
    const first = reefSlots(sessionsFor(date))[0];
    return first ? { slot: first, date, tomorrow: true } : null;
  }

  // The parser has already worked out which name each language should show
  // (see englishName() there); this only picks the one for the page.
  const sessionName = (s) => (T === window.STRINGS.en && s.nameEn) || s.name;

  // ---- the next session (the lead) -----------------------------------------
  // One side of the water: its name, and how many of its places are left.
  // `what` names its session when that isn't the one in the headline.
  // Remembers the last count so a booking made while someone is looking is
  // seen to happen: the number pops, and the water drops (.side-water).
  const lastFree = {};
  function renderSide(side, s, slotKey, what) {
    const box = $("nx-" + side);
    const label = words(T[side]);
    const head = `<div class="side-name">${
      side === "left" ? ARROW.left + label : label + ARROW.right}</div>`;

    const open = !!s && !s.closed && s.free > 0;
    const key = slotKey + side;
    const free = s ? s.free : 0;
    const was = lastFree[key] == null ? free : lastFree[key];
    lastFree[key] = free;

    // A signature rather than setHTML's own comparison: the markup of a
    // change ("was") differs from the settled one, and has to stay put until
    // the next change or its animation is cut off after a second.
    const sig = [langIdx, fontsReady, key, !!s, free, s && s.closed, s && s.capacity, what].join("|");
    if (box._sig === sig) return;
    box._sig = sig;

    // "out of 12", unless the club's system sends a total that can't be right
    const total = s && s.capacity >= free
      ? `<div class="side-total">${words(T.outOf)}<b>${s.capacity}</b></div>` : "";
    box.lastElementChild.innerHTML = head + what + (open
      ? `<div class="side-count${was !== free ? " is-new" : ""}"><b>${free}</b>${total}</div>`
      : `<div class="side-word">${words(!s ? T.noSession : s.closed ? T.closed : T.full)}</div>`);
    if (open && total) box.style.setProperty("--left", (free / s.capacity).toFixed(3));
    // last spots is a signal, and a signal is one plain colour: no water
    setClass(box, "side" + (what ? " has-what" : "") + (!open ? " is-shut"
      : free <= (CONFIG.lastSpots || 0) ? " is-last" : total ? " has-level" : ""));
    const name = box.querySelector(".side-what");
    if (name) fit(name, 5.2, 2.5);
  }

  // The next session is the only thing a passer-by can still act on, so it
  // owns the screen: how soon, what level, which session, and — the part
  // that actually converts — how many spots are left on which side.
  function renderNext(next, now, freshness) {
    const when = $("nx-when"), note = $("nx-note");
    const showName = (text) => {
      setHTML($("nx-name"), words(text, "fit"));
      setClass($("nx-name"), "next-name" + (HEBREW.test(text) ? " he" : ""));
      fit($("nx-name"), 14, 5);
    };

    if (!next) {
      setClass($("next"), "is-idle");
      setHTML($("nx-level"), "");
      setText(when, "");
      setText($("nx-time"), "");
      setText($("nx-gear"), "");
      showName(data ? T.noMoreToday : T.noData);
      return;
    }

    // The headline is about what can still be joined, so a side that's full
    // or that the club closed (a private group, a competition) has no say in
    // it. When both sides can be joined and they differ, neither has: each
    // side then names its own session.
    const slot = next.slot;
    const sides = sidesOf(slot);
    const joinable = sides.filter((s) => !s.closed && s.free > 0);
    const offered = joinable.length ? joinable : sides;
    const lead = offered[0];
    const split = isSplit(offered);
    setClass($("next"), split ? "is-split" : "");

    // "Advanced" under the L4 is only worth its space if the session's own
    // name doesn't say it already.
    const levelName = lead.levelName &&
      sessionName(lead).toLowerCase().indexOf(lead.levelName.toLowerCase()) === -1
      ? words(lead.levelName) : "";
    setHTML($("nx-level"), split ? "" : `<b>${esc(lead.level)}</b>${levelName}`);
    showName(split ? T.splitSlot : sessionName(lead));
    setText($("nx-time"), range(slot));

    // Free gear is worth a line of its own: it's what makes a beginner's
    // walk-in possible.
    const gear = split ? [] : lead.gear;
    setText($("nx-gear"), gear.length
      ? T.gear(gear.indexOf("softboard") !== -1, gear.indexOf("wetsuit") !== -1)
      : "");

    const minsAway = next.tomorrow ? null : toMin(slot.start) - nowMin(now);
    setText(when, next.tomorrow ? T.tomorrow : T.startsIn(T.dur(minsAway)));
    // Imminent sessions turn yellow: the moment a last-minute sign-up is
    // actually winnable.
    setClass(when, "flag" +
      (minsAway != null && minsAway <= (CONFIG.urgentMinutes || 20) ? " is-soon" : ""));

    for (const side of ["left", "right"]) {
      const s = slot.sides[side];
      const what = !s || (!split && !isSplit([lead, s])) ? ""
        : `<div class="side-what"><div>${split ? `<span class="lv">${esc(s.level)}</span>` : ""}` +
          `${words(sessionName(s), "fit")}</div></div>`;
      renderSide(side, s, `${next.date} ${slot.start} `, what);
    }

    // How far to trust the numbers underneath. Old data says so instead of
    // passing for live. The booking cutoff is judged against our own clock:
    // the feed's `open` flag froze it when the file was written.
    const tooLate = joinable.length > 0 && minsAway === 1; // the website's cutoff: the last minute
    setText(note, freshness.stale || (tooLate ? T.bookingClosed : freshness.text));
    setClass(note, freshness.stale || tooLate ? "is-warn" : "");
  }

  // ---- in the water now ----------------------------------------------------
  // Two Bay lessons often run together, as "… in the Bay - ages 7-10" and
  // "… in the Bay - ages 11-16". Say the shared part once: "… in the Bay -
  // ages 7-10 + 11-16".
  function joinNames(names) {
    const all = names.filter((n, i) => names.indexOf(n) === i).map((n) => n.split(" "));
    let k = 0;
    while (all.every((w) => k < w.length - 1 && w[k] === all[0][k])) k++;
    return all[0].slice(0, k).concat(all.map((w) => w.slice(k).join(" ")).join(" + ")).join(" ");
  }

  function renderNow(slot, lessons, now) {
    const rows = [];
    const row = (tag, name) => rows.push(
      `<div class="now-row"><span class="lv">${tag}</span>${words(name, "fit")}</div>`);
    if (slot && isSplit(sidesOf(slot))) {
      row(ARROW.left + esc(slot.sides.left.level), sessionName(slot.sides.left));
      row(ARROW.right + esc(slot.sides.right.level), sessionName(slot.sides.right));
    } else if (slot) {
      row(esc(sidesOf(slot)[0].level), sessionName(sidesOf(slot)[0]));
    }
    if (lessons.length) row(words(T.bay), joinNames(lessons.map(sessionName)));
    // More than one thing going on: the names get the facts' line as well.
    setClass($("now"), rows.length > 1 ? "is-busy" : "");
    setHTML($("now-rows"), `<div>${rows.join("") ||
      `<div class="now-row is-idle">${words(T.nothingInWater, "fit")}</div>`}</div>`);
    fit($("now-rows"), 5.8, 2.5);

    // A closed side (private group, competition) has no bookings to count.
    const run = slot || lessons[0];
    const surfers = (slot ? sidesOf(slot) : []).concat(lessons)
      .filter((s) => !s.closed && s.capacity)
      .reduce((n, s) => n + Math.max(s.capacity - s.free, 0), 0);
    setHTML($("now-facts"), run
      ? `<span>${surfers ? esc(T.surfers(surfers)) : ""}</span>` +
        `<span>${esc(T.endsIn(T.dur(toMin(run.end) - nowMin(now))))}</span>`
      : "");

    // The ride: from the session's start to its end, with the surfer at now.
    // (Hebrew runs it right to left; the CSS mirrors the whole drawing.)
    setText($("ride-start"), run ? iso(run.start) : "");
    setText($("ride-end"), run ? iso(run.end) : "");
    const ride = $("ride");
    setClass(ride, run ? "ride" : "ride is-idle");
    const secs = run ? (nowMin(now) - toMin(run.start)) * 60 + now.getSeconds() : 0;
    const p = run ? secs / ((toMin(run.end) - toMin(run.start)) * 60) : 0;
    const edge = 4 * uh; // half a surfer, so the ends don't run into the times
    const x = run ? edge + p * (ride.clientWidth - 2 * edge) : 0;
    ride.querySelector(".surfer").style.left = ride.querySelector(".ride-done").style.width =
      `${x.toFixed(1)}px`;
    // Slide both copies of the wave along with the surfer, so they always sit
    // on the same point of it: that keeps the bobbing in time with the water.
    const lap = WAVE_UH * uh;
    const waves = ride.querySelectorAll(".wave");
    for (let i = 0; i < waves.length; i++) waves[i].style.left = `${((x % lap) - lap).toFixed(1)}px`;
  }

  // ---- ticker: what else is open -------------------------------------------
  // Everything after the next session that still has room, Reef and Bay,
  // today and then tomorrow. A split slot gives one entry per side.
  function openSessions(now, next) {
    const out = [];
    const addDay = (date, tomorrow) => {
      const from = tomorrow ? -1 : nowMin(now);
      const list = [];
      const isOpen = (s) => !s.closed && s.free > 0;
      const add = (start, tag, s, free) => list.push({ start, tag, name: sessionName(s), free });
      for (const slot of reefSlots(sessionsFor(date))) {
        if (toMin(slot.start) <= from) continue;
        if (next && next.date === date && next.slot.start === slot.start) continue;
        const open = sidesOf(slot).filter(isOpen);
        if (isSplit(open)) open.forEach((s) => add(slot.start, s.level, s, s.free));
        else if (open.length) add(slot.start, open[0].level, open[0], open.reduce((n, s) => n + s.free, 0));
      }
      for (const l of bayLessons(sessionsFor(date))) {
        if (toMin(l.start) > from && isOpen(l)) add(l.start, T.bay, l, l.free);
      }
      list.sort((a, b) => toMin(a.start) - toMin(b.start));
      if (list.length) list[0].day = tomorrow ? T.tomorrow : T.today;
      out.push.apply(out, list);
    };
    addDay(todayStr(now), false);
    addDay(todayStr(nextDay(now)), true);
    return out.slice(0, CONFIG.tickerSessions || 12);
  }

  let tickerSig = "";
  function renderTicker(list) {
    const track = $("tick-track");
    const sig = [langIdx, fontsReady, uh]
      .concat(list.map((x) => [x.day, x.start, x.tag, x.name].join(" "))).join("|");
    if (sig === tickerSig) {
      // Same sessions: only the counts can have moved. Update them in place
      // so the line keeps rolling instead of jumping back to its start.
      const chips = track.querySelectorAll(".tk-free");
      for (let i = 0; i < chips.length; i++) setText(chips[i], T.spots(list[i % list.length].free));
      return;
    }
    tickerSig = sig;
    $("ticker").style.visibility = list.length ? "" : "hidden";
    if (!list.length) { track.innerHTML = ""; return; }

    const items = list.map((x) =>
      `<div class="tk">${x.day ? `<span class="tk-day${HEBREW.test(x.day) ? " he" : ""}">${esc(x.day)}</span>` : ""}` +
      `<span>${iso(x.start)}</span><span class="lv${HEBREW.test(x.tag) ? " he" : ""}">${esc(x.tag)}</span>` +
      `${words(x.name)}<span class="tk-free">${esc(T.spots(x.free))}</span></div>`).join("");
    const set = (n) => `<div class="tick-set">${items.repeat(n)}</div>`;
    // The track is two identical sets and moves by one, so the loop has no
    // seam. A short list is repeated until one set is wider than the view.
    track.innerHTML = set(1);
    const width = track.firstElementChild.getBoundingClientRect().width;
    const view = $("tick-view").clientWidth;
    const n = Math.max(1, Math.ceil(view / Math.max(width, 1)));
    track.innerHTML = set(n) + set(n);
    const speed = (uh * 16 / 9) * (CONFIG.tickerSpeed || 5); // px per second
    track.style.animationDuration = `${Math.round((width * n) / speed)}s`;
  }

  // ---- upcoming events -----------------------------------------------------
  // Today's event is pinned in the first place; the others slide through the
  // remaining place(s), one step at a time (see tickEvents).
  //
  // Rebuilds are gated on a signature rather than run every second: the cards
  // carry photos hot-linked from the club's media host, and recreating them
  // once a second would re-request the images and flicker.
  const EVENT_PLACES = 2;
  let eventsOffset = 0;
  let eventsSliding = false;
  let lastEventsSig = "";

  function upcomingEvents(now) {
    return ((eventsData && eventsData.events) || []).filter((e) => {
      // Keep an event visible until an hour past its start time.
      const dt = new Date(`${e.date}T${e.time || "23:59"}:00`);
      return !isNaN(dt) && dt.getTime() > now.getTime() - 60 * 60000;
    });
  }

  // One master <img> per URL is loaded once and kept out of the DOM; cards
  // get clones of it, which paint from cache instead of hitting the club's
  // server again on every language flip or slide. Clones (not the master
  // itself) because a recurring event reuses the same image, and appending
  // one element to two cards would just move it out of the first.
  // A URL that fails is remembered as broken and skipped from then on —
  // the card runs full-width text rather than showing an empty box.
  const eventImgCache = new Map();
  function eventImage(src) {
    let rec = eventImgCache.get(src);
    if (!rec) {
      const img = document.createElement("img");
      img.alt = "";
      rec = { img, broken: false };
      img.onerror = () => { rec.broken = true; };
      img.src = src;
      eventImgCache.set(src, rec);
    }
    return rec;
  }

  function buildEvent(e, now) {
    const card = document.createElement("div");
    const isToday = e.date === todayStr(now);
    card.className = "event" + (isToday ? " is-today" : "");

    const rec = e.image ? eventImage(e.image) : null;
    if (rec && !rec.broken) {
      const pic = document.createElement("div");
      pic.className = "event-pic";
      const img = rec.img.cloneNode(false);
      img.onerror = () => { rec.broken = true; pic.remove(); card.classList.add("no-pic"); };
      pic.appendChild(img);
      card.appendChild(pic);
    } else {
      card.classList.add("no-pic");
    }

    // No dir="auto" on the title: it would let an English title inside the
    // Hebrew page align left while everything around it aligns right.
    const d = new Date(`${e.date}T12:00:00`);
    const when = isToday ? words(T.today)
      : e.date === todayStr(nextDay(now)) ? words(T.tomorrow)
      : `${words(T.dow(d))}<span>${iso(`${pad(d.getDate())}.${pad(d.getMonth() + 1)}`)}</span>`;
    const text = document.createElement("div");
    text.className = "event-text";
    text.innerHTML =
      `<div class="event-when">${when}</div>` +
      (e.time ? `<div class="event-time">${iso(e.time)}</div>` : "") +
      // "SRF Lagoon Rippers | תחרות בוגרים": a line for each language.
      `<div class="event-name">${e.title.split("|").map((s) => esc(s.trim())).join("<br>")}</div>`;
    card.appendChild(text);
    return card;
  }

  // What belongs on screen with the row slid on by `offset`: today's event
  // (if any), and which of the others. `sig` changes when any of it does.
  function eventsPlan(now, offset) {
    const all = upcomingEvents(now);
    const pinned = all.find((e) => e.date === todayStr(now)) || null;
    const rest = all.filter((e) => e !== pinned);
    const places = EVENT_PLACES - (pinned ? 1 : 0);
    const moves = rest.length > places;
    const shown = moves
      ? rest.slice(0, places).map((_, i) => rest[(offset + i) % rest.length])
      : rest;
    const key = (e) => (e ? `${e.date}|${e.time}|${e.url}|${e.title}` : "-");
    const sig = [langIdx, todayStr(now), key(pinned)].concat(shown.map(key)).join("~");
    return { pinned, shown, moves, count: rest.length, sig };
  }

  function renderEvents(now) {
    if (eventsSliding) return;
    const { pinned, shown, sig } = eventsPlan(now, eventsOffset);
    if (sig === lastEventsSig) return;
    lastEventsSig = sig;

    const pin = $("events-pinned"), track = $("events-track");
    pin.textContent = "";
    track.textContent = "";
    if (pinned) pin.appendChild(buildEvent(pinned, now));
    for (const e of shown) track.appendChild(buildEvent(e, now));
    if (!pinned && !shown.length) {
      track.innerHTML = `<div class="events-empty">${esc(T.noEvents)}</div>`;
    }
  }

  // Slide on by one: the next card is added at the end, the whole row moves
  // over by a card, and the one that left the view is dropped. The others are
  // kept as they are; rebuilding them could make their photos blink.
  function tickEvents() {
    const now = new Date();
    const next = eventsPlan(now, eventsOffset + 1);
    const track = $("events-track");
    if (!next.moves || eventsSliding || langSwitching || !track.children.length) return;
    eventsSliding = true;
    track.appendChild(buildEvent(next.shown[next.shown.length - 1], now));
    const step = track.children[1].getBoundingClientRect().left -
      track.children[0].getBoundingClientRect().left;
    track.classList.add("is-sliding");
    track.style.transform = `translateX(${-step}px)`;
    setTimeout(() => {
      track.classList.remove("is-sliding");
      track.style.transform = "";
      track.removeChild(track.firstElementChild);
      eventsOffset = (eventsOffset + 1) % next.count;
      lastEventsSig = next.sig;
      eventsSliding = false;
      // Catches up on anything that changed meanwhile, such as the language.
      renderEvents(new Date());
    }, 1200);
  }

  // ---- weather -------------------------------------------------------------
  // PM10 µg/m³ — Israel's ambient standard. A sharav dust event blows
  // straight past it; ordinary days sit far below.
  const DUST_PM10 = 130;

  // Worded at render time (not fetch time) so it follows the language.
  // Rain, dust and strong sun show only when they matter.
  function renderWeather(now) {
    if (!weather) return;
    const w = weather;
    const warn = (s) => `<span class="wx-warn">${esc(s)}</span>`;
    const uv = Math.round(w.uv);
    const sun = [[true, w.sunrise[0]], [false, w.sunset[0]], [true, w.sunrise[1]]]
      .find(([, t]) => t > now);
    setText($("weather-temp"), `${Math.round(w.temp)}°`);
    setText($("weather-desc"),
      [T.wmo[w.code], T.feelsLike(Math.round(w.feels))].filter(Boolean).join(", "));
    const warnings = [
      w.rain >= 30 && warn(T.rainChance(w.rain)),
      w.pm10 >= DUST_PM10 && warn(T.dust),
      uv >= 6 && warn(T.uv(uv, T.uvLevels[uv < 8 ? 2 : uv < 11 ? 3 : 4])), // WHO: 6+ is "high"
    ].filter(Boolean);
    // Room for three facts, or two warnings; the everyday ones give way.
    setHTML($("weather-facts"), [
      `<span>${windIcon(w.wind)} ${Math.round(w.wind)} ${T.kmh}</span>`,
      sun && `<span>${horizonIcon(sun[0])} ${iso(hm(sun[1]))}</span>`,
      uv >= 3 && uv < 6 && `<span>UV ${uv}</span>`,
    ].filter(Boolean).slice(0, warnings.length > 1 ? 0 : 3 - warnings.length)
      .concat(warnings).join(""));
  }

  // ---- everything, once a second -------------------------------------------
  function render(now) {
    setText($("clock"), iso(hm(now)));
    setText($("date"), T.date(now));

    const today = sessionsFor(todayStr(now));
    const next = findNext(now);

    // How old the schedule is. Past staleWarnMinutes the counts must stop
    // passing for live: the note above them says what time they're from.
    const ageMin = data && data.updatedAt
      ? Math.max(Math.floor((now - new Date(data.updatedAt)) / 60000), 0)
      : null;
    const freshness = {
      text: ageMin == null ? "" : T.updated(ageMin),
      stale: ageMin != null && ageMin > CONFIG.staleWarnMinutes
        ? T.asOf(iso(hm(new Date(data.updatedAt)))) : "",
    };

    renderNext(next, now, freshness);
    renderNow(
      reefSlots(today).find((s) => isRunning(s, now)) || null,
      bayLessons(today).filter((s) => isRunning(s, now)),
      now
    );
    renderTicker(openSessions(now, next));
    renderEvents(now);
    renderWeather(now);
  }

  // ---- data fetching -------------------------------------------------------
  async function loadSessions() {
    try {
      const res = await fetch(`${CONFIG.sessionsUrl}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
    } catch (e) {
      // Keep showing the last good data; the note above the spot counts says
      // how old it is. Never blank the wall.
      console.warn("sessions.json fetch failed:", e.message);
    }
  }

  async function loadEvents() {
    try {
      const res = await fetch(`${CONFIG.eventsUrl}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      eventsData = await res.json();
    } catch (e) {
      // Same policy as sessions: keep the last good list on screen.
      console.warn("events.json fetch failed:", e.message);
    }
  }

  // One icon per WMO weather code, in a 64x64 box: clear, partly cloudy,
  // overcast, fog/haze, rain (drizzle, showers, and the snow codes Tel Aviv
  // never sees) and thunderstorm — moon instead of sun at night. A dust
  // event is drawn as haze. Colours come from .i-* classes in style.css;
  // motion from .a-* classes (slow on purpose — a wall, not a screensaver).
  // Animated parts are wrapped in <g> so a CSS transform never overrides a
  // shape's own transform attribute, and rotations name their pivot in
  // user units instead of relying on transform-box (older TV browsers).
  const CLOUD = "M20 48A10 10 0 0 1 19.15 28.04A13 13 0 0 1 44.38 26.02A11 11 0 1 1 45 48Z";
  const MOON = "M38 14A18 18 0 1 0 50 40A15 15 0 0 1 38 14Z";
  function weatherIcon(code, day) {
    const cloud = (t, cls = "") =>
      `<g class="a-drift ${cls}"><path class="i-cloud ${cls}" d="${CLOUD}" transform="${t}"/></g>`;
    const sun = (x, y, r) => {
      let rays = "";
      for (let i = 0; i < 8; i++) {
        const c = Math.cos(i * Math.PI / 4), s = Math.sin(i * Math.PI / 4);
        rays += `M${(x + c * (r + 5)).toFixed(1)} ${(y + s * (r + 5)).toFixed(1)}` +
                `L${(x + c * (r + 11)).toFixed(1)} ${(y + s * (r + 11)).toFixed(1)}`;
      }
      return `<circle class="i-sun" cx="${x}" cy="${y}" r="${r}"/>` +
        `<path class="i-ray a-spin" style="transform-origin:${x}px ${y}px" d="${rays}"/>`;
    };
    const moon = (t, o) =>
      `<g class="a-rock" style="transform-origin:${o}px ${o}px"><path class="i-sun" d="${MOON}" transform="${t}"/></g>`;
    const drops = [22, 33, 44].map((x, i) =>
      `<path class="i-drop a-fall" style="animation-delay:-${i * 0.4}s" d="M${x} 47L${x - 3} 56"/>`).join("");
    let g;
    if (code <= 1) g = day ? sun(32, 32, 12) : moon("", 32);
    else if (code === 2) g = (day ? sun(23, 23, 9) : moon("translate(2 2) scale(.6)", 21)) + cloud("translate(5 7)");
    else if (code === 3) g = cloud("translate(12 -5) scale(.75)", "back") + cloud("translate(-3 6)");
    else if (code <= 48) g = cloud("translate(0 -8)") +
      '<path class="i-fog a-drift" d="M12 47H48"/><path class="i-fog a-drift back" d="M20 56H56"/>';
    else if (code >= 95) g = cloud("translate(0 -6)") + '<path class="i-bolt a-flash" d="M34 40L24 53H31L27 63L40 49H33Z"/>';
    else g = cloud("translate(0 -6)") + drops;
    return `<svg viewBox="0 0 64 64">${g}</svg>`;
  }

  // Small inline symbols for the wind and sun lines (24x24, sized in em).
  // The gusts flow faster the windier it is: ~5s a loop when calm, down
  // to 1s in a strong wind.
  function windIcon(kmh) {
    const dur = Math.max(1, 5.5 - Math.round(kmh) / 8).toFixed(1);
    return `<svg class="wx-sm" viewBox="0 0 24 24"><path class="i-wind a-flow" style="animation-duration:${dur}s" ` +
      `d="M2 9H13A3 3 0 1 0 10 6M2 13H18A3 3 0 1 1 15 16M2 17H9"/></svg>`;
  }
  // Half a sun on the horizon, rising or sinking behind it.
  function horizonIcon(rise) {
    return `<svg class="wx-sm" viewBox="0 0 24 24">` +
      `<clipPath id="wx-hz"><rect width="24" height="16"/></clipPath>` +
      `<g clip-path="url(#wx-hz)"><g class="${rise ? "a-rise" : "a-set"}">` +
      `<circle class="i-sun" cx="12" cy="16" r="4.5"/>` +
      `<path class="i-ray" d="M7.4 11.4L5.6 9.6M12 9.5V7M16.6 11.4L18.4 9.6"/></g></g>` +
      `<path class="i-hz" d="M2 16H22"/></svg>`;
  }

  async function loadWeather() {
    const get = async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    };
    try {
      const { latitude, longitude } = CONFIG.weather;
      const q = `latitude=${latitude}&longitude=${longitude}&timezone=auto`;
      const [f, air] = await Promise.all([
        get(`https://api.open-meteo.com/v1/forecast?${q}` +
          `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,uv_index,is_day` +
          `&daily=sunrise,sunset,precipitation_probability_max&forecast_days=2`),
        // Air quality only feeds the dust-haze note; never lose the
        // weather because this one call failed.
        get(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm10`)
          .catch(() => null),
      ]);
      // Sunrise/sunset come as local times with no offset, which older TV
      // browsers parse as UTC — pin them with the offset Open-Meteo reports.
      const at = (s) => new Date(Date.parse(s + "Z") - f.utc_offset_seconds * 1000);
      // Store raw values (WMO code, numbers) — render() words them in the
      // current language, so they follow language rotation.
      weather = {
        temp: f.current.temperature_2m,
        feels: f.current.apparent_temperature,
        wind: f.current.wind_speed_10m,
        uv: f.current.uv_index,
        code: f.current.weather_code,
        rain: f.daily.precipitation_probability_max[0],
        sunrise: f.daily.sunrise.map(at),
        sunset: f.daily.sunset.map(at),
        pm10: air ? air.current.pm10 : null,
      };
      // The icon doesn't depend on language, so it's drawn once per fetch.
      $("weather-icon").innerHTML = weatherIcon(
        weather.pm10 >= DUST_PM10 ? 45 : weather.code, f.current.is_day !== 0);
    } catch (e) {
      console.warn("weather fetch failed:", e.message);
    }
  }

  // Text is measured in two places (the headline and the ticker) and must be
  // measured again once the real fonts are in. Not awaited: a font that
  // never arrives must not hold up the wall.
  function loadFonts() {
    if (!document.fonts || !document.fonts.load) return;
    Promise.all(['400 20px "Early Bird"', '500 20px "Heebo"', '700 20px "Heebo"', '900 20px "Heebo"']
      .map((f) => document.fonts.load(f, "Aא")))
      .then(() => { fontsReady = true; }, (e) => console.warn("fonts failed:", e.message));
  }

  // ---- boot ----------------------------------------------------------------
  async function start() {
    sizeStage();
    loadFonts();
    // drawings that never change; the CSS moves them
    $("surf").innerHTML = waveSVG(14, true);
    ["left", "right"].forEach((side) => {
      $("nx-" + side).firstElementChild.innerHTML = waveSVG(5, true);
    });
    $("ride").innerHTML = `<div class="ride-all">${waveSVG(6)}</div>` +
      `<div class="ride-done">${waveSVG(6)}</div><div class="surfer">${SURFER}</div>`;
    $("wash").innerHTML = WASH_SVG;
    window.addEventListener("resize", sizeStage);

    const fsBtn = $("fs-toggle");
    if (fsBtn) fsBtn.addEventListener("click", toggleFullscreen);

    // Join the rotation already in progress — every TV that boots mid-cycle
    // lands on the same language, driven off the wall clock.
    applyLanguage(desiredLangIdx(new Date()));

    // Only the schedule is waited for. A weather service that hangs must not
    // leave the TV blank; its corner fills in when it answers.
    loadEvents();
    loadWeather();
    await loadSessions();
    render(new Date());
    setInterval(() => {
      // Re-check the stage size every tick, not just on resize — belt and
      // suspenders against embedded/kiosk browsers that resize the
      // viewport without firing a real `resize` event. Two property
      // writes; effectively free.
      sizeStage();
      const now = new Date();
      maybeSwitchLanguage(now);
      render(now);
    }, 1000);
    setInterval(tickEvents, (CONFIG.eventsRotateSeconds || 10) * 1000);
    setInterval(loadSessions, CONFIG.sessionsRefreshSeconds * 1000);
    setInterval(loadEvents, CONFIG.sessionsRefreshSeconds * 1000);
    setInterval(loadWeather, CONFIG.weather.refreshMinutes * 60 * 1000);
  }

  document.addEventListener("DOMContentLoaded", start);
})();
