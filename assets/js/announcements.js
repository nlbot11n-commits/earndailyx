/* =====================================================
   EARNDAILYX CUSTOMER ANNOUNCEMENTS
===================================================== */

const $ = (id) => document.getElementById(id);


/* =====================================================
   API
===================================================== */

async function api(url, options = {}) {

  const response = await fetch(url, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  let data = {};

  try {
    data = await response.json();
  } catch (error) {
    data = {
      success: false,
      error: "Invalid server response."
    };
  }

  if (response.status === 401) {
    window.location.href = "/login.html";
    return null;
  }

  return data;
}


/* =====================================================
   ESCAPE HTML
===================================================== */

function escapeHtml(value) {

  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


/* =====================================================
   DATE
===================================================== */

function formatDate(value) {

  if (!value) {
    return "";
  }

  const date = new Date(
    String(value).replace(" ", "T") + "Z"
  );

  if (Number.isNaN(date.getTime())) {
    return escapeHtml(value);
  }

  return date.toLocaleString("bn-BD", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}


/* =====================================================
   LOAD ANNOUNCEMENTS
===================================================== */

async function loadAnnouncements() {

  const container = $("announcementList");

  if (!container) {
    return;
  }

  container.innerHTML = `
    <div class="announcement-loading">
      ঘোষণা লোড হচ্ছে...
    </div>
  `;

  try {

    const data = await api(
      "/api/announcements?t=" + Date.now()
    );

    if (!data) {
      return;
    }

    if (!data.success) {

      container.innerHTML = `
        <div class="announcement-empty">
          ${escapeHtml(
            data.error || "ঘোষণা লোড করা যায়নি।"
          )}
        </div>
      `;

      return;
    }

    const announcements =
      Array.isArray(data.announcements)
        ? data.announcements
        : [];

    renderAnnouncements(announcements);

  } catch (error) {

    console.error(
      "Announcements load error:",
      error
    );

    container.innerHTML = `
      <div class="announcement-empty">
        ঘোষণা লোড করা সম্ভব হয়নি।
      </div>
    `;
  }
}


/* =====================================================
   RENDER
===================================================== */

function renderAnnouncements(announcements) {

  const container = $("announcementList");

  if (!container) {
    return;
  }

  if (!announcements.length) {

    container.innerHTML = `
      <div class="announcement-empty">
        এখন কোনো ঘোষণা নেই।
      </div>
    `;

    return;
  }

  container.innerHTML =
    announcements.map(item => {

      const imageUrl =
        String(item.image_url || "").trim();

      const imageHtml = imageUrl
        ? `
          <img
            class="announcement-image"
            src="${escapeHtml(imageUrl)}"
            alt="ঘোষণা"
            loading="lazy"
            onerror="this.style.display='none';"
          >
        `
        : "";

      return `
        <article class="announcement-card">

          ${imageHtml}

          <div class="announcement-content">

            <h2 class="announcement-title">
              ${escapeHtml(item.title)}
            </h2>

            <p class="announcement-message">
              ${escapeHtml(item.message)}
            </p>

            <div class="announcement-date">
              ${formatDate(item.created_at)}
            </div>

          </div>

        </article>
      `;

    }).join("");
}


/* =====================================================
   REFRESH
===================================================== */

function refreshAnnouncements() {
  loadAnnouncements();
}


/* =====================================================
   EVENTS
===================================================== */

function setupAnnouncements() {

  const refreshButton =
    $("announcementRefresh");

  if (refreshButton) {

    refreshButton.addEventListener(
      "click",
      refreshAnnouncements
    );

  }

  loadAnnouncements();
}


/* =====================================================
   START
===================================================== */

document.addEventListener(
  "DOMContentLoaded",
  setupAnnouncements
);


/* =====================================================
   GLOBALS
===================================================== */

window.loadAnnouncements =
  loadAnnouncements;

window.refreshAnnouncements =
  refreshAnnouncements;
