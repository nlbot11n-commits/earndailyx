"use strict";

const $ = (id) => document.getElementById(id);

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
    window.location.href = "/login.html";
    return null;
  }

  return data;
}

/* =========================
   CUSTOMER DATA
========================= */

async function loadCustomer() {
  try {
    const data = await api(
      "/api/me?t=" + Date.now()
    );

    if (!data || !data.success) {
      return;
    }

    const user = data.user || {};

    if ($("customerName")) {
      $("customerName").textContent =
        user.username || "Customer";
    }

    if ($("customerBalance")) {
      $("customerBalance").textContent =
        "৳" + Number(user.balance || 0).toFixed(2);
    }

    if ($("customerVip")) {
      $("customerVip").textContent =
        user.vip_plan || "None";
    }

    if ($("customerReferral")) {
      $("customerReferral").textContent =
        user.referral_code || "—";
    }

  } catch (error) {
    console.error(
      "Customer dashboard error:",
      error
    );
  }
}

/* =========================
   LATEST ANNOUNCEMENT
========================= */

async function loadLatestAnnouncement() {
  const section = $("announcementSection");

  if (!section) {
    return;
  }

  try {
    const data = await api(
      "/api/announcements?t=" + Date.now()
    );

    if (!data || !data.success) {
      return;
    }

    const announcements =
      data.announcements || [];

    if (!announcements.length) {
      return;
    }

    const announcement =
      announcements[0];

    const title =
      announcement.title ||
      "ঘোষণা";

    const message =
      announcement.message ||
      "";

    const imageUrl =
      announcement.image_url ||
      "";

    section.innerHTML = `
      <div class="announcement-title">
        <span>📢</span>
        <span>${escapeHtml(title)}</span>
      </div>

      ${
        imageUrl
          ? `
            <img
              src="${escapeHtml(imageUrl)}"
              alt="Announcement"
              style="
                width:100%;
                display:block;
                border-radius:14px;
                margin:12px 0;
                object-fit:cover;
              "
            >
          `
          : ""
      }

      <div class="announcement-text">
        ${escapeHtml(message)}
      </div>

      <a
        href="/announcements.html"
        style="
          display:inline-block;
          margin-top:12px;
          font-weight:700;
          color:#d8b45a;
          text-decoration:none;
        "
      >
        সব ঘোষণা দেখুন →
      </a>
    `;

  } catch (error) {
    console.error(
      "Latest announcement error:",
      error
    );
  }
}

/* =========================
   HTML ESCAPE
========================= */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* =========================
   DASHBOARD LOAD
========================= */

async function loadDashboard() {
  await loadCustomer();
  await loadLatestAnnouncement();
}

/* =========================
   MENU
========================= */

function openMenu() {
  const menu = $("customerMenu");

  if (menu) {
    menu.classList.add("open");
  }
}

function closeMenu() {
  const menu = $("customerMenu");

  if (menu) {
    menu.classList.remove("open");
  }
}

/* =========================
   MODULE NAVIGATION
========================= */

function showCustomerModule(sectionId) {

  const routes = {
    announcements: "/announcements.html",
    businessChat: "/business-chat.html",
    vip: "/vip.html",
    earnings: "/earnings.html",
    dailyTasks: "/daily-tasks.html",
    referrals: "/referrals.html",
    withdraw: "/withdraw.html"
  };

  if (routes[sectionId]) {
    window.location.href =
      routes[sectionId];
  }

  closeMenu();
}

function showCustomerHome() {
  closeMenu();
}

/* =========================
   LOGOUT
========================= */

async function logout() {

  try {

    await api(
      "/api/logout",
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
    "/login.html";
}

/* =========================
   START
========================= */

document.addEventListener(
  "DOMContentLoaded",
  function () {

    loadDashboard();

    const menuBtn =
      $("menuBtn");

    if (menuBtn) {
      menuBtn.addEventListener(
        "click",
        function () {

          const menu =
            $("customerMenu");

          if (
            menu &&
            menu.classList.contains("open")
          ) {
            closeMenu();
          } else {
            openMenu();
          }

        }
      );
    }

    const logoutBtn =
      $("logoutBtn");

    if (logoutBtn) {
      logoutBtn.addEventListener(
        "click",
        logout
      );
    }

  }
);

window.loadCustomer =
  loadCustomer;

window.loadLatestAnnouncement =
  loadLatestAnnouncement;

window.loadDashboard =
  loadDashboard;

window.showCustomerModule =
  showCustomerModule;

window.showCustomerHome =
  showCustomerHome;

window.logout =
  logout;

window.openMenu =
  openMenu;

window.closeMenu =
  closeMenu;
