const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const res = await fetch(path, { credentials: "include", ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

async function bootLogin() {
  try {
    const me = await api("/api/admin/me");
    if (me.success) { location.replace("/admin/admin-dashboard.html"); return; }
  } catch {}
  const status = await api("/api/admin/status");
  $("setupCard").hidden = !status.setup_required;
  $("loginCard").hidden = status.setup_required;
}

const setupForm = $("setupForm");
if (setupForm) setupForm.addEventListener("submit", async (e) => {
  e.preventDefault(); const msg = $("setupMessage"); msg.textContent = "Creating...";
  try { await api("/api/admin/setup", { method: "POST", body: JSON.stringify({ username: $("setupUsername").value, password: $("setupPassword").value }) }); location.reload(); }
  catch (err) { msg.textContent = err.message; }
});

const loginForm = $("loginForm");
if (loginForm) loginForm.addEventListener("submit", async (e) => {
  e.preventDefault(); const msg = $("loginMessage"); msg.textContent = "Signing in...";
  try { await api("/api/admin/login", { method: "POST", body: JSON.stringify({ username: $("username").value, password: $("password").value }) }); location.replace("/admin/admin-dashboard.html"); }
  catch (err) { msg.textContent = err.message; }
});

const logoutBtn = $("logoutBtn");
if (logoutBtn) {
  (async () => { try { const me = await api("/api/admin/me"); $("adminName").textContent = me.user.username; $("welcomeText").textContent = `Signed in as ${me.user.username}. Your admin session is active.`; } catch { location.replace("/admin/"); } })();
  logoutBtn.addEventListener("click", async () => { await api("/api/admin/logout", { method: "POST", body: "{}" }); location.replace("/admin/"); });
}

if (setupForm) bootLogin();
