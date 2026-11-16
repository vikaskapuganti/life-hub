// Life Hub - app screens and actions

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = () => Store.get();
const TASK_AREAS = ["General", "EduMoon", "Clients", "Coding", "Research", "Fitness"];
const STAGES = ["Topic", "Reading", "Survey", "Writing", "Review", "Submitted", "Published"];
const SECTION_STATUS = ["Not started", "Draft", "Done"];
const PROJECT_STATUS = { idea: "Idea", building: "Building", github: "On GitHub" };
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

let view = "today";
let locked = false;
const ui = { exercise: null };

/* ---------- small helpers ---------- */

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2600);
}

function save(msg) {
  Store.save();
  maintainFreezes();
  render();
  if (msg) toast(msg);
}

function fmtTime(secs) {
  secs = Math.round(secs || 0);
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
function pace(km, secs) { return km > 0 ? fmtTime(secs / km) + " /km" : "-"; }
function kg(w) { return w > 0 ? `${w} kg` : "Bodyweight"; }
function daysLabel(n) {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
function pct(a, b) { return b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0; }
function bar(p, cls = "") { return `<div class="bar ${cls}"><div style="width:${p}%"></div></div>`; }
function check(on, action, attrs = "") {
  return `<button class="check ${on ? "on" : ""}" data-action="${action}" ${attrs} aria-label="${on ? "Mark not done" : "Mark done"}"></button>`;
}
function byId(list, id) { return list.find(x => x.id === id); }
function removeById(list, id) { const i = list.findIndex(x => x.id === id); if (i >= 0) list.splice(i, 1); }

/* ---------- streaks ---------- */

function activeSet(d) {
  const s = new Set();
  for (const [date, m] of Object.entries(d.habitLog)) if (Object.values(m).some(Boolean)) s.add(date);
  d.tasks.forEach(t => t.done && s.add(t.done));
  d.fitness.sessions.forEach(x => s.add(x.date));
  d.fitness.runs.forEach(x => s.add(x.date));
  d.coding.sessions.forEach(x => s.add(x.date));
  return s;
}

function countBack(isDone, isSkip, start) {
  let n = 0, cur = start, guard = 0;
  while (guard++ < 4000) {
    if (isDone(cur)) n++;
    else if (!isSkip(cur)) break;
    cur = D.add(cur, -1);
  }
  return n;
}

function dayStreak(d) {
  const act = activeSet(d), t = D.today(), fr = new Set(d.streak.frozen);
  return countBack(x => act.has(x), x => fr.has(x), act.has(t) ? t : D.add(t, -1));
}

function habitDone(d, hid, date) { return !!(d.habitLog[date] && d.habitLog[date][hid]); }

function habitStreak(d, h) {
  const t = D.today(), fr = new Set(d.streak.frozen);
  return countBack(x => habitDone(d, h.id, x), x => fr.has(x), habitDone(d, h.id, t) ? t : D.add(t, -1));
}

function gymStreak(d) {
  const dates = new Set(d.fitness.sessions.map(s => s.date)), fr = new Set(d.streak.frozen), t = D.today();
  return countBack(x => dates.has(x), x => D.dow(x) === 0 || fr.has(x), dates.has(t) ? t : D.add(t, -1));
}

function maintainFreezes() {
  const d = S(), t = D.today(), n = dayStreak(d);
  if (n > 0 && n % 7 === 0 && d.streak.freezes < 2 && !d.streak.earned.includes(t) && activeSet(d).has(t)) {
    d.streak.freezes++;
    d.streak.earned.push(t);
    Store.save();
    toast(`${n}-day streak. You earned a streak freeze.`);
  }
}

function freezeOffer(d) {
  const t = D.today(), y = D.add(t, -1), act = activeSet(d), fr = d.streak.frozen;
  if (act.has(y) || fr.includes(y) || d.streak.freezes < 1) return null;
  const before = D.add(y, -1);
  if (!act.has(before) && !fr.includes(before)) return null;
  const saved = countBack(x => act.has(x), x => fr.includes(x) || x === y, y);
  return saved > 0 ? { date: y, saved } : null;
}

/* ---------- fitness helpers ---------- */

function splitFor(d, date) { return d.fitness.split[D.dow(date)]; }

function betterSet(a, b) {
  if (!b) return true;
  if (a.weight !== b.weight) return a.weight > b.weight;
  return a.reps > b.reps;
}

function exerciseStats(d) {
  const map = {};
  const sessions = [...d.fitness.sessions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const s of sessions) {
    for (const e of s.exercises || []) {
      const key = e.name.trim().toLowerCase();
      if (!key) continue;
      const m = map[key] || (map[key] = { key, name: e.name.trim(), entries: [] });
      m.entries.push({ date: s.date, weight: e.weight, reps: e.reps, pr: e.pr });
    }
  }
  for (const m of Object.values(map)) {
    m.best = m.entries.reduce((b, x) => (betterSet(x, b) ? x : b), null);
    m.last = m.entries[m.entries.length - 1];
  }
  return map;
}

function bestRun(d, km) {
  const runs = d.fitness.runs.filter(r => Math.abs(r.km - km) <= 0.15);
  return runs.reduce((b, r) => (!b || r.secs < b.secs ? r : b), null);
}

function chart(points, unit) {
  if (points.length < 2) return `<p class="empty small">Log this a few more times to see a chart.</p>`;
  const W = 320, H = 130, P = 26;
  const ys = points.map(p => p.y);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (min === max) { min -= 1; max += 1; }
  const x = i => P + (i * (W - 2 * P)) / (points.length - 1);
  const y = v => H - P - ((v - min) * (H - 2 * P)) / (max - min);
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(" ");
  const dots = points.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="3" fill="#3f4fbf"/>`).join("");
  const first = points[0], last = points[points.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Progress chart">
    <polyline points="${line}" fill="none" stroke="#3f4fbf" stroke-width="2"/>${dots}
    <text x="${P}" y="${H - 6}" font-size="10" fill="#6b6a64">${esc(first.label)}</text>
    <text x="${W - P}" y="${H - 6}" font-size="10" fill="#6b6a64" text-anchor="end">${esc(last.label)}</text>
    <text x="${x(points.length - 1).toFixed(1)}" y="${(y(last.y) - 8).toFixed(1)}" font-size="11" fill="#1f1e1b" text-anchor="end">${esc(last.y)} ${esc(unit)}</text>
  </svg>`;
}

/* ---------- views ---------- */

function viewToday(d) {
  const t = D.today(), hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const split = splitFor(d, t);
  const offer = freezeOffer(d);
  const open = d.tasks.filter(x => !x.done).sort((a, b) => (a.created < b.created ? -1 : 1));
  const doneToday = d.tasks.filter(x => x.done === t);
  const habitsDone = d.habits.filter(h => habitDone(d, h.id, t)).length;
  const sessionsToday = d.fitness.sessions.filter(s => s.date === t);
  const runsToday = d.fitness.runs.filter(r => r.date === t);
  const races = d.fitness.races.filter(r => r.date >= t && !r.registered);
  const g = d.research.goal, gDone = g.items.filter(i => i.done).length;
  const pendingNotes = d.edumoon.notes.filter(n => !n.settled).length;

  return `
  <section class="hero">
    <div><h1>${greet}, Vikas</h1><p class="muted">${esc(D.long(t))}</p></div>
    <div class="stats">
      <div class="stat"><b>${dayStreak(d)}</b><span>day streak</span></div>
      <div class="stat"><b>${d.streak.freezes}</b><span>streak freezes</span></div>
      <div class="stat"><b>${gymStreak(d)}</b><span>gym streak</span></div>
    </div>
  </section>

  ${offer ? `<div class="notice blue"><span>You missed yesterday. Use a streak freeze to keep your ${offer.saved}-day streak?</span>
    <button class="btn small primary" data-action="use-freeze" data-date="${offer.date}">Use a freeze</button></div>` : ""}
  ${races.map(r => `<div class="notice amber"><span>Register for the ${esc(r.name)} on ${esc(D.nice(r.date))} - ${daysLabel(D.diff(r.date, t))}</span>
    <button class="btn small" data-action="race-registered" data-id="${r.id}">Mark registered</button></div>`).join("")}

  <div class="grid">
    <div class="card">
      <div class="card-head"><h2>Tasks</h2><span class="pill">${open.length} open</span></div>
      <form data-form="add-task" class="row" style="margin-bottom:8px">
        <input class="grow" name="title" placeholder="Add a task" autocomplete="off" required>
        <select name="area">${TASK_AREAS.map(a => `<option>${a}</option>`).join("")}</select>
        <button class="btn primary">Add</button>
      </form>
      <ul class="list">
        ${open.map(x => {
          const age = D.diff(t, x.created);
          return `<li>${check(false, "toggle-task", `data-id="${x.id}"`)}
            <div class="grow"><div class="title">${esc(x.title)}</div>
            <div class="meta">${esc(x.area)}${age > 0 ? ` - carried over ${age} day${age > 1 ? "s" : ""}` : ""}</div></div>
            <button class="btn ghost small" data-action="delete-task" data-id="${x.id}" aria-label="Delete task">Delete</button></li>`;
        }).join("") || `<li class="empty">Nothing open. Add what you need to do today.</li>`}
        ${doneToday.map(x => `<li class="done">${check(true, "toggle-task", `data-id="${x.id}"`)}<div class="grow"><div class="title">${esc(x.title)}</div><div class="meta">${esc(x.area)} - done today</div></div></li>`).join("")}
      </ul>
    </div>

    <div class="card">
      <div class="card-head"><h2>Habits</h2><span class="pill ${habitsDone === d.habits.length && d.habits.length ? "green" : ""}">${habitsDone}/${d.habits.length} today</span></div>
      <ul class="list">
        ${d.habits.map(h => {
          const on = habitDone(d, h.id, t), n = habitStreak(d, h);
          return `<li>${check(on, "toggle-habit", `data-id="${h.id}" data-date="${t}"`)}
            <div class="grow"><div class="title">${esc(h.name)}</div><div class="meta">${n} day streak</div></div></li>`;
        }).join("") || `<li class="empty">No habits yet.</li>`}
      </ul>
      <p class="small" style="margin-top:8px"><a href="#habits">Manage habits</a></p>
    </div>

    <div class="card">
      <div class="card-head"><h2>Fitness</h2><span class="pill blue">Today: ${esc(split)}</span></div>
      ${sessionsToday.length
        ? sessionsToday.map(s => `<p>Gym logged: ${esc(s.label)} - ${s.type === "metcon" ? `${s.minutes} min, effort ${s.effort}/5` : s.exercises.length ? `${s.exercises.length} exercise${s.exercises.length === 1 ? "" : "s"}` : "done"}</p>`).join("")
        : split === "Rest" ? `<p class="muted">Rest day. Your gym streak is safe.</p>` : `<p class="muted">Gym not logged yet.</p>`}
      ${runsToday.map(r => `<p>Run: ${r.km} km in ${fmtTime(r.secs)} (${r.where})</p>`).join("")}
      <div class="row" style="margin-top:8px">
        <button class="btn primary" data-action="log-workout">${sessionsToday.length ? "Log another workout" : "Log workout"}</button>
        <button class="btn" data-action="log-run">Log run</button>
        <button class="btn" data-action="quick-gym">Just tick gym done</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>Research</h2><span class="pill">${esc(STAGES[d.research.stage])}</span></div>
      <p>${esc(g.title)} by ${esc(D.nice(g.due))} - ${daysLabel(D.diff(g.due, t))}</p>
      ${bar(pct(gDone, g.items.length))}
      <p class="small muted" style="margin-top:6px">${gDone} of ${g.items.length} steps done. <a href="#research">Open research</a></p>
    </div>
  </div>

  <div class="tiles">
    <a class="tile linked" href="#edumoon"><b>EduMoon</b><span>${pendingNotes} pending note${pendingNotes === 1 ? "" : "s"}</span></a>
    <button class="tile linked" data-action="open-mysocial"><b>Social media</b><span>Opens MySocial</span></button>
    <a class="tile" href="#coding"><b>Coding</b><span>Course ${d.coding.course.percent}% - ${esc(d.coding.course.section || "")}</span></a>
    <a class="tile" href="#research"><b>Research</b><span>Stage: ${esc(STAGES[d.research.stage])}</span></a>
    <a class="tile" href="#fitness"><b>Fitness</b><span>Today: ${esc(split)}</span></a>
    <a class="tile" href="#habits"><b>Habits</b><span>${habitsDone}/${d.habits.length} done today</span></a>
  </div>`;
}

function viewEdumoon(d) {
  const pending = d.edumoon.notes.filter(n => !n.settled).sort((a, b) => (a.created < b.created ? 1 : -1));
  const settled = d.edumoon.notes.filter(n => n.settled).sort((a, b) => (a.settled < b.settled ? 1 : -1));
  return `
  <section class="hero">
    <div><h1>EduMoon</h1><p class="muted">Private notes. Only you see these, not the team.</p></div>
    <button class="btn primary" data-action="open-portal">Open team portal</button>
  </section>
  <div class="card">
    <h2>Pending things</h2>
    <form data-form="add-note" class="stack">
      <textarea name="text" placeholder="Note it down: anything EduMoon that is pending" required></textarea>
      <button class="btn primary">Add note</button>
    </form>
    <ul class="list">
      ${pending.map(n => `<li>${check(false, "settle-note", `data-id="${n.id}"`)}
        <div class="grow"><div class="title">${esc(n.text)}</div><div class="meta">Noted ${esc(D.nice(n.created))}</div></div>
        <button class="btn ghost small" data-action="delete-note" data-id="${n.id}">Delete</button></li>`).join("") || `<li class="empty">Nothing pending.</li>`}
    </ul>
    ${settled.length ? `<details><summary>Settled (${settled.length})</summary><ul class="list">
      ${settled.slice(0, 30).map(n => `<li class="done">${check(true, "settle-note", `data-id="${n.id}"`)}
        <div class="grow"><div class="title">${esc(n.text)}</div><div class="meta">Settled ${esc(D.nice(n.settled))}</div></div>
        <button class="btn ghost small" data-action="delete-note" data-id="${n.id}">Delete</button></li>`).join("")}
    </ul></details>` : ""}
  </div>`;
}

function viewCoding(d) {
  const c = d.coding, t = D.today(), ws = D.weekStart(t);
  const weekMins = c.sessions.filter(s => s.date >= ws).reduce((a, s) => a + s.mins, 0);
  const recent = [...c.sessions].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8);
  const dsaDone = c.dsa.topics.filter(x => x.done).length;
  const onGit = c.projects.filter(p => p.status === "github").length;
  return `
  <section class="hero">
    <div><h1>Coding</h1><p class="muted">Course, GitHub projects and DSA</p></div>
    <div class="stats">
      <div class="stat"><b>${weekMins}</b><span>minutes this week</span></div>
      <div class="stat"><b>${onGit}</b><span>projects on GitHub</span></div>
    </div>
  </section>
  <div class="split">
    <div class="card">
      <h2>Course</h2>
      <p>${esc(c.course.name)}</p>
      <label class="field">Current section<input data-change="course-section" value="${esc(c.course.section)}" placeholder="For example: JavaScript basics"></label>
      <label class="field">Progress: ${c.course.percent}%<input type="range" min="0" max="100" step="1" data-change="course-percent" value="${c.course.percent}"></label>
      ${bar(c.course.percent)}
    </div>
    <div class="card">
      <h2>Log a coding session</h2>
      <form data-form="add-coding" class="stack">
        <div class="row"><input type="number" name="mins" min="1" placeholder="Min" required> <input class="grow" name="what" placeholder="What did you do?"></div>
        <button class="btn primary">Save session</button>
      </form>
      <p class="small muted">Saving a session also ticks your coding habit for today.</p>
      <ul class="list">${recent.map(s => `<li><div class="grow"><div class="title">${s.mins} min${s.what ? ` - ${esc(s.what)}` : ""}</div><div class="meta">${esc(D.nice(s.date))}</div></div>
        <button class="btn ghost small" data-action="delete-coding" data-id="${s.id}">Delete</button></li>`).join("") || `<li class="empty">No sessions yet.</li>`}</ul>
    </div>
  </div>
  <div class="card">
    <div class="card-head"><h2>GitHub projects</h2><span class="muted small">Tap a status to change it</span></div>
    <ul class="list">
      ${c.projects.map(p => `<li><div class="grow"><div class="title">${esc(p.name)}</div>
        ${p.link ? `<div class="meta"><a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.link)}</a></div>` : ""}</div>
        <button class="pill ${p.status === "github" ? "green" : p.status === "building" ? "blue" : ""}" data-action="cycle-project" data-id="${p.id}">${PROJECT_STATUS[p.status]}</button>
        <button class="btn ghost small" data-action="edit-project-link" data-id="${p.id}">Link</button>
        <button class="btn ghost small" data-action="delete-project" data-id="${p.id}">Delete</button></li>`).join("")}
    </ul>
    <form data-form="add-project" class="row" style="margin-top:10px">
      <input class="grow" name="name" placeholder="New project name" required>
      <select name="status"><option value="idea">Idea</option><option value="building">Building</option><option value="github">On GitHub</option></select>
      <button class="btn primary">Add</button>
    </form>
  </div>
  <div class="card">
    <div class="card-head"><h2>DSA</h2><span class="pill">${dsaDone}/${c.dsa.topics.length} topics</span></div>
    <p>${esc(c.dsa.goal)} - target ${esc(D.nice(c.dsa.target))} (${daysLabel(D.diff(c.dsa.target, t))})</p>
    ${bar(pct(dsaDone, c.dsa.topics.length), "green")}
    <label class="field" style="margin-top:10px">Target date<input type="date" data-change="dsa-target" value="${esc(c.dsa.target)}"></label>
    <ul class="list">
      ${c.dsa.topics.map(x => `<li class="${x.done ? "done" : ""}">${check(x.done, "toggle-dsa", `data-id="${x.id}"`)}<div class="grow title">${esc(x.name)}</div>
        <button class="btn ghost small" data-action="delete-dsa" data-id="${x.id}">Delete</button></li>`).join("")}
    </ul>
    <form data-form="add-dsa" class="row" style="margin-top:10px"><input class="grow" name="name" placeholder="Add a topic" required><button class="btn">Add</button></form>
  </div>`;
}

function viewResearch(d) {
  const r = d.research, t = D.today(), g = r.goal;
  const gDone = g.items.filter(i => i.done).length;
  const responses = r.survey.colleges.reduce((a, c) => a + c.count, 0);
  return `
  <section class="hero">
    <div><h1>Research</h1><p class="muted">Solo paper, aiming for IEEE. Then the PhD.</p></div>
  </section>
  <div class="card">
    <h2>Paper stage</h2>
    <div class="stages">${STAGES.map((s, i) => `<button class="stage ${i < r.stage ? "past" : i === r.stage ? "current" : ""}" data-action="set-stage" data-i="${i}">${s}</button>`).join("")}</div>
  </div>
  <div class="split">
    <div class="card">
      <div class="card-head"><h2>${esc(g.title)}</h2><span class="pill amber">Due ${esc(D.nice(g.due))}, ${daysLabel(D.diff(g.due, t))}</span></div>
      ${bar(pct(gDone, g.items.length))}
      <ul class="list" style="margin-top:6px">
        ${g.items.map(i => `<li class="${i.done ? "done" : ""}">${check(i.done, "toggle-goal", `data-id="${i.id}"`)}<div class="grow title">${esc(i.text)}</div></li>`).join("")}
      </ul>
      <p class="small muted">Papers in your reading list: ${r.readings.length} of 5</p>
      ${gDone === g.items.length && r.stage === 0 ? `<div class="notice green" style="margin-top:8px"><span>All done. Move the paper to Reading?</span><button class="btn small primary" data-action="set-stage" data-i="1">Move to Reading</button></div>` : ""}
    </div>
    <div class="card">
      <h2>Topic and question</h2>
      <form data-form="save-topic" class="stack">
        <label class="field">Topic<input name="topic" value="${esc(r.topic)}"></label>
        <label class="field">Research question<textarea name="question" placeholder="For example: How do college students in Andhra Pradesh use AI tools for studying and career planning?">${esc(r.question)}</textarea></label>
        <button class="btn primary">Save</button>
      </form>
    </div>
  </div>
  <div class="card">
    <div class="card-head"><h2>Reading list</h2><span class="pill">${r.readings.length} papers</span></div>
    <form data-form="add-reading" class="stack">
      <div class="row"><input class="grow" name="title" placeholder="Paper title" required><input class="grow" name="link" placeholder="Link (optional)"></div>
      <input name="note" placeholder="One line: what you took from it" style="width:100%">
      <button class="btn primary">Add paper</button>
    </form>
    <ul class="list">${r.readings.map(x => `<li><div class="grow"><div class="title">${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title)}</div>
      ${x.note ? `<div class="meta">${esc(x.note)}</div>` : ""}</div>
      <button class="btn ghost small" data-action="delete-reading" data-id="${x.id}">Delete</button></li>`).join("") || `<li class="empty">No papers yet.</li>`}</ul>
  </div>
  <div class="split">
    <div class="card">
      <div class="card-head"><h2>Survey (through EduMoon)</h2><span class="pill">${responses}/${r.survey.target}</span></div>
      ${bar(pct(responses, r.survey.target), "green")}
      <label class="field" style="margin-top:10px">Target responses<input type="number" min="1" data-change="survey-target" value="${r.survey.target}"></label>
      <ul class="list">${r.survey.colleges.map(c => `<li><div class="grow title">${esc(c.name)}</div>
        <button class="btn small" data-action="survey-inc" data-id="${c.id}" data-n="-1" aria-label="Minus">-</button>
        <input type="number" min="0" value="${c.count}" data-change="survey-count" data-id="${c.id}" style="width:72px">
        <button class="btn small" data-action="survey-inc" data-id="${c.id}" data-n="1" aria-label="Plus">+</button>
        <button class="btn ghost small" data-action="delete-college" data-id="${c.id}">Delete</button></li>`).join("") || `<li class="empty">Add colleges as responses come in.</li>`}</ul>
      <form data-form="add-college" class="row" style="margin-top:10px"><input class="grow" name="name" placeholder="College name" required><input type="number" name="count" min="0" placeholder="Count"><button class="btn">Add</button></form>
    </div>
    <div class="card">
      <h2>Writing progress</h2>
      <ul class="list">${r.sections.map(s => `<li><div class="grow title">${esc(s.name)}</div>
        <button class="pill ${s.status === 2 ? "green" : s.status === 1 ? "blue" : ""}" data-action="cycle-section" data-id="${s.id}">${SECTION_STATUS[s.status]}</button></li>`).join("")}</ul>
    </div>
  </div>
  <div class="card">
    <div class="card-head"><h2>PhD shortlist (Ireland)</h2><span class="pill">${r.phd.length}</span></div>
    ${r.phd.length ? `<div class="scroll-x"><table class="table"><thead><tr><th>University</th><th>Type</th><th>Cost</th><th>Mode</th><th>Deadline</th><th>They ask for</th><th></th></tr></thead><tbody>
      ${r.phd.map(p => `<tr><td>${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.uni)}</a>` : esc(p.uni)}</td><td>${esc(p.type)}</td><td>${esc(p.cost)}</td><td>${esc(p.mode)}</td>
        <td>${p.deadline ? esc(D.nice(p.deadline)) : "-"}</td><td>${esc(p.needs)}</td><td><button class="btn ghost small" data-action="delete-phd" data-id="${p.id}">Delete</button></td></tr>`).join("")}
    </tbody></table></div>` : `<p class="empty">No universities yet.</p>`}
    <form data-form="add-phd" class="stack" style="margin-top:10px">
      <div class="row"><input class="grow" name="uni" placeholder="University" required>
        <select name="type"><option>PhD</option><option>DBA</option></select>
        <select name="mode"><option>Part-time</option><option>Full-time</option></select></div>
      <div class="row"><input class="grow" name="cost" placeholder="Cost (for example: EUR 6,000 a year)"><input type="date" name="deadline"></div>
      <div class="row"><input class="grow" name="needs" placeholder="What they ask for (papers, proposal...)"><input class="grow" name="link" placeholder="Link (optional)"></div>
      <button class="btn primary">Add university</button>
    </form>
  </div>`;
}

function viewFitness(d) {
  const f = d.fitness, t = D.today(), ws = D.weekStart(t);
  const weekRuns = f.runs.filter(r => r.date >= ws && r.date <= t);
  const weekKm = weekRuns.reduce((a, r) => a + r.km, 0);
  const stats = exerciseStats(d);
  const exList = Object.values(stats).sort((a, b) => (a.last.date < b.last.date ? 1 : -1));
  const sel = ui.exercise && stats[ui.exercise];
  const recent = [...f.sessions].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10);
  const runs = [...f.runs].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10);
  const bw = [...f.bodyweight].sort((a, b) => (a.date < b.date ? -1 : 1));
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => D.add(ws, i));

  return `
  <section class="hero">
    <div><h1>Fitness</h1><p class="muted">Today: ${esc(splitFor(d, t))}</p></div>
    <div class="stats">
      <div class="stat"><b>${gymStreak(d)}</b><span>gym streak</span></div>
      <div class="stat"><b>${weekRuns.length}</b><span>runs this week</span></div>
      <div class="stat"><b>${Math.round(weekKm * 10) / 10}</b><span>km this week</span></div>
    </div>
  </section>

  <div class="card">
    <div class="card-head"><h2>This week</h2>
      <div class="row"><button class="btn primary small" data-action="log-workout">Log workout</button><button class="btn small" data-action="log-run">Log run</button></div></div>
    <div class="week">${days.map(x => {
      const gym = f.sessions.some(s => s.date === x), run = f.runs.some(r => r.date === x);
      return `<div class="day ${x === t ? "today" : ""} ${gym ? "done" : ""}"><b>${DAY_SHORT[D.dow(x)]}</b><span class="lbl">${esc(splitFor(d, x))}</span>
        ${gym ? `<span class="mark">Gym</span>` : ""}${run ? `<span class="mark">Run</span>` : ""}</div>`;
    }).join("")}</div>
  </div>

  <div class="split">
    <div class="card">
      <h2>Races</h2>
      <ul class="list">${[...f.races].sort((a, b) => (a.date < b.date ? -1 : 1)).map(r => {
        const n = D.diff(r.date, t);
        return `<li><div class="grow"><div class="title">${esc(r.name)} - ${esc(D.nice(r.date))}</div>
          <div class="meta">${r.resultSecs ? `Finished in ${fmtTime(r.resultSecs)} (${pace(r.km, r.resultSecs)})` : daysLabel(n)}</div></div>
          ${n < 0 || r.resultSecs ? `<button class="btn small" data-action="race-result" data-id="${r.id}">${r.resultSecs ? "Edit time" : "Add time"}</button>` : ""}
          <button class="pill ${r.registered ? "green" : "amber"}" data-action="race-toggle-reg" data-id="${r.id}">${r.registered ? "Registered" : "Not registered"}</button></li>`;
      }).join("")}</ul>
      <form data-form="add-race" class="row" style="margin-top:10px">
        <input class="grow" name="name" placeholder="Race name" required><input type="number" name="km" step="0.1" min="0.1" placeholder="km" required><input type="date" name="date" required>
        <button class="btn">Add</button>
      </form>
    </div>
    <div class="card">
      <h2>Goal ladder</h2>
      <div class="ladder">${f.ladder.map((s, i) => `${i ? `<span class="arrow">-&gt;</span>` : ""}<button class="pill ${s.done ? "green" : ""}" data-action="toggle-ladder" data-id="${s.id}">${esc(s.name)}</button>`).join("")}</div>
      <h3>Best times</h3>
      <ul class="list">${[[5, "5K"], [10, "10K"], [21.1, "Half marathon"]].map(([km, name]) => {
        const b = bestRun(d, km);
        return `<li><div class="grow title">${name}</div><span class="${b ? "" : "muted"}">${b ? `${fmtTime(b.secs)} <span class="muted small">(${esc(D.nice(b.date))})</span>` : "Not yet"}</span></li>`;
      }).join("")}</ul>
    </div>
  </div>

  <div class="split">
    <div class="card">
      <div class="card-head"><h2>Exercises and PRs</h2><span class="pill">${exList.length}</span></div>
      ${sel ? `<div class="notice blue" style="display:block">
          <div class="row" style="justify-content:space-between"><b>${esc(sel.name)}</b><button class="btn small" data-action="close-exercise">Close</button></div>
          <p class="small" style="margin-top:4px">Best: ${kg(sel.best.weight)} x ${sel.best.reps} - logged ${sel.entries.length} time${sel.entries.length === 1 ? "" : "s"}</p>
          ${chart(sel.entries.map(e => ({ label: D.nice(e.date), y: e.weight })), "kg")}
          <ul class="list small">${[...sel.entries].reverse().slice(0, 8).map(e => `<li><div class="grow">${esc(D.nice(e.date))}</div><span>${kg(e.weight)} x ${e.reps}${e.pr ? ` <span class="pill green">PR</span>` : ""}</span></li>`).join("")}</ul>
        </div>` : ""}
      <ul class="list">${exList.map(m => `<li><div class="grow"><a href="#" data-action="open-exercise" data-key="${esc(m.key)}" class="title">${esc(m.name)}</a>
        <div class="meta">Last: ${kg(m.last.weight)} x ${m.last.reps}, ${esc(D.nice(m.last.date))}</div></div>
        <span class="pill green">Best ${kg(m.best.weight)} x ${m.best.reps}</span></li>`).join("") || `<li class="empty">Your exercises show up here after your first workout.</li>`}</ul>
    </div>
    <div class="card">
      <h2>Recent workouts</h2>
      <ul class="list">${recent.map(s => `<li><div class="grow"><div class="title">${esc(s.label)} - ${esc(D.nice(s.date))}</div>
        <div class="meta">${s.type === "metcon" ? `${s.minutes ? `${s.minutes} min, ` : ""}effort ${s.effort}/5` : s.exercises.length ? s.exercises.map(e => `${esc(e.name)} ${kg(e.weight)} x ${e.reps}${e.pr ? " (PR)" : ""}`).join(", ") : "Gym done"}${s.note ? ` - ${esc(s.note)}` : ""}</div></div>
        <button class="btn ghost small" data-action="delete-session" data-id="${s.id}">Delete</button></li>`).join("") || `<li class="empty">No workouts yet.</li>`}</ul>
    </div>
  </div>

  <div class="split">
    <div class="card">
      <h2>Run log</h2>
      <ul class="list">${runs.map(r => `<li><div class="grow"><div class="title">${r.km} km in ${fmtTime(r.secs)} <span class="muted small">${pace(r.km, r.secs)}</span></div>
        <div class="meta">${esc(D.nice(r.date))} - ${r.where === "treadmill" ? "Treadmill" : "Outdoor"}${r.note ? ` - ${esc(r.note)}` : ""}</div></div>
        <button class="btn ghost small" data-action="delete-run" data-id="${r.id}">Delete</button></li>`).join("") || `<li class="empty">No runs yet.</li>`}</ul>
    </div>
    <div class="card">
      <h2>Body weight (optional, weekly)</h2>
      <form data-form="add-bodyweight" class="row"><input type="number" name="kg" step="0.1" min="20" placeholder="kg" required><input type="date" name="date" value="${t}"><button class="btn">Save</button></form>
      ${bw.length ? `<p class="small" style="margin-top:8px">Latest: ${bw[bw.length - 1].kg} kg on ${esc(D.nice(bw[bw.length - 1].date))}</p>${chart(bw.slice(-12).map(b => ({ label: D.nice(b.date), y: b.kg })), "kg")}` : `<p class="empty">No entries yet.</p>`}
    </div>
  </div>`;
}

function viewHabits(d) {
  const t = D.today(), days = [6, 5, 4, 3, 2, 1, 0].map(i => D.add(t, -i));
  return `
  <section class="hero"><div><h1>Habits</h1><p class="muted">Tap a box to tick any of the last 7 days.</p></div>
    <div class="stats"><div class="stat"><b>${dayStreak(d)}</b><span>day streak</span></div><div class="stat"><b>${d.streak.freezes}/2</b><span>streak freezes</span></div></div></section>
  <div class="card">
    <ul class="list">${d.habits.map(h => `<li><div class="grow"><div class="title">${esc(h.name)}</div><div class="meta">${habitStreak(d, h)} day streak</div></div>
      <div class="dots">${days.map(x => `<button class="dot ${habitDone(d, h.id, x) ? "on" : d.streak.frozen.includes(x) ? "frozen" : ""}" data-action="toggle-habit" data-id="${h.id}" data-date="${x}" title="${esc(D.nice(x))}">${DAY_SHORT[D.dow(x)][0]}</button>`).join("")}</div>
      <button class="btn ghost small" data-action="delete-habit" data-id="${h.id}">Delete</button></li>`).join("") || `<li class="empty">No habits yet.</li>`}</ul>
    <form data-form="add-habit" class="row" style="margin-top:10px"><input class="grow" name="name" placeholder="New habit, for example: Read 10 pages" required><button class="btn primary">Add habit</button></form>
  </div>
  <div class="card">
    <h2>How streaks work</h2>
    <p class="small">Your day streak grows on every day you do something: tick a habit, finish a task, log a workout, run or coding session. Unfinished tasks carry over to the next day until they are done.</p>
    <p class="small">You earn a streak freeze every 7 days in a row (up to 2). If you miss a day, the Today page offers to use one so your streak survives. Frozen days show in blue. Sunday never breaks the gym streak.</p>
  </div>`;
}

function viewSettings(d) {
  const cloud = Cloud.configured();
  return `
  <section class="hero"><div><h1>Settings</h1></div></section>
  <div class="card">
    <h2>App links</h2>
    <form data-form="save-links" class="stack">
      <label class="field">EduMoon team portal link<input name="portalUrl" value="${esc(d.settings.portalUrl)}" placeholder="https://..."></label>
      <label class="field">MySocial link<input name="mysocialUrl" value="${esc(d.settings.mysocialUrl)}" placeholder="https://..."></label>
      <button class="btn primary">Save links</button>
    </form>
  </div>
  <div class="card">
    <h2>Account and sync</h2>
    ${cloud
      ? `<p>Logged in as ${esc(Cloud.user ? Cloud.user.email : "")}. Your data syncs to your phone and laptop.</p><button class="btn" data-action="logout">Log out</button>`
      : `<p>Right now your data is saved on this device only. To log in and sync between phone and laptop, add your Supabase details to js/config.js (steps in README.md).</p>`}
  </div>
  <div class="card">
    <h2>Backup</h2>
    <p class="small muted">Download a copy of all your data, or restore from a copy.</p>
    <div class="row"><button class="btn" data-action="export">Download backup</button>
      <label class="btn">Restore from backup<input type="file" accept="application/json" data-change="import" hidden></label></div>
  </div>`;
}

function viewLogin() {
  return `<div class="card login">
    <h1>Life Hub</h1><p class="muted">Private. Log in to continue.</p>
    <form data-form="login" class="stack" style="margin-top:12px">
      <label class="field">Email<input type="email" name="email" required autocomplete="email"></label>
      <label class="field">Password<input type="password" name="password" required autocomplete="current-password"></label>
      <p class="small" id="login-error" style="color:var(--red)"></p>
      <button class="btn primary" style="width:100%">Log in</button>
    </form></div>`;
}

const VIEWS = { today: viewToday, edumoon: viewEdumoon, coding: viewCoding, research: viewResearch, fitness: viewFitness, habits: viewHabits, settings: viewSettings };

function render() {
  if (locked) {
    document.body.classList.add("locked");
    $("#view").innerHTML = viewLogin();
    return;
  }
  document.body.classList.remove("locked");
  $("#view").innerHTML = VIEWS[view](S());
  document.querySelectorAll("[data-nav]").forEach(a => a.classList.toggle("active", a.dataset.nav === view));
}

function route() {
  const v = location.hash.slice(1);
  view = VIEWS[v] ? v : "today";
}

/* ---------- modals ---------- */

function openModal(html) {
  $("#modal-root").innerHTML = `<div class="modal-back" data-action="modal-back"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const first = $("#modal-root input:not([type=date]):not([type=hidden]), #modal-root textarea");
  if (first) first.focus();
}
function closeModal() { $("#modal-root").innerHTML = ""; }

