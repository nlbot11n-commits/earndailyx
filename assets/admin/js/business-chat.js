const $ = id => document.getElementById(id);

let allMessages = [];
let selectedUserId = null;


/* =========================================================
   API
========================================================= */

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


/* =========================================================
   HELPERS
========================================================= */

function escapeHtml(value) {

  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


function getUsers() {

  const map = new Map();

  allMessages.forEach(message => {

    const userId = Number(message.user_id);

    if (!userId) return;

    if (!map.has(userId)) {
      map.set(userId, {
        id: userId,
        username:
          message.username ||
          `User #${userId}`,
        messages: []
      });
    }

    map.get(userId).messages.push(message);
  });

  return Array.from(map.values());
}


/* =========================================================
   LOAD MESSAGES
========================================================= */

async function loadBusinessChat() {

  try {

    const data = await api(
      "/api/admin/business-chat?t=" + Date.now()
    );

    allMessages = data.messages || [];

    renderUserList();

    if (selectedUserId) {
      renderConversation(selectedUserId);
    }

  } catch (error) {

    const list = $("chatUserList");

    if (list) {
      list.innerHTML = `
        <div class="chat-empty">
          ${escapeHtml(
            error.message ||
            "Failed to load customers."
          )}
        </div>
      `;
    }
  }
}


/* =========================================================
   CUSTOMER LIST
========================================================= */

function renderUserList() {

  const list = $("chatUserList");

  if (!list) return;

  const search =
    ($("chatUserSearch")?.value || "")
      .trim()
      .toLowerCase();

  let users = getUsers();

  users = users.filter(user => {

    if (!search) return true;

    return (
      user.username
        .toLowerCase()
        .includes(search) ||
      String(user.id).includes(search)
    );
  });

  if (!users.length) {

    list.innerHTML = `
      <div class="chat-empty">
        No customers found.
      </div>
    `;

    return;
  }


  list.innerHTML = users.map(user => {

    const messages = user.messages;

    const latest =
      messages[messages.length - 1];

    const unread =
      messages.filter(
        m =>
          m.sender_type === "user" &&
          m.status === "unread"
      ).length;

    const active =
      Number(user.id) === Number(selectedUserId)
        ? "active"
        : "";

    return `
      <button
        type="button"
        class="chat-user ${active}"
        onclick="selectCustomer(${Number(user.id)})"
      >

        <div class="chat-avatar">
          ${escapeHtml(
            (user.username || "U")
              .charAt(0)
              .toUpperCase()
          )}
        </div>

        <div class="chat-user-info">

          <div class="chat-user-name">
            ${escapeHtml(user.username)}
          </div>

          <div class="chat-user-preview">
            ${escapeHtml(
              latest?.message || "No messages"
            )}
          </div>

        </div>

        ${
          unread
            ? `
              <span class="nav-count">
                ${unread}
              </span>
            `
            : ""
        }

      </button>
    `;

  }).join("");
}


/* =========================================================
   SELECT CUSTOMER
========================================================= */

async function selectCustomer(userId) {

  selectedUserId = Number(userId);

  renderUserList();

  renderConversation(selectedUserId);

  const userMessages =
    allMessages.filter(
      m => Number(m.user_id) === selectedUserId
    );

  for (const message of userMessages) {

    if (
      message.sender_type === "user" &&
      message.status === "unread"
    ) {

      try {

        await api(
          `/api/admin/business-chat/${Number(message.id)}/read`,
          {
            method: "POST"
          }
        );

        message.status = "read";

      } catch {}

    }
  }

  renderUserList();
  renderConversation(selectedUserId);
}


/* =========================================================
   CONVERSATION
========================================================= */

function renderConversation(userId) {

  const container =
    $("chatMessages");

  if (!container) return;

  const messages =
    allMessages
      .filter(
        message =>
          Number(message.user_id) === Number(userId)
      )
      .sort(
        (a, b) =>
          Number(a.id) - Number(b.id)
      );

  const user =
    messages.find(m => m.username);

  const username =
    user?.username ||
    `User #${userId}`;


  if ($("selectedUserName")) {
    $("selectedUserName").textContent =
      username;
  }

  if ($("selectedUserStatus")) {
    $("selectedUserStatus").textContent =
      `Customer ID: ${userId}`;
  }

  if ($("selectedUserAvatar")) {
    $("selectedUserAvatar").textContent =
      username
        .charAt(0)
        .toUpperCase();
  }

  if ($("chatMessageInput")) {
    $("chatMessageInput").disabled = false;
  }

  if ($("chatSendBtn")) {
    $("chatSendBtn").disabled = false;
  }


  if (!messages.length) {

    container.innerHTML = `
      <div class="chat-empty">
        No messages yet.
      </div>
    `;

    return;
  }


  container.innerHTML =
    messages.map(message => {

      const admin =
        message.sender_type === "admin";

      return `
        <div class="message-row ${
          admin ? "admin" : "customer"
        }">

          <div class="message-bubble">

            <div>
              ${escapeHtml(message.message)}
            </div>

            <div class="message-time">
              ${escapeHtml(
                message.created_at || ""
              )}
            </div>

          </div>

        </div>
      `;

    }).join("");


  container.scrollTop =
    container.scrollHeight;
}


/* =========================================================
   SEND MESSAGE
========================================================= */

async function sendBusinessMessage() {

  if (!selectedUserId) {

    alert("Please select a customer first.");

    return;
  }

  const input =
    $("chatMessageInput");

  if (!input) return;

  const message =
    input.value.trim();

  if (!message) return;


  const sendButton =
    $("chatSendBtn");

  if (sendButton) {
    sendButton.disabled = true;
    sendButton.textContent = "Sending...";
  }


  try {

    /*
      We use any existing message from
      this customer as the message ID
      required by the existing API.
    */

    const existing =
      allMessages.find(
        m =>
          Number(m.user_id) ===
          Number(selectedUserId)
      );

    if (!existing) {
      throw new Error(
        "This customer has no existing chat message."
      );
    }


    await api(
      `/api/admin/business-chat/${Number(existing.id)}/reply`,
      {
        method: "POST",
        body: JSON.stringify({
          message
        })
      }
    );


    input.value = "";

    await loadBusinessChat();

    renderConversation(selectedUserId);

  } catch (error) {

    alert(
      error.message ||
      "Could not send message."
    );

  } finally {

    if (sendButton) {
      sendButton.disabled = false;
      sendButton.textContent = "Send";
    }
  }
}


/* =========================================================
   REFRESH
========================================================= */

function refreshBusinessChat() {
  loadBusinessChat();
}


/* =========================================================
   SEARCH
========================================================= */

function setupSearch() {

  const input =
    $("chatUserSearch");

  if (!input) return;

  input.addEventListener(
    "input",
    renderUserList
  );
}


/* =========================================================
   SEND BUTTON
========================================================= */

function setupComposer() {

  const button =
    $("chatSendBtn");

  const input =
    $("chatMessageInput");

  if (button) {
    button.addEventListener(
      "click",
      sendBusinessMessage
    );
  }

  if (input) {

    input.addEventListener(
      "keydown",
      event => {

        if (
          event.key === "Enter" &&
          !event.shiftKey
        ) {

          event.preventDefault();

          sendBusinessMessage();
        }

      }
    );
  }
}


/* =========================================================
   START
========================================================= */

document.addEventListener(
  "DOMContentLoaded",
  async () => {

    try {

      const me =
        await api("/api/admin/me");

      if (!me.success || !me.user) {

        window.location.href =
          "/admin/login.html";

        return;
      }

      await loadBusinessChat();

      setupSearch();

      setupComposer();

    } catch (error) {

      const list =
        $("chatUserList");

      if (list) {

        list.innerHTML = `
          <div class="chat-empty">
            ${escapeHtml(
              error.message ||
              "Unable to load Business Chat."
            )}
          </div>
        `;
      }
    }
  }
);


/* =========================================================
   GLOBAL
========================================================= */

window.loadBusinessChat =
  loadBusinessChat;

window.refreshBusinessChat =
  refreshBusinessChat;

window.selectCustomer =
  selectCustomer;

window.sendBusinessMessage =
  sendBusinessMessage;
