const $ = id => document.getElementById(id);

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
  } catch (e) {
    throw new Error(
      "Network error: " + (e?.message || "Could not connect to the server.")
    );
  }

  const raw = await res.text();
  let data = {};

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error(
      `Server returned HTTP ${res.status} with an invalid response.`
    );
  }

  if (!res.ok) {
    throw new Error(
      data.error ||
      data.message ||
      `Server returned HTTP ${res.status}.`
    );
  }

  return data;
}

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    }[char])
  );
}

/* =========================
   LOGIN / SETUP
========================= */

async function bootLogin() {
  const setupCard = $("setupCard");
  const loginCard = $("loginCard");

  try {
    const me = await api("/api/admin/me");

    if (me.success) {
      location.replace("/admin/admin-dashboard.html");
      return;
    }
  } catch {}

  try {
    const status = await api("/api/admin/status");

    if (setupCard) {
      setupCard.hidden = !status.setup_required;
    }

    if (loginCard) {
      loginCard.hidden = status.setup_required;
    }
  } catch (e) {
    if ($("loginMessage")) {
      $("loginMessage").textContent = e.message;
    }

    if (setupCard) setupCard.hidden = true;
    if (loginCard) loginCard.hidden = false;
  }
}

/* =========================
   USERS
========================= */

