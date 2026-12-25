"use strict";

const $ = (id) => document.getElementById(id);

/* =====================================================
API HELPER
===================================================== */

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

/* =====================================================
CUSTOMER INFORMATION
===================================================== */

async function loadCustomer() {

try {

const data =
  await api("/api/me?t=" + Date.now());

if (!data || !data.success) {
  return;
}

const user =
  data.user || {};

if ($("customerName")) {
  $("customerName").textContent =
    user.username || "Customer";
}

if ($("customerBalance")) {
  $("customerBalance").textContent =
    "৳" +
    Number(user.balance || 0).toFixed(2);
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

/* =====================================================
LATEST ANNOUNCEMENT
===================================================== */

async function loadLatestAnnouncement() {

const section =
$("announcementSection");

if (!section) {
return;
}

try {

const data =
  await api(
    "/api/announcements?t=" +
    Date.now()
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

/* =====================================================
QUICK DASHBOARD STATS
===================================================== */

async function loadDashboardStats() {

try {

const [
  earningsData,
  tasksData,
  referralsData,
  withdrawalData
] = await Promise.all([

  api(
    "/api/earnings?t=" +
    Date.now()
  ),

  api(
    "/api/tasks?t=" +
    Date.now()
  ),

  api(
    "/api/referrals?t=" +
    Date.now()
  ),

  api(
    "/api/withdrawal/eligibility?t=" +
    Date.now()
  )

]);


/* ===============================================
   TODAY'S EARNINGS
=============================================== */

let todayEarnings = 0;

if (
  earningsData &&
  earningsData.success
) {

  const earnings =
    earningsData.earnings || [];

  const now =
    new Date();

  const today =
    now.toLocaleDateString(
      "en-CA",
      {
        timeZone:
          "Asia/Dhaka"
      }
    );

  for (
    const earning of earnings
  ) {

    if (!earning.created_at) {
      continue;
    }

    const earningDate =
      new Date(
        String(
          earning.created_at
        ).replace(" ", "T") +
        "Z"
      );

    if (
      !Number.isNaN(
        earningDate.getTime()
      )
    ) {

      const date =
        earningDate.toLocaleDateString(
          "en-CA",
          {
            timeZone:
              "Asia/Dhaka"
          }
        );

      if (date === today) {

        todayEarnings +=
          Number(
            earning.amount || 0
          );

      }

    }

  }

}


if ($("todayEarnings")) {

  $("todayEarnings").textContent =
    "৳" +
    todayEarnings.toFixed(2);

}


/* ===============================================
   TODAY'S TASKS
=============================================== */

if ($("todayTasks")) {

  let completed =
    0;

  if (
    tasksData &&
    tasksData.success &&
    tasksData.daily
  ) {

    completed =
      Number(
        tasksData.daily.completed || 0
      );

  }

  $("todayTasks").textContent =
    String(completed);

}


/* ===============================================
   VALID LEVEL-1 REFERRALS
=============================================== */

if ($("validLevel1Referrals")) {

  let validReferrals =
    0;

  if (
    referralsData &&
    referralsData.success &&
    referralsData.referral
  ) {

    validReferrals =
      Number(
        referralsData.referral
          .valid_vip_referrals || 0
      );

  }

  $("validLevel1Referrals")
    .textContent =
      String(validReferrals);

}


/* ===============================================
   WITHDRAWAL ELIGIBILITY
=============================================== */

if ($("withdrawalEligibility")) {

  let text =
    "Checking...";

  if (
    withdrawalData &&
    withdrawalData.success &&
    withdrawalData.eligibility
  ) {

    const eligibility =
      withdrawalData.eligibility;

    text =
      eligibility.eligible
        ? "Eligible"
        : "Not Eligible";

  }

  $("withdrawalEligibility")
    .textContent =
      text;

}

} catch (error) {

console.error(
  "Dashboard stats error:",
  error
);

}

}

/* =====================================================
HTML ESCAPE
===================================================== */

function escapeHtml(value) {

return String(
value ?? ""
)
.replace(
/&/g,
"&"
)
.replace(
/</g,
"<"
)
.replace(
/>/g,
">"
)
.replace(
/"/g,
"""
)
.replace(
/'/g,
"'"
);

}

/* =====================================================
MENU
===================================================== */

function openCustomerMenu() {

const menu =
$("customerMenu");

if (menu) {
menu.classList.add("open");
}

}

function closeCustomerMenu() {

const menu =
$("customerMenu");

if (menu) {
menu.classList.remove("open");
}

}

function showCustomerModule(
sectionId
) {

const routes = {

announcementSection:
  "/announcements.html",

businessChatSection:
  "/business-chat.html",

vipSection:
  "/vip.html",

earningsSection:
  "/earnings.html",

dailyTasksSection:
  "/daily-tasks.html",

referralSection:
  "/referrals.html",

withdrawalSection:
  "/withdraw.html"

};

if (routes[sectionId]) {

window.location.href =
  routes[sectionId];

return;

}

closeCustomerMenu();

}

function showCustomerHome() {

closeCustomerMenu();

}

/* =====================================================
LOGOUT
===================================================== */

async function logout() {

try {

await api(
  "/api/logout",
  {
    method: "POST",
    body:
      JSON.stringify({})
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

/* =====================================================
FULL DASHBOARD LOAD
===================================================== */

async function loadDashboard() {

await Promise.all([

loadCustomer(),

loadLatestAnnouncement(),

loadDashboardStats()

]);

}

/* =====================================================
START
===================================================== */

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

        closeCustomerMenu();

      } else {

        openCustomerMenu();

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


document.addEventListener(
  "keydown",
  function (event) {

    if (
      event.key === "Escape"
    ) {

      closeCustomerMenu();

    }

  }
);

}
);

/* =====================================================
GLOBALS
===================================================== */

window.loadCustomer =
loadCustomer;

window.loadLatestAnnouncement =
loadLatestAnnouncement;

window.loadDashboardStats =
loadDashboardStats;

window.loadDashboard =
loadDashboard;

window.openCustomerMenu =
openCustomerMenu;

window.closeCustomerMenu =
closeCustomerMenu;

window.showCustomerModule =
showCustomerModule;

window.showCustomerHome =
showCustomerHome;

window.logout =
logout;
