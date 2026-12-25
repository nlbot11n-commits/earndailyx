const $ = id => document.getElementById(id);


/* =====================================================
   API
===================================================== */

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


/* =====================================================
   HELPERS
===================================================== */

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


/* =====================================================
   ADMIN ACCOUNT
===================================================== */

async function loadAdmin() {

  try {

    const data =
      await api("/api/admin/me");


    if (!data.success || !data.user) {

      location.href =
        "/admin/login.html";

      return;

    }


    const username =
      data.user.username ||
      "Administrator";


    if ($("adminName")) {

      $("adminName").textContent =
        username;

    }


    if ($("avatar")) {

      $("avatar").textContent =
        username
          .charAt(0)
          .toUpperCase();

    }


    if ($("welcome")) {

      $("welcome").textContent =
        `Signed in as ${username}. Your administrator session is active.`;

    }

  }

  catch (error) {

    if ($("welcome")) {

      $("welcome").textContent =
        error.message;

    }

  }

}


/* =====================================================
   USERS
===================================================== */

async function loadUsers() {

  const body =
    $("usersTableBody");


  if (!body) {
    return;
  }


  body.innerHTML = `
    <tr>
      <td colspan="8" class="empty">
        Loading users...
      </td>
    </tr>
  `;


  try {

    const search =
      $("userSearch")
        ? $("userSearch").value.trim()
        : "";


    const status =
      $("statusFilter")
        ? $("statusFilter").value
        : "all";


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


    if ($("totalUsers")) {

      $("totalUsers").textContent =
        data.total ?? users.length;

    }


    if ($("activeUsers")) {

      $("activeUsers").textContent =
        users.filter(
          user =>
            String(user.status)
              .toLowerCase() ===
            "active"
        ).length;

    }


    if ($("suspendedUsers")) {

      $("suspendedUsers").textContent =
        users.filter(
          user =>
            String(user.status)
              .toLowerCase() ===
            "suspended"
        ).length;

    }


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
      users
        .map(user => {

          const userStatus =
            String(
              user.status ||
              "active"
            ).toLowerCase();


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
                  ${escapeHtml(
                    user.username ||
                    "—"
                  )}
                </span>
              </td>

              <td>
                ${escapeHtml(
                  user.email ||
                  "—"
                )}
              </td>

              <td>
                ${escapeHtml(
                  user.phone ||
                  "—"
                )}
              </td>

              <td>
                ${Number(
                  user.balance ||
                  0
                ).toFixed(2)}
              </td>

              <td>
                ${escapeHtml(
                  user.vip_plan ||
                  "None"
                )}
              </td>

              <td>

                <span class="badge ${badge}">
                  ${escapeHtml(
                    userStatus
                  )}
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

        })
        .join("");


  }

  catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHtml(
            error.message
          )}
        </td>
      </tr>
    `;

  }

}


async function viewUser(id) {

  if (!$("userModal")) {
    return;
  }


  $("userModal")
    .classList.add("show");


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

      throw new Error(
        "User not found."
      );

    }


    $("modalStatusBtn").dataset.status =
      user.status ||
      "active";


    $("modalStatusBtn").textContent =
      String(user.status)
        .toLowerCase() ===
      "suspended"
        ? "Activate User"
        : "Suspend User";


    $("userDetails").innerHTML = `

      <div class="detail">
        <span>User ID</span>
        <strong>
          #${escapeHtml(user.id)}
        </strong>
      </div>

      <div class="detail">
        <span>Username</span>
        <strong>
          ${escapeHtml(user.username)}
        </strong>
      </div>

      <div class="detail">
        <span>Email</span>
        <strong>
          ${escapeHtml(user.email || "—")}
        </strong>
      </div>

      <div class="detail">
        <span>Phone</span>
        <strong>
          ${escapeHtml(user.phone || "—")}
        </strong>
      </div>

      <div class="detail">
        <span>Balance</span>
        <strong>
          ${Number(
            user.balance || 0
          ).toFixed(2)}
        </strong>
      </div>

      <div class="detail">
        <span>VIP Plan</span>
        <strong>
          ${escapeHtml(
            user.vip_plan ||
            "None"
          )}
        </strong>
      </div>

      <div class="detail">
        <span>Referral Code</span>
        <strong>
          ${escapeHtml(
            user.referral_code ||
            "—"
          )}
        </strong>
      </div>

      <div class="detail">
        <span>Status</span>
        <strong>
          ${escapeHtml(
            user.status ||
            "active"
          )}
        </strong>
      </div>

      <div class="detail">
        <span>Created</span>
        <strong>
          ${escapeHtml(
            user.created_at ||
            "—"
          )}
        </strong>
      </div>

      <div class="detail">
        <span>Last Login</span>
        <strong>
          ${escapeHtml(
            user.last_login_at ||
            "Never"
          )}
        </strong>
      </div>

    `;

  }

  catch (error) {

    $("userDetails").innerHTML = `
      <div class="empty">
        ${escapeHtml(
          error.message
        )}
      </div>
    `;

  }

}


async function changeUserStatus() {

  const id =
    $("modalStatusBtn")
      .dataset.id;


  const current =
    $("modalStatusBtn")
      .dataset.status ||
    "active";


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


    await viewUser(
      Number(id)
    );


    await loadUsers();

  }

  catch (error) {

    alert(
      error.message
    );

    button.disabled = false;

  }

}


/* =====================================================
   CREATE USER
===================================================== */

function openCreateUserModal() {

  if (!$("createUserModal")) {
    return;
  }


  $("createUserForm").reset();


  $("newBalance").value =
    "0";


  $("newVipPlan").value =
    "None";


  $("newUserStatus").value =
    "active";


  $("createUserModal")
    .classList.add("show");

}


function closeCreateUserModal() {

  if (!$("createUserModal")) {
    return;
  }


  $("createUserModal")
    .classList.remove("show");

}


async function saveCreateUser(event) {

  event.preventDefault();


  const username =
    $("newUsername")
      .value
      .trim();


  const email =
    $("newEmail")
      .value
      .trim();


  const phone =
    $("newPhone")
      .value
      .trim();


  const password =
    $("newPassword")
      .value;


  const balance =
    Number(
      $("newBalance")
        .value ||
      0
    );


  const vipPlan =
    $("newVipPlan")
      .value
      .trim() ||
    "None";


  const status =
    $("newUserStatus")
      .value;


  if (!username) {

    alert(
      "Please enter a username."
    );

    return;

  }


  if (
    !password ||
    password.length < 6
  ) {

    alert(
      "Password must be at least 6 characters."
    );

    return;

  }


  if (
    !Number.isFinite(balance) ||
    balance < 0
  ) {

    alert(
      "Starting balance must be 0 or greater."
    );

    return;

  }


  try {

    const result =
      await api(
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

  }

  catch (error) {

    alert(
      error.message ||
      "Failed to create user."
    );

  }

}


/* =====================================================
   TASKS
===================================================== */

async function loadTasks() {

  const body =
    $("tasksBody");


  if (!body) {
    return;
  }


  body.innerHTML = `
    <tr>
      <td colspan="8" class="empty">
        Loading tasks...
      </td>
    </tr>
  `;


  try {

    const search =
      $("taskSearch")
        ? $("taskSearch")
          .value
          .trim()
        : "";


    const status =
      $("taskStatusFilter")
        ? $("taskStatusFilter")
          .value
        : "all";


    const params =
      new URLSearchParams();


    if (search) {
      params.set(
        "search",
        search
      );
    }


    if (status !== "all") {
      params.set(
        "status",
        status
      );
    }


    const query =
      params.toString()
        ? "?" + params.toString()
        : "";


    const data =
      await api(
        "/api/admin/tasks" +
        query
      );


    if ($("totalTasks")) {

      $("totalTasks").textContent =
        data.total ?? 0;

    }


    if ($("activeTasks")) {

      $("activeTasks").textContent =
        data.active ?? 0;

    }


    if ($("inactiveTasks")) {

      $("inactiveTasks").textContent =
        data.inactive ?? 0;

    }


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
      tasks
        .map(task => {

          const taskStatus =
            String(
              task.status ||
              "active"
            ).toLowerCase();


          const badge =
            taskStatus === "active"
              ? "active-badge"
              : "inactive-badge";


          const link =
            safeUrl(
              task.task_link
            );


          return `

            <tr>

              <td>
                #${escapeHtml(task.id)}
              </td>

              <td>

                <span class="user-name">
                  ${escapeHtml(
                    task.title
                  )}
                </span>

                <div style="
                  color:#87938f;
                  font-size:10px;
                  margin-top:4px;
                  max-width:220px;
                ">
                  ${escapeHtml(
                    task.description ||
                    ""
                  )}
                </div>

              </td>

              <td>
                ${escapeHtml(
                  task.category ||
                  "General"
                )}
              </td>

              <td>
                ${Number(
                  task.reward ||
                  0
                ).toFixed(2)}
              </td>

              <td>
                ${Number(
                  task.daily_limit ||
                  1
                )}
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
                  ${escapeHtml(
                    taskStatus
                  )}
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
                  ${
                    taskStatus === "active"
                      ? "Off"
                      : "On"
                  }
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

        })
        .join("");


  }

  catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHtml(
            error.message
          )}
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


  $("taskModal")
    .classList.add("show");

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

      throw new Error(
        "Task not found."
      );

    }


    $("taskForm").dataset.id =
      String(id);


    $("taskModalTitle").textContent =
      "Edit Task";


    $("saveTaskBtn").textContent =
      "Save Changes";


    $("taskTitle").value =
      task.title ||
      "";


    $("taskCategory").value =
      task.category ||
      "General";


    $("taskReward").value =
      task.reward ??
      0;


    $("taskDailyLimit").value =
      task.daily_limit ??
      1;


    $("taskLink").value =
      task.task_link ||
      "";


    $("taskDescription").value =
      task.description ||
      "";


    $("taskStatus").value =
      task.status ||
      "active";


    $("taskModal")
      .classList.add("show");

  }

  catch (error) {

    alert(
      error.message
    );

  }

}


