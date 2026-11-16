// Life Hub - login and sync with Supabase
// Only used when supabaseUrl and supabaseAnonKey are filled in js/config.js.

const Cloud = (() => {
  const TABLE = "life_hub";
  let client = null;
  let user = null;
  let timer = null;

  function configured() {
    const c = window.HUB_CONFIG || {};
    return !!(c.supabaseUrl && c.supabaseAnonKey && window.supabase);
  }

  function setStatus(text) {
    const el = document.getElementById("sync-status");
    if (el) el.textContent = text;
  }

  async function init() {
    if (!configured()) { setStatus("This device only"); return { mode: "local" }; }
    client = window.supabase.createClient(HUB_CONFIG.supabaseUrl, HUB_CONFIG.supabaseAnonKey);
    const { data } = await client.auth.getSession();
    user = data && data.session ? data.session.user : null;
    return { mode: "cloud", user };
  }

  async function login(email, password) {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user;
    return user;
  }

  async function logout() {
    if (client) await client.auth.signOut();
    user = null;
  }

  async function pull() {
    const { data, error } = await client.from(TABLE).select("data, updated_at").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function push() {
    if (!client || !user) return;
    setStatus("Saving...");
    const { error } = await client.from(TABLE).upsert({
      user_id: user.id,
      data: Store.get(),
      updated_at: new Date().toISOString()
    });
    setStatus(error ? "Not synced - check connection" : "Synced");
  }

  function schedulePush() {
    if (!client || !user) return;
    clearTimeout(timer);
    timer = setTimeout(push, 800);
  }

  async function syncOnLogin() {
    setStatus("Syncing...");
    const remote = await pull();
    const local = Store.get();
    if (remote && remote.data) {
      const r = remote.data;
      if (!local.updatedAt || (r.updatedAt && r.updatedAt > local.updatedAt)) {
        Store.replace(r);
        setStatus("Synced");
      } else {
        await push();
      }
    } else {
      await push();
    }
  }

  return {
    configured, init, login, logout, syncOnLogin, schedulePush,
    get user() { return user; }
  };
})();
