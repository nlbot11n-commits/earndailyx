const $ = id => document.getElementById(id);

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
  } catch {}

  if (!response.ok) {
    throw new Error(
      data?.error || `Request failed (${response.status})`
    );
  }

  return data;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


/* =====================================================
   LOAD BUSINESS CHAT
===================================================== */

async function loadBusinessChat() {

  const body = $("businessChatBody");

  if (!body) return;

  body.innerHTML = `
    <tr>
      <td colspan="7" class="empty">
        Loading messages...
      </td>
    </tr>
  `;

  try {

    const data = await api(
      "/api/admin/business-chat?t=" + Date.now()
    );

    const messages = data.messages || [];

    if (!messages.length) {

      body.innerHTML = `
        <tr>
          <td colspan="7" class="empty">
            No business chat messages yet.
          </td>
        </tr>
      `;

      return;
    }

    body.innerHTML = messages.map(message => {

      const username =
        message.username ||
        `User #${message.user_id}`;

      const sender =
        message.sender_type === "admin"
          ? "Admin"
          : "Customer";

      const status =
        message.status === "unread"
          ? `<span class="badge pending">Unread</span>`
          : `<span class="badge active">Read</span>`;

      return `
        <tr>

          <td>
            #${escapeHtml(message.id)}
          </td>

          <td>
            <strong>
              ${escapeHtml(username)}
            </strong>

            <div style="
              font-size:11px;
              color:#87938f;
              margin-top:4px;
            ">
              ID: ${escapeHtml(message.user_id)}
            </div>
          </td>

          <td style="
            max-width:320px;
            white-space:normal;
            word-break:break-word;
          ">
            ${escapeHtml(message.message)}
          </td>

          <td>
            ${escapeHtml(sender)}
          </td>

          <td>
            ${status}
          </td>

          <td>
            ${escapeHtml(message.created_at || "—")}
          </td>

          <td>

            ${
              message.sender_type === "user"
                ? `
                  <button
                    class="small-btn"
                    type="button"
                    onclick="replyBusinessChat(${Number(message.id)})"
                  >
                    Reply
                  </button>
                `
                : "—"
            }

          </td>

        </tr>
      `;

    }).join("");

  } catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="7" class="empty">
          ${escapeHtml(
            error.message ||
            "Failed to load business chat."
          )}
        </td>
      </tr>
    `;

  }
}


/* =====================================================
   REPLY
===================================================== */

async function replyBusinessChat(messageId) {

  const message = prompt("Write your reply:");

  if (message === null) return;

  const reply = message.trim();

  if (!reply) {
    alert("Reply cannot be empty.");
    return;
  }

  try {

    await api(
      `/api/admin/business-chat/${Number(messageId)}/reply`,
      {
        method: "POST",
        body: JSON.stringify({
          message: reply
        })
      }
    );

    alert("Reply sent successfully.");

    await loadBusinessChat();

  } catch (error) {

    alert(
      error.message ||
      "Could not send reply."
    );

  }
}


/* =====================================================
   MARK AS READ
===================================================== */

async function markBusinessChatRead(messageId) {

  try {

    await api(
      `/api/admin/business-chat/${Number(messageId)}/read`,
      {
        method: "POST"
      }
    );

    await loadBusinessChat();

  } catch (error) {

    alert(
      error.message ||
      "Could not mark message as read."
    );

  }
}


/* =====================================================
   REFRESH
===================================================== */

function refreshBusinessChat() {
  loadBusinessChat();
}


/* =====================================================
   START
===================================================== */

document.addEventListener("DOMContentLoaded", async () => {

  try {

    const me = await api("/api/admin/me");

    if (!me.success || !me.user) {
      window.location.href = "/admin/login.html";
      return;
    }

    if ($("adminName")) {
      $("adminName").textContent =
        me.user.username || "Administrator";
    }

    if ($("adminAvatar")) {
      $("adminAvatar").textContent =
        (me.user.username || "A")
          .charAt(0)
          .toUpperCase();
    }

    await loadBusinessChat();

  } catch (error) {

    console.error(
      "Business Chat startup error:",
      error
    );

    const body = $("businessChatBody");

    if (body) {
      body.innerHTML = `
        <tr>
          <td colspan="7" class="empty">
            ${escapeHtml(
              error.message ||
              "Unable to load Business Chat."
            )}
          </td>
        </tr>
      `;
    }

  }

});


/* =====================================================
   GLOBAL FUNCTIONS
===================================================== */

window.loadBusinessChat = loadBusinessChat;
window.refreshBusinessChat = refreshBusinessChat;
window.replyBusinessChat = replyBusinessChat;
window.markBusinessChatRead = markBusinessChatRead;
