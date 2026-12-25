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
   ESCAPE HTML
========================================================= */

function escapeHtml(value) {

  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


/* =========================================================
   GET CUSTOMERS
========================================================= */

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
        email: message.email || "",
        phone: message.phone || "",
        messages: []
      });

    }

    map.get(userId).messages.push(message);

  });


  const users = Array.from(map.values());


  users.forEach(user => {

    user.messages.sort(
      (a, b) =>
        Number(a.id) - Number(b.id)
    );

  });


  users.sort((a, b) => {

    const aLast =
      a.messages[a.messages.length - 1];

    const bLast =
      b.messages[b.messages.length - 1];

    return (
      Number(bLast?.id || 0) -
      Number(aLast?.id || 0)
    );

  });


  return users;
}


/* =========================================================
   LOAD CHAT
========================================================= */

async function loadBusinessChat() {

  const list = $("chatUserList");

  if (list) {

    list.innerHTML = `
      <div class="chat-empty">
        Loading customers...
      </div>
    `;

  }


  try {

    const data = await api(
      "/api/admin/business-chat?t=" +
      Date.now()
    );


    if (!data.success) {
      throw new Error(
        data.error ||
        "Could not load business chat."
      );
    }


    allMessages =
      Array.isArray(data.messages)
        ? data.messages
        : [];


    renderUserList();


    if (selectedUserId) {
      renderConversation(selectedUserId);
    }


  } catch (error) {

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

    console.error(
      "Business Chat error:",
      error
    );

  }

}


/* =========================================================
   RENDER CUSTOMER LIST
========================================================= */

function renderUserList() {

  const list =
    $("chatUserList");

  if (!list) return;


  let users =
    getUsers();


  const search =
    ($("chatUserSearch")?.value || "")
      .trim()
      .toLowerCase();


  if (search) {

    users =
      users.filter(user => {

        const username =
          String(user.username || "")
            .toLowerCase();

        const email =
          String(user.email || "")
            .toLowerCase();

        const phone =
          String(user.phone || "")
            .toLowerCase();

        return (
          username.includes(search) ||
          email.includes(search) ||
          phone.includes(search) ||
          String(user.id).includes(search)
        );

      });

  }


  if (!users.length) {

    list.innerHTML = `
      <div class="chat-empty">
        ${
          allMessages.length
            ? "No customers found."
            : "No customer messages yet."
        }
      </div>
    `;

    return;
  }


  list.innerHTML =
    users.map(user => {

      const messages =
        user.messages;


      const latest =
        messages[messages.length - 1];


      const unread =
        messages.filter(
          message =>
            message.sender_type === "user" &&
            message.status === "unread"
        ).length;


      const active =
        Number(selectedUserId) ===
        Number(user.id)
          ? "active"
          : "";


      const username =
        user.username ||
        `User #${user.id}`;


      return `
        <button
          type="button"
          class="chat-user ${active}"
          onclick="selectCustomer(${Number(user.id)})"
        >

          <div class="chat-avatar">
            ${escapeHtml(
              username
                .charAt(0)
                .toUpperCase()
            )}
          </div>


          <div class="chat-user-info">

            <div class="chat-user-name">
              ${escapeHtml(username)}
            </div>

            <div class="chat-user-preview">
              ${escapeHtml(
                latest?.message ||
                "No messages"
              )}
            </div>

          </div>


          ${
            unread > 0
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

  selectedUserId =
    Number(userId);


  renderUserList();


  renderConversation(
    selectedUserId
  );


  const unreadMessages =
    allMessages.filter(
      message =>
        Number(message.user_id) ===
          selectedUserId &&
        message.sender_type === "user" &&
        message.status === "unread"
    );


  for (const message of unreadMessages) {

    try {

      await api(
        `/api/admin/business-chat/${Number(message.id)}/read`,
        {
          method: "POST"
        }
      );


      message.status = "read";

    } catch (error) {

      console.warn(
        "Could not mark message read:",
        error
      );

    }

  }


  renderUserList();

  renderConversation(
    selectedUserId
  );

}


/* =========================================================
   RENDER CONVERSATION
========================================================= */

function renderConversation(userId) {

  const container =
    $("chatMessages");

  if (!container) return;


  const messages =
    allMessages
      .filter(
        message =>
          Number(message.user_id) ===
          Number(userId)
      )
      .sort(
        (a, b) =>
          Number(a.id) -
          Number(b.id)
      );


  const user =
    messages.find(
      message =>
        message.username
    );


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

    $("chatMessageInput").disabled =
      messages.length === 0;

  }


  if ($("chatSendBtn")) {

    $("chatSendBtn").disabled =
      messages.length === 0;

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

      const isAdmin =
        message.sender_type === "admin";


      return `
        <div class="message-row ${
          isAdmin
            ? "admin"
            : "customer"
        }">

          <div class="message-bubble">

            <div>
              ${escapeHtml(
                message.message
              )}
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

    alert(
      "Please select a customer first."
    );

    return;
  }


  const input =
    $("chatMessageInput");

  if (!input) return;


  const message =
    input.value.trim();


  if (!message) return;


  const customerMessages =
    allMessages.filter(
      item =>
        Number(item.user_id) ===
        Number(selectedUserId)
    );


  if (!customerMessages.length) {

    alert(
      "No existing message found for this customer."
    );

    return;
  }


  const target =
    customerMessages[
      customerMessages.length - 1
    ];


  const button =
    $("chatSendBtn");


  if (button) {

    button.disabled = true;
    button.textContent = "Sending...";

  }


  try {

    await api(
      `/api/admin/business-chat/${Number(target.id)}/reply`,
      {
        method: "POST",
        body: JSON.stringify({
          message: message
        })
      }
    );


    input.value = "";


    await loadBusinessChat();


    renderConversation(
      selectedUserId
    );


  } catch (error) {

    alert(
      error.message ||
      "Could not send message."
    );

  } finally {

    if (button) {

      button.disabled = false;
      button.textContent = "Send";

    }

  }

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
    () => {

      renderUserList();

    }
  );

}


/* =========================================================
   COMPOSER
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
   AUTO REFRESH
========================================================= */

let chatRefreshTimer = null;


function startAutoRefresh() {

  if (chatRefreshTimer) {
    clearInterval(chatRefreshTimer);
  }


  chatRefreshTimer =
    setInterval(
      async () => {

        await loadBusinessChat();

      },
      5000
    );

}


/* =========================================================
   START
========================================================= */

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


      setupSearch();

      setupComposer();

      await loadBusinessChat();

      startAutoRefresh();


    } catch (error) {

      console.error(
        "Business Chat startup error:",
        error
      );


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
   GLOBAL FUNCTIONS
========================================================= */

window.loadBusinessChat =
  loadBusinessChat;

window.refreshBusinessChat =
  refreshBusinessChat;

window.selectCustomer =
  selectCustomer;

window.sendBusinessMessage =
  sendBusinessMessage;
