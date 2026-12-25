// Login and saving. The key below is Supabase's public key: it opens nothing without the owner's login.
(() => {
  const URL_ = 'https://pbvhuedyxxikfeqtgney.supabase.co', KEY = 'sb_publishable_4kAtQYEZYwanQzUPYX0bIg_BaEAgBMI';
  const sb = supabase.createClient(URL_, KEY, { auth: { storageKey: 'vikas-life-plan', detectSessionInUrl: false } });
  const $ = i => document.getElementById(i);
  const code = (location.hash.match(/^#setup=([0-9a-f]{32})$/) || [])[1];
  if (code) history.replaceState(null, '', location.pathname);
  // the setup link tapped while the page is already open
  addEventListener('hashchange', () => { if (/^#setup=/.test(location.hash)) location.reload(); });

  const css = document.createElement('style');
  css.textContent = `#login{position:fixed;inset:0;z-index:99;overflow:auto;background:var(--pur);display:grid;place-items:center;padding:20px}#login[hidden]{display:none}#login form{background:#fff;border-radius:24px;padding:24px;width:100%;max-width:400px;display:grid;gap:14px}#login h1{font-size:30px;margin:0}#login p{margin:0}#login label{display:grid;gap:6px;font-weight:700}#login input{font:inherit;padding:12px;border:2px solid #DAD4F2;border-radius:12px;width:100%}#login button{font:inherit;text-align:center;font-weight:700;min-height:48px;border:0;border-radius:12px;background:var(--ink);color:#fff;cursor:pointer}#login button:disabled{opacity:.6}#lerr{color:var(--red);font-weight:700}#out{display:block;margin:8px auto 24px;font:inherit;background:none;border:0;color:var(--soft);text-decoration:underline;min-height:44px;cursor:pointer}`;
  document.head.append(css);

  let D = null, writes = 0, turn = 0, started = false;
  const subs = {};
  const emit = c => subs[c] && subs[c]({ metadata: { fromCache: false }, docs: Object.entries(D[c] || {}).map(([id, d]) => ({ id, data: () => d })) });

  async function load() {
    const me = ++turn, all = {};
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('docs').select('col,id,data').order('col').order('id').range(from, from + 999);
      if (error) throw error;
      data.forEach(r => (all[r.col] ||= {})[r.id] = r.data);
      if (data.length < 1000) break;
    }
    if (me !== turn || writes) return;
    D = all; Object.keys(subs).forEach(emit);
  }
  let t; const soon = () => { clearTimeout(t); t = setTimeout(() => load().catch(() => {}), 250); };
  async function write(run) {
    writes++; turn++;
    try { const { error } = await run(); if (error) throw error; }
    finally { writes--; if (!writes) soon(); }
  }
  const db = {
    collection: c => ({ onSnapshot(f) { subs[c] = f; emit(c); } }),
    doc(path) {
      const [col, id] = path.split('/'), patch = v => write(() => sb.rpc('merge_doc', { p_col: col, p_id: id, p_patch: v }));
      return { set: patch, update: patch, delete: () => write(() => sb.from('docs').delete().eq('col', col).eq('id', id)) };
    }
  };

  let ready; const opened = new Promise(r => ready = r);
  async function enter() {
    await load();
    if (!D || !Object.keys(D).length) throw Error('empty');
    $('login').hidden = true;
    if (started) return; started = true;
    sb.channel('docs').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, soon).subscribe();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
    addEventListener('online', soon);
    const b = document.createElement('button'); b.id = 'out'; b.textContent = 'Sign out';
    b.onclick = async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); };
    $('m').after(b); ready(db);
  }

  function form() {
    const box = document.createElement('div'); box.id = 'login';
    box.innerHTML = `<form><h1>Vikas Life Plan</h1><p>${code ? 'Choose the email and password you will use to open your plan.' : 'Sign in to open your plan. First time here? Open the setup link from Claude first.'}</p><label>Email<input id="lmail" type="email" autocomplete="username" required></label><label>Password<input id="lpass" type="password" autocomplete="${code ? 'new-password' : 'current-password'}" minlength="8" required></label>${code ? '<p>Use at least 8 characters.</p>' : ''}<p id="lerr" role="alert" hidden></p><button>${code ? 'Save password and open' : 'Sign in'}</button></form>`;
    document.body.append(box);
    let made = !code;
    box.firstChild.onsubmit = async e => {
      e.preventDefault();
      const email = $('lmail').value.trim(), password = $('lpass').value, b = box.querySelector('button'), err = m => { $('lerr').textContent = m; $('lerr').hidden = false; };
      $('lerr').hidden = true; b.disabled = true;
      try {
        if (!made) {
          const r = await fetch(URL_ + '/functions/v1/setup', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ code, email, password }) });
          if (!r.ok) { const k = (await r.json().catch(() => ({}))).error; return err(k === 'code' ? 'This setup link was already used or is too old. Ask Claude for a new one.' : k === 'password' ? 'Choose a longer or stronger password.' : k === 'email' ? 'Check the email address.' : 'That did not work. Try again in a minute.'); }
          made = true;
        }
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return err(error.status === 400 ? 'Wrong email or password.' : 'Could not sign in. Check your internet and try again.');
        await enter();
      } catch (x) { err(x.message === 'empty' ? 'This account cannot open the plan.' : 'Could not load your plan. Check your internet and try again.'); }
      finally { b.disabled = false; }
    };
  }

  window.claude = { use: async n => n === 'db' ? opened : null };
  (async () => {
    form();
    const { data } = await sb.auth.getSession();
    if (data.session && !code) { $('login').hidden = true; try { await enter(); } catch { $('login').hidden = false; } }
  })();
})();
