const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  let res;

  try {
    res = await fetch(path, {
      credentials: "include",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
  } catch (err) {
    throw new Error("Network error: " + (err?.message || "Could not connect to the server."));
  }

  const raw = await res.text();
  let data = {};

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error(`Server returned HTTP ${res.status} with an invalid response.`);
  }

  if (!res.ok) {
    throw new Error(data.error || data.message || `Server returned HTTP ${res.status}.`);
  }

  return data;
}

async function bootLogin() {
  const setupCard = $("setupCard");
  const loginCard = $("loginCard");

  try {
    const me = await api("/api/admin/me");
    if (me.success) {
      location.replace("/admin/admin-dashboard.html");
      return;
    }
  } catch (_) {
    // Not logged in; continue to login/setup detection.
  }

  try {
    const status = await api("/api/admin/status");

    if (setupCard) setupCard.hidden = !status.setup_required;
    if (loginCard) loginCard.hidden = status.setup_required;
  } catch (err) {
    if ($("loginMessage")) $("loginMessage").textContent = err.message;
    if (setupCard) setupCard.hidden = true;
    if (loginCard) loginCard.hidden = false;
  }
}

const setupForm = $("setupForm");

if (setupForm) {
  setupForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const msg = $("setupMessage");
    if (msg) msg.textContent = "Creating...";

    try {
      await api("/api/admin/setup", {
        method: "POST",
        body: JSON.stringify({
          username: $("setupUsername").value.trim(),
          password: $("setupPassword").value
        })
      });

      if (msg) msg.textContent = "Admin created. Reloading...";
      location.reload();
    } catch (err) {
      if (msg) msg.textContent = err.message;
    }
  });
}

const loginForm = $("loginForm");

if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const msg = $("loginMessage");
    const button = loginForm.querySelector("button");

    if (msg) msg.textContent = "Signing in...";
    if (button) button.disabled = true;

    try {
      const result = await api("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({
          username: $("username").value.trim(),
          password: $("password").value
        })
      });

      if (!result.success) {
        throw new Error(result.error || "Login failed.");
      }

      if (msg) msg.textContent = "Login successful. Opening dashboard...";
      location.replace("/admin/admin-dashboard.html");
    } catch (err) {
      if (msg) msg.textContent = err.message;
    } finally {
      if (button) button.disabled = false;
    }
  });
}

const logoutBtn = $("logoutBtn");

if (logoutBtn) {
  (async () => {
    try {
      const me = await api("/api/admin/me");

      if ($("adminName")) $("adminName").textContent = me.user.username;
      if ($("welcomeText")) {
        $("welcomeText").textContent =
          `Signed in as ${me.user.username}. Your admin session is active.`;
      }
    } catch (_) {
      location.replace("/admin/");
    }
  })();

  logoutBtn.addEventListener("click", async () => {
    try {
      await api("/api/admin/logout", {
        method: "POST",
        body: "{}"
      });
    } finally {
      location.replace("/admin/");
    }
  });
}

if (setupForm || loginForm) {
  bootLogin();
}