function lastTime(name) {
  const key = name.trim().toLowerCase();
  if (!key) return "";
  const m = exerciseStats(S())[key];
  if (!m) return "First time logging this one.";
  const ago = D.diff(D.today(), m.last.date);
  return `Last time (${ago === 0 ? "today" : daysLabel(-ago)}): ${kg(m.last.weight)} x ${m.last.reps}. Best: ${kg(m.best.weight)} x ${m.best.reps}.`;
}

function exRow() {
  return `<div class="ex-row">
    <input class="ex-name" list="ex-names" placeholder="Exercise" autocomplete="off">
    <input class="ex-weight" type="number" step="0.5" min="0" placeholder="kg">
    <input class="ex-reps" type="number" step="1" min="0" placeholder="reps">
    <button type="button" class="btn ghost small" data-action="remove-ex-row" aria-label="Remove">x</button>
    <div class="hint"></div></div>`;
}

function openWorkout(date, label) {
  const d = S();
  date = date || D.today();
  label = label || splitFor(d, date);
  if (label === "Rest") label = "Other";
  const labels = [...new Set(Object.values(d.fitness.split).filter(x => x !== "Rest")), "Other"];
  const metcon = label === "Metcon";
  const names = Object.values(exerciseStats(d)).map(m => m.name);
  openModal(`
    <div class="modal-head"><h2>Log workout</h2><button class="btn ghost" data-action="close-modal">Close</button></div>
    <form data-form="save-workout" data-type="${metcon ? "metcon" : "weights"}">
      <div class="row" style="margin-bottom:12px">
        <input type="date" name="date" value="${date}" required>
        <select name="label" data-change="workout-label">${labels.map(l => `<option ${l === label ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
      </div>
      ${metcon ? `
        <label class="field">How long (minutes)<input type="number" name="minutes" min="1" placeholder="45"></label>
        <p class="small muted" style="margin-bottom:6px">How hard did it feel?</p>
        <div class="effort" style="margin-bottom:12px">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${n === 3 ? "on" : ""}" data-action="pick-effort" data-n="${n}">${n}</button>`).join("")}</div>
        <input type="hidden" name="effort" value="3">
      ` : `
        <p class="small muted" style="margin-bottom:8px">Your best set for each exercise.</p>
        <datalist id="ex-names">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
        <div id="ex-rows">${exRow()}${exRow()}${exRow()}</div>
        <button type="button" class="btn small" data-action="add-ex-row" style="margin-bottom:12px">Add exercise</button>
      `}
      <label class="field">Note (optional)<input name="note" placeholder="${metcon ? "For example: lots of burpees" : "For example: felt strong"}"></label>
      <p class="small" id="form-error" style="color:var(--red)"></p>
      <button class="btn primary" style="width:100%">Save workout</button>
    </form>`);
}

