// Life Hub - data layer
// Everything is saved in the browser (localStorage). When you are logged in,
// it is also synced to Supabase (see cloud.js).

const D = {
  fmt(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${dd}`;
  },
  today() { return D.fmt(new Date()); },
  parse(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); },
  add(s, n) { const d = D.parse(s); d.setDate(d.getDate() + n); return D.fmt(d); },
  diff(a, b) { return Math.round((D.parse(a) - D.parse(b)) / 86400000); },
  dow(s) { return D.parse(s).getDay(); },
  nice(s) { return D.parse(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" }); },
  long(s) { return D.parse(s).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }); },
  weekStart(s) { const dow = D.dow(s); return D.add(s, dow === 0 ? -6 : 1 - dow); }
};

const Store = (() => {
  const KEY = "lifehub-data-v1";
  let data = null;
  const listeners = [];

  function uid() {
    return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function seed() {
    const t = D.today();
    const projects = [
      ["CGPA calculator", "github"], ["Bill splitter", "github"], ["EMI calculator", "github"],
      ["Expense tracker", "github"], ["Typing speed test", "github"], ["Habit tracker with streaks", "github"],
      ["Pomodoro focus timer", "building"], ["Attendance tracker (Can I bunk?)", "idea"],
      ["Portfolio maker for students", "idea"]
    ].map(([name, status]) => ({ id: uid(), name, status, link: "" }));
    const dsaTopics = [
      "Arrays", "Strings", "Hashing", "Two pointers", "Sliding window", "Stacks and queues",
      "Linked lists", "Recursion", "Binary search", "Sorting", "Trees", "Graphs basics",
      "Dynamic programming basics"
    ].map(name => ({ id: uid(), name, done: false }));
    return {
      version: 1,
      createdAt: t,
      updatedAt: null,
      settings: { portalUrl: "", mysocialUrl: "" },
      tasks: [],
      habits: [
        { id: "h-client", name: "Client work (5 min minimum)", created: t },
        { id: "h-code", name: "Coding (20 min)", created: t }
      ],
      habitLog: {},
      streak: { freezes: 2, frozen: [], earned: [] },
      edumoon: { notes: [] },
      coding: {
        course: { name: "Complete Full-Stack Web Development Bootcamp (Angela Yu)", section: "CSS", percent: 0 },
        sessions: [],
        projects,
        dsa: { goal: "Teach a paid 2-hour DSA workshop", target: "2026-12-15", topics: dsaTopics }
      },
      research: {
        topic: "How students use AI tools for study and careers",
        question: "",
        stage: 0,
        goal: {
          title: "Start the paper",
          due: "2026-11-30",
          items: [
            { id: uid(), text: "Confirm the topic", done: false },
            { id: uid(), text: "Write one clear research question", done: false },
            { id: uid(), text: "Read 5 papers and add them to the reading list", done: false },
            { id: uid(), text: "Draft the survey questions", done: false }
          ]
        },
        readings: [],
        survey: { target: 300, colleges: [] },
        sections: ["Abstract", "Introduction", "Literature review", "Method", "Results", "Conclusion"]
          .map(name => ({ id: uid(), name, status: 0 })),
        phd: []
      },
      fitness: {
        split: { 1: "Legs", 2: "Chest and shoulders", 3: "Metcon", 4: "Arms and lats", 5: "Abs", 6: "Metcon", 0: "Rest" },
        sessions: [],
        runs: [
          { id: uid(), date: "2026-09-30", km: 5, secs: 1800, where: "outdoor", note: "First 5K, late September" }
        ],
        races: [
          { id: uid(), name: "10K race", date: "2026-11-28", km: 10, registered: false, resultSecs: null },
          { id: uid(), name: "10K race", date: "2026-12-03", km: 10, registered: false, resultSecs: null }
        ],
        ladder: [
          { id: uid(), name: "5K", done: true },
          { id: uid(), name: "10K", done: false },
          { id: uid(), name: "Half marathon (21K)", done: false },
          { id: uid(), name: "HYROX", done: false },
          { id: uid(), name: "Ironman", done: false }
        ],
        bodyweight: []
      }
    };
  }

  function migrate(d) {
    const s = seed();
    for (const k of Object.keys(s)) if (d[k] === undefined) d[k] = s[k];
    return d;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      data = raw ? migrate(JSON.parse(raw)) : seed();
    } catch (e) {
      data = seed();
    }
    return data;
  }

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable */ }
  }

  function save() {
    data.updatedAt = new Date().toISOString();
    persist();
    listeners.forEach(f => f(data));
  }

  function replace(d) {
    data = migrate(d);
    persist();
  }

  return { load, save, replace, get: () => data, uid, onSave: f => listeners.push(f), seed };
})();