async function saveTask(event) {

  event.preventDefault();


  const id =
    $("taskForm")
      .dataset.id;


  const payload = {

    title:
      $("taskTitle")
        .value
        .trim(),

    category:
      $("taskCategory")
        .value
        .trim() ||
      "General",

    reward:
      Number(
        $("taskReward")
          .value
      ),

    daily_limit:
      Number(
        $("taskDailyLimit")
          .value
      ),

    task_link:
      $("taskLink")
        .value
        .trim(),

    description:
      $("taskDescription")
        .value
        .trim(),

    status:
      $("taskStatus")
        .value

  };


  if (!payload.title) {

    alert(
      "Task title is required."
    );

    return;

  }


  if (
    !Number.isFinite(
      payload.reward
    ) ||
    payload.reward < 0
  ) {

    alert(
      "Reward must be 0 or greater."
    );

    return;

  }


  if (
    !Number.isInteger(
      payload.daily_limit
    ) ||
    payload.daily_limit < 1
  ) {

    alert(
      "Daily limit must be at least 1."
    );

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

          body:
            JSON.stringify(
              payload
            )
        }
      );

    }

    else {

      await api(
        "/api/admin/tasks",
        {
          method: "POST",

          body:
            JSON.stringify(
              payload
            )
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

    alert(
      error.message
    );

  }

  finally {

    button.disabled = false;

  }

}


async function toggleTask(
  id,
  current
) {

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

        body:
          JSON.stringify({
            status: next
          })
      }
    );


    await loadTasks();

  }

  catch (error) {

    alert(
      error.message
    );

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

    alert(
      error.message
    );

  }

}


/* =====================================================
   EARNINGS
===================================================== */

async function loadEarnings() {

  const body =
    $("earningsBody");


  if (!body) {
    return;
  }


  body.innerHTML = `
    <tr>
      <td colspan="8" class="empty">
        Loading earnings...
      </td>
    </tr>
  `;


  try {

    const search =
      $("earningSearch")
        ? $("earningSearch")
          .value
          .trim()
        : "";


    const status =
      $("earningStatusFilter")
        ? $("earningStatusFilter")
          .value
        : "all";


    const params =
      new URLSearchParams();


    if (search) {
      params.set(
        "search",
        search
      );
    }


    if (status !== "all") {
      params.set(
        "status",
        status
      );
    }


    const query =
      params.toString()
        ? "?" + params.toString()
        : "";


    const data =
      await api(
        "/api/admin/earnings" +
        query
      );


    const earnings =
      data.earnings || [];


    if ($("totalEarnings")) {

      $("totalEarnings").textContent =
        data.total ??
        earnings.length;

    }


    if ($("paidEarnings")) {

      $("paidEarnings").textContent =
        earnings.filter(
          item =>
            String(
              item.status ||
              ""
            ).toLowerCase() ===
            "paid"
        ).length;

    }


    if ($("pendingEarnings")) {

      $("pendingEarnings").textContent =
        earnings.filter(
          item =>
            String(
              item.status ||
              ""
            ).toLowerCase() ===
            "pending"
        ).length;

    }


    if ($("totalEarningAmount")) {

      const totalAmount =
        earnings.reduce(
          (sum, item) =>
            sum +
            Number(
              item.amount ||
              0
            ),
          0
        );


      $("totalEarningAmount")
        .textContent =
        totalAmount.toFixed(2);

    }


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
      earnings
        .map(item => {

          const earningStatus =
            String(
              item.status ||
              "paid"
            ).toLowerCase();


          let badge =
            "active-badge";


          if (
            earningStatus ===
            "pending"
          ) {

            badge =
              "pending-badge";

          }


          if (
            earningStatus ===
            "cancelled"
          ) {

            badge =
              "inactive-badge";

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
                    `User #${
                      item.user_id ||
                      "—"
                    }`
                  )}
                </span>
              </td>

              <td>
                ${escapeHtml(
                  item.task_title ||
                  `Task #${
                    item.task_id ||
                    "—"
                  }`
                )}
              </td>

              <td>
                ${Number(
                  item.amount ||
                  0
                ).toFixed(2)}
              </td>

              <td>

                <span class="badge ${badge}">
                  ${escapeHtml(
                    earningStatus
                  )}
                </span>

              </td>

              <td>
                ${escapeHtml(
                  item.note ||
                  "—"
                )}
              </td>

              <td>
                ${escapeHtml(
                  item.created_at ||
                  "—"
                )}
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

        })
        .join("");

  }

  catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHtml(
            error.message
          )}
        </td>
      </tr>
    `;

  }

}


function openEarningModal() {

  $("earningForm").reset();


  $("earningAmount").value =
    "0";


  $("earningStatus").value =
    "paid";


  $("earningModalTitle").textContent =
    "Add Earning";


  $("saveEarningBtn").textContent =
    "Save Earning";


  $("earningForm").dataset.id =
    "";


  $("earningModal")
    .classList.add("show");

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

      throw new Error(
        "Earning not found."
      );

    }


    $("earningForm").dataset.id =
      String(id);


    $("earningModalTitle").textContent =
      "Edit Earning";


    $("saveEarningBtn").textContent =
      "Save Changes";


    $("earningUserId").value =
      earning.user_id ??
      "";


    $("earningTaskId").value =
      earning.task_id ??
      "";


    $("earningAmount").value =
      earning.amount ??
      0;


    $("earningStatus").value =
      earning.status ||
      "paid";


    $("earningNote").value =
      earning.note ||
      "";


    $("earningModal")
      .classList.add("show");

  }

  catch (error) {

    alert(
      error.message
    );

  }

}


async function saveEarning(event) {

  event.preventDefault();


  const id =
    $("earningForm")
      .dataset.id;


  const userId =
    $("earningUserId")
      .value
      .trim();


  const taskId =
    $("earningTaskId")
      .value
      .trim();


  const amount =
    Number(
      $("earningAmount")
        .value
    );


  const status =
    $("earningStatus")
      .value;


  const note =
    $("earningNote")
      .value
      .trim();


  if (
    userId &&
    (
      !Number.isInteger(
        Number(userId)
      ) ||
      Number(userId) < 1
    )
  ) {

    alert(
      "User ID must be a valid positive number."
    );

    return;

  }


  if (
    taskId &&
    (
      !Number.isInteger(
        Number(taskId)
      ) ||
      Number(taskId) < 1
    )
  ) {

    alert(
      "Task ID must be a valid positive number."
    );

    return;

  }


  if (
    !Number.isFinite(amount) ||
    amount < 0
  ) {

    alert(
      "Amount must be 0 or greater."
    );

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

          body:
            JSON.stringify(
              payload
            )
        }
      );

    }

    else {

      await api(
        "/api/admin/earnings",
        {
          method: "POST",

          body:
            JSON.stringify(
              payload
            )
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

    alert(
      error.message
    );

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

    alert(
      error.message
    );

  }

}


function openEarnings() {

  const section =
    $("earningsSection");


  if (section) {

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  }

  loadEarnings();

}

function closeEarningModal() {

  if ($("earningModal")) {

    $("earningModal")
      .classList.remove("show");

  }

}


/* =====================================================
   VIP PLANS
===================================================== */

async function loadVipPlans() {

  const body =
    $("vipPlansBody");


  if (!body) {
    return;
  }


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
      plans
        .map(plan => {

          const active =
            Number(plan.active) ===
            1;


          return `

            <tr>

              <td>
                #${escapeHtml(plan.id)}
              </td>

              <td>
                <strong>
                  ${escapeHtml(
                    plan.name
                  )}
                </strong>
              </td>

              <td>
                ৳${Number(
                  plan.price ||
                  0
                ).toFixed(2)}
              </td>

              <td>
                ${Number(
                  plan.duration_days ||
                  0
                )} days
              </td>

              <td>
                ${Number(
                  plan.tasks_per_day ||
                  0
                )}
              </td>

              <td>
                ৳${Number(
                  plan.reward_per_task ||
                  0
                ).toFixed(2)}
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

        })
        .join("");

  }

  catch (error) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHtml(
            error.message
          )}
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


    $("vipPlanForm")
      .dataset.id =
      String(id);


    $("vipPlanName").value =
      plan.name ||
      "";


    $("vipPlanPrice").value =
      plan.price ??
      0;


    $("vipPlanDuration").value =
      plan.duration_days ??
      30;


    $("vipPlanTasks").value =
      plan.tasks_per_day ??
      2;


    $("vipPlanReward").value =
      plan.reward_per_task ??
      5;


    $("vipPlanActive").value =
      Number(plan.active) ===
      1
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

  if ($("vipPlanModal")) {

    $("vipPlanModal")
      .classList.remove("show");

  }

}


