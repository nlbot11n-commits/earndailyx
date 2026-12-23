const $ = id => document.getElementById(id);


async function api(url, options = {}) {

  const response = await fetch(
    url,
    {
      credentials: "include",
      ...options,

      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    }
  );


  let data = null;

  try {
    data = await response.json();
  } catch {}


  if (!response.ok) {

    throw new Error(
      data?.error ||
      `Request failed (${response.status})`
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


function safeUrl(value) {

  try {

    const url = new URL(String(value || ""));

    if (
      url.protocol === "http:" ||
      url.protocol === "https:"
    ) {

      return url.href;

    }

  } catch {}

  return "";
}


/* =========================
   ADMIN ACCOUNT
========================= */

async function loadAdmin() {

  try {

    const data =
      await api("/api/admin/me");


    if (!data.success || !data.user) {

      location.href = "/admin/login.html";
      return;

    }


    const username =
      data.user.username || "Administrator";


    $("adminName").textContent =
      username;


    $("avatar").textContent =
      username.charAt(0).toUpperCase();


    $("welcome").textContent =
      `Signed in as ${username}. Your administrator session is active.`;

  }

  catch (error) {

    $("welcome").textContent =
      error.message;

  }

}


/* =========================
   USERS
========================= */

async function loadUsers() {

  const body = $("usersBody");


  body.innerHTML = `
    <tr>
      <td colspan="8" class="empty">
        Loading users...
      </td>
    </tr>
  `;


  try {

    const search =
      $("search").value.trim();


    const status =
      $("statusFilter").value;


    const params =
      new URLSearchParams();


    if (search) {
      params.set("search", search);
    }


    if (status !== "all") {
      params.set("status", status);
    }


    const query =
      params.toString()
        ? "?" + params.toString()
        : "";


    const data =
      await api(
        "/api/admin/users" + query
      );


    const users =
      data.users || [];


    $("totalUsers").textContent =
      data.total ?? users.length;


    $("activeUsers").textContent =
      users.filter(
        user =>
          String(user.status).toLowerCase() === "active"
      ).length;


    $("suspendedUsers").textContent =
      users.filter(
        user =>
          String(user.status).toLowerCase() === "suspended"
      ).length;


    if (!users.length) {

      body.innerHTML = `
        <tr>
          <td colspan="8" class="empty">
            No users found.
          </td>
        </tr>
      `;

      return;

    }


    body.innerHTML =
      users.map(user => {

        const userStatus =
          String(user.status || "active")
            .toLowerCase();


        const badge =
          userStatus === "suspended"
            ? "suspended-badge"
            : "active-badge";


        return `

          <tr>

            <td>
              #${escapeHtml(user.id)}
            </td>

            <td>
              <span class="user-name">
                ${escapeHtml(user.username || "—")}
              </span>
            </td>

            <td>
              ${escapeHtml(user.email || "—")}
            </td>

            <td>
              ${escapeHtml(user.phone || "—")}
            </td>

            <td>
              ${Number(user.balance || 0).toFixed(2)}
            </td>

            <td>
              ${escapeHtml(user.vip_plan || "None")}
            </td>

            <td>
              <span class="badge ${badge}">
                ${escapeHtml(userStatus)}
              </span>
            </td>

            <td>

              <button
                class="small-btn"
                onclick="viewUser(${Number(user.id)})"
              >
                View
              </button>

            </td>

          </tr>

        `;

      }).join("");


  }

  catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHtml(error.message)}
        </td>
      </tr>
    `;

  }

}


async function viewUser(id) {

  $("userModal").classList.add("show");

  $("userDetails").innerHTML =
    "Loading user details...";


  $("modalStatusBtn").dataset.id =
    id;


  try {

    const data =
      await api(
        `/api/admin/users/${id}`
      );


    const user =
      data.user;


    if (!user) {
      throw new Error("User not found.");
    }


    $("modalStatusBtn").dataset.status =
      user.status || "active";


    $("modalStatusBtn").textContent =
      String(user.status).toLowerCase() === "suspended"
        ? "Activate User"
        : "Suspend User";


    $("userDetails").innerHTML = `

      <div class="detail">
        <span>User ID</span>
        <strong>#${escapeHtml(user.id)}</strong>
      </div>

      <div class="detail">
        <span>Username</span>
        <strong>${escapeHtml(user.username)}</strong>
      </div>

      <div class="detail">
        <span>Email</span>
        <strong>${escapeHtml(user.email || "—")}</strong>
      </div>

      <div class="detail">
        <span>Phone</span>
        <strong>${escapeHtml(user.phone || "—")}</strong>
      </div>

      <div class="detail">
        <span>Balance</span>
        <strong>${Number(user.balance || 0).toFixed(2)}</strong>
      </div>

      <div class="detail">
        <span>VIP Plan</span>
        <strong>${escapeHtml(user.vip_plan || "None")}</strong>
      </div>

      <div class="detail">
        <span>Referral Code</span>
        <strong>${escapeHtml(user.referral_code || "—")}</strong>
      </div>

      <div class="detail">
        <span>Status</span>
        <strong>${escapeHtml(user.status || "active")}</strong>
      </div>

      <div class="detail">
        <span>Created</span>
        <strong>${escapeHtml(user.created_at || "—")}</strong>
      </div>

      <div class="detail">
        <span>Last Login</span>
        <strong>${escapeHtml(user.last_login_at || "Never")}</strong>
      </div>

    `;

  }

  catch (error) {

    $("userDetails").innerHTML = `
      <div class="empty">
        ${escapeHtml(error.message)}
      </div>
    `;

  }

}


async function changeUserStatus() {

  const id =
    $("modalStatusBtn").dataset.id;


  const current =
    $("modalStatusBtn").dataset.status || "active";


  const next =
    current === "suspended"
      ? "active"
      : "suspended";


  if (!confirm(
    next === "suspended"
      ? "Suspend this user?"
      : "Activate this user?"
  )) {

    return;

  }


  const button =
    $("modalStatusBtn");


  button.disabled = true;

  button.textContent =
    "Updating...";


  try {

    await api(
      `/api/admin/users/${id}/status`,
      {
        method: "POST",

        body: JSON.stringify({
          status: next
        })
      }
    );


    await viewUser(Number(id));

    await loadUsers();

  }

  catch (error) {

    alert(error.message);

    button.disabled = false;

  }

}


/* =========================
   TASKS
========================= */

async function loadTasks() {

  const body =
    $("tasksBody");


  body.innerHTML = `
    <tr>
      <td colspan="8" class="empty">
        Loading tasks...
      </td>
    </tr>
  `;


  try {

    const search =
      $("taskSearch").value.trim();


    const status =
      $("taskStatusFilter").value;


    const params =
      new URLSearchParams();


    if (search) {
      params.set("search", search);
    }


    if (status !== "all") {
      params.set("status", status);
    }


    const query =
      params.toString()
        ? "?" + params.toString()
        : "";


    const data =
      await api(
        "/api/admin/tasks" + query
      );


    $("totalTasks").textContent =
      data.total ?? 0;


    $("activeTasks").textContent =
      data.active ?? 0;


    $("inactiveTasks").textContent =
      data.inactive ?? 0;


    const tasks =
      data.tasks || [];


    if (!tasks.length) {

      body.innerHTML = `
        <tr>
          <td colspan="8" class="empty">
            No tasks found.
          </td>
        </tr>
      `;

      return;

    }


    body.innerHTML =
      tasks.map(task => {

        const taskStatus =
          String(task.status || "active")
            .toLowerCase();


        const badge =
          taskStatus === "active"
            ? "active-badge"
            : "inactive-badge";


        const link =
          safeUrl(task.task_link);


        return `

          <tr>

            <td>
              #${escapeHtml(task.id)}
            </td>

            <td>

              <span class="user-name">
                ${escapeHtml(task.title)}
              </span>

              <div style="
                color:#87938f;
                font-size:10px;
                margin-top:4px;
                max-width:220px;
              ">
                ${escapeHtml(task.description || "")}
              </div>

            </td>

            <td>
              ${escapeHtml(task.category || "General")}
            </td>

            <td>
              ${Number(task.reward || 0).toFixed(2)}
            </td>

            <td>
              ${Number(task.daily_limit || 1)}
            </td>

            <td>

              ${
                link
                  ? `
                    <a
                      class="link"
                      href="${escapeHtml(link)}"
                      target="_blank"
                      rel="noopener"
                    >
                      Open
                    </a>
                  `
                  : "—"
              }

            </td>

            <td>

              <span class="badge ${badge}">
                ${escapeHtml(taskStatus)}
              </span>

            </td>

            <td>

              <button
                class="small-btn"
                onclick="editTask(${Number(task.id)})"
              >
                Edit
              </button>

              <button
                class="small-btn"
                onclick="toggleTask(${Number(task.id)},'${taskStatus}')"
              >
                ${taskStatus === "active" ? "Off" : "On"}
              </button>

              <button
                class="small-btn"
                onclick="deleteTask(${Number(task.id)})"
              >
                Delete
              </button>

            </td>

          </tr>

        `;

      }).join("");


  }

  catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHtml(error.message)}
        </td>
      </tr>
    `;

  }

}


function openTaskModal() {

  $("taskForm").reset();

  $("taskCategory").value =
    "General";

  $("taskReward").value =
    "1";

  $("taskDailyLimit").value =
    "1";

  $("taskStatus").value =
    "active";


  $("taskModalTitle").textContent =
    "Create Task";


  $("saveTaskBtn").textContent =
    "Create Task";


  $("taskForm").dataset.id =
    "";


  $("taskModal").classList.add("show");

}


async function editTask(id) {

  try {

    const data =
      await api(
        `/api/admin/tasks/${id}`
      );


    const task =
      data.task;


    if (!task) {
      throw new Error("Task not found.");
    }


    $("taskForm").dataset.id =
      String(id);


    $("taskModalTitle").textContent =
      "Edit Task";


    $("saveTaskBtn").textContent =
      "Save Changes";


    $("taskTitle").value =
      task.title || "";


    $("taskCategory").value =
      task.category || "General";


    $("taskReward").value =
      task.reward ?? 0;


    $("taskDailyLimit").value =
      task.daily_limit ?? 1;


    $("taskLink").value =
      task.task_link || "";


    $("taskDescription").value =
      task.description || "";


    $("taskStatus").value =
      task.status || "active";


    $("taskModal").classList.add("show");

  }

  catch (error) {

    alert(error.message);

  }

}


async function saveTask(event) {

  event.preventDefault();


  const id =
    $("taskForm").dataset.id;


  const payload = {

    title:
      $("taskTitle").value.trim(),

    category:
      $("taskCategory").value.trim() ||
      "General",

    reward:
      Number($("taskReward").value),

    daily_limit:
      Number($("taskDailyLimit").value),

    task_link:
      $("taskLink").value.trim(),

    description:
      $("taskDescription").value.trim(),

    status:
      $("taskStatus").value

  };


  if (!payload.title) {

    alert("Task title is required.");
    return;

  }


  if (
    !Number.isFinite(payload.reward) ||
    payload.reward < 0
  ) {

    alert("Reward must be 0 or greater.");
    return;

  }


  if (
    !Number.isInteger(payload.daily_limit) ||
    payload.daily_limit < 1
  ) {

    alert("Daily limit must be at least 1.");
    return;

  }


  const button =
    $("saveTaskBtn");


  button.disabled = true;

  button.textContent =
    "Saving...";


  try {

    if (id) {

      await api(
        `/api/admin/tasks/${id}`,
        {
          method: "PUT",

          body: JSON.stringify(payload)
        }
      );

    }

    else {

      await api(
        "/api/admin/tasks",
        {
          method: "POST",

          body: JSON.stringify(payload)
        }
      );

    }


    closeTaskModal();

    await loadTasks();


    alert(
      id
        ? "Task updated successfully."
        : "Task created successfully."
    );

  }

  catch (error) {

    alert(error.message);

  }

  finally {

    button.disabled = false;

  }

}


async function toggleTask(id, current) {

  const next =
    current === "active"
      ? "inactive"
      : "active";


  if (!confirm(
    next === "inactive"
      ? "Make this task inactive?"
      : "Make this task active?"
  )) {

    return;

  }


  try {

    await api(
      `/api/admin/tasks/${id}/status`,
      {
        method: "POST",

        body: JSON.stringify({
          status: next
        })
      }
    );


    await loadTasks();

  }

  catch (error) {

    alert(error.message);

  }

}


async function deleteTask(id) {

  if (!confirm(
    "Delete this task permanently?"
  )) {

    return;

  }


  try {

    await api(
      `/api/admin/tasks/${id}`,
      {
        method: "DELETE"
      }
    );


    await loadTasks();

  }

  catch (error) {

    alert(error.message);

  }

}


/* =========================
   EARNINGS
========================= */

async function loadEarnings() {

  const body = $("earningsBody");

  body.innerHTML = `
    <tr>
      <td colspan="8" class="empty">
        Loading earnings...
      </td>
    </tr>
  `;

  try {

    const search =
      $("earningSearch").value.trim();

    const status =
      $("earningStatusFilter").value;

    const params =
      new URLSearchParams();

    if (search) {
      params.set("search", search);
    }

    if (status !== "all") {
      params.set("status", status);
    }

    const query =
      params.toString()
        ? "?" + params.toString()
        : "";

    const data =
      await api(
        "/api/admin/earnings" + query
      );

    const earnings =
      data.earnings || [];

    $("totalEarnings").textContent =
      data.total ?? earnings.length;

    $("paidEarnings").textContent =
      earnings.filter(
        item =>
          String(item.status || "")
            .toLowerCase() === "paid"
      ).length;

    $("pendingEarnings").textContent =
      earnings.filter(
        item =>
          String(item.status || "")
            .toLowerCase() === "pending"
      ).length;

    const totalAmount =
      earnings.reduce(
        (sum, item) =>
          sum + Number(item.amount || 0),
        0
      );

    $("totalEarningAmount").textContent =
      totalAmount.toFixed(2);

    if (!earnings.length) {

      body.innerHTML = `
        <tr>
          <td colspan="8" class="empty">
            No earnings found.
          </td>
        </tr>
      `;

      return;
    }

    body.innerHTML =
      earnings.map(item => {

        const earningStatus =
          String(item.status || "paid")
            .toLowerCase();

        let badge = "active-badge";

        if (earningStatus === "pending") {
          badge = "pending-badge";
        }

        if (earningStatus === "cancelled") {
          badge = "inactive-badge";
        }

        return `

          <tr>

            <td>
              #${escapeHtml(item.id)}
            </td>

            <td>
              <span class="user-name">
                ${escapeHtml(
                  item.username ||
                  `User #${item.user_id || "—"}`
                )}
              </span>
            </td>

            <td>
              ${escapeHtml(
                item.task_title ||
                `Task #${item.task_id || "—"}`
              )}
            </td>

            <td>
              ${Number(item.amount || 0).toFixed(2)}
            </td>

            <td>

              <span class="badge ${badge}">
                ${escapeHtml(earningStatus)}
              </span>

            </td>

            <td>
              ${escapeHtml(item.note || "—")}
            </td>

            <td>
              ${escapeHtml(item.created_at || "—")}
            </td>

            <td>

              <button
                class="small-btn"
                onclick="editEarning(${Number(item.id)})"
              >
                Edit
              </button>

              <button
                class="small-btn"
                onclick="deleteEarning(${Number(item.id)})"
              >
                Delete
              </button>

            </td>

          </tr>

        `;

      }).join("");

  }

  catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHtml(error.message)}
        </td>
      </tr>
    `;

  }

}


function openEarningModal() {

  $("earningForm").reset();

  $("earningAmount").value = "0";

  $("earningStatus").value = "paid";

  $("earningModalTitle").textContent =
    "Add Earning";

  $("saveEarningBtn").textContent =
    "Save Earning";

  $("earningForm").dataset.id =
    "";

  $("earningModal").classList.add("show");

}


async function editEarning(id) {

  try {

    const data =
      await api(
        `/api/admin/earnings/${id}`
      );

    const earning =
      data.earning;

    if (!earning) {
      throw new Error("Earning not found.");
    }

    $("earningForm").dataset.id =
      String(id);

    $("earningModalTitle").textContent =
      "Edit Earning";

    $("saveEarningBtn").textContent =
      "Save Changes";

    $("earningUserId").value =
      earning.user_id ?? "";

    $("earningTaskId").value =
      earning.task_id ?? "";

    $("earningAmount").value =
      earning.amount ?? 0;

    $("earningStatus").value =
      earning.status || "paid";

    $("earningNote").value =
      earning.note || "";

    $("earningModal").classList.add("show");

  }

  catch (error) {

    alert(error.message);

  }

}


async function saveEarning(event) {

  event.preventDefault();

  const id =
    $("earningForm").dataset.id;

  const userId =
    $("earningUserId").value.trim();

  const taskId =
    $("earningTaskId").value.trim();

  const amount =
    Number($("earningAmount").value);

  const status =
    $("earningStatus").value;

  const note =
    $("earningNote").value.trim();

  if (
    userId &&
    (
      !Number.isInteger(Number(userId)) ||
      Number(userId) < 1
    )
  ) {

    alert("User ID must be a valid positive number.");

    return;

  }

  if (
    taskId &&
    (
      !Number.isInteger(Number(taskId)) ||
      Number(taskId) < 1
    )
  ) {

    alert("Task ID must be a valid positive number.");

    return;

  }

  if (
    !Number.isFinite(amount) ||
    amount < 0
  ) {

    alert("Amount must be 0 or greater.");

    return;

  }

  const payload = {

    user_id:
      userId
        ? Number(userId)
        : null,

    task_id:
      taskId
        ? Number(taskId)
        : null,

    amount,

    status,

    note

  };

  const button =
    $("saveEarningBtn");

  button.disabled = true;

  button.textContent =
    "Saving...";

  try {

    if (id) {

      await api(
        `/api/admin/earnings/${id}`,
        {
          method: "PUT",
          body: JSON.stringify(payload)
        }
      );

    }

    else {

      await api(
        "/api/admin/earnings",
        {
          method: "POST",
          body: JSON.stringify(payload)
        }
      );

    }

    closeEarningModal();

    await loadEarnings();

    alert(
      id
        ? "Earning updated successfully."
        : "Earning created successfully."
    );

  }

  catch (error) {

    alert(error.message);

  }

  finally {

    button.disabled = false;

    button.textContent =
      id
        ? "Save Changes"
        : "Save Earning";

  }

}


async function deleteEarning(id) {

  if (!confirm(
    "Delete this earning permanently?"
  )) {

    return;

  }

  try {

    await api(
      `/api/admin/earnings/${id}`,
      {
        method: "DELETE"
      }
    );

    await loadEarnings();

  }

  catch (error) {

    alert(error.message);

  }

}


function openEarnings() {

  $("earningsSection").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

}


function closeEarningModal() {

  $("earningModal")
    .classList.remove("show");

}/* =========================
   NAVIGATION
========================= */
/* CREATE USER */

function openCreateUserModal() {

  $("createUserForm").reset();

  $("newBalance").value = "0";
  $("newVipPlan").value = "None";
  $("newUserStatus").value = "active";

  $("createUserModal").classList.add("show");
}


function closeCreateUserModal() {

  $("createUserModal").classList.remove("show");
}


async function saveCreateUser(event) {

  event.preventDefault();

  const username =
    $("newUsername").value.trim();

  const email =
    $("newEmail").value.trim();

  const phone =
    $("newPhone").value.trim();

  const password =
    $("newPassword").value;

  const balance =
    Number($("newBalance").value || 0);

  const vipPlan =
    $("newVipPlan").value.trim() || "None";

  const status =
    $("newUserStatus").value;

  if (!username) {
    alert("Please enter a username.");
    return;
  }

  if (!password || password.length < 6) {
    alert("Password must be at least 6 characters.");
    return;
  }

  if (!Number.isFinite(balance) || balance < 0) {
    alert("Starting balance must be 0 or greater.");
    return;
  }

  try {

    const result = await api(
      "/api/admin/users",
      {
        method: "POST",
        body: JSON.stringify({
          username,
          email,
          phone,
          password,
          balance,
          vip_plan: vipPlan,
          status
        })
      }
    );

    alert(
      `User created successfully!\n\nUsername: ${result.user.username}\nReferral Code: ${result.user.referral_code}`
    );

    closeCreateUserModal();

    await loadUsers();

  } catch (error) {

    alert(
      error.message ||
      "Failed to create user."
    );

  }
}

function openUsers() {

  $("usersSection").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

}


function openTasks() {

  $("tasksSection").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

}

/* =========================
   VIP / PLANS
========================= */

async function loadVipPlans() {

  const body =
    $("vipPlansBody");

  body.innerHTML = `
    <tr>
      <td colspan="8" class="empty">
        Loading VIP plans...
      </td>
    </tr>
  `;

  try {

    const data =
      await api(
        "/api/admin/vip-plans"
      );

    const plans =
      data.plans || [];

    if (!plans.length) {

      body.innerHTML = `
        <tr>
          <td colspan="8" class="empty">
            No VIP plans found.
          </td>
        </tr>
      `;

      return;
    }

    body.innerHTML =
      plans.map(plan => {

        const active =
          Number(plan.active) === 1;

        return `
          <tr>

            <td>
              #${escapeHtml(plan.id)}
            </td>

            <td>
              <strong>
                ${escapeHtml(plan.name)}
              </strong>
            </td>

            <td>
              ৳${Number(plan.price || 0).toFixed(2)}
            </td>

            <td>
              ${Number(plan.duration_days || 0)} days
            </td>

            <td>
              ${Number(plan.tasks_per_day || 0)}
            </td>

            <td>
              ৳${Number(plan.reward_per_task || 0).toFixed(2)}
            </td>

            <td>

              <span class="badge ${
                active
                  ? "active-badge"
                  : "inactive-badge"
              }">

                ${
                  active
                    ? "Active"
                    : "Inactive"
                }

              </span>

            </td>

            <td>

              <button
                class="small-btn"
                onclick="editVipPlan(${Number(plan.id)})"
              >
                Edit
              </button>

            </td>

          </tr>
        `;

      }).join("");

  }

  catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHtml(error.message)}
        </td>
      </tr>
    `;

  }

}


async function editVipPlan(id) {

  try {

    const data =
      await api(
        "/api/admin/vip-plans"
      );

    const plans =
      data.plans || [];

    const plan =
      plans.find(
        item =>
          Number(item.id) ===
          Number(id)
      );

    if (!plan) {

      throw new Error(
        "VIP plan not found."
      );

    }

    $("vipPlanForm").dataset.id =
      String(id);

    $("vipPlanName").value =
      plan.name || "";

    $("vipPlanPrice").value =
      plan.price ?? 0;

    $("vipPlanDuration").value =
      plan.duration_days ?? 30;

    $("vipPlanTasks").value =
      plan.tasks_per_day ?? 2;

    $("vipPlanReward").value =
      plan.reward_per_task ?? 5;

    $("vipPlanActive").value =
      Number(plan.active) === 1
        ? "1"
        : "0";

    $("vipPlanModal")
      .classList.add("show");

  }

  catch (error) {

    alert(
      error.message ||
      "Failed to load VIP plan."
    );

  }

}


function closeVipPlanModal() {

  $("vipPlanModal")
    .classList.remove("show");

}


async function saveVipPlan(event) {

  event.preventDefault();

  const id =
    $("vipPlanForm").dataset.id;

  if (!id) {

    alert(
      "VIP plan ID is missing."
    );

    return;

  }

  const price =
    Number(
      $("vipPlanPrice").value
    );

  const durationDays =
    Number(
      $("vipPlanDuration").value
    );

  const tasksPerDay =
    Number(
      $("vipPlanTasks").value
    );

  const rewardPerTask =
    Number(
      $("vipPlanReward").value
    );

  const active =
    Number(
      $("vipPlanActive").value
    );

  if (
    !Number.isFinite(price) ||
    price < 0
  ) {

    alert(
      "VIP price must be 0 or greater."
    );

    return;

  }

  if (
    !Number.isInteger(durationDays) ||
    durationDays <= 0
  ) {

    alert(
      "Duration must be greater than 0."
    );

    return;

  }

  if (
    !Number.isInteger(tasksPerDay) ||
    tasksPerDay <= 0
  ) {

    alert(
      "Tasks per day must be greater than 0."
    );

    return;

  }

  if (
    !Number.isFinite(rewardPerTask) ||
    rewardPerTask < 0
  ) {

    alert(
      "Reward per task must be 0 or greater."
    );

    return;

  }

  const button =
    $("saveVipPlanBtn");

  button.disabled = true;

  button.textContent =
    "Saving...";

  try {

    await api(
      `/api/admin/vip-plans/${id}`,
      {
        method: "POST",

        body: JSON.stringify({

          price,

          duration_days:
            durationDays,

          tasks_per_day:
            tasksPerDay,

          reward_per_task:
            rewardPerTask,

          active

        })

      }
    );

    closeVipPlanModal();

    await loadVipPlans();

    alert(
      "VIP plan updated successfully."
    );

  }

  catch (error) {

    alert(
      error.message ||
      "Failed to update VIP plan."
    );

  }

  finally {

    button.disabled = false;

    button.textContent =
      "Save Changes";

  }

}


function openVipPlans() {

  $("vipSection")
    .scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  loadVipPlans();

  function openVipPayments() {

  const section =
    document.getElementById(
      "vipPaymentsSection"
    );

  if (!section) {
    return;
  }

  section.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  if (
    window.vipPayments &&
    typeof window.vipPayments.load === "function"
  ) {
    window.vipPayments.load();
  }

}
}
/* =========================
   OPEN WITHDRAWALS
========================= */

function openWithdrawals() {

  const section =
    $("withdrawalsSection");


  if (section) {

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  }


  const filter =
    $("withdrawalStatusFilter");


  withdrawals.load(
    filter
      ? filter.value
      : ""
  );

}

function openFutureModule(name) {

  alert(
    `${name} module will be activated from the admin control center.`
  );

}


function closeModal() {

  $("userModal")
    .classList.remove("show");

}


function closeTaskModal() {

  $("taskModal")
    .classList.remove("show");

}


/* =========================
   LOGOUT
========================= */

async function logout() {

  try {

    await api(
      "/api/admin/logout",
      {
        method: "POST"
      }
    );

  }

  catch (error) {

    console.error(error);

  }


  location.href =
    "/admin/login.html";

}


/* =========================
   EVENTS
========================= */

$("logoutBtn")
  .addEventListener(
    "click",
    logout
  );


$("refreshBtn")
  .addEventListener(
    "click",
    loadUsers
  );


$("searchBtn")
  .addEventListener(
    "click",
    loadUsers
  );


$("statusFilter")
  .addEventListener(
    "change",
    loadUsers
  );


$("usersAction")
  .addEventListener(
    "click",
    openUsers
  );


$("usersNav")
  .addEventListener(
    "click",
    openUsers
  );
$("addUserBtn")
  .addEventListener(
    "click",
    openCreateUserModal
  );


$("createUserForm")
  .addEventListener(
    "submit",
    saveCreateUser
  );


$("cancelCreateUserBtn")
  .addEventListener(
    "click",
    closeCreateUserModal
  );


$("closeCreateUserModal")
  .addEventListener(
    "click",
    closeCreateUserModal
  );


$("createUserModal")
  .addEventListener(
    "click",
    event => {
      if (
        event.target ===
        $("createUserModal")
      ) {
        closeCreateUserModal();
      }
    }
  );

$("tasksAction")
  .addEventListener(
    "click",
    openTasks
  );


$("tasksNav")
  .addEventListener(
    "click",
    openTasks
  );


$("mobileUsers")
  .addEventListener(
    "click",
    openUsers
  );


$("mobileTasks")
  .addEventListener(
    "click",
    openTasks
  );


$("mobileDashboard")
  .addEventListener(
    "click",
    () => {

      window.scrollTo({
        top: 0,
        behavior: "smooth"
      });

    }
  );


$("newTaskBtn")
  .addEventListener(
    "click",
    openTaskModal
  );


$("taskRefreshBtn")
  .addEventListener(
    "click",
    loadTasks
  );


$("taskStatusFilter")
  .addEventListener(
    "change",
    loadTasks
  );


$("taskSearch")
  .addEventListener(
    "keydown",
    event => {

      if (event.key === "Enter") {
        loadTasks();
      }

    }
  );


$("taskForm")
  .addEventListener(
    "submit",
    saveTask
  );


$("cancelTaskBtn")
  .addEventListener(
    "click",
    closeTaskModal
  );


$("closeTaskModal")
  .addEventListener(
    "click",
    closeTaskModal
  );


$("closeModal")
  .addEventListener(
    "click",
    closeModal
  );


$("modalCloseBtn")
  .addEventListener(
    "click",
    closeModal
  );


$("modalStatusBtn")
  .addEventListener(
    "click",
    changeUserStatus
  );


$("userModal")
  .addEventListener(
    "click",
    event => {

      if (
        event.target ===
        $("userModal")
      ) {

        closeModal();

      }

    }
  );


$("taskModal")
  .addEventListener(
    "click",
    event => {

      if (
        event.target ===
        $("taskModal")
      ) {

        closeTaskModal();

      }

    }
  );


$("search")
  .addEventListener(
    "keydown",
    event => {

      if (event.key === "Enter") {
        loadUsers();
      }

    }
  );

$("earningsNav")
  .addEventListener(
    "click",
    openEarnings
  );


$("earningsAction")
  .addEventListener(
    "click",
    openEarnings
  );


$("mobileEarnings")
  .addEventListener(
    "click",
    openEarnings
  );


$("newEarningBtn")
  .addEventListener(
    "click",
    openEarningModal
  );


$("earningRefreshBtn")
  .addEventListener(
    "click",
    loadEarnings
  );


$("earningStatusFilter")
  .addEventListener(
    "change",
    loadEarnings
  );


$("earningSearch")
  .addEventListener(
    "keydown",
    event => {

      if (event.key === "Enter") {
        loadEarnings();
      }

    }
  );


$("earningForm")
  .addEventListener(
    "submit",
    saveEarning
  );


$("cancelEarningBtn")
  .addEventListener(
    "click",
    closeEarningModal
  );


$("closeEarningModal")
  .addEventListener(
    "click",
    closeEarningModal
  );


$("earningModal")
  .addEventListener(
    "click",
    event => {

      if (
        event.target ===
        $("earningModal")
      ) {

        closeEarningModal();

      }

    }
  );
$("vipNav")
  .addEventListener(
    "click",
    openVipPlans
  );
const vipPaymentsNav =
  $("vipPaymentsNav");

if (vipPaymentsNav) {

  vipPaymentsNav.addEventListener(
    "click",
    openVipPayments
  );

}
$("mobileVip")
  .addEventListener(
    "click",
    openVipPlans
  );

$("vipRefreshBtn")
  .addEventListener(
    "click",
    loadVipPlans
  );

$("cancelVipPlanBtn")
  .addEventListener(
    "click",
    closeVipPlanModal
  );

$("closeVipPlanModal")
  .addEventListener(
    "click",
    closeVipPlanModal
  );

$("vipPlanForm")
  .addEventListener(
    "submit",
    saveVipPlan
  );

$("vipPlanModal")
  .addEventListener(
    "click",
    event => {

      if (
        event.target ===
        $("vipPlanModal")
      ) {
        closeVipPlanModal();
      }

    }
  );
/* =========================
   WITHDRAWALS
========================= */

$("withdrawalsNav")
  .addEventListener(
    "click",
    openWithdrawals
  );


$("withdrawalsAction")
  .addEventListener(
    "click",
    openWithdrawals
  );


$("mobileWithdrawals")
  .addEventListener(
    "click",
    openWithdrawals
  );


$("withdrawalsRefreshBtn")
  .addEventListener(
    "click",
    () => {

      const filter =
        $("withdrawalStatusFilter");

      withdrawals.load(
        filter
          ? filter.value
          : ""
      );

    }
  );


$("withdrawalStatusFilter")
  .addEventListener(
    "change",
    event => {

      withdrawals.load(
        event.target.value
      );

    }
  );
/* =========================
   PAYMENT METHODS
========================= */

$("addPaymentMethodBtn")
  .addEventListener(
    "click",
    () => {

      paymentMethods.openCreate();

      const section =
        $("paymentMethodsSection");

      if (section) {
        section.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }

    }
  );


$("paymentMethodsRefreshBtn")
  .addEventListener(
    "click",
    () => {
      paymentMethods.load();
    }
  );


$("paymentMethodForm")
  .addEventListener(
    "submit",
    event => {
      paymentMethods.save(event);
    }
  );


$("cancelPaymentMethodBtn")
  .addEventListener(
    "click",
    () => {
      paymentMethods.close();
    }
  );


$("closePaymentMethodModal")
  .addEventListener(
    "click",
    () => {
      paymentMethods.close();
    }
  );


$("paymentMethodType")
  .addEventListener(
    "change",
    () => {
      paymentMethods.updateFieldVisibility();
    }
  );


$("paymentMethodModal")
  .addEventListener(
    "click",
    event => {

      if (
        event.target ===
        $("paymentMethodModal")
      ) {

        paymentMethods.close();

      }

    }
  );
/* FUTURE MODULE BUTTONS */

const futureButtons = {

  referralsNav: "Referrals",
  chatNav: "Business Chat",
  announcementsNav: "Announcements",
  settingsNav: "Settings",

  mobileReferrals: "Referrals",
  mobileChat: "Business Chat",
  mobileAnnouncements: "Announcements",
  mobileSettings: "Settings"

};

Object.entries(futureButtons)
  .forEach(
    ([id, name]) => {

      const element =
        $(id);

      if (!element) {
        return;
      }

      element.addEventListener(
        "click",
        () => openFutureModule(name)
      );

    }
  );


/* =========================
   START
========================= */

loadAdmin();
withdrawals.load().catch(
  error => {
    console.error(
      "Failed to load withdrawals:",
      error
    );
  }
);

paymentMethods.load().catch(
  error => {
    console.error(
      "Failed to load payment methods:",
      error
    );
  }
);

loadUsers();

loadTasks();

loadEarnings();