function openRun() {
  openModal(`
    <div class="modal-head"><h2>Log run</h2><button class="btn ghost" data-action="close-modal">Close</button></div>
    <form data-form="save-run" class="stack">
      <div class="row"><input type="date" name="date" value="${D.today()}" required>
        <select name="where"><option value="treadmill">Treadmill</option><option value="outdoor">Outdoor</option></select></div>
      <div class="row">
        <label class="field">Distance (km)<input type="number" name="km" step="0.01" min="0.1" required placeholder="5"></label>
        <label class="field">Minutes<input type="number" name="min" min="0" placeholder="30"></label>
        <label class="field">Seconds<input type="number" name="sec" min="0" max="59" placeholder="0"></label>
      </div>
      <input name="note" placeholder="Note (optional)" style="width:100%">
      <p class="small" id="form-error" style="color:var(--red)"></p>
      <button class="btn primary" style="width:100%">Save run</button>
    </form>`);
}

function openRaceResult(race) {
  const m = race.resultSecs ? Math.floor(race.resultSecs / 60) : "", s = race.resultSecs ? race.resultSecs % 60 : "";
  openModal(`
    <div class="modal-head"><h2>${esc(race.name)} time</h2><button class="btn ghost" data-action="close-modal">Close</button></div>
    <form data-form="save-race-result" data-id="${race.id}" class="stack">
      <div class="row"><label class="field">Minutes<input type="number" name="min" min="0" value="${m}" required></label>
        <label class="field">Seconds<input type="number" name="sec" min="0" max="59" value="${s}"></label></div>
      <p class="small muted">Saving also adds this to your run log.</p>
      <button class="btn primary" style="width:100%">Save time</button>
    </form>`);
}