async function saveVipPlan(event) {

  event.preventDefault();


  const id =
    $("vipPlanForm")
      .dataset.id;


  if (!id) {

    alert(
      "VIP plan ID is missing."
    );

    return;

  }


  const price =
    Number(
      $("vipPlanPrice")
        .value
    );


  const durationDays =
    Number(
      $("vipPlanDuration")
        .value
    );


  const tasksPerDay =
    Number(
      $("vipPlanTasks")
        .value
    );


  const rewardPerTask =
    Number(
      $("vipPlanReward")
        .value
    );


  const active =
    Number(
      $("vipPlanActive")
        .value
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
    !Number.isInteger(
      durationDays
    ) ||
    durationDays <= 0
  ) {

    alert(
      "Duration must be greater than 0."
    );

    return;

  }


  if (
    !Number.isInteger(
      tasksPerDay
    ) ||
    tasksPerDay <= 0
  ) {

    alert(
      "Tasks per day must be greater than 0."
    );

    return;

  }


  if (
    !Number.isFinite(
      rewardPerTask
    ) ||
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

        body:
          JSON.stringify({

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

/* =====================================================
   OPEN VIP PLANS
===================================================== */

function openVipPlans() {

  const section =
    $("vipSection");

  if (section) {

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  }

  loadVipPlans();

}

/* =====================================================
   VIP PAYMENTS
===================================================== */

function openVipPayments() {

  const section =
    $("vipPaymentsSection");


  if (!section) {

    return;

  }


  section.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });


  if (
    window.vipPayments &&
    typeof window.vipPayments.load ===
      "function"
  ) {

    window.vipPayments.load();

  }

}


/* =====================================================
   WITHDRAWALS
===================================================== */

function openWithdrawals() {

  const section =
    $("withdrawalsSection");


  if (section) {

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  }


  if (
    typeof withdrawals !==
    "undefined" &&
    withdrawals &&
    typeof withdrawals.load ===
      "function"
  ) {

    const filter =
      $("withdrawalStatusFilter");


    withdrawals.load(
      filter
        ? filter.value
        : ""
    );

  }

}

/* =====================================================
   REFERRAL MANAGEMENT
===================================================== */

async function loadReferralSettings() {

  try {

    const data =
  await api(
    `/api/admin/referrals?t=${Date.now()}`
  );

    const commissions =
      data.commissions || [];

    commissions.forEach(
      commission => {

        const input =
          $(
            `referralLevel${Number(
              commission.generation
            )}`
          );

        if (input) {

          input.value =
            commission.amount ?? 0;

        }

      }
    );

  } catch (error) {

    alert(
      error.message ||
      "Failed to load referral settings."
    );

  }

}

/* =========================================================
   BUSINESS CHAT
========================================================= */

function openBusinessChat() {

  const section =
    $("businessChatSection");

  if (!section) {
    return;
  }

  section.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  loadBusinessChat();
}


async function loadBusinessChat() {

  const body =
    $("businessChatBody");

  if (!body) {
    return;
  }

  body.innerHTML = `
    <tr>
      <td colspan="7" class="empty">
        Loading business chat...
      </td>
    </tr>
  `;

  try {

    const data =
      await api(
        `/api/admin/business-chat?t=${Date.now()}`
      );

    const messages =
      data.messages || [];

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

    body.innerHTML =
      messages.map(message => {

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

        const safeMessage =
          String(message.message || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

        return `
          <tr>

            <td>
              ${message.id}
            </td>

            <td>
              ${username}
            </td>

            <td>
              ${safeMessage}
            </td>

            <td>
              ${sender}
            </td>

            <td>
              ${status}
            </td>

            <td>
              ${message.created_at || "—"}
            </td>

            <td>

              ${
                message.sender_type === "user"
                  ? `
                    <button
                      class="btn primary"
                      type="button"
                      onclick="replyBusinessChat(${message.id})"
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
          ${error.message || "Failed to load business chat."}
        </td>
      </tr>
    `;

  }
}


async function replyBusinessChat(messageId) {

  const message =
    prompt("Write your reply:");

  if (message === null) {
    return;
  }

  const reply =
    message.trim();

  if (!reply) {
    alert("Reply cannot be empty.");
    return;
  }

  try {

    await api(
      `/api/admin/business-chat/${messageId}/reply`,
      {
        method: "POST",
        body: JSON.stringify({
          message: reply
        })
      }
    );

    alert(
      "Reply sent successfully."
    );

    await loadBusinessChat();

  } catch (error) {

    alert(
      error.message ||
      "Could not send reply."
    );

  }
}

function openReferrals() {

  const section =
    $("referralsSection");

  if (section) {

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  }

  loadReferralSettings();

}


async function saveReferralSettings() {

  const button =
    $("saveReferralSettingsBtn");

  const levels = {

    level1:
      Number(
        $("referralLevel1")?.value || 0
      ),

    level2:
      Number(
        $("referralLevel2")?.value || 0
      ),

    level3:
      Number(
        $("referralLevel3")?.value || 0
      ),

    level4:
      Number(
        $("referralLevel4")?.value || 0
      )

  };

  for (
    const amount of
    Object.values(levels)
  ) {

    if (
      !Number.isFinite(amount) ||
      amount < 0
    ) {

      alert(
        "Referral commission must be 0 or greater."
      );

      return;

    }

  }

  if (button) {

    button.disabled = true;

    button.textContent =
      "Saving...";

  }

  try {

    await api(
      "/api/admin/referrals",
      {
        method: "POST",
        body:
          JSON.stringify(
            levels
          )
      }
    );

    alert(
      "Referral settings saved successfully."
    );

    await loadReferralSettings();

  } catch (error) {

    alert(
      error.message ||
      "Failed to save referral settings."
    );

  } finally {

    if (button) {

      button.disabled = false;

      button.textContent =
        "Save Referral Settings";

    }

  }

}
/* =========================================================
   BUSINESS CHAT
========================================================= */

function openBusinessChat() {

  const section =
    $("businessChatSection");

  if (!section) {
    return;
  }

  section.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  loadBusinessChat();
}


async function loadBusinessChat() {

  const body =
    $("businessChatBody");

  if (!body) {
    return;
  }

  body.innerHTML = `
    <tr>
      <td colspan="7" class="empty">
        Loading business chat...
      </td>
    </tr>
  `;

  try {

    const data =
      await api(
        `/api/admin/business-chat?t=${Date.now()}`
      );

    const messages =
      data.messages || [];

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

    body.innerHTML =
      messages.map(message => {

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

        const safeMessage =
          String(message.message || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

        return `
          <tr>

            <td>
              ${message.id}
            </td>

            <td>
              ${username}
            </td>

            <td>
              ${safeMessage}
            </td>

            <td>
              ${sender}
            </td>

            <td>
              ${status}
            </td>

            <td>
              ${message.created_at || "—"}
            </td>

            <td>

              ${
                message.sender_type === "user"
                  ? `
                    <button
                      class="btn primary"
                      type="button"
                      onclick="replyBusinessChat(${message.id})"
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
          ${error.message ||
            "Failed to load business chat."}
        </td>
      </tr>
    `;

  }
}


async function replyBusinessChat(messageId) {

  const message =
    prompt("Write your reply:");

  if (message === null) {
    return;
  }

  const reply =
    message.trim();

  if (!reply) {
    alert("Reply cannot be empty.");
    return;
  }

  try {

    await api(
      `/api/admin/business-chat/${messageId}/reply`,
      {
        method: "POST",
        body: JSON.stringify({
          message: reply
        })
      }
    );

    alert(
      "Reply sent successfully."
    );

    await loadBusinessChat();

  } catch (error) {

    alert(
      error.message ||
      "Could not send reply."
    );

  }
}

/* =====================================================
   NAVIGATION HELPERS
===================================================== */

function openUsers() {

  const section =
    $("usersSection");


  if (section) {

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  }

}


function openTasks() {

  const section =
    $("tasksSection");


  if (section) {

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  }

}


function openFutureModule(name) {

  alert(
    `${name} module will be activated from the admin control center.`
  );

}


/* =====================================================
   MODALS
===================================================== */

function closeModal() {

  if ($("userModal")) {

    $("userModal")
      .classList.remove("show");

  }

}


function closeTaskModal() {

  if ($("taskModal")) {

    $("taskModal")
      .classList.remove("show");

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
        method: "POST"
      }
    );

  }

  catch (error) {

    console.error(
      error
    );

  }


  location.href =
    "/admin/login.html";

}


/* =====================================================
   EVENTS
===================================================== */

document.addEventListener(
  "DOMContentLoaded",
  () => {


    /* =========================
       LOGOUT
    ========================= */

    if ($("logoutBtn")) {

      $("logoutBtn")
        .addEventListener(
          "click",
          logout
        );

    }


    /* =========================
       USERS
    ========================= */

    if ($("refreshBtn")) {

      $("refreshBtn")
        .addEventListener(
          "click",
          loadUsers
        );

    }


    if ($("searchBtn")) {

      $("searchBtn")
        .addEventListener(
          "click",
          loadUsers
        );

    }


    if ($("statusFilter")) {

      $("statusFilter")
        .addEventListener(
          "change",
          loadUsers
        );

    }


    if ($("usersAction")) {

      $("usersAction")
        .addEventListener(
          "click",
          openUsers
        );

    }


    if ($("usersNav")) {

      $("usersNav")
        .addEventListener(
          "click",
          openUsers
        );

    }


    if ($("addUserBtn")) {

      $("addUserBtn")
        .addEventListener(
          "click",
          openCreateUserModal
        );

    }


    if ($("createUserForm")) {

      $("createUserForm")
        .addEventListener(
          "submit",
          saveCreateUser
        );

    }


    if ($("cancelCreateUserBtn")) {

      $("cancelCreateUserBtn")
        .addEventListener(
          "click",
          closeCreateUserModal
        );

    }


    if ($("closeCreateUserModal")) {

      $("closeCreateUserModal")
        .addEventListener(
          "click",
          closeCreateUserModal
        );

    }


    if ($("createUserModal")) {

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

    }


    if ($("userSearch")) {

      $("userSearch")
        .addEventListener(
          "keydown",
          event => {

            if (
              event.key ===
              "Enter"
            ) {

              loadUsers();

            }

          }
        );

    }


    /* =========================
       TASKS
    ========================= */

    if ($("tasksAction")) {

      $("tasksAction")
        .addEventListener(
          "click",
          openTasks
        );

    }


    if ($("tasksNav")) {

      $("tasksNav")
        .addEventListener(
          "click",
          openTasks
        );

    }


    if ($("mobileUsers")) {

      $("mobileUsers")
        .addEventListener(
          "click",
          openUsers
        );

    }


    if ($("mobileTasks")) {

      $("mobileTasks")
        .addEventListener(
          "click",
          openTasks
        );

    }


    if ($("mobileDashboard")) {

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

    }


    if ($("newTaskBtn")) {

      $("newTaskBtn")
        .addEventListener(
          "click",
          openTaskModal
        );

    }


    if ($("taskRefreshBtn")) {

      $("taskRefreshBtn")
        .addEventListener(
          "click",
          loadTasks
        );

    }


    if ($("taskStatusFilter")) {

      $("taskStatusFilter")
        .addEventListener(
          "change",
          loadTasks
        );

    }


    if ($("taskSearch")) {

      $("taskSearch")
        .addEventListener(
          "keydown",
          event => {

            if (
              event.key ===
              "Enter"
            ) {

              loadTasks();

            }

          }
        );

    }


    if ($("taskForm")) {

      $("taskForm")
        .addEventListener(
          "submit",
          saveTask
        );

    }


    if ($("cancelTaskBtn")) {

      $("cancelTaskBtn")
        .addEventListener(
          "click",
          closeTaskModal
        );

    }


    if ($("closeTaskModal")) {

      $("closeTaskModal")
        .addEventListener(
          "click",
          closeTaskModal
        );

    }


    if ($("taskModal")) {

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

    }


    /* =========================
       USER MODAL
    ========================= */

    if ($("closeModal")) {

      $("closeModal")
        .addEventListener(
          "click",
          closeModal
        );

    }


    if ($("modalCloseBtn")) {

      $("modalCloseBtn")
        .addEventListener(
          "click",
          closeModal
        );

    }


    if ($("modalStatusBtn")) {

      $("modalStatusBtn")
        .addEventListener(
          "click",
          changeUserStatus
        );

    }


    if ($("userModal")) {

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

    }


    /* =========================
       EARNINGS
    ========================= */

    if ($("earningsNav")) {

      $("earningsNav")
        .addEventListener(
          "click",
          openEarnings
        );

    }


    if ($("earningsAction")) {

      $("earningsAction")
        .addEventListener(
          "click",
          openEarnings
        );

    }


    if ($("mobileEarnings")) {

      $("mobileEarnings")
        .addEventListener(
          "click",
          openEarnings
        );

    }


    if ($("newEarningBtn")) {

      $("newEarningBtn")
        .addEventListener(
          "click",
          openEarningModal
        );

    }


    if ($("earningRefreshBtn")) {

      $("earningRefreshBtn")
        .addEventListener(
          "click",
          loadEarnings
        );

    }


    if ($("earningStatusFilter")) {

      $("earningStatusFilter")
        .addEventListener(
          "change",
          loadEarnings
        );

    }


    if ($("earningSearch")) {

      $("earningSearch")
        .addEventListener(
          "keydown",
          event => {

            if (
              event.key ===
              "Enter"
            ) {

              loadEarnings();

            }

          }
        );

    }


    if ($("earningForm")) {

      $("earningForm")
        .addEventListener(
          "submit",
          saveEarning
        );

    }


    if ($("cancelEarningBtn")) {

      $("cancelEarningBtn")
        .addEventListener(
          "click",
          closeEarningModal
        );

    }


    if ($("closeEarningModal")) {

      $("closeEarningModal")
        .addEventListener(
          "click",
          closeEarningModal
        );

    }


    if ($("earningModal")) {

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

    }


    /* =========================
       VIP PLANS
    ========================= */

    if ($("vipNav")) {

      $("vipNav")
        .addEventListener(
          "click",
          openVipPlans
        );

    }


    if ($("mobileVip")) {

      $("mobileVip")
        .addEventListener(
          "click",
          openVipPlans
        );

    }


    if ($("vipRefreshBtn")) {

      $("vipRefreshBtn")
        .addEventListener(
          "click",
          loadVipPlans
        );

    }


    if ($("cancelVipPlanBtn")) {

      $("cancelVipPlanBtn")
        .addEventListener(
          "click",
          closeVipPlanModal
        );

    }


    if ($("closeVipPlanModal")) {

      $("closeVipPlanModal")
        .addEventListener(
          "click",
          closeVipPlanModal
        );

    }


    if ($("vipPlanForm")) {

      $("vipPlanForm")
        .addEventListener(
          "submit",
          saveVipPlan
        );

    }


    if ($("vipPlanModal")) {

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

    }


    /* =========================
       VIP PAYMENTS
    ========================= */

    const vipPaymentsNav =
      $("vipPaymentsNav");


    if (vipPaymentsNav) {

      vipPaymentsNav
        .addEventListener(
          "click",
          openVipPayments
        );

    }


    /* =========================
       WITHDRAWALS
    ========================= */

    if ($("withdrawalsNav")) {

      $("withdrawalsNav")
        .addEventListener(
          "click",
          openWithdrawals
        );

    }


    if ($("withdrawalsAction")) {

      $("withdrawalsAction")
        .addEventListener(
          "click",
          openWithdrawals
        );

    }


    if ($("mobileWithdrawals")) {

      $("mobileWithdrawals")
        .addEventListener(
          "click",
          openWithdrawals
        );

    }


    if ($("withdrawalsRefreshBtn")) {

      $("withdrawalsRefreshBtn")
        .addEventListener(
          "click",
          () => {

            if (
              typeof withdrawals ===
              "undefined"
            ) {

              return;

            }


            const filter =
              $("withdrawalStatusFilter");


            withdrawals.load(
              filter
                ? filter.value
                : ""
            );

          }
        );

    }


    if ($("withdrawalStatusFilter")) {

      $("withdrawalStatusFilter")
        .addEventListener(
          "change",
          event => {

            if (
              typeof withdrawals ===
              "undefined"
            ) {

              return;

            }


            withdrawals.load(
              event.target.value
            );

          }
        );

    }


    /* =========================
       PAYMENT METHODS
    ========================= */

    if ($("addPaymentMethodBtn")) {

      $("addPaymentMethodBtn")
        .addEventListener(
          "click",
          () => {

            if (
              typeof paymentMethods ===
              "undefined"
            ) {

              return;

            }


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

    }


    if ($("paymentMethodsRefreshBtn")) {

      $("paymentMethodsRefreshBtn")
        .addEventListener(
          "click",
          () => {

            if (
              typeof paymentMethods ===
              "undefined"
            ) {

              return;

            }


            paymentMethods.load();

          }
        );

    }


    if ($("paymentMethodForm")) {

      $("paymentMethodForm")
        .addEventListener(
          "submit",
          event => {

            if (
              typeof paymentMethods ===
              "undefined"
            ) {

              return;

            }


            paymentMethods.save(
              event
            );

          }
        );

    }


    if ($("cancelPaymentMethodBtn")) {

      $("cancelPaymentMethodBtn")
        .addEventListener(
          "click",
          () => {

            if (
              typeof paymentMethods !==
              "undefined"
            ) {

              paymentMethods.close();

            }

          }
        );

    }


    if ($("closePaymentMethodModal")) {

      $("closePaymentMethodModal")
        .addEventListener(
          "click",
          () => {

            if (
              typeof paymentMethods !==
              "undefined"
            ) {

              paymentMethods.close();

            }

          }
        );

    }


    if ($("paymentMethodType")) {

      $("paymentMethodType")
        .addEventListener(
          "change",
          () => {

            if (
              typeof paymentMethods !==
              "undefined"
            ) {

              paymentMethods
                .updateFieldVisibility();

            }

          }
        );

    }


    if ($("paymentMethodModal")) {

      $("paymentMethodModal")
        .addEventListener(
          "click",
          event => {

            if (
              event.target ===
              $("paymentMethodModal")
            ) {

              if (
                typeof paymentMethods !==
                "undefined"
              ) {

                paymentMethods.close();

              }

            }

          }
        );

    }
/* =========================
   REFERRAL EVENTS
========================= */

if ($("referralsNav")) {

  $("referralsNav")
    .addEventListener(
      "click",
      openReferrals
    );

}

if ($("mobileReferrals")) {

  $("mobileReferrals")
    .addEventListener(
      "click",
      openReferrals
    );

}
if ($("chatNav")) {

  $("chatNav")
    .addEventListener(
      "click",
      openBusinessChat
    );

}

if ($("mobileChat")) {

  $("mobileChat")
    .addEventListener(
      "click",
      openBusinessChat
    );

}

if ($("businessChatRefreshBtn")) {

  $("businessChatRefreshBtn")
    .addEventListener(
      "click",
      loadBusinessChat
    );

}
if ($("saveReferralSettingsBtn")) {

  $("saveReferralSettingsBtn")
    .addEventListener(
      "click",
      saveReferralSettings
    );

}

    /* =========================
       FUTURE MODULES
    ========================= */

    const futureButtons = {
      announcementsNav:
        "Announcements",

      settingsNav:
        "Settings",

      mobileChat:
        "Business Chat",

      mobileAnnouncements:
        "Announcements",

      mobileSettings:
        "Settings"

    };


    Object.entries(
      futureButtons
    )
    .forEach(
      ([id, name]) => {

        const element =
          $(id);


        if (!element) {
          return;
        }


        element.addEventListener(
          "click",
          () =>
            openFutureModule(
              name
            )
        );

      }
    );
/* =========================================================
   EARNDAILYX ADMIN ANNOUNCEMENTS
========================================================= */

(function () {

  const $a = id => document.getElementById(id);

  let announcementEditingId = null;


  /* =======================================================
     OPEN ANNOUNCEMENTS
  ======================================================= */

  window.openAnnouncements = function () {

    const section = $a("announcementsSection");

    if (!section) return;

    document
      .querySelectorAll(".admin-section")
      .forEach(el => {
        el.classList.add("hidden");
      });

    section.classList.remove("hidden");

    document
      .querySelectorAll(".nav-btn")
      .forEach(btn => {
        btn.classList.remove("active");
      });

    const nav = document.querySelector(
      '.nav-btn[data-section="announcements"]'
    );

    if (nav) {
      nav.classList.add("active");
    }

    loadAnnouncements();

  };


  /* =======================================================
     LOAD ANNOUNCEMENTS
  ======================================================= */

  window.loadAnnouncements = async function () {

    const body =
      $a("announcementsTableBody");

    const message =
      $a("announcementsMessage");

    if (!body) return;


    body.innerHTML = `
      <tr>
        <td colspan="6" class="empty-users">
          Loading announcements...
        </td>
      </tr>
    `;


    try {

      const data =
        await api(
          `/api/admin/announcements?t=${Date.now()}`
        );


      const announcements =
        data.announcements || [];


      if (!announcements.length) {

        body.innerHTML = `
          <tr>
            <td colspan="6" class="empty-users">
              No announcements yet.
            </td>
          </tr>
        `;

        return;
      }


      body.innerHTML =
        announcements
          .map(announcement => {

            const id =
              Number(announcement.id);

            const title =
              escapeAnnouncementHtml(
                announcement.title || ""
              );

            const msg =
              escapeAnnouncementHtml(
                announcement.message || ""
              );

            const image =
              String(
                announcement.image_url || ""
              ).trim();

            const status =
              String(
                announcement.status || "active"
              ).toLowerCase();


            const statusHtml =
              status === "active"

                ? `
                  <span class="badge active-badge">
                    Active
                  </span>
                `

                : `
                  <span class="badge inactive-badge">
                    Inactive
                  </span>
                `;


            const imageHtml =
              image

                ? `
                  <img
                    src="${escapeAnnouncementAttribute(image)}"
                    alt="Announcement"
                    style="
                      width:64px;
                      height:44px;
                      object-fit:cover;
                      border-radius:8px;
                      border:1px solid #e2ebe8;
                    "
                    onerror="
                      this.style.display='none';
                    "
                  >
                `

                : `
                  <span class="muted">
                    No image
                  </span>
                `;


            return `
              <tr>

                <td>
                  ${id}
                </td>


                <td>

                  <div
                    style="
                      min-width:180px;
                      max-width:320px;
                    "
                  >

                    <strong>
                      ${title}
                    </strong>

                    <div
                      style="
                        margin-top:5px;
                        color:#64736f;
                        font-size:13px;
                        line-height:1.45;
                        white-space:normal;
                        overflow:hidden;
                        display:-webkit-box;
                        -webkit-line-clamp:3;
                        -webkit-box-orient:vertical;
                      "
                    >
                      ${msg}
                    </div>

                  </div>

                </td>


                <td>
                  ${imageHtml}
                </td>


                <td>
                  ${statusHtml}
                </td>


                <td>
                  ${escapeAnnouncementHtml(
                    announcement.created_at || "—"
                  )}
                </td>


                <td>

                  <div
                    style="
                      display:flex;
                      gap:6px;
                      flex-wrap:wrap;
                    "
                  >

                    <button
                      type="button"
                      class="small-btn"
                      onclick="
                        editAnnouncement(${id})
                      "
                    >
                      Edit
                    </button>


                    <button
                      type="button"
                      class="small-btn danger"
                      onclick="
                        deleteAnnouncement(${id})
                      "
                    >
                      Delete
                    </button>

                  </div>

                </td>

              </tr>
            `;

          })
          .join("");


    } catch (error) {

      body.innerHTML = `
        <tr>
          <td
            colspan="6"
            class="empty-users"
          >
            ${escapeAnnouncementHtml(
              error?.message ||
              "Failed to load announcements."
            )}
          </td>
        </tr>
      `;

    }

  };


  /* =======================================================
     NEW ANNOUNCEMENT
  ======================================================= */

  window.newAnnouncement = function () {

    announcementEditingId = null;

    const form =
      $a("announcementForm");

    if (form) {
      form.reset();
    }


    if ($a("announcementId")) {
      $a("announcementId").value = "";
    }


    if ($a("announcementStatus")) {
      $a("announcementStatus").value =
        "active";
    }


    if ($a("announcementFormTitle")) {
      $a("announcementFormTitle").textContent =
        "Create Announcement";
    }


    if ($a("saveAnnouncementBtn")) {
      $a("saveAnnouncementBtn").textContent =
        "Publish Announcement";
    }


    hideAnnouncementMessage();

    hideAnnouncementPreview();


    const card =
      $a("announcementFormCard");

    if (card) {
      card.classList.remove("hidden");
    }


    const title =
      $a("announcementTitle");

    if (title) {
      title.focus();
    }

  };


  /* =======================================================
     EDIT ANNOUNCEMENT
  ======================================================= */

  window.editAnnouncement = async function (id) {

    const numericId =
      Number(id);

    if (
      !Number.isInteger(numericId) ||
      numericId < 1
    ) {
      return;
    }


    try {

      const data =
        await api(
          `/api/admin/announcements/${numericId}`
        );


      const announcement =
        data.announcement;


      if (!announcement) {
        throw new Error(
          "Announcement not found."
        );
      }


      announcementEditingId =
        numericId;


      if ($a("announcementId")) {
        $a("announcementId").value =
          numericId;
      }


      if ($a("announcementTitle")) {
        $a("announcementTitle").value =
          announcement.title || "";
      }


      if ($a("announcementMessage")) {
        $a("announcementMessage").value =
          announcement.message || "";
      }


      if ($a("announcementImage")) {
        $a("announcementImage").value =
          announcement.image_url || "";
      }


      if ($a("announcementStatus")) {
        $a("announcementStatus").value =
          announcement.status || "active";
      }


      if ($a("announcementFormTitle")) {
        $a("announcementFormTitle").textContent =
          "Edit Announcement";
      }


      if ($a("saveAnnouncementBtn")) {
        $a("saveAnnouncementBtn").textContent =
          "Save Changes";
      }


      hideAnnouncementMessage();


      const card =
        $a("announcementFormCard");

      if (card) {
        card.classList.remove("hidden");
      }


      updateAnnouncementImagePreview();


      const title =
        $a("announcementTitle");

      if (title) {
        title.focus();
      }


    } catch (error) {

      alert(
        error?.message ||
        "Failed to load announcement."
      );

    }

  };


  /* =======================================================
     SAVE ANNOUNCEMENT
  ======================================================= */

  window.saveAnnouncement =
    async function () {

      const title =
        String(
          $a("announcementTitle")?.value ||
          ""
        ).trim();


      const message =
        String(
          $a("announcementMessage")?.value ||
          ""
        ).trim();


      const imageUrl =
        String(
          $a("announcementImage")?.value ||
          ""
        ).trim();


      const status =
        String(
          $a("announcementStatus")?.value ||
          "active"
        ).trim();


      if (!title) {

        showAnnouncementMessage(
          "Announcement title is required.",
          true
        );

        return;

      }


      if (!message) {

        showAnnouncementMessage(
          "Announcement message is required.",
          true
        );

        return;

      }


      if (title.length > 200) {

        showAnnouncementMessage(
          "Announcement title is too long.",
          true
        );

        return;

      }


      if (message.length > 5000) {

        showAnnouncementMessage(
          "Announcement message is too long.",
          true
        );

        return;

      }


      if (
        imageUrl &&
        !/^https?:\/\/.+/i.test(imageUrl)
      ) {

        showAnnouncementMessage(
          "Please enter a valid image URL beginning with http:// or https://.",
          true
        );

        return;

      }


      const button =
        $a("saveAnnouncementBtn");


      if (button) {
        button.disabled = true;
        button.textContent =
          announcementEditingId
            ? "Saving..."
            : "Publishing...";
      }


      try {

        const payload = {

          title,

          message,

          image_url:
            imageUrl || null,

          status:
            status === "inactive"
              ? "inactive"
              : "active"

        };


        let data;


        if (announcementEditingId) {

          data =
            await api(
              `/api/admin/announcements/${announcementEditingId}`,
              {
                method: "PUT",
                body:
                  JSON.stringify(payload)
              }
            );

        } else {

          data =
            await api(
              "/api/admin/announcements",
              {
                method: "POST",
                body:
                  JSON.stringify(payload)
              }
            );

        }


        showAnnouncementMessage(
          data?.message ||
          (
            announcementEditingId
              ? "Announcement updated successfully."
              : "Announcement published successfully."
          ),
          false
        );


        closeAnnouncementForm();


        await loadAnnouncements();


      } catch (error) {

        showAnnouncementMessage(
          error?.message ||
          "Failed to save announcement.",
          true
        );

      } finally {

        if (button) {
          button.disabled = false;

          button.textContent =
            announcementEditingId
              ? "Save Changes"
              : "Publish Announcement";
        }

      }

    };


  /* =======================================================
     DELETE ANNOUNCEMENT
  ======================================================= */

  window.deleteAnnouncement =
    async function (id) {

      const numericId =
        Number(id);


      if (
        !Number.isInteger(numericId) ||
        numericId < 1
      ) {
        return;
      }


      const confirmed =
        confirm(
          "Are you sure you want to delete this announcement?"
        );


      if (!confirmed) {
        return;
      }


      try {

        const data =
          await api(
            `/api/admin/announcements/${numericId}`,
            {
              method: "DELETE"
            }
          );


        alert(
          data?.message ||
          "Announcement deleted successfully."
        );


        await loadAnnouncements();


      } catch (error) {

        alert(
          error?.message ||
          "Failed to delete announcement."
        );

      }

    };


  /* =======================================================
     CLOSE FORM
  ======================================================= */

  window.closeAnnouncementForm =
    function () {

      announcementEditingId = null;


      const card =
        $a("announcementFormCard");

      if (card) {
        card.classList.add("hidden");
      }


      const form =
        $a("announcementForm");

      if (form) {
        form.reset();
      }


      if ($a("announcementId")) {
        $a("announcementId").value = "";
      }


      hideAnnouncementMessage();

      hideAnnouncementPreview();

    };


  /* =======================================================
     IMAGE PREVIEW
  ======================================================= */

  function updateAnnouncementImagePreview() {

    const input =
      $a("announcementImage");

    const preview =
      $a("announcementImagePreview");

    const img =
      $a("announcementPreviewImg");


    if (
      !input ||
      !preview ||
      !img
    ) {
      return;
    }


    const url =
      String(input.value || "").trim();


    if (
      !url ||
      !/^https?:\/\/.+/i.test(url)
    ) {

      hideAnnouncementPreview();

      return;

    }


    img.src = url;

    preview.classList.remove("hidden");


    img.onerror = function () {

      preview.classList.add("hidden");

    };

  }


  function hideAnnouncementPreview() {

    const preview =
      $a("announcementImagePreview");

    const img =
      $a("announcementPreviewImg");


    if (preview) {
      preview.classList.add("hidden");
    }


    if (img) {
      img.removeAttribute("src");
    }

  }


  /* =======================================================
     FORM MESSAGE
  ======================================================= */

  function showAnnouncementMessage(
    message,
    isError
  ) {

    const box =
      $a("announcementFormMessage");


    if (!box) return;


    box.textContent =
      String(message || "");


    box.classList.remove("hidden");


    box.style.color =
      isError
        ? "#b03a31"
        : "#19834c";


    box.style.background =
      isError
        ? "#fff0ef"
        : "#e9f7ef";


    box.style.border =
      isError
        ? "1px solid #f1c7c3"
        : "1px solid #c8ead7";


    box.style.padding =
      "10px 12px";


    box.style.borderRadius =
      "9px";


    box.style.marginTop =
      "10px";

  }


  function hideAnnouncementMessage() {

    const box =
      $a("announcementFormMessage");


    if (!box) return;


    box.textContent = "";

    box.classList.add("hidden");

  }


  function escapeAnnouncementHtml(value) {

    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  }


  function escapeAnnouncementAttribute(value) {

    return escapeAnnouncementHtml(value);

  }


  /* =======================================================
     NAVIGATION
  ======================================================= */

  function setupAnnouncementNavigation() {

    const nav =
      document.querySelector(
        '.nav-btn[data-section="announcements"]'
      );


    if (nav) {

      nav.addEventListener(
        "click",
        function () {

          openAnnouncements();

        }
      );

    }


    const newBtn =
      $a("newAnnouncementBtn");


    if (newBtn) {

      newBtn.addEventListener(
        "click",
        newAnnouncement
      );

    }


    const closeBtn =
      $a("closeAnnouncementFormBtn");


    if (closeBtn) {

      closeBtn.addEventListener(
        "click",
        closeAnnouncementForm
      );

    }


    const cancelBtn =
      $a("cancelAnnouncementBtn");


    if (cancelBtn) {

      cancelBtn.addEventListener(
        "click",
        closeAnnouncementForm
      );

    }


    const refreshBtn =
      $a("refreshAnnouncementsBtn");


    if (refreshBtn) {

      refreshBtn.addEventListener(
        "click",
        loadAnnouncements
      );

    }


    const form =
      $a("announcementForm");


    if (form) {

      form.addEventListener(
        "submit",
        function (event) {

          event.preventDefault();

          saveAnnouncement();

        }
      );

    }


    const imageInput =
      $a("announcementImage");


    if (imageInput) {

      imageInput.addEventListener(
        "input",
        updateAnnouncementImagePreview
      );

    }

  }


  /* =======================================================
     INITIALIZE
  ======================================================= */

  if (
    document.readyState ===
    "loading"
  ) {

    document.addEventListener(
      "DOMContentLoaded",
      setupAnnouncementNavigation
    );

  } else {

    setupAnnouncementNavigation();

  }


})();
     

/* =========================================================
   CURRENT DASHBOARD COMPATIBILITY LAYER
   Keeps the full legacy admin module working with the
   current EARNDAILYX dashboard.html structure.
========================================================= */
(function setupCurrentDashboardCompatibility() {

  function makeTableBody(containerId, bodyId, headers) {

    if ($(bodyId)) return $(bodyId);

    const container = $(containerId);
    if (!container) return null;

    const table = document.createElement("table");
    table.className = "admin-data-table";
    table.style.width = "100%";
    table.style.borderCollapse = "collapse";

    if (Array.isArray(headers) && headers.length) {
      const thead = document.createElement("thead");
      thead.innerHTML = `<tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr>`;
      table.appendChild(thead);
    }

    const tbody = document.createElement("tbody");
    tbody.id = bodyId;
    table.appendChild(tbody);
    container.appendChild(table);

    return tbody;
  }

  function ensureCurrentTables() {

    makeTableBody(
      "tasksContainer",
      "tasksBody",
      ["ID", "Task", "Category", "Reward", "Daily Limit", "Link", "Status", "Action"]
    );

    makeTableBody(
      "vipPlansContainer",
      "vipPlansBody",
      ["ID", "Plan", "Price", "Duration", "Tasks/Day", "Reward", "Status", "Action"]
    );

    makeTableBody(
      "businessChatContainer",
      "businessChatBody",
      ["ID", "User", "Message", "Sender", "Status", "Created", "Action"]
    );

    if (!("announcementsTableBody" in window) || !$("announcementsTableBody")) {
      makeTableBody(
        "announcementsContainer",
        "announcementsTableBody",
        ["ID", "Title", "Message", "Image", "Status", "Action"]
      );
    }

    return true;
  }

  function ensureReferralControls() {

    const container = $("referralSettingsContainer");
    if (!container || $("referralLevel1")) return;

    container.innerHTML = `
      <div class="referral-admin-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;">
        ${[1,2,3,4].map(level => `
          <label style="display:flex;flex-direction:column;gap:6px;min-width:0;">
            <span style="font-weight:700;color:#073b35;">Level ${level}</span>
            <input id="referralLevel${level}" type="number" min="0" step="0.01" value="0" style="width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #dfe7e4;border-radius:10px;">
          </label>
        `).join("")}
      </div>
      <div style="margin-top:14px;">
        <button id="saveReferralSettingsBtn" type="button" class="btn primary">Save Referral Settings</button>
      </div>
    `;

    $("saveReferralSettingsBtn").addEventListener("click", saveReferralSettings);
  }

  function showSection(name) {

    const targetId = name === "overview" ? "overviewSection" : `${name}Section`;
    const target = $(targetId);
    if (!target) return;

    document.querySelectorAll(".admin-section").forEach(section => {
      section.classList.add("hidden");
    });

    target.classList.remove("hidden");

    document.querySelectorAll(".nav-btn[data-section]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.section === name);
    });

    if (name === "users") loadUsers();
    if (name === "tasks") loadTasks();
    if (name === "withdrawals") loadCurrentWithdrawals();
    if (name === "vip") loadVipPlans();
    if (name === "referrals") loadReferralSettings();
    if (name === "business-chat") loadBusinessChat();
    if (name === "announcements" && typeof window.loadAnnouncements === "function") window.loadAnnouncements();
  }

  async function loadCurrentWithdrawals() {

    const container = $("withdrawalsContainer");
    if (!container) return;

    container.innerHTML = `<div class="empty">Loading withdrawals...</div>`;

    try {
      const data = await api(`/api/admin/withdrawals?t=${Date.now()}`);
      const rows = data.withdrawals || [];

      if (!rows.length) {
        container.innerHTML = `<div class="empty">No withdrawals found.</div>`;
        if ($("pendingWithdrawals")) $("pendingWithdrawals").textContent = "0";
        return;
      }

      const pending = rows.filter(row => String(row.status || "").toLowerCase() === "pending").length;
      if ($("pendingWithdrawals")) $("pendingWithdrawals").textContent = String(pending);

      container.innerHTML = `
        <div style="width:100%;overflow-x:auto;">
          <table class="admin-data-table" style="width:100%;border-collapse:collapse;">
            <thead><tr>
              <th>ID</th><th>User</th><th>Amount</th><th>Method</th><th>Account</th><th>Status</th><th>Created</th><th>Action</th>
            </tr></thead>
            <tbody>
              ${rows.map(row => {
                const status = String(row.status || "pending").toLowerCase();
                const action = status === "pending"
                  ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                       <button class="small-btn" type="button" onclick="window.adminWithdrawalAction(${Number(row.id)},'approve')">Approve</button>
                       <button class="small-btn" type="button" onclick="window.adminWithdrawalAction(${Number(row.id)},'reject')">Reject</button>
                     </div>`
                  : "—";
                return `<tr>
                  <td>#${escapeHtml(row.id)}</td>
                  <td>${escapeHtml(row.username || row.user_id || "—")}</td>
                  <td>৳${Number(row.amount || 0).toFixed(2)}</td>
                  <td>${escapeHtml(row.method || row.payment_method || "—")}</td>
                  <td>${escapeHtml(row.account_number || row.account || row.phone || "—")}</td>
                  <td>${escapeHtml(status)}</td>
                  <td>${escapeHtml(row.created_at || "—")}</td>
                  <td>${action}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      `;
    } catch (error) {
      container.innerHTML = `<div class="empty">${escapeHtml(error.message || "Failed to load withdrawals.")}</div>`;
      if ($("pendingWithdrawals")) $("pendingWithdrawals").textContent = "—";
    }
  }

  window.adminWithdrawalAction = async function(id, action) {

    const endpointMap = {
      approve: `/api/admin/withdrawals/${id}/approve`,
      reject: `/api/admin/withdrawals/${id}/reject`,
      cancel: `/api/admin/withdrawals/${id}/cancel`
    };

    const endpoint = endpointMap[action];
    if (!endpoint) return;

    if (!confirm(`${action.charAt(0).toUpperCase() + action.slice(1)} withdrawal #${id}?`)) return;

    try {
      await api(endpoint, { method: "POST" });
      await loadCurrentWithdrawals();
      alert(`Withdrawal ${action}d successfully.`);
    } catch (error) {
      alert(error.message || `Failed to ${action} withdrawal.`);
    }
  };

  function refreshDashboard() {
    loadAdmin();
    loadUsers();
    loadTasks();
    loadCurrentWithdrawals();
    loadVipPlans();
    loadReferralSettings();
    if (typeof window.loadAnnouncements === "function") window.loadAnnouncements();
  }

  function setupNavigation() {

    document.querySelectorAll(".nav-btn[data-section]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        showSection(btn.dataset.section || "overview");
      });
    });

    document.querySelectorAll("[data-management]").forEach(card => {
      card.addEventListener("click", () => {
        const value = card.dataset.management;
        const map = {
          users: "users",
          tasks: "tasks",
          withdrawals: "withdrawals",
          vip: "vip",
          referrals: "referrals",
          chat: "business-chat"
        };
        showSection(map[value] || value || "overview");
      });
    });

    const refresh = $("dashboardRefreshBtn");
    if (refresh) refresh.addEventListener("click", refreshDashboard);

    const sidebarLogout = $("sidebarLogoutBtn");
    if (sidebarLogout) sidebarLogout.addEventListener("click", logout);

    const userSearch = $("userSearch");
    if (userSearch) {
      userSearch.addEventListener("keydown", event => {
        if (event.key === "Enter") loadUsers();
      });
    }

    const userSearchBtn = $("userSearchBtn");
    if (userSearchBtn) userSearchBtn.addEventListener("click", loadUsers);

    const status = $("statusFilter");
    if (status) status.addEventListener("change", loadUsers);

    const menu = $("mobileMenuBtn");
    if (menu) {
      menu.addEventListener("click", () => {
        document.body.classList.toggle("sidebar-open");
      });
    }
  }

  function initialize() {
    ensureCurrentTables();
    ensureReferralControls();
    setupNavigation();

    if ($("adminUsername")) {
      const name = $("adminName")?.textContent || "Administrator";
      $("adminUsername").textContent = name;
    }

    if ($("logoutBtn")) $("logoutBtn").addEventListener("click", logout);

    if ($("overviewSection")) showSection("overview");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }

  window.refreshAdminDashboard = refreshDashboard;
  window.showAdminSection = showSection;

})();

/* =========================
   INITIAL LOAD
========================= */

loadAdmin();

loadUsers();

loadTasks();

loadReferralSettings();

});     

/* =========================================================
   CURRENT DASHBOARD BUTTON / MODAL REPAIR
   Deterministic UI handlers for the current dashboard.
========================================================= */
(function currentDashboardButtonRepair(){

  const esc = value =>
    typeof escapeHtml === "function"
      ? escapeHtml(value ?? "")
      : String(value ?? "").replace(/[&<>"']/g, m => ({
          "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
        }[m]));

  function makeModal(id, title, inner){
    let modal = document.getElementById(id);
    if (modal) return modal;

    document.body.insertAdjacentHTML("beforeend", `
      <div id="${id}" class="modal" style="display:none;position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);align-items:center;justify-content:center;padding:16px;">
        <div class="modal-card" style="width:min(620px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:16px;box-sizing:border-box;">
          <div class="modal-header" style="display:flex;align-items:center;justify-content:space-between;padding:16px 18px;border-bottom:1px solid #dfe7e4;">
            <h3 id="${id}Title" style="margin:0;">${esc(title)}</h3>
            <button type="button" data-close-modal="${id}" style="font-size:24px;border:0;background:transparent;cursor:pointer;">×</button>
          </div>
          ${inner}
        </div>
      </div>
    `);

    modal = document.getElementById(id);

    modal.addEventListener("click", event => {
      if (event.target === modal) closeModalById(id);
    });

    return modal;
  }

  function openModalById(id){
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.style.display = "flex";
    modal.classList.add("show");
  }

  function closeModalById(id){
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.style.display = "none";
    modal.classList.remove("show");
  }

  function ensureUserModal(){
    return makeModal(
      "edxUserModal",
      "User Details",
      `<div id="edxUserDetails" style="padding:18px;">Loading...</div>
       <div style="display:flex;gap:10px;padding:16px 18px;border-top:1px solid #dfe7e4;">
         <button id="edxUserStatus" type="button" class="btn">Change Status</button>
         <button type="button" class="btn" data-close-modal="edxUserModal">Close</button>
       </div>`
    );
  }

  function ensureTaskModal(){
    return makeModal(
      "edxTaskModal",
      "Edit Task",
      `<form id="edxTaskForm">
        <div style="padding:18px;display:grid;gap:12px;">
          <input id="edxTaskTitle" required placeholder="Task title">
          <input id="edxTaskCategory" placeholder="Category">
          <input id="edxTaskReward" type="number" step="0.01" placeholder="Reward">
          <input id="edxTaskLimit" type="number" min="1" placeholder="Daily limit">
          <input id="edxTaskLink" placeholder="Task link">
          <textarea id="edxTaskDescription" placeholder="Description"></textarea>
          <select id="edxTaskStatus">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <div style="display:flex;gap:10px;padding:16px 18px;border-top:1px solid #dfe7e4;">
          <button type="button" class="btn" data-close-modal="edxTaskModal">Cancel</button>
          <button type="submit" class="btn primary">Save Changes</button>
        </div>
      </form>`
    );
  }

  function ensureVipModal(){
    return makeModal(
      "edxVipModal",
      "Edit VIP Plan",
      `<form id="edxVipForm">
        <div style="padding:18px;display:grid;gap:12px;">
          <input id="edxVipName" readonly placeholder="Plan name">
          <input id="edxVipPrice" type="number" step="0.01" placeholder="Price">
          <input id="edxVipDuration" type="number" min="1" placeholder="Duration days">
          <input id="edxVipTasks" type="number" min="1" placeholder="Tasks per day">
          <input id="edxVipReward" type="number" step="0.01" min="0" placeholder="Reward per task">
          <select id="edxVipActive">
            <option value="1">Active</option>
            <option value="0">Inactive</option>
          </select>
        </div>
        <div style="display:flex;gap:10px;padding:16px 18px;border-top:1px solid #dfe7e4;">
          <button type="button" class="btn" data-close-modal="edxVipModal">Cancel</button>
          <button type="submit" class="btn primary">Save Changes</button>
        </div>
      </form>`
    );
  }

  async function fixedViewUser(id){
    const modal = ensureUserModal();
    const details = document.getElementById("edxUserDetails");
    const statusBtn = document.getElementById("edxUserStatus");

    openModalById("edxUserModal");
    details.textContent = "Loading user details...";
    statusBtn.disabled = true;

    try{
      const data = await api(`/api/admin/users/${Number(id)}`);
      const user = data?.user;
      if(!user) throw new Error("User not found.");

      details.innerHTML = `
        <div class="detail"><span>User ID</span><strong>#${esc(user.id)}</strong></div>
        <div class="detail"><span>Username</span><strong>${esc(user.username)}</strong></div>
        <div class="detail"><span>Email</span><strong>${esc(user.email || "—")}</strong></div>
        <div class="detail"><span>Phone</span><strong>${esc(user.phone || "—")}</strong></div>
        <div class="detail"><span>Balance</span><strong>৳${Number(user.balance || 0).toFixed(2)}</strong></div>
        <div class="detail"><span>VIP Plan</span><strong>${esc(user.vip_plan || "None")}</strong></div>
        <div class="detail"><span>Referral Code</span><strong>${esc(user.referral_code || "—")}</strong></div>
        <div class="detail"><span>Status</span><strong>${esc(user.status || "active")}</strong></div>
      `;

      statusBtn.disabled = false;
      statusBtn.textContent =
        String(user.status).toLowerCase() === "suspended"
          ? "Activate User"
          : "Suspend User";

      statusBtn.onclick = async () => {
        const next =
          String(user.status).toLowerCase() === "suspended"
            ? "active"
            : "suspended";

        try{
          await api(`/api/admin/users/${Number(id)}/status`, {
            method:"POST",
            body:JSON.stringify({status:next})
          });
          closeModalById("edxUserModal");
          await loadUsers();
        }catch(error){
          alert(error.message || "Failed to change user status.");
        }
      };

    }catch(error){
      details.innerHTML =
        `<div class="empty">${esc(error.message || "Failed to load user.")}</div>`;
      statusBtn.disabled = true;
    }
  }

  async function fixedEditTask(id){
    ensureTaskModal();
    const form = document.getElementById("edxTaskForm");

    try{
      const data = await api(`/api/admin/tasks/${Number(id)}`);
      const task = data?.task;
      if(!task) throw new Error("Task not found.");

      form.dataset.id = String(id);
      document.getElementById("edxTaskTitle").value = task.title || "";
      document.getElementById("edxTaskCategory").value = task.category || "General";
      document.getElementById("edxTaskReward").value = task.reward ?? 0;
      document.getElementById("edxTaskLimit").value = task.daily_limit ?? 1;
      document.getElementById("edxTaskLink").value = task.task_link || "";
      document.getElementById("edxTaskDescription").value = task.description || "";
      document.getElementById("edxTaskStatus").value = task.status || "active";

      openModalById("edxTaskModal");
    }catch(error){
      alert(error.message || "Failed to load task.");
    }
  }

  async function fixedEditVip(id){
    ensureVipModal();

    try{
      const data = await api("/api/admin/vip-plans");
      const plan = (data?.plans || []).find(
        item => Number(item.id) === Number(id)
      );

      if(!plan) throw new Error("VIP plan not found.");

      document.getElementById("edxVipForm").dataset.id = String(id);
      document.getElementById("edxVipName").value = plan.name || "";
      document.getElementById("edxVipPrice").value = plan.price ?? 0;
      document.getElementById("edxVipDuration").value = plan.duration_days ?? 30;
      document.getElementById("edxVipTasks").value = plan.tasks_per_day ?? 2;
      document.getElementById("edxVipReward").value = plan.reward_per_task ?? 5;
      document.getElementById("edxVipActive").value =
        Number(plan.active) === 1 ? "1" : "0";

      openModalById("edxVipModal");
    }catch(error){
      alert(error.message || "Failed to load VIP plan.");
    }
  }

  function ensureVipExtra(){
    const c=$('vipSection'); if(!c || $('vipPaymentsAdminBox')) return;
    c.insertAdjacentHTML('beforeend',`<div id="vipPaymentsAdminBox" class="admin-subsection"><div class="section-title"><h3>VIP Payment Management</h3><button id="refreshVipPaymentsBtn" class="btn" type="button">Refresh</button></div><div id="vipPaymentsAdminBody" class="table-wrap">Loading...</div></div><div id="paymentMethodsAdminBox" class="admin-subsection"><div class="section-title"><h3>Payment Management</h3><button id="refreshPaymentMethodsBtn" class="btn" type="button">Refresh</button></div><div id="paymentMethodsAdminBody" class="table-wrap">Loading...</div></div>`);
    $('refreshVipPaymentsBtn').onclick=loadVipPaymentsCurrent; $('refreshPaymentMethodsBtn').onclick=loadPaymentMethodsCurrent;
  }
  async function loadVipPaymentsCurrent(){
    ensureVipExtra(); const b=$('vipPaymentsAdminBody'); if(!b)return; b.textContent='Loading...';
    try{const d=await api(`/api/admin/vip-payments?t=${Date.now()}`); const rows=d.payments||[]; b.innerHTML=rows.length?`<table class="admin-data-table"><thead><tr><th>ID</th><th>User</th><th>Plan</th><th>Amount</th><th>Method</th><th>Transaction</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map(x=>`<tr><td>#${esc(x.id)}</td><td>${esc(x.username||x.user_id)}</td><td>${esc(x.vip_plan||'—')}</td><td>৳${Number(x.amount||0).toFixed(2)}</td><td>${esc(x.payment_method||'—')}</td><td>${esc(x.transaction_id||'—')}</td><td>${esc(x.status||'—')}</td><td>${String(x.status||'').toLowerCase()==='pending'?`<div style="display:flex;gap:6px;flex-wrap:wrap;"><button class="small-btn" type="button" onclick="window.reviewVipPayment(${x.id},'approve')">Approve</button><button class="small-btn" type="button" onclick="window.reviewVipPayment(${x.id},'reject')">Reject</button></div>`:'—'}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No VIP payments found.</div>';}catch(e){b.innerHTML=`<div class="empty">${esc(e.message)}</div>`;}
  }
  window.reviewVipPayment=async(id,action)=>{const note=action==='reject'?prompt('Admin note (optional):')||'': ''; if(!confirm(`${action==='approve'?'Approve':'Reject'} VIP payment #${id}?`))return; try{await api(`/api/admin/vip-payments/${id}/${action}`,{method:'POST',body:JSON.stringify({admin_note:note})}); await loadVipPaymentsCurrent(); alert('VIP payment '+action+'d successfully.');}catch(e){alert(e.message||'Action failed.');}};

  async function loadPaymentMethodsCurrent(){
    ensureVipExtra(); const b=$('paymentMethodsAdminBody'); if(!b)return; b.textContent='Loading...';
    try{const d=await api(`/api/admin/payment-methods?t=${Date.now()}`); const rows=d.methods||[]; b.innerHTML=`<div style="margin-bottom:12px"><button class="btn primary" onclick="window.addPaymentMethodCurrent()">+ Add Payment Method</button></div>`+(rows.length?`<table class="admin-data-table"><thead><tr><th>Name</th><th>Type</th><th>Account</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.type||'—')}</td><td>${esc(x.account_number||'—')}</td><td>${Number(x.active)===1?'Active':'Inactive'}</td><td><button class="small-btn" onclick="window.editPaymentMethodCurrent(${x.id})">Edit</button> <button class="small-btn" onclick="window.deletePaymentMethodCurrent(${x.id})">Delete</button></td></tr>`).join('')}</tbody></table>`:'<div class="empty">No payment methods added yet.</div>');}catch(e){b.innerHTML=`<div class="empty">${esc(e.message)}</div>`;}
  }
  function paymentForm(existing){
    const x=existing||{}; const html=`<div id="paymentMethodModal" class="modal"><div class="modal-card"><div class="modal-header"><h3>${x.id?'Edit':'Add'} Payment Method</h3><button id="pmClose">×</button></div><form id="pmForm"><div class="modal-body"><input id="pmName" placeholder="Name" value="${esc(x.name||'')}"><input id="pmType" placeholder="Type" value="${esc(x.type||'mobile')}"><input id="pmAccountName" placeholder="Account name" value="${esc(x.account_name||'')}"><input id="pmAccountNumber" placeholder="Account number" value="${esc(x.account_number||'')}"><input id="pmBankName" placeholder="Bank name" value="${esc(x.bank_name||'')}"><input id="pmBranchName" placeholder="Branch" value="${esc(x.branch_name||'')}"><input id="pmRouting" placeholder="Routing number" value="${esc(x.routing_number||'')}"><input id="pmQr" placeholder="QR image URL" value="${esc(x.qr_image||'')}"><textarea id="pmInstructions" placeholder="Instructions">${esc(x.instructions||'')}</textarea><select id="pmActive"><option value="1" ${Number(x.active)!==0?'selected':''}>Active</option><option value="0" ${Number(x.active)===0?'selected':''}>Inactive</option></select><input id="pmOrder" type="number" min="0" value="${Number(x.display_order||0)}"></div><div class="modal-footer"><button id="pmCancel" type="button">Cancel</button><button class="btn primary" type="submit">Save</button></div></form></div></div>`; document.body.insertAdjacentHTML('beforeend',html); const m=$('paymentMethodModal'); const close=()=>m.remove(); $('pmClose').onclick=close; $('pmCancel').onclick=close; $('pmForm').onsubmit=async e=>{e.preventDefault(); const payload={name:$('pmName').value.trim(),type:$('pmType').value.trim(),account_name:$('pmAccountName').value.trim(),account_number:$('pmAccountNumber').value.trim(),bank_name:$('pmBankName').value.trim(),branch_name:$('pmBranchName').value.trim(),routing_number:$('pmRouting').value.trim(),qr_image:$('pmQr').value.trim(),instructions:$('pmInstructions').value.trim(),active:Number($('pmActive').value),display_order:Number($('pmOrder').value||0)}; try{await api(x.id?`/api/admin/payment-methods/${x.id}`:'/api/admin/payment-methods',{method:'POST',body:JSON.stringify(payload)});close();loadPaymentMethodsCurrent();}catch(err){alert(err.message||'Failed to save payment method.');}}; }
  window.addPaymentMethodCurrent=()=>paymentForm();
  window.editPaymentMethodCurrent=async id=>{try{const d=await api('/api/admin/payment-methods'); const x=(d.methods||[]).find(v=>Number(v.id)===Number(id)); if(x)paymentForm(x);}catch(e){alert(e.message);}};
  window.deletePaymentMethodCurrent=async id=>{if(!confirm('Delete this payment method?'))return;try{await api(`/api/admin/payment-methods/${id}`,{method:'DELETE'});loadPaymentMethodsCurrent();}catch(e){alert(e.message||'Delete failed.');}};

  function initVipManagement(){
    const vip = $("vipSection");
    if(vip){
      ensureVipExtra();
      loadVipPaymentsCurrent();
      loadPaymentMethodsCurrent();
    }
  }

  document.addEventListener("click", event => {
    const close = event.target.closest("[data-close-modal]");
    if(close){
      event.preventDefault();
      closeModalById(close.getAttribute("data-close-modal"));
      return;
    }

    const button = event.target.closest("button");
    if(!button) return;

    const onclick = button.getAttribute("onclick") || "";

    let match = onclick.match(/(?:window\.)?viewUser\(\s*(\d+)\s*\)/);
    if(match){
      event.preventDefault();
      event.stopPropagation();
      fixedViewUser(Number(match[1]));
      return;
    }

    match = onclick.match(/(?:window\.)?editTask\(\s*(\d+)\s*\)/);
    if(match){
      event.preventDefault();
      event.stopPropagation();
      fixedEditTask(Number(match[1]));
      return;
    }

    match = onclick.match(/(?:window\.)?editVipPlan\(\s*(\d+)\s*\)/);
    if(match){
      event.preventDefault();
      event.stopPropagation();
      fixedEditVip(Number(match[1]));
    }
  }, true);

  function setupAddTaskButton(){
    const button = document.getElementById("addTaskBtn");
    if(!button || button.dataset.edxBound === "1") return;
    button.dataset.edxBound = "1";
    button.addEventListener("click", () => {
      ensureTaskModal();
      const form = document.getElementById("edxTaskForm");
      if(!form) return;
      form.reset();
      form.dataset.id = "";
      document.getElementById("edxTaskCategory").value = "General";
      document.getElementById("edxTaskReward").value = "0";
      document.getElementById("edxTaskLimit").value = "1";
      document.getElementById("edxTaskStatus").value = "active";
      const title = document.getElementById("edxTaskModalTitle");
      if(title) title.textContent = "Add Task";
      openModalById("edxTaskModal");
    });
  }

  function setupForms(){
    const taskForm = document.getElementById("edxTaskForm");
    if(taskForm){
      taskForm.onsubmit = async event => {
        event.preventDefault();
        const id = taskForm.dataset.id;
        try{
          const payload = {
            title:document.getElementById("edxTaskTitle").value.trim(),
            category:document.getElementById("edxTaskCategory").value.trim() || "General",
            reward:Number(document.getElementById("edxTaskReward").value),
            daily_limit:Number(document.getElementById("edxTaskLimit").value),
            task_link:document.getElementById("edxTaskLink").value.trim(),
            description:document.getElementById("edxTaskDescription").value.trim(),
            status:document.getElementById("edxTaskStatus").value
          };
          await api(id ? `/api/admin/tasks/${Number(id)}` : "/api/admin/tasks", {
            method:id ? "PUT" : "POST",
            body:JSON.stringify(payload)
          });
          closeModalById("edxTaskModal");
          await loadTasks();
          alert("Task updated successfully.");
        }catch(error){
          alert(error.message || "Failed to update task.");
        }
      };
    }

    const vipForm = document.getElementById("edxVipForm");
    if(vipForm){
      vipForm.onsubmit = async event => {
        event.preventDefault();
        const id = vipForm.dataset.id;
        try{
          await api(`/api/admin/vip-plans/${Number(id)}`, {
            method:"POST",
            body:JSON.stringify({
              price:Number(document.getElementById("edxVipPrice").value),
              duration_days:Number(document.getElementById("edxVipDuration").value),
              tasks_per_day:Number(document.getElementById("edxVipTasks").value),
              reward_per_task:Number(document.getElementById("edxVipReward").value),
              active:Number(document.getElementById("edxVipActive").value)
            })
          });
          closeModalById("edxVipModal");
          await loadVipPlans();
          alert("VIP plan updated successfully.");
        }catch(error){
          alert(error.message || "Failed to update VIP plan.");
        }
      };
    }
  }

  function boot(){
    ensureUserModal();
    ensureTaskModal();
    ensureVipModal();

    window.viewUser = fixedViewUser;
    window.editTask = fixedEditTask;
    window.editVipPlan = fixedEditVip;

    setupForms();
    setupAddTaskButton();
    initVipManagement();
  }

  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", boot, {once:true});
  }else{
    boot();
  }

})();

/* =========================================================
   USER MANAGEMENT - REDUCE BALANCE
   Keeps the existing View/User Details system intact.
========================================================= */
(function userBalanceControls(){
  const originalViewUser = window.viewUser;
  if (typeof originalViewUser !== "function") return;

  async function addBalanceButton(id){
    const modal = document.getElementById("edxUserModal");
    if (!modal) return;

    const statusBtn = document.getElementById("edxUserStatus");
    if (!statusBtn) return;

    let reduceBtn = document.getElementById("edxReduceBalance");
    if (!reduceBtn) {
      reduceBtn = document.createElement("button");
      reduceBtn.id = "edxReduceBalance";
      reduceBtn.type = "button";
      reduceBtn.className = "btn";
      reduceBtn.textContent = "Reduce Balance";
      statusBtn.parentNode.insertBefore(reduceBtn, statusBtn.nextSibling);
    }

    reduceBtn.disabled = false;
    reduceBtn.onclick = async function(){
      try {
        const data = await api(`/api/admin/users/${Number(id)}`);
        const user = data?.user;
        if (!user) throw new Error("User not found.");

        const currentBalance = Number(user.balance || 0);
        if (currentBalance <= 0) {
          alert("This user's balance is already ৳0.00.");
          return;
        }

        const raw = prompt(
          `Current balance: ৳${currentBalance.toFixed(2)}\n\nEnter the amount to reduce:`
        );
        if (raw === null) return;

        const amount = Number(String(raw).trim());
        if (!Number.isFinite(amount) || amount <= 0) {
          alert("Please enter a valid amount greater than 0.");
          return;
        }
        if (amount > currentBalance) {
          alert(`Amount cannot be greater than the current balance of ৳${currentBalance.toFixed(2)}.`);
          return;
        }

        const confirmed = confirm(
          `Confirm balance reduction?\n\nUser: ${user.username}\nCurrent balance: ৳${currentBalance.toFixed(2)}\nReduce: ৳${amount.toFixed(2)}\nNew balance: ৳${(currentBalance - amount).toFixed(2)}`
        );
        if (!confirmed) return;

        reduceBtn.disabled = true;
        reduceBtn.textContent = "Reducing...";

        await api(`/api/admin/users/${Number(id)}/reduce-balance`, {
          method: "POST",
          body: JSON.stringify({ amount })
        });

        alert("Balance reduced successfully.");
        await originalViewUser(Number(id));
        if (typeof window.loadUsers === "function") await window.loadUsers();
      } catch (error) {
        alert(error?.message || "Failed to reduce user balance.");
      } finally {
        const btn = document.getElementById("edxReduceBalance");
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Reduce Balance";
        }
      }
    };
  }

  window.viewUser = async function(id){
    await originalViewUser(Number(id));
    await addBalanceButton(Number(id));
  };
})();


/* =========================================================
   VIP PAYMENT PANELS - FINAL VISIBILITY SAFETY
========================================================= */
(function(){
  function forceVipPanels(){
    const vip=document.getElementById('vipSection');
    if(!vip) return;
    const panels=[document.getElementById('vipPaymentsAdminBox'),document.getElementById('paymentMethodsAdminBox')];
    panels.forEach(p=>{ if(p){ p.style.display='block'; p.style.visibility='visible'; p.style.opacity='1'; } });
    const vp=document.getElementById('vipPaymentsAdminBody');
    const pm=document.getElementById('paymentMethodsAdminBody');
    if(vp && !vp.dataset.visibilityBound){
      vp.dataset.visibilityBound='1';
      if(typeof window.loadVipPaymentsCurrent==='function') window.loadVipPaymentsCurrent();
    }
    if(pm && !pm.dataset.visibilityBound){
      pm.dataset.visibilityBound='1';
      if(typeof window.loadPaymentMethodsCurrent==='function') window.loadPaymentMethodsCurrent();
    }
  }
  window.ensureVipPaymentPanels=forceVipPanels;
  document.addEventListener('click',function(e){
    const b=e.target.closest('[data-section="vip"],[data-management="vip"]');
    if(b) setTimeout(forceVipPanels,50);
  });
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>setTimeout(forceVipPanels,100),{once:true});
  else setTimeout(forceVipPanels,100);
})();