async function loadUsers() {
  const body = $("usersTableBody") || $("usersBody");

  if (!body) return;

  body.innerHTML = `
    <tr>
      <td colspan="7" class="empty-users">
        Loading users...
      </td>
    </tr>
  `;

  try {
    const search =
      $("userSearch")?.value.trim() || "";

    const status =
      $("userStatusFilter")?.value ||
      $("userStatus")?.value ||
      "all";

    const query =
      `?search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`;

    const data = await api(`/api/admin/users${query}`);

    if ($("userCount")) {
      $("userCount").textContent = data.total ?? 0;
    }

    if (!data.users || !data.users.length) {
      body.innerHTML = `
        <tr>
          <td colspan="7" class="empty-users">
            No users found yet.
          </td>
        </tr>
      `;
      return;
    }

    body.innerHTML = data.users.map(user => `
      <tr>
        <td>#${user.id}</td>

        <td>
          <strong>${escapeHtml(user.username)}</strong>
          <small>
            ${escapeHtml(user.referral_code || "")}
          </small>
        </td>

        <td>
          ${escapeHtml(user.email || "—")}
          <small>
            ${escapeHtml(user.phone || "")}
          </small>
        </td>

        <td>
          ${Number(user.balance || 0).toFixed(2)}
        </td>

        <td>
          ${escapeHtml(user.vip_plan || "None")}
        </td>

        <td>
          <span class="badge ${
            user.status === "active" ? "ok" : "warn"
          }">
            ${escapeHtml(user.status)}
          </span>
        </td>

        <td>
          <button
            class="table-btn"
            data-view="${user.id}"
            type="button"
          >
            View
          </button>
        </td>
      </tr>
    `).join("");

    body.querySelectorAll("[data-view]").forEach(button => {
      button.addEventListener("click", () => {
        showUser(Number(button.dataset.view));
      });
    });

  } catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="7" class="empty-users">
          Could not load users.
        </td>
      </tr>
    `;

    const message = $("usersMessage");

    if (message) {
      message.textContent = error.message;
      message.classList.remove("hidden");
    }
  }
}

/* =========================
   USER DETAILS
========================= */

async function showUser(id) {
  try {
    const data = await api(`/api/admin/users/${id}`);
    const user = data.user;

    const usersSection = $("usersSection");
    const detailsSection =
      $("userDetailsSection") ||
      $("userDetailSection");

    const detailsBox =
      $("userDetails") ||
      $("userDetail");

    if (usersSection) {
      usersSection.hidden = true;
    }

    if (detailsSection) {
      detailsSection.hidden = false;
    }

    if (!detailsBox) return;

    detailsBox.innerHTML = `
      <div class="detail-card">
        <span>User ID</span>
        <strong>#${user.id}</strong>
      </div>

      <div class="detail-card">
        <span>Username</span>
        <strong>${escapeHtml(user.username)}</strong>
      </div>

      <div class="detail-card">
        <span>Email</span>
        <strong>${escapeHtml(user.email || "—")}</strong>
      </div>

      <div class="detail-card">
        <span>Phone</span>
        <strong>${escapeHtml(user.phone || "—")}</strong>
      </div>

      <div class="detail-card">
        <span>Balance</span>
        <strong>${Number(user.balance || 0).toFixed(2)}</strong>
      </div>

      <div class="detail-card">
        <span>VIP Plan</span>
        <strong>${escapeHtml(user.vip_plan || "None")}</strong>
      </div>

      <div class="detail-card">
        <span>Referral Code</span>
        <strong>${escapeHtml(user.referral_code || "—")}</strong>
      </div>

      <div class="detail-card">
        <span>Referred By</span>
        <strong>${user.referred_by ?? "—"}</strong>
      </div>

      <div class="detail-card">
        <span>Status</span>
        <strong>${escapeHtml(user.status)}</strong>
      </div>

      <div class="detail-card">
        <span>Created</span>
        <strong>${escapeHtml(user.created_at || "—")}</strong>
      </div>

      <div class="detail-card">
        <span>Last Login</span>
        <strong>${escapeHtml(user.last_login_at || "Never")}</strong>
      </div>

      <div class="detail-actions">
        <button
          id="toggleUserStatus"
          class="small-btn"
          type="button"
        >
          ${user.status === "active"
            ? "Suspend User"
            : "Activate User"}
        </button>
      </div>
    `;

    const toggleButton = $("toggleUserStatus");

    if (toggleButton) {
      toggleButton.addEventListener("click", async () => {

        const nextStatus =
          user.status === "active"
            ? "suspended"
            : "active";

        const action =
          nextStatus === "suspended"
            ? "Suspend"
            : "Activate";

        if (!confirm(`${action} this user?`)) {
          return;
        }

        try {
          await api(
            `/api/admin/users/${id}/status`,
            {
              method: "POST",
              body: JSON.stringify({
                status: nextStatus
              })
            }
          );

          await showUser(id);

        } catch (error) {
          alert(error.message);
        }
      });
    }

  } catch (error) {
    alert(error.message);
  }
}

/* =========================
   SETUP FORM
========================= */

const setupForm = $("setupForm");

if (setupForm) {
  setupForm.onsubmit = async event => {
    event.preventDefault();

    const message = $("setupMessage");

    if (message) {
      message.textContent = "Creating...";
    }

    try {
      await api("/api/admin/setup", {
        method: "POST",
        body: JSON.stringify({
          username: $("setupUsername").value.trim(),
          password: $("setupPassword").value
        })
      });

      if (message) {
        message.textContent = "Admin created. Reloading...";
      }

      location.reload();

    } catch (error) {
      if (message) {
        message.textContent = error.message;
      }
    }
  };
}

/* =========================
   LOGIN FORM
========================= */

const loginForm = $("loginForm");

if (loginForm) {
  loginForm.onsubmit = async event => {
    event.preventDefault();

    const message = $("loginMessage");
    const button = loginForm.querySelector("button");

    if (message) {
      message.textContent = "Signing in...";
    }

    if (button) {
      button.disabled = true;
    }

    try {
      const result = await api("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({
          username: $("username").value.trim(),
          password: $("password").value
        })
      });

      if (!result.success) {
        throw new Error(
          result.error || "Login failed."
        );
      }

      location.replace("/admin/admin-dashboard.html");

    } catch (error) {

      if (message) {
        message.textContent = error.message;
      }

    } finally {

      if (button) {
        button.disabled = false;
      }
    }
  };
}

/* =========================
   DASHBOARD AUTH
========================= */

const logoutButton = $("logoutBtn");

if (logoutButton) {

  (async () => {

    try {

      const me = await api("/api/admin/me");

      const username =
        me.user?.username || "Admin";

      if ($("adminUsername")) {
        $("adminUsername").textContent = username;
      }

      if ($("adminName")) {
        $("adminName").textContent = username;
      }

      if ($("overviewAdmin")) {
        $("overviewAdmin").textContent = username;
      }

      if ($("welcomeText")) {
        $("welcomeText").textContent =
          `Signed in as ${username}. Your admin session is active.`;
      }

      await loadUsers();

    } catch {

      location.replace("/admin/");
    }

  })();

  logoutButton.onclick = async () => {

    try {

      await api("/api/admin/logout", {
        method: "POST",
        body: "{}"
      });

    } finally {

      location.replace("/admin/");
    }
  };
}

/* =========================
   NAVIGATION
========================= */

document.querySelectorAll(".nav-btn").forEach(button => {

  button.addEventListener("click", () => {

    if (
      button.disabled ||
      button.classList.contains("disabled")
    ) {
      return;
    }

    document
      .querySelectorAll(".nav-btn")
      .forEach(item => item.classList.remove("active"));

    button.classList.add("active");

    const section = button.dataset.section;

    const overview = $("overviewSection");
    const users = $("usersSection");
    const details =
      $("userDetailsSection") ||
      $("userDetailSection");

    if (overview) {
      overview.hidden = section !== "overview";
    }

    if (users) {
      users.hidden = section !== "users";
    }

    if (details) {
      details.hidden = true;
    }

    if (section === "users") {
      loadUsers();
    }
  });

});

/* =========================
   USERS CONTROLS
========================= */

$("refreshUsersBtn")?.addEventListener(
  "click",
  loadUsers
);

$("refreshUsers")?.addEventListener(
  "click",
  loadUsers
);

$("searchUsers")?.addEventListener(
  "click",
  loadUsers
);

$("userSearch")?.addEventListener(
  "keydown",
  event => {
    if (event.key === "Enter") {
      loadUsers();
    }
  }
);

$("userStatusFilter")?.addEventListener(
  "change",
  loadUsers
);

$("userStatus")?.addEventListener(
  "change",
  loadUsers
);

/* =========================
   BACK TO USERS
========================= */

$("backToUsersBtn")?.addEventListener(
  "click",
  () => {

    const details =
      $("userDetailsSection") ||
      $("userDetailSection");

    const users =
      $("usersSection");

    if (details) {
      details.hidden = true;
    }

    if (users) {
      users.hidden = false;
    }

    loadUsers();
  }
);

$("closeDetail")?.addEventListener(
  "click",
  () => {

    const details =
      $("userDetailsSection") ||
      $("userDetailSection");

    const users =
      $("usersSection");

    if (details) {
      details.hidden = true;
    }

    if (users) {
      users.hidden = false;
    }

    loadUsers();
  }
);

/* =========================
   LOGIN PAGE INITIALIZATION
========================= */

if (setupForm || loginForm) {
  bootLogin();
}
