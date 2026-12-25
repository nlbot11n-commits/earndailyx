"use strict";

async function api(path, options = {}) {

  const response = await fetch(path, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json();

  if (response.status === 401) {
    window.location.href = "/admin/login.html";
    return null;
  }

  return data;
}


/* =====================================================
   LOAD ADMIN
===================================================== */

async function loadAdminSettings() {

  try {

    const data =
      await api("/api/admin/me?t=" + Date.now());

    if (!data || !data.success) {
      return;
    }

    const username =
      data.user?.username ||
      data.username ||
      "Administrator";

    const el =
      document.getElementById("adminUsername");

    if (el) {
      el.textContent = username;
    }

  } catch (error) {

    console.error(
      "Settings admin load error:",
      error
    );

  }

}


/* =====================================================
   LOGOUT
===================================================== */

async function logout() {

  try {

    await api(
      "/api/admin/logout",
      {
        method: "POST",
        body: JSON.stringify({})
      }
    );

  } catch (error) {

    console.error(
      "Logout error:",
      error
    );

  }

  window.location.href =
    "/admin/login.html";

}


/* =====================================================
   START
===================================================== */

document.addEventListener(
  "DOMContentLoaded",
  function () {

    loadAdminSettings();

    const logoutBtn =
      document.getElementById("logoutBtn");

    if (logoutBtn) {

      logoutBtn.addEventListener(
        "click",
        logout
      );

    }

  }
);


/* =====================================================
   GLOBAL
===================================================== */

window.loadAdminSettings =
  loadAdminSettings;

window.logoutSettings =
  logout;
