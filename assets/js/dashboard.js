"use strict";

const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  try {
    const response = await fetch(path, {
      credentials: "include",
      ...options,
      headers: {
        ...(options.headers || {}),
        "Content-Type": "application/json"
      }
    });

    if (response.status === 401) {
      window.location.href = "/login.html";
      return null;
    }

    return await response.json();
  } catch (error) {
    console.error("API error:", path, error);
    return null;
  }
}

async function loadCustomer() {
  const data = await api("/api/me?t=" + Date.now());

  if (!data || !data.success) return;

  const user = data.user || {};

  if ($("customerName")) {
    $("customerName").textContent = user.username || "Customer";
  }

  if ($("customerBalance")) {
    $("customerBalance").textContent =
      "BDT " + Number(user.balance || 0).toFixed(2);
  }

  if ($("customerVip")) {
    $("customerVip").textContent = user.vip_plan || "None";
  }

  if ($("customerReferral")) {
    $("customerReferral").textContent =
      user.referral_code || "-";
  }
}

async function loadLatestAnnouncement() {
  const section = $("announcementSection");

  if (!section) return;

  const data =
    await api("/api/announcements?t=" + Date.now());

  if (!data || !data.success) return;

  const announcements = data.announcements || [];

  if (!announcements.length) return;

  const announcement = announcements[0];

  const title = announcement.title || "Announcement";
  const message = announcement.message || "";
  const imageUrl = announcement.image_url || "";

  section.innerHTML = `
    <div class="announcement-title">
      <span>Announcement</span>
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
      View all announcements
    </a>
  `;
}

async function loadDashboardStats() {

  const earningsData =
    await api("/api/earnings?t=" + Date.now());

  const tasksData =
    await api("/api/tasks?t=" + Date.now());

  const referralsData =
    await api("/api/referrals?t=" + Date.now());

  const withdrawalData =
    await api("/api/withdrawal/eligibility?t=" + Date.now());

  console.log("Dashboard earnings:", earningsData);
  console.log("Dashboard tasks:", tasksData);
  console.log("Dashboard referrals:", referralsData);
  console.log("Dashboard withdrawal:", withdrawalData);

  /*
   * TODAY'S EARNINGS
   *
   * The earnings API returns the user's earnings.
   * Use the current Bangladesh date.
   */

  let todayEarnings = 0;

  if (earningsData && earningsData.success) {

    const earnings = earningsData.earnings || [];

    const today =
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(new Date());

    for (const earning of earnings) {

      if (!earning.created_at) continue;

      const value =
        String(earning.created_at)
          .replace(" ", "T") + "Z";

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) continue;

      const earningDate =
        new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Dhaka",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).format(date);

      if (earningDate === today) {
        todayEarnings +=
          Number(earning.amount || 0);
      }
    }
  }

  if ($("todayEarnings")) {
    $("todayEarnings").textContent =
      "BDT " + todayEarnings.toFixed(2);
  }

  /*
   * TODAY'S TASKS
   */

  let completedTasks = 0;

  if (
    tasksData &&
    tasksData.success &&
    tasksData.daily
  ) {
    completedTasks =
      Number(tasksData.daily.completed || 0);
  }

  if ($("todayTasks")) {
    $("todayTasks").textContent =
      String(completedTasks);
  }

  /*
   * VALID LEVEL 1 REFERRALS
   */

  let validReferrals = 0;

  if (
    referralsData &&
    referralsData.success &&
    referralsData.referral
  ) {
    validReferrals =
      Number(
        referralsData.referral.valid_vip_referrals || 0
      );
  }

  if ($("validLevel1Referrals")) {
    $("validLevel1Referrals").textContent =
      String(validReferrals);
  }

  /*
   * WITHDRAWAL ELIGIBILITY
   */

  let eligibilityText = "Checking...";

  if (
    withdrawalData &&
    withdrawalData.success &&
    withdrawalData.eligibility
  ) {
    eligibilityText =
      withdrawalData.eligibility.eligible
        ? "Eligible"
        : "Not Eligible";
  }

  if ($("withdrawalEligibility")) {
    $("withdrawalEligibility").textContent =
      eligibilityText;
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function openCustomerMenu() {
  const menu = $("customerMenu");
  const overlay = $("customerMenuOverlay");

  if (menu) menu.classList.add("open");
  if (overlay) overlay.classList.add("open");

  document.body.style.overflow = "hidden";
}

function closeCustomerMenu() {
  const menu = $("customerMenu");
  const overlay = $("customerMenuOverlay");

  if (menu) menu.classList.remove("open");
  if (overlay) overlay.classList.remove("open");

  document.body.style.overflow = "";
}

function showCustomerModule(sectionId) {

  const routes = {
    announcementSection: "/announcements.html",
    businessChatSection: "/business-chat.html",
    vipSection: "/vip.html",
    earningsSection: "/earnings.html",
    dailyTasksSection: "/daily-tasks.html",
    referralSection: "/referrals.html",
    withdrawalSection: "/withdraw.html"
  };

  if (routes[sectionId]) {
    window.location.href = routes[sectionId];
    return;
  }

  closeCustomerMenu();
}

function showCustomerHome() {
  closeCustomerMenu();
}

async function logout() {

  try {
    await api("/api/logout", {
      method: "POST",
      body: JSON.stringify({})
    });
  } catch (error) {
    console.error("Logout error:", error);
  }

  window.location.href = "/login.html";
}

async function loadDashboard() {

  await Promise.all([
    loadCustomer(),
    loadLatestAnnouncement(),
    loadDashboardStats()
  ]);
}

window.loadCustomer = loadCustomer;
window.loadLatestAnnouncement = loadLatestAnnouncement;
window.loadDashboardStats = loadDashboardStats;
window.loadDashboard = loadDashboard;
window.openCustomerMenu = openCustomerMenu;
window.closeCustomerMenu = closeCustomerMenu;
window.showCustomerModule = showCustomerModule;
window.showCustomerHome = showCustomerHome;
window.logout = logout;

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", loadDashboard);
} else {
  loadDashboard();
}
