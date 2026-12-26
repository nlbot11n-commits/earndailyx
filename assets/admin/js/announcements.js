const $ = id => document.getElementById(id);

let announcements = [];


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

  let data = null;

  try {
    data = await response.json();
  } catch (error) {}

  if (!response.ok) {
    throw new Error(
      data?.error || `Request failed (${response.status})`
    );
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
   LOAD ANNOUNCEMENTS
===================================================== */

async function loadAnnouncements() {

  const container = $("announcementsList");

  if (container) {
    container.innerHTML = `
      <div class="announcement-loading">
        Loading announcements...
      </div>
    `;
  }

  try {

    const data = await api(
      "/api/admin/announcements?t=" + Date.now()
    );

    if (!data.success) {
      throw new Error(
        data.error || "Could not load announcements."
      );
    }

    announcements =
      Array.isArray(data.announcements)
        ? data.announcements
        : [];

    renderAnnouncements();

  } catch (error) {

    console.error(
      "Announcements load error:",
      error
    );

    if (container) {

      container.innerHTML = `
        <div class="announcement-empty">
          ${escapeHtml(
            error.message ||
            "Failed to load announcements."
          )}
        </div>
      `;
    }
  }
}


/* =====================================================
   RENDER
===================================================== */

function renderAnnouncements() {

  const container =
    $("announcementsList");

  if (!container) return;

  if (!announcements.length) {

    container.innerHTML = `
      <div class="announcement-empty">
        No announcements yet.
      </div>
    `;

    return;
  }

  container.innerHTML =
    announcements.map(item => {

      const id =
        Number(item.id);

      const title =
        item.title ||
        "Announcement";

      const message =
        item.message ||
        "";

      const image =
        item.image_url ||
        "";

      const active =
        String(
          item.status || "active"
        ).toLowerCase() === "active";

      const createdAt =
        item.created_at ||
        item.updated_at ||
        "";

      return `
        <article class="announcement-item">

          ${
            image
              ? `
                <img
                  class="announcement-item-image"
                  src="${escapeHtml(image)}"
                  alt="${escapeHtml(title)}"
                  onerror="this.style.display='none'"
                >
              `
              : ""
          }

          <div class="announcement-item-body">

            <h3 class="announcement-item-title">
              ${escapeHtml(title)}
            </h3>

            <p class="announcement-item-text">
              ${escapeHtml(message)}
            </p>

            <div class="announcement-item-meta">

              <span>
                ${escapeHtml(createdAt)}
              </span>

              <span class="announcement-status ${
                active
                  ? "active"
                  : "inactive"
              }">
                ${
                  active
                    ? "Active"
                    : "Inactive"
                }
              </span>

            </div>

            <div class="announcement-item-actions">

              <button
                type="button"
                class="announcement-small-btn announcement-edit"
                onclick="editAnnouncement(${id})"
              >
                Edit
              </button>

              <button
                type="button"
                class="announcement-small-btn announcement-delete"
                onclick="deleteAnnouncement(${id})"
              >
                Delete
              </button>

            </div>

          </div>

        </article>
      `;

    }).join("");
}


/* =====================================================
   SAVE / ADD / UPDATE
===================================================== */

async function saveAnnouncement(event) {

  if (event) {
    event.preventDefault();
  }

  const id =
    Number(
      $("announcementId")?.value || 0
    );

  const title =
    ($("announcementTitle")?.value || "")
      .trim();

  const message =
    ($("announcementText")?.value || "")
      .trim();

  const imageUrl =
    ($("announcementImage")?.value || "")
      .trim();

  const active =
    $("announcementActive")?.checked;

  if (!title) {

    alert(
      "Please enter an announcement title."
    );

    return;
  }

  if (!message) {

    alert(
      "Please enter the announcement message."
    );

    return;
  }

  const button =
    $("announcementSaveBtn");

  if (button) {

    button.disabled = true;

    button.textContent =
      id
        ? "Saving..."
        : "Adding...";
  }

  try {

    const payload = {

      id: id || 0,

      title: title,

      message: message,

      image_url:
        imageUrl || null,

      status:
        active
          ? "active"
          : "inactive"
    };


    /*
      IMPORTANT:
      BOTH ADD AND EDIT USE
      THE SAME POST ENDPOINT.
    */

    const data =
      await api(
        "/api/admin/announcements",
        {
          method: "POST",

          body:
            JSON.stringify(payload)
        }
      );


    if (!data.success) {

      throw new Error(
        data.error ||
        "Could not save announcement."
      );
    }


    alert(
      id
        ? "Announcement updated successfully."
        : "Announcement added successfully."
    );


    clearAnnouncementForm();

    await loadAnnouncements();

  } catch (error) {

    console.error(
      "Announcement save error:",
      error
    );

    alert(
      error.message ||
      "Could not save announcement."
    );

  } finally {

    if (button) {

      button.disabled = false;

      button.textContent =
        $("announcementId")?.value
          ? "Update Announcement"
          : "Add Announcement";
    }
  }
}


/* =====================================================
   EDIT
===================================================== */

function editAnnouncement(id) {

  const item =
    announcements.find(
      announcement =>
        Number(announcement.id) ===
        Number(id)
    );

  if (!item) {

    alert(
      "Announcement not found."
    );

    return;
  }

  const idInput =
    $("announcementId");

  const titleInput =
    $("announcementTitle");

  const textInput =
    $("announcementText");

  const imageInput =
    $("announcementImage");

  const activeInput =
    $("announcementActive");

  if (idInput) {
    idInput.value = item.id;
  }

  if (titleInput) {
    titleInput.value =
      item.title || "";
  }

  if (textInput) {
    textInput.value =
      item.message || "";
  }

  if (imageInput) {
    imageInput.value =
      item.image_url || "";
  }

  if (activeInput) {
    activeInput.checked =
      String(
        item.status || "active"
      ).toLowerCase() === "active";
  }

  const formTitle =
    $("announcementFormTitle");

  if (formTitle) {

    formTitle.textContent =
      "Edit Announcement";
  }

  const saveButton =
    $("announcementSaveBtn");

  if (saveButton) {

    saveButton.textContent =
      "Update Announcement";
  }

  updateImagePreview();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


/* =====================================================
   DELETE
===================================================== */

async function deleteAnnouncement(id) {

  const item =
    announcements.find(
      announcement =>
        Number(announcement.id) ===
        Number(id)
    );

  const title =
    item?.title ||
    "this announcement";

  const confirmed =
    confirm(
      `Delete "${title}"?\n\nThis action cannot be undone.`
    );

  if (!confirmed) {
    return;
  }

  try {

    const data =
      await api(
        `/api/admin/announcements/${Number(id)}`,
        {
          method: "DELETE"
        }
      );

    if (!data.success) {

      throw new Error(
        data.error ||
        "Could not delete announcement."
      );
    }

    alert(
      "Announcement deleted successfully."
    );

    if (
      Number(
        $("announcementId")?.value || 0
      ) === Number(id)
    ) {
      clearAnnouncementForm();
    }

    await loadAnnouncements();

  } catch (error) {

    console.error(
      "Announcement delete error:",
      error
    );

    alert(
      error.message ||
      "Could not delete announcement."
    );
  }
}


/* =====================================================
   CLEAR FORM
===================================================== */

function clearAnnouncementForm() {

  const form =
    $("announcementForm");

  if (form) {
    form.reset();
  }

  if ($("announcementId")) {
    $("announcementId").value = "";
  }

  if ($("announcementActive")) {
    $("announcementActive").checked = true;
  }

  if ($("announcementFormTitle")) {

    $("announcementFormTitle")
      .textContent =
      "Add Announcement";
  }

  if ($("announcementSaveBtn")) {

    $("announcementSaveBtn")
      .textContent =
      "Add Announcement";
  }

  hideImagePreview();
}


/* =====================================================
   IMAGE PREVIEW
===================================================== */

function updateImagePreview() {

  const input =
    $("announcementImage");

  const preview =
    $("announcementImagePreview");

  const image =
    $("announcementPreviewImg");

  if (
    !input ||
    !preview ||
    !image
  ) {
    return;
  }

  const url =
    input.value.trim();

  if (!url) {

    hideImagePreview();

    return;
  }

  image.src = url;

  preview.style.display =
    "block";
}


function hideImagePreview() {

  const preview =
    $("announcementImagePreview");

  const image =
    $("announcementPreviewImg");

  if (preview) {
    preview.style.display =
      "none";
  }

  if (image) {
    image.src = "";
  }
}


/* =====================================================
   REFRESH
===================================================== */

function refreshAnnouncements() {

  loadAnnouncements();

}


/* =====================================================
   FORM SETUP
===================================================== */

function setupAnnouncementForm() {

  const form =
    $("announcementForm");

  if (form) {

    form.addEventListener(
      "submit",
      saveAnnouncement
    );
  }

  const cancelButton =
    $("announcementCancelBtn");

  if (cancelButton) {

    cancelButton.addEventListener(
      "click",
      clearAnnouncementForm
    );
  }

  const imageInput =
    $("announcementImage");

  if (imageInput) {

    imageInput.addEventListener(
      "input",
      updateImagePreview
    );
  }
}


/* =====================================================
   START
===================================================== */

document.addEventListener(
  "DOMContentLoaded",
  async () => {

    try {

      const me =
        await api(
          "/api/admin/me"
        );

      if (
        !me.success ||
        !me.user
      ) {

        window.location.href =
          "/admin/login.html";

        return;
      }

      setupAnnouncementForm();

      await loadAnnouncements();

    } catch (error) {

      console.error(
        "Announcements startup error:",
        error
      );

      const container =
        $("announcementsList");

      if (container) {

        container.innerHTML = `
          <div class="announcement-empty">
            ${escapeHtml(
              error.message ||
              "Unable to load announcements."
            )}
          </div>
        `;
      }
    }
  }
);


/* =====================================================
   GLOBAL FUNCTIONS
===================================================== */

window.loadAnnouncements =
  loadAnnouncements;

window.refreshAnnouncements =
  refreshAnnouncements;

window.editAnnouncement =
  editAnnouncement;

window.deleteAnnouncement =
  deleteAnnouncement;

window.saveAnnouncement =
  saveAnnouncement;

window.clearAnnouncementForm =
  clearAnnouncementForm;