/* ---------- actions ---------- */

function toggleHabit(d, hid, date) {
  d.habitLog[date] = d.habitLog[date] || {};
  if (d.habitLog[date][hid]) delete d.habitLog[date][hid];
  else d.habitLog[date][hid] = true;
}

const actions = {
  "toggle-task": el => { const x = byId(S().tasks, el.dataset.id); if (x) { x.done = x.done ? null : D.today(); save(x.done ? "Task done" : ""); } },
  "delete-task": el => { removeById(S().tasks, el.dataset.id); save(); },
  "toggle-habit": el => { toggleHabit(S(), el.dataset.id, el.dataset.date); save(); },
  "delete-habit": el => {
    if (!confirm("Delete this habit and its history?")) return;
    const d = S(); removeById(d.habits, el.dataset.id);
    Object.values(d.habitLog).forEach(m => delete m[el.dataset.id]);
    save();
  },
  "use-freeze": el => {
    const d = S();
    if (d.streak.freezes < 1) return;
    d.streak.freezes--; d.streak.frozen.push(el.dataset.date);
    save("Streak freeze used. Your streak is safe.");
  },
  "race-registered": el => { const r = byId(S().fitness.races, el.dataset.id); if (r) { r.registered = true; save("Marked registered"); } },
  "race-toggle-reg": el => { const r = byId(S().fitness.races, el.dataset.id); if (r) { r.registered = !r.registered; save(); } },
  "race-result": el => { const r = byId(S().fitness.races, el.dataset.id); if (r) openRaceResult(r); },
  "open-mysocial": (el, e) => { e.preventDefault(); openLink(S().settings.mysocialUrl, "MySocial"); },
  "open-portal": () => openLink(S().settings.portalUrl, "team portal"),
  "settle-note": el => { const n = byId(S().edumoon.notes, el.dataset.id); if (n) { n.settled = n.settled ? null : D.today(); save(n.settled ? "Marked settled" : ""); } },
  "delete-note": el => { removeById(S().edumoon.notes, el.dataset.id); save(); },
  "delete-coding": el => { removeById(S().coding.sessions, el.dataset.id); save(); },
  "cycle-project": el => {
    const p = byId(S().coding.projects, el.dataset.id); if (!p) return;
    const order = ["idea", "building", "github"];
    p.status = order[(order.indexOf(p.status) + 1) % order.length];
    save();
  },
  "edit-project-link": el => {
    const p = byId(S().coding.projects, el.dataset.id); if (!p) return;
    const link = prompt("GitHub or live link for " + p.name, p.link || "");
    if (link !== null) { p.link = link.trim(); save(); }
  },
  "delete-project": el => { if (confirm("Delete this project?")) { removeById(S().coding.projects, el.dataset.id); save(); } },
  "toggle-dsa": el => { const x = byId(S().coding.dsa.topics, el.dataset.id); if (x) { x.done = !x.done; save(); } },
  "delete-dsa": el => { removeById(S().coding.dsa.topics, el.dataset.id); save(); },
  "set-stage": el => { S().research.stage = Number(el.dataset.i); save(); },
  "toggle-goal": el => { const x = byId(S().research.goal.items, el.dataset.id); if (x) { x.done = !x.done; save(); } },
  "delete-reading": el => { removeById(S().research.readings, el.dataset.id); save(); },
  "survey-inc": el => { const c = byId(S().research.survey.colleges, el.dataset.id); if (c) { c.count = Math.max(0, c.count + Number(el.dataset.n)); save(); } },
  "delete-college": el => { removeById(S().research.survey.colleges, el.dataset.id); save(); },
  "cycle-section": el => { const s = byId(S().research.sections, el.dataset.id); if (s) { s.status = (s.status + 1) % 3; save(); } },
  "delete-phd": el => { removeById(S().research.phd, el.dataset.id); save(); },
  "log-workout": () => openWorkout(),
  "log-run": () => openRun(),
  "quick-gym": () => {
    const d = S(), t = D.today();
    if (d.fitness.sessions.some(s => s.date === t)) { toast("Gym is already logged for today"); return; }
    const label = splitFor(d, t) === "Rest" ? "Other" : splitFor(d, t);
    d.fitness.sessions.push({ id: Store.uid(), date: t, label, type: label === "Metcon" ? "metcon" : "weights", exercises: [], minutes: 0, effort: 3, note: "" });
    save("Gym done");
  },
  "toggle-ladder": el => { const s = byId(S().fitness.ladder, el.dataset.id); if (s) { s.done = !s.done; save(); } },
  "open-exercise": (el, e) => { e.preventDefault(); ui.exercise = el.dataset.key; render(); },
  "close-exercise": () => { ui.exercise = null; render(); },
  "delete-session": el => { if (confirm("Delete this workout?")) { removeById(S().fitness.sessions, el.dataset.id); save(); } },
  "delete-run": el => { if (confirm("Delete this run?")) { removeById(S().fitness.runs, el.dataset.id); save(); } },
  "add-ex-row": () => { $("#ex-rows").insertAdjacentHTML("beforeend", exRow()); const rows = document.querySelectorAll(".ex-name"); rows[rows.length - 1].focus(); },
  "remove-ex-row": el => el.closest(".ex-row").remove(),
  "pick-effort": el => {
    el.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === el));
    el.closest("form").elements.effort.value = el.dataset.n;
  },
  "close-modal": () => closeModal(),
  "modal-back": (el, e) => { if (e.target === el) closeModal(); },
  "logout": async () => { await Cloud.logout(); locked = true; render(); },
  "export": () => {
    const blob = new Blob([JSON.stringify(S(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `life-hub-backup-${D.today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
};

function openLink(url, name) {
  if (url) window.open(url, "_blank", "noopener");
  else { toast(`Add the ${name} link in Settings first`); location.hash = "settings"; }
}

const forms = {
  "add-task": f => {
    const title = f.title.value.trim(); if (!title) return;
    S().tasks.push({ id: Store.uid(), title, area: f.area.value, created: D.today(), done: null });
    save();
    setTimeout(() => { const i = document.querySelector('[data-form="add-task"] input'); if (i) i.focus(); }, 0);
  },
  "add-note": f => {
    const text = f.text.value.trim(); if (!text) return;
    S().edumoon.notes.push({ id: Store.uid(), text, created: D.today(), settled: null });
    save("Noted");
  },
  "add-coding": f => {
    const d = S(), mins = parseInt(f.mins.value, 10); if (!(mins > 0)) return;
    d.coding.sessions.push({ id: Store.uid(), date: D.today(), mins, what: f.what.value.trim() });
    const h = d.habits.find(x => x.id === "h-code");
    if (h && !habitDone(d, h.id, D.today())) toggleHabit(d, h.id, D.today());
    save("Coding session saved");
  },
  "add-project": f => { S().coding.projects.push({ id: Store.uid(), name: f.name.value.trim(), status: f.status.value, link: "" }); save(); },
  "add-dsa": f => { S().coding.dsa.topics.push({ id: Store.uid(), name: f.name.value.trim(), done: false }); save(); },
  "save-topic": f => { const r = S().research; r.topic = f.topic.value.trim(); r.question = f.question.value.trim(); save("Saved"); },
  "add-reading": f => { S().research.readings.push({ id: Store.uid(), title: f.title.value.trim(), link: f.link.value.trim(), note: f.note.value.trim() }); save("Paper added"); },
  "add-college": f => { S().research.survey.colleges.push({ id: Store.uid(), name: f.name.value.trim(), count: Math.max(0, parseInt(f.count.value, 10) || 0) }); save(); },
  "add-phd": f => {
    S().research.phd.push({ id: Store.uid(), uni: f.uni.value.trim(), type: f.type.value, mode: f.mode.value, cost: f.cost.value.trim(), deadline: f.deadline.value, needs: f.needs.value.trim(), link: f.link.value.trim() });
    save("Added to shortlist");
  },
  "add-habit": f => { S().habits.push({ id: Store.uid(), name: f.name.value.trim(), created: D.today() }); save("Habit added"); },
  "add-race": f => {
    S().fitness.races.push({ id: Store.uid(), name: f.name.value.trim(), km: parseFloat(f.km.value), date: f.date.value, registered: false, resultSecs: null });
    save("Race added");
  },
  "add-bodyweight": f => {
    const d = S(), date = f.date.value || D.today(), w = parseFloat(f.kg.value); if (!(w > 0)) return;
    removeById(d.fitness.bodyweight, (d.fitness.bodyweight.find(b => b.date === date) || {}).id);
    d.fitness.bodyweight.push({ id: Store.uid(), date, kg: w });
    save("Saved");
  },
  "save-links": f => { const s = S().settings; s.portalUrl = f.portalUrl.value.trim(); s.mysocialUrl = f.mysocialUrl.value.trim(); save("Links saved"); },
  "save-workout": f => {
    const d = S(), date = f.date.value || D.today(), label = f.label.value, note = f.note.value.trim();
    const err = $("#form-error");
    if (f.dataset.type === "metcon") {
      d.fitness.sessions.push({ id: Store.uid(), date, label, type: "metcon", exercises: [], minutes: parseInt(f.minutes.value, 10) || 0, effort: parseInt(f.effort.value, 10) || 3, note });
      closeModal(); save("Workout saved");
      return;
    }
    const rows = [...document.querySelectorAll(".ex-row")].map(r => ({
      name: r.querySelector(".ex-name").value.trim(),
      weight: parseFloat(r.querySelector(".ex-weight").value) || 0,
      reps: parseInt(r.querySelector(".ex-reps").value, 10) || 0
    })).filter(r => r.name);
    if (!rows.length) { err.textContent = "Add at least one exercise, or use Just tick gym done."; return; }
    const stats = exerciseStats(d), prs = [];
    for (const r of rows) {
      const m = stats[r.name.toLowerCase()];
      r.pr = !!(m && betterSet(r, m.best));
      if (r.pr) prs.push(`${r.name} ${kg(r.weight)} x ${r.reps}`);
    }
    d.fitness.sessions.push({ id: Store.uid(), date, label, type: "weights", exercises: rows, minutes: 0, effort: 0, note });
    closeModal();
    save(prs.length ? `New PR: ${prs.join(", ")}` : "Workout saved");
  },
  "save-run": f => {
    const km = parseFloat(f.km.value), secs = (parseInt(f.min.value, 10) || 0) * 60 + (parseInt(f.sec.value, 10) || 0);
    if (!(km > 0) || !(secs > 0)) { $("#form-error").textContent = "Enter the distance and your time."; return; }
    S().fitness.runs.push({ id: Store.uid(), date: f.date.value || D.today(), km, secs, where: f.where.value, note: f.note.value.trim() });
    closeModal(); save(`Run saved: ${pace(km, secs)}`);
  },
  "save-race-result": f => {
    const d = S(), r = byId(d.fitness.races, f.dataset.id); if (!r) return;
    const secs = (parseInt(f.min.value, 10) || 0) * 60 + (parseInt(f.sec.value, 10) || 0); if (!(secs > 0)) return;
    const first = !r.resultSecs;
    r.resultSecs = secs;
    if (first) d.fitness.runs.push({ id: Store.uid(), date: r.date, km: r.km, secs, where: "outdoor", note: r.name });
    const step = d.fitness.ladder.find(s => s.name === "10K");
    if (step && r.km === 10) step.done = true;
    closeModal(); save("Race time saved");
  },
  "login": async f => {
    const err = $("#login-error");
    err.textContent = "";
    try {
      await Cloud.login(f.email.value.trim(), f.password.value);
      await Cloud.syncOnLogin();
      locked = false;
      render();
    } catch (e) {
      err.textContent = "Could not log in. Check your email and password.";
    }
  }
};

const changes = {
  "course-section": el => { S().coding.course.section = el.value.trim(); save(); },
  "course-percent": el => { S().coding.course.percent = Number(el.value); save(); },
  "dsa-target": el => { if (el.value) { S().coding.dsa.target = el.value; save(); } },
  "survey-target": el => { const n = parseInt(el.value, 10); if (n > 0) { S().research.survey.target = n; save(); } },
  "survey-count": el => { const c = byId(S().research.survey.colleges, el.dataset.id); if (c) { c.count = Math.max(0, parseInt(el.value, 10) || 0); save(); } },
  "workout-label": el => { const f = el.closest("form"); openWorkout(f.date.value, el.value); },
  "import": el => {
    const file = el.files && el.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !data.fitness || !data.habits) throw new Error("bad file");
        if (!confirm("Replace all current data with this backup?")) return;
        Store.replace(data); Store.save(); render(); toast("Backup restored");
      } catch (e) { toast("That file is not a Life Hub backup"); }
    };
    reader.readAsText(file);
  }
};

document.addEventListener("click", e => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});
document.addEventListener("submit", e => {
  const f = e.target.closest("form[data-form]");
  if (!f) return;
  e.preventDefault();
  const fn = forms[f.dataset.form];
  if (fn) fn(f, e);
});
document.addEventListener("change", e => {
  const el = e.target.closest("[data-change]");
  if (el && changes[el.dataset.change]) changes[el.dataset.change](el, e);
});
document.addEventListener("input", e => {
  if (e.target.classList.contains("ex-name")) {
    const hint = e.target.closest(".ex-row").querySelector(".hint");
    hint.textContent = lastTime(e.target.value);
  }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
window.addEventListener("hashchange", () => { route(); closeModal(); render(); window.scrollTo(0, 0); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && !locked && !$("#modal-root").innerHTML) render(); });

async function boot() {
  Store.load();
  Store.onSave(() => Cloud.schedulePush());
  route();
  let res = { mode: "local" };
  try { res = await Cloud.init(); } catch (e) { res = { mode: "local" }; }
  if (res.mode === "cloud" && !res.user) { locked = true; render(); return; }
  if (res.mode === "cloud") {
    try { await Cloud.syncOnLogin(); } catch (e) { toast("Could not sync. Working offline for now."); }
  }
  maintainFreezes();
  render();
}

boot();
