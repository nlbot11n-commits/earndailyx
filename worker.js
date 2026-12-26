import {
  ensureWithdrawalSchema,
  createWithdrawal,
  approveWithdrawal,
  rejectWithdrawal,
  cancelWithdrawal,
  listWithdrawals,
  getWithdrawalEligibility
} from "./withdrawals.js";
const APP_NAME = "EARNDAILYX";
const SESSION_COOKIE = "earndailyx_admin_session";
const SESSION_MAX_AGE = 604800;

/* =========================================================
   CORS / RESPONSE HELPERS
========================================================= */

const corsHeaders = () => ({
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
});

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(),
      ...extra
    }
  });

const htmlRedirect = location =>
  new Response(null, {
    status: 302,
    headers: {
      Location: location,
      "Cache-Control": "no-store"
    }
  });

/* =========================================================
   COOKIE HELPERS
========================================================= */

function parseCookies(request) {
  const out = {};

  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const i = part.indexOf("=");

    if (i < 0) continue;

    const k = part.slice(0, i).trim();

    if (k) {
      out[k] = part.slice(i + 1).trim();
    }
  }

  return out;
}

/* =========================================================
   CRYPTO
========================================================= */

function base64url(bytes) {
  let s = "";

  for (const b of bytes) {
    s += String.fromCharCode(b);
  }

  return btoa(s)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64urlToBytes(v) {
  const n = String(v || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const p = n + "=".repeat((4 - n.length % 4) % 4);

  const b = atob(p);

  return Uint8Array.from(
    b,
    c => c.charCodeAt(0)
  );
}

function randomToken(bytes = 32) {
  const a = new Uint8Array(bytes);

  crypto.getRandomValues(a);

  return base64url(a);
}

async function hashPassword(password, saltBytes = null) {
  const salt =
    saltBytes ||
    crypto.getRandomValues(new Uint8Array(16));

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256"
    },
    key,
    256
  );

  return {
    hash: base64url(new Uint8Array(bits)),
    salt: base64url(salt)
  };
}

async function verifyPassword(
  password,
  storedHash,
  storedSalt
) {
  if (!storedHash || !storedSalt) {
    return false;
  }

  return (
    await hashPassword(
      password,
      base64urlToBytes(storedSalt)
    )
  ).hash === storedHash;
}

/* =========================================================
   DATABASE SCHEMA
========================================================= */

async function ensureSchema(env) {

  /* ADMIN USERS */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS admin_users(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_login_at TEXT
    )
  `).run();


  /* ADMIN SESSIONS */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS admin_sessions(
      token TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();


  /* USERS */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT,
      phone TEXT,
      password_hash TEXT,
      password_salt TEXT,
      balance REAL NOT NULL DEFAULT 0,
      vip_plan TEXT NOT NULL DEFAULT 'None',
      referral_code TEXT UNIQUE,
      referred_by INTEGER,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_login_at TEXT
    )
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_users_username
    ON users(username)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_users_status
    ON users(status)
  `).run();

  /* =======================================================
     VIP PLANS
  ======================================================= */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS vip_plans(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      price REAL NOT NULL DEFAULT 0,
      duration_days INTEGER NOT NULL DEFAULT 30,
      tasks_per_day INTEGER NOT NULL DEFAULT 2,
      reward_per_task REAL NOT NULL DEFAULT 5,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT
    )
  `).run();


  /* =======================================================
     VIP PAYMENTS
  ======================================================= */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS vip_payments(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      vip_plan_id INTEGER NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT '',
      transaction_id TEXT NOT NULL DEFAULT '',
      proof TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TEXT
    )
  `).run();


  /* =======================================================
     VIP MEMBERSHIPS
  ======================================================= */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS vip_memberships(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      vip_plan_id INTEGER NOT NULL,
      payment_id INTEGER,
      start_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();


  /* =======================================================
     REFERRAL COMMISSIONS
  ======================================================= */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS referral_commissions(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      source_user_id INTEGER NOT NULL,
      generation INTEGER NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      vip_payment_id INTEGER,
      status TEXT NOT NULL DEFAULT 'paid',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();
     /* =======================================================
     VIP PLAN REFERRAL COMMISSIONS
  ======================================================= */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS vip_plan_commissions(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vip_plan_id INTEGER NOT NULL,
      generation INTEGER NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT,
      UNIQUE(vip_plan_id, generation)
    )
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_vip_plan_commissions_plan
    ON vip_plan_commissions(vip_plan_id)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_vip_plan_commissions_generation
    ON vip_plan_commissions(generation)
  `).run();
  
  /* TASKS */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS tasks(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      reward REAL NOT NULL DEFAULT 0,
      daily_limit INTEGER NOT NULL DEFAULT 1,
      task_link TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT
    )
  `).run();

  /* =======================================================
     DEFAULT VIP 0
  ======================================================= */

  await env.DB.prepare(`
    INSERT OR IGNORE INTO vip_plans (
      name,
      price,
      duration_days,
      tasks_per_day,
      reward_per_task,
      active
    )
    VALUES (
      'VIP 0',
      150,
      30,
      2,
      5,
      1
    )
  `).run();
   
  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_tasks_status
    ON tasks(status)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_tasks_category
    ON tasks(category)
  `).run();


  /* =======================================================
     EARNINGS
  ======================================================= */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS earnings(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT NOT NULL DEFAULT '',
      task_id INTEGER,
      task_title TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'paid',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT
    )
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_earnings_user_id
    ON earnings(user_id)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_earnings_task_id
    ON earnings(task_id)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_earnings_status
    ON earnings(status)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_earnings_created_at
    ON earnings(created_at)
  `).run();

  /* =======================================================
     TASK ATTEMPTS

     Records that a customer has opened/started a task
     before they are allowed to submit it as completed.
  ======================================================= */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS task_attempts(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      task_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'started',
      started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_task_attempts_user
    ON task_attempts(user_id)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_task_attempts_task
    ON task_attempts(task_id)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_task_attempts_status
    ON task_attempts(status)
  `).run();


  /* =======================================================
     TASK COMPLETIONS
  ======================================================= */
  /* =======================================================
     TASK COMPLETIONS

     This table is the secure foundation for automatic
     earnings.

     Customer authentication will use this later.
  ======================================================= */

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS task_completions(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      task_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      earning_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_task_completions_user
    ON task_completions(user_id)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_task_completions_task
    ON task_completions(task_id)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_task_completions_date
    ON task_completions(completed_at)
  `).run();


    await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS idx_task_completions_status
    ON task_completions(status)
  `).run();


  /* =======================================================
     WITHDRAWALS
  ======================================================= */

  await ensureWithdrawalSchema(env);
/* =========================================================
   CUSTOMER SESSIONS
========================================================= */

await env.DB.prepare(`
  CREATE TABLE IF NOT EXISTS customer_sessions(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`).run();

await env.DB.prepare(`
  CREATE INDEX IF NOT EXISTS idx_customer_sessions_token
  ON customer_sessions(token)
`).run();

await env.DB.prepare(`
  CREATE INDEX IF NOT EXISTS idx_customer_sessions_user
  ON customer_sessions(user_id)
`).run();

  /* =========================================================
   BUSINESS CHAT
========================================================= */

await env.DB.prepare(`
  CREATE TABLE IF NOT EXISTS business_chat_messages(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    sender_type TEXT NOT NULL DEFAULT 'user',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unread',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TEXT
  )
`).run();

await env.DB.prepare(`
  CREATE INDEX IF NOT EXISTS idx_business_chat_user
  ON business_chat_messages(user_id)
`).run();

await env.DB.prepare(`
  CREATE INDEX IF NOT EXISTS idx_business_chat_status
  ON business_chat_messages(status)
`).run();
/* =========================================================
   ANNOUNCEMENTS
========================================================= */

await env.DB.prepare(`
  CREATE TABLE IF NOT EXISTS announcements(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    image_url TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT
  )
`).run();

await env.DB.prepare(`
  CREATE INDEX IF NOT EXISTS idx_announcements_status
  ON announcements(status)
`).run();

await env.DB.prepare(`
  CREATE INDEX IF NOT EXISTS idx_announcements_created
  ON announcements(created_at)
`).run();
  
}

/* =========================================================
   ADMIN SESSION
========================================================= */

async function getAdmin(request, env) {

  const token =
    parseCookies(request)[SESSION_COOKIE];

  if (!token) {
    return null;
  }

  return await env.DB.prepare(`
    SELECT
      u.id,
      u.username,
      u.active
    FROM admin_sessions s
    JOIN admin_users u
      ON u.id = s.admin_id
    WHERE
      s.token=?
      AND s.expires_at>?
      AND u.active=1
  `)
    .bind(
      token,
      Math.floor(Date.now() / 1000)
    )
    .first();
}
/* =====================================================
   CUSTOMER AUTH HELPER
===================================================== */

async function getCustomer(request, env) {

  const cookies = parseCookies(request);

  const token =
    cookies.earndailyx_customer_session;

  if (!token) {
    return null;
  }

  const customer =
    await env.DB.prepare(`
      SELECT
        u.id,
        u.username,
        u.email,
        u.phone,
        u.balance,
        u.vip_plan,
        u.referral_code,
        u.referred_by,
        u.status
      FROM customer_sessions s
      JOIN users u
        ON u.id = s.user_id
      WHERE
        s.token = ?
        AND s.expires_at > ?
        AND u.status = 'active'
      LIMIT 1
    `)
    .bind(
      token,
      Math.floor(Date.now() / 1000)
    )
    .first();

  return customer || null;
}
const sessionCookie = token =>
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`;

const clearSessionCookie = () =>
  `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/* =========================================================
   JSON BODY
========================================================= */

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/* =========================================================
   ERROR
========================================================= */

const safeError = e =>
  String(e?.message || e || "Unknown server error");

/* =========================================================
   ADMIN STATUS
========================================================= */

async function adminStatus(env) {

  const r = await env.DB
    .prepare(
      "SELECT COUNT(*) AS count FROM admin_users"
    )
    .first();

  return Number(r?.count || 0) > 0;
}

/* =========================================================
   TASK HELPERS
========================================================= */

function validTaskLink(value) {

  const link = String(value || "").trim();

  if (!link) {
    return true;
  }

  try {

    const u = new URL(link);

    return (
      u.protocol === "https:" ||
      u.protocol === "http:"
    );

  } catch {
    return false;
  }
}

function taskPayload(body) {

  const title =
    String(body?.title || "").trim();

  const description =
    String(body?.description || "").trim();

  const category =
    String(body?.category || "General").trim() ||
    "General";

  const reward =
    Number(body?.reward);

  const dailyLimit =
    Number(body?.daily_limit);

  const taskLink =
    String(body?.task_link || "").trim();

  const status =
    String(body?.status || "active")
      .trim()
      .toLowerCase();

  return {
    title,
    description,
    category,
    reward,
    dailyLimit,
    taskLink,
    status
  };
}

function validateTask(p) {

  if (!p.title) {
    return "Task title is required.";
  }

  if (p.title.length > 200) {
    return "Task title is too long.";
  }

  if (!Number.isFinite(p.reward) || p.reward < 0) {
    return "Reward must be 0 or greater.";
  }

  if (
    !Number.isInteger(p.dailyLimit) ||
    p.dailyLimit < 1
  ) {
    return "Daily limit must be at least 1.";
  }

  if (p.dailyLimit > 1000000) {
    return "Daily limit is too large.";
  }

  if (
    p.status !== "active" &&
    p.status !== "inactive"
  ) {
    return "Status must be active or inactive.";
  }

  if (!validTaskLink(p.taskLink)) {
    return "Task link must be a valid HTTP or HTTPS URL.";
  }

  return null;
}

/* =========================================================
   EARNING HELPERS
========================================================= */

function earningPayload(body) {

  const userId =
    body?.user_id === null ||
    body?.user_id === undefined ||
    body?.user_id === ""
      ? null
      : Number(body.user_id);

  const taskId =
    body?.task_id === null ||
    body?.task_id === undefined ||
    body?.task_id === ""
      ? null
      : Number(body.task_id);

  const amount =
    Number(body?.amount);

  const status =
    String(body?.status || "paid")
      .trim()
      .toLowerCase();

  const note =
    String(body?.note || "").trim();

  return {
    userId,
    taskId,
    amount,
    status,
    note
  };
}

function validateEarning(p) {

  if (
    p.userId !== null &&
    (!Number.isInteger(p.userId) || p.userId < 1)
  ) {
    return "Invalid user ID.";
  }

  if (
    p.taskId !== null &&
    (!Number.isInteger(p.taskId) || p.taskId < 1)
  ) {
    return "Invalid task ID.";
  }

  if (
    !Number.isFinite(p.amount) ||
    p.amount < 0
  ) {
    return "Amount must be 0 or greater.";
  }

  if (p.amount > 100000000) {
    return "Amount is too large.";
  }

  if (
    !["paid", "pending", "cancelled"].includes(p.status)
  ) {
    return "Invalid earning status.";
  }

  if (p.note.length > 1000) {
    return "Note is too long.";
  }

  return null;
}

/* =========================================================
   EARNING CONTEXT
========================================================= */

async function getEarningContext(env, userId, taskId) {

  let user = null;
  let task = null;

  if (userId !== null) {

    user = await env.DB.prepare(`
      SELECT
        id,
        username,
        balance,
        status
      FROM users
      WHERE id=?
    `)
      .bind(userId)
      .first();

    if (!user) {
      throw new Error("User not found.");
    }

    if (user.status !== "active") {
      throw new Error("User is not active.");
    }
  }

  if (taskId !== null) {

    task = await env.DB.prepare(`
      SELECT
        id,
        title,
        reward,
        status
      FROM tasks
      WHERE id=?
    `)
      .bind(taskId)
      .first();

    if (!task) {
      throw new Error("Task not found.");
    }
  }

  return {
    user,
    task
  };
}

/* =========================================================
   CREATE AUTOMATIC EARNING
   INTERNAL SECURE FUNCTION

   This function is NOT directly exposed to the public.

   Later the authenticated customer task-completion route
   will call this function.
========================================================= */

async function createAutomaticEarning(
  env,
  userId,
  taskId,
  note = ""
) {

  if (!Number.isInteger(Number(userId)) || Number(userId) < 1) {
    throw new Error("Invalid user ID.");
  }

  if (!Number.isInteger(Number(taskId)) || Number(taskId) < 1) {
    throw new Error("Invalid task ID.");
  }

  const user = await env.DB.prepare(`
    SELECT
      id,
      username,
      balance,
      status
    FROM users
    WHERE id=?
  `)
    .bind(Number(userId))
    .first();

  if (!user) {
    throw new Error("User not found.");
  }

  if (user.status !== "active") {
    throw new Error("User is not active.");
  }

  const task = await env.DB.prepare(`
    SELECT
      id,
      title,
      reward,
      daily_limit,
      status
    FROM tasks
    WHERE id=?
  `)
    .bind(Number(taskId))
    .first();

  if (!task) {
    throw new Error("Task not found.");
  }

  if (task.status !== "active") {
    throw new Error("Task is inactive.");
  }

  const todayCount = await env.DB.prepare(`
    SELECT COUNT(*) AS count
    FROM task_completions
    WHERE
      user_id=?
      AND task_id=?
      AND status='completed'
      AND date(completed_at)=date('now')
  `)
    .bind(
      Number(userId),
      Number(taskId)
    )
    .first();

  const completedToday =
    Number(todayCount?.count || 0);

  if (completedToday >= Number(task.daily_limit || 1)) {
    throw new Error(
      "Daily task limit reached."
    );
  }

  const amount =
    Number(task.reward || 0);

  const earningResult = await env.DB.prepare(`
    INSERT INTO earnings(
      user_id,
      username,
      task_id,
      task_title,
      amount,
      status,
      note
    )
    VALUES(?,?,?,?,?,?,?)
  `)
    .bind(
      user.id,
      user.username,
      task.id,
      task.title,
      amount,
      "paid",
      note || "Automatic task reward"
    )
    .run();

  const earningId =
    Number(earningResult.meta.last_row_id);

  if (amount > 0) {

    await env.DB.prepare(`
      UPDATE users
      SET balance = balance + ?
      WHERE id=?
    `)
      .bind(
        amount,
        user.id
      )
      .run();

  }

  const completionResult =
    await env.DB.prepare(`
      INSERT INTO task_completions(
        user_id,
        task_id,
        status,
        earning_id,
        note
      )
      VALUES(?,?,?,?,?)
    `)
      .bind(
        user.id,
        task.id,
        "completed",
        earningId,
        note || "Automatic task completion"
      )
      .run();

  const completionId =
    Number(completionResult.meta.last_row_id);

  return {
    earningId,
    completionId,
    amount,
    userId: user.id,
    username: user.username,
    taskId: task.id,
    taskTitle: task.title
  };
}

/* =========================================================
   ADMIN FETCH
========================================================= */

async function requireAdmin(request, env) {

  const admin =
    await getAdmin(request, env);

  if (!admin) {
    return null;
  }

  return admin;
}

/* =========================================================
   MAIN FETCH
========================================================= */

export default {

  async fetch(request, env) {

    const url =
      new URL(request.url);


    /* =====================================================
       OPTIONS
    ===================================================== */

    if (request.method === "OPTIONS") {

      return new Response(null, {
        status: 204,
        headers: corsHeaders()
      });

    }


    /* =====================================================
       HEALTH
    ===================================================== */

    if (url.pathname === "/api/health") {

      return json({
        success: true,
        app: APP_NAME,
        status: "online"
      });

    }


    /* =====================================================
       API ROOT
    ===================================================== */

    if (url.pathname === "/api") {

      return json({
        success: true,
        app: APP_NAME,
        message: "EARNDAILYX API is running."
      });

    }
/* =====================================================
   CUSTOMER DAILY TASKS
===================================================== */
/* =====================================================
   CUSTOMER EARNINGS
===================================================== */

if (
  url.pathname === "/api/earnings" &&
  request.method === "GET"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const customer =
      await getCustomer(request, env);

    if (!customer) {
      return json({
        success: false,
        error: "Customer authentication required."
      }, 401);
    }


    const result =
      await env.DB.prepare(`
        SELECT
          id,
          task_id,
          task_title,
          amount,
          status,
          note,
          created_at
        FROM earnings
        WHERE user_id=?
        ORDER BY id DESC
        LIMIT 100
      `)
      .bind(customer.id)
      .all();


    const earnings =
      result.results || [];


    const total =
      earnings.reduce(
        (sum, item) =>
          sum + Number(item.amount || 0),
        0
      );


    return json({
      success: true,

      summary: {
        total_earned: total,
        count: earnings.length
      },

      earnings

    });


  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Could not load earnings."
    }, 500);

  }
}
if (
  url.pathname === "/api/tasks" &&
  request.method === "GET"
) {

  if (!env.DB) {

    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);

  }

  try {

    await ensureSchema(env);

    const customer =
      await getCustomer(request, env);

    if (!customer) {

      return json({
        success: false,
        error: "Customer authentication required."
      }, 401);

    }


    /* ================================================
       ACTIVE VIP MEMBERSHIP
    ================================================ */

    const membership =
      await env.DB.prepare(`
        SELECT
          m.id,
          m.user_id,
          m.vip_plan_id,
          m.start_at,
          m.expires_at,
          m.status,
          p.name AS plan_name,
          p.tasks_per_day,
          p.reward_per_task
        FROM vip_memberships m
        JOIN vip_plans p
          ON p.id = m.vip_plan_id
        WHERE
          m.user_id = ?
          AND m.status = 'active'
          AND datetime(m.expires_at) > datetime('now')
        ORDER BY datetime(m.expires_at) DESC
        LIMIT 1
      `)
      .bind(customer.id)
      .first();


    if (!membership) {

      return json({
        success: false,
        error:
          "Active VIP membership is required to access tasks."
      }, 403);

    }


    /* ================================================
       TODAY'S TOTAL COMPLETIONS
    ================================================ */

    const todayResult =
      await env.DB.prepare(`
        SELECT
          COUNT(*) AS count
        FROM task_completions
        WHERE
          user_id = ?
          AND status = 'completed'
          AND date(completed_at) = date('now')
      `)
      .bind(customer.id)
      .first();


    const completedToday =
      Number(
        todayResult?.count || 0
      );


    const dailyLimit =
      Number(
        membership.tasks_per_day || 0
      );


    const remainingToday =
      Math.max(
        0,
        dailyLimit - completedToday
      );


    /* ================================================
       ACTIVE TASKS
    ================================================ */

    const result =
      await env.DB.prepare(`
        SELECT
          t.id,
          t.title,
          t.description,
          t.category,
          t.reward,
          t.daily_limit,
          t.task_link,
          t.status,

          (
            SELECT COUNT(*)
            FROM task_completions tc
            WHERE
              tc.user_id = ?
              AND tc.task_id = t.id
              AND tc.status = 'completed'
              AND date(tc.completed_at) = date('now')
          ) AS completed_today

        FROM tasks t

        WHERE
          t.status = 'active'

        ORDER BY
          t.id ASC
      `)
      .bind(customer.id)
      .all();


    const tasks =
      (result.results || [])
      .map(task => {

        const completedForTask =
          Number(
            task.completed_today || 0
          );

        const taskDailyLimit =
          Number(
            task.daily_limit || 1
          );

        return {
          id: task.id,
          title: task.title,
          description: task.description,
          category: task.category,
          reward: Number(task.reward || 0),
          daily_limit: taskDailyLimit,
          task_link: task.task_link,
          completed_today:
            completedForTask,
          remaining_today:
            Math.max(
              0,
              taskDailyLimit -
              completedForTask
            ),
          available:
            remainingToday > 0 &&
            completedForTask <
              taskDailyLimit
        };

      });


    return json({
      success: true,

      vip: {
        plan_id:
          membership.vip_plan_id,

        plan_name:
          membership.plan_name,

        start_at:
          membership.start_at,

        expires_at:
          membership.expires_at,

        tasks_per_day:
          dailyLimit,

        reward_per_task:
          Number(
            membership.reward_per_task || 0
          )
      },

      daily: {
        completed:
          completedToday,

        limit:
          dailyLimit,

        remaining:
          remainingToday
      },

      tasks

    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Could not load tasks."
    }, 500);

  }

}


/* =====================================================
   CUSTOMER COMPLETE TASK
===================================================== */
/* =====================================================
   CUSTOMER START TASK
===================================================== */

if (
  url.pathname.startsWith("/api/tasks/") &&
  url.pathname.endsWith("/start") &&
  request.method === "POST"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const customer =
      await getCustomer(request, env);

    if (!customer) {
      return json({
        success: false,
        error: "Customer authentication required."
      }, 401);
    }

    const parts =
      url.pathname.split("/");

    const taskId =
      Number(parts[3]);

    if (
      !Number.isInteger(taskId) ||
      taskId <= 0
    ) {
      return json({
        success: false,
        error: "Invalid task ID."
      }, 400);
    }


    /* =================================================
       ACTIVE VIP
    ================================================= */

    const vip =
      await env.DB.prepare(`
        SELECT
          vm.id,
          vm.user_id,
          vm.vip_plan_id,
          vm.start_at,
          vm.expires_at,
          vp.name AS plan_name,
          vp.tasks_per_day,
          vp.reward_per_task
        FROM vip_memberships vm
        JOIN vip_plans vp
          ON vp.id = vm.vip_plan_id
        WHERE
          vm.user_id=?
          AND vm.status='active'
          AND vm.start_at <= ?
          AND vm.expires_at > ?
        ORDER BY vm.expires_at DESC
        LIMIT 1
      `)
      .bind(
        customer.id,
        new Date().toISOString(),
        new Date().toISOString()
      )
      .first();

    if (!vip) {
      return json({
        success: false,
        error: "Active VIP membership is required."
      }, 403);
    }


    /* =================================================
       TASK
    ================================================= */

    const task =
      await env.DB.prepare(`
        SELECT
          id,
          title,
          description,
          category,
          reward,
          daily_limit,
          task_link,
          status
        FROM tasks
        WHERE id=?
        LIMIT 1
      `)
      .bind(taskId)
      .first();

    if (!task) {
      return json({
        success: false,
        error: "Task not found."
      }, 404);
    }

    if (task.status !== "active") {
      return json({
        success: false,
        error: "This task is not available."
      }, 400);
    }


    /* =================================================
       DAILY TOTAL LIMIT
    ================================================= */

    const today =
      new Date().toISOString().slice(0, 10);

    const dailyCount =
      await env.DB.prepare(`
        SELECT COUNT(*) AS count
        FROM task_completions
        WHERE
          user_id=?
          AND status='completed'
          AND substr(completed_at,1,10)=?
      `)
      .bind(
        customer.id,
        today
      )
      .first();

    const completedToday =
      Number(dailyCount?.count || 0);

    const dailyLimit =
      Number(vip.tasks_per_day || 0);

    if (
      dailyLimit > 0 &&
      completedToday >= dailyLimit
    ) {
      return json({
        success: false,
        error: "Your daily task limit has been reached."
      }, 400);
    }


    /* =================================================
       TASK-SPECIFIC DAILY LIMIT
    ================================================= */

    const taskCount =
      await env.DB.prepare(`
        SELECT COUNT(*) AS count
        FROM task_completions
        WHERE
          user_id=?
          AND task_id=?
          AND status='completed'
          AND substr(completed_at,1,10)=?
      `)
      .bind(
        customer.id,
        task.id,
        today
      )
      .first();

    const completedTaskToday =
      Number(taskCount?.count || 0);

    const taskDailyLimit =
      Number(task.daily_limit || 1);

    if (
      taskDailyLimit > 0 &&
      completedTaskToday >= taskDailyLimit
    ) {
      return json({
        success: false,
        error: "You have already completed this task today."
      }, 400);
    }


    /* =================================================
       EXISTING STARTED ATTEMPT
    ================================================= */

    const existingAttempt =
      await env.DB.prepare(`
        SELECT
          id,
          task_id,
          status,
          started_at
        FROM task_attempts
        WHERE
          user_id=?
          AND task_id=?
          AND status='started'
        ORDER BY id DESC
        LIMIT 1
      `)
      .bind(
        customer.id,
        task.id
      )
      .first();

    if (existingAttempt) {

      return json({
        success: true,
        message: "Task already started.",
        attempt: {
          id: existingAttempt.id,
          task_id: existingAttempt.task_id,
          status: existingAttempt.status,
          started_at: existingAttempt.started_at
        },
        task: {
          id: task.id,
          title: task.title,
          description: task.description,
          category: task.category,
          reward: Number(task.reward),
          task_link: task.task_link
        }
      });

    }


    /* =================================================
       CREATE ATTEMPT
    ================================================= */

    const result =
      await env.DB.prepare(`
        INSERT INTO task_attempts (
          user_id,
          task_id,
          status
        )
        VALUES (?, ?, 'started')
      `)
      .bind(
        customer.id,
        task.id
      )
      .run();


    return json({
      success: true,
      message: "Task started successfully.",
      attempt: {
        id:
          result.meta?.last_row_id ||
          null,
        task_id: task.id,
        status: "started"
      },
      task: {
        id: task.id,
        title: task.title,
        description: task.description,
        category: task.category,
        reward: Number(task.reward),
        task_link: task.task_link
      }
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Could not start task."
    }, 500);

  }
}
if (
  url.pathname.startsWith("/api/tasks/") &&
  url.pathname.endsWith("/complete") &&
  request.method === "POST"
) {

  if (!env.DB) {

    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);

  }

  try {

    await ensureSchema(env);


    const customer =
      await getCustomer(request, env);

    if (!customer) {

      return json({
        success: false,
        error:
          "Customer authentication required."
      }, 401);

    }


    /* ================================================
       TASK ID
    ================================================ */

    const parts =
      url.pathname.split("/");

    const taskId =
      Number(
        parts[3]
      );


    if (
      !Number.isInteger(taskId) ||
      taskId <= 0
    ) {

      return json({
        success: false,
        error: "Invalid task ID."
      }, 400);

    }


    /* ================================================
       ACTIVE VIP
    ================================================ */

    const membership =
      await env.DB.prepare(`
        SELECT
          m.id,
          m.vip_plan_id,
          m.start_at,
          m.expires_at,
          m.status,
          p.name AS plan_name,
          p.tasks_per_day,
          p.reward_per_task
        FROM vip_memberships m
        JOIN vip_plans p
          ON p.id = m.vip_plan_id
        WHERE
          m.user_id = ?
          AND m.status = 'active'
          AND datetime(m.expires_at) > datetime('now')
        ORDER BY datetime(m.expires_at) DESC
        LIMIT 1
      `)
      .bind(customer.id)
      .first();


    if (!membership) {

      return json({
        success: false,
        error:
          "Active VIP membership is required."
      }, 403);

    }


    /* ================================================
       TOTAL DAILY LIMIT
    ================================================ */

    const todayResult =
      await env.DB.prepare(`
        SELECT
          COUNT(*) AS count
        FROM task_completions
        WHERE
          user_id = ?
          AND status = 'completed'
          AND date(completed_at) = date('now')
      `)
      .bind(customer.id)
      .first();


    const completedToday =
      Number(
        todayResult?.count || 0
      );


    const tasksPerDay =
      Number(
        membership.tasks_per_day || 0
      );


    if (
      completedToday >=
      tasksPerDay
    ) {

      return json({
        success: false,
        error:
          "Your daily task limit has been reached."
      }, 400);

    }


    /* ================================================
       TASK
    ================================================ */

    const task =
      await env.DB.prepare(`
        SELECT
          id,
          title,
          description,
          category,
          reward,
          daily_limit,
          task_link,
          status
        FROM tasks
        WHERE id = ?
        LIMIT 1
      `)
      .bind(taskId)
      .first();


    if (!task) {

      return json({
        success: false,
        error: "Task not found."
      }, 404);

    }


    if (
      task.status !== "active"
    ) {

      return json({
        success: false,
        error: "This task is inactive."
      }, 400);

    }


    /* ================================================
       TASK DAILY LIMIT
    ================================================ */

    const taskToday =
      await env.DB.prepare(`
        SELECT
          COUNT(*) AS count
        FROM task_completions
        WHERE
          user_id = ?
          AND task_id = ?
          AND status = 'completed'
          AND date(completed_at) = date('now')
      `)
      .bind(
        customer.id,
        task.id
      )
      .first();


    const completedForTask =
      Number(
        taskToday?.count || 0
      );


    const taskDailyLimit =
      Number(
        task.daily_limit || 1
      );


    if (
      completedForTask >=
      taskDailyLimit
    ) {

      return json({
        success: false,
        error:
          "This task's daily limit has been reached."
      }, 400);

    }


    /* ================================================
       CREATE EARNING
    ================================================ */
    /* =================================================
       REQUIRE STARTED TASK ATTEMPT
    ================================================= */

    const attempt =
      await env.DB.prepare(`
        SELECT
          id,
          user_id,
          task_id,
          status,
          started_at
        FROM task_attempts
        WHERE
          user_id=?
          AND task_id=?
          AND status='started'
        ORDER BY id DESC
        LIMIT 1
      `)
      .bind(
        customer.id,
        task.id
      )
      .first();

    if (!attempt) {

      return json({
        success: false,
        error:
          "You must start the task before submitting it as completed."
      }, 400);

    }
    const earning =
      await createAutomaticEarning(
        env,
        customer.id,
        task.id,
        "Customer completed daily task"
      );
/* =================================================
       CLOSE TASK ATTEMPT
    ================================================= */

    await env.DB.prepare(`
      UPDATE task_attempts
      SET
        status='completed',
        completed_at=CURRENT_TIMESTAMP
      WHERE
        id=?
        AND user_id=?
        AND task_id=?
        AND status='started'
    `)
    .bind(
      attempt.id,
      customer.id,
      task.id
    )
    .run();

    return json({

      success: true,

      message:
        "Task completed successfully.",

      task: {
        id:
          task.id,

        title:
          task.title,

        reward:
          Number(
            earning.amount || 0
          )
      },

      earning: {
        id:
          earning.earningId,

        amount:
          Number(
            earning.amount || 0
          )
      },

      completion: {
        id:
          earning.completionId
      }

    }, 201);

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Could not complete task."
    }, 500);

  }

}

    /* =====================================================
       ADMIN API
    ===================================================== */
/* ===================================================
   CUSTOMER WITHDRAWAL ELIGIBILITY
=================================================== */

if (
  url.pathname === "/api/withdrawal/eligibility" &&
  request.method === "GET"
) {

  const customer =
    await getCustomer(
      request,
      env
    );

  if (!customer) {

    return json({
      success: false,
      error:
        "Customer authentication required."
    }, 401);

  }

  try {

    await ensureWithdrawalSchema(
      env
    );

    const eligibility =
      await getWithdrawalEligibility(
        env,
        customer.id
      );

    return json({
      success: true,
      eligibility
    });

  } catch (error) {

    console.error(
      "Customer withdrawal eligibility error:",
      error
    );

    return json({
      success: false,
      error:
        error.message ||
        "Failed to check withdrawal eligibility."
    }, 500);

  }

}


/* ===================================================
   CUSTOMER WITHDRAWAL LIST
=================================================== */

if (
  url.pathname === "/api/withdrawals" &&
  request.method === "GET"
) {

  const customer =
    await getCustomer(
      request,
      env
    );

  if (!customer) {

    return json({
      success: false,
      error:
        "Customer authentication required."
    }, 401);

  }

  try {

    await ensureWithdrawalSchema(
      env
    );

    const withdrawals =
      await env.DB.prepare(`
        SELECT
          id,
          amount,
          payment_method,
          account_number,
          account_name,
          status,
          admin_note,
          requested_at,
          reviewed_at,
          created_at,
          updated_at
        FROM withdrawals
        WHERE user_id=?
        ORDER BY id DESC
        LIMIT 100
      `)
      .bind(customer.id)
      .all();

    return json({
      success: true,
      withdrawals:
        withdrawals.results || []
    });

  } catch (error) {

    console.error(
      "Customer withdrawal list error:",
      error
    );

    return json({
      success: false,
      error:
        error.message ||
        "Failed to load withdrawals."
    }, 500);

  }

}


/* ===================================================
   CUSTOMER CREATE WITHDRAWAL
=================================================== */

if (
  url.pathname === "/api/withdrawals" &&
  request.method === "POST"
) {

  const customer =
    await getCustomer(
      request,
      env
    );

  if (!customer) {

    return json({
      success: false,
      error:
        "Customer authentication required."
    }, 401);

  }

  try {

    await ensureWithdrawalSchema(
      env
    );

    const body =
      await request.json()
        .catch(() => ({}));

    const withdrawal =
      await createWithdrawal(
        env,
        {
          userId:
            customer.id,

          amount:
            body.amount,

          paymentMethod:
            body.payment_method,

          accountNumber:
            body.account_number,

          accountName:
            body.account_name
        }
      );

    return json({
      success: true,
      message:
        "Withdrawal request submitted successfully.",
      withdrawal
    }, 201);

  } catch (error) {

    console.error(
      "Customer withdrawal creation error:",
      error
    );

    return json({
      success: false,
      error:
        error.message ||
        "Failed to create withdrawal request."
    }, 400);

  }

}


/* ===================================================
   CUSTOMER CANCEL WITHDRAWAL
=================================================== */

if (
  url.pathname.match(
    /^\/api\/withdrawals\/\d+\/cancel$/
  ) &&
  request.method === "POST"
) {

  const customer =
    await getCustomer(
      request,
      env
    );

  if (!customer) {

    return json({
      success: false,
      error:
        "Customer authentication required."
    }, 401);

  }

  try {

    await ensureWithdrawalSchema(
      env
    );

    const id =
      Number(
        url.pathname.split("/")[3]
      );

    const withdrawal =
      await cancelWithdrawal(
        env,
        id,
        customer.id
      );

    return json({
      success: true,
      message:
        "Withdrawal cancelled successfully.",
      withdrawal
    });

  } catch (error) {

    console.error(
      "Customer withdrawal cancellation error:",
      error
    );

    return json({
      success: false,
      error:
        error.message ||
        "Failed to cancel withdrawal."
    }, 400);

  }

}
    if (url.pathname.startsWith("/api/admin/")) {

      if (!env.DB) {

        return json({
          success: false,
          error: "D1 binding DB is missing."
        }, 500);

      }


      try {

        await ensureSchema(env);

      } catch (e) {

        return json({
          success: false,
          error: "D1 schema error.",
          detail: safeError(e)
        }, 500);

      }


      /* ===================================================
         ADMIN STATUS
      =================================================== */

      if (
        url.pathname === "/api/admin/status" &&
        request.method === "GET"
      ) {

        try {

          return json({
            success: true,
            setup_required:
              !(await adminStatus(env))
          });

        } catch (e) {

          return json({
            success: false,
            error: "Could not read admin status.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         ADMIN SETUP
      =================================================== */

      if (
        url.pathname === "/api/admin/setup" &&
        request.method === "POST"
      ) {

        try {

          if (await adminStatus(env)) {

            return json({
              success: false,
              error: "Admin account already exists."
            }, 409);

          }

          const b =
            await readJson(request);

          const u =
            String(
              b?.username || ""
            )
              .trim()
              .toLowerCase();

          const p =
            String(
              b?.password || ""
            );

          if (!/^[a-z0-9._-]{3,40}$/.test(u)) {

            return json({
              success: false,
              error: "Invalid username."
            }, 400);

          }

          if (p.length < 8) {

            return json({
              success: false,
              error: "Password must be at least 8 characters."
            }, 400);

          }

          const h =
            await hashPassword(p);

          await env.DB.prepare(`
            INSERT INTO admin_users(
              username,
              password_hash,
              password_salt
            )
            VALUES(?,?,?)
          `)
            .bind(
              u,
              h.hash,
              h.salt
            )
            .run();

          return json({
            success: true,
            message:
              "Admin account created. You can now log in."
          }, 201);

        } catch (e) {

          return json({
            success: false,
            error: "Could not create admin account.",
            detail: safeError(e)
          }, 500);

        }

      }

      /* ===================================================
         BUSINESS CHAT
      =================================================== */

      if (
        url.pathname === "/api/admin/business-chat" &&
        request.method === "GET"
      ) {

        const admin =
          await requireAdmin(request, env);

        if (!admin) {

          return json({
            success: false,
            error: "Admin authentication required."
          }, 401);

        }

        try {

          const messages =
            await env.DB.prepare(`
              SELECT
                c.id,
                c.user_id,
                u.username,
                u.email,
                u.phone,
                c.sender_type,
                c.message,
                c.status,
                c.created_at,
                c.read_at
              FROM business_chat_messages c
              LEFT JOIN users u
                ON u.id = c.user_id
              ORDER BY c.created_at DESC, c.id DESC
            `)
              .all();

          return json({
            success: true,
            messages:
              messages.results || []
          });

        } catch (e) {

          return json({
            success: false,
            error: "Could not load business chat.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         ADMIN BUSINESS CHAT REPLY
      =================================================== */

      if (
        /^\/api\/admin\/business-chat\/\d+\/reply\/?$/.test(
          url.pathname
        ) &&
        request.method === "POST"
      ) {

        const admin =
          await requireAdmin(request, env);

        if (!admin) {

          return json({
            success: false,
            error: "Admin authentication required."
          }, 401);

        }

        try {

    const parts =
  url.pathname
    .split("/")
    .filter(Boolean);

const messageId =
  Number(
    parts[parts.length - 2]
  );
          if (
            !Number.isInteger(messageId) ||
            messageId < 1
          ) {

            return json({
              success: false,
              error: "Invalid message ID."
            }, 400);

          }

          const body =
            await readJson(request);

          const message =
            String(
              body?.message || ""
            ).trim();

          if (!message) {

            return json({
              success: false,
              error: "Message is required."
            }, 400);

          }

          if (message.length > 5000) {

            return json({
              success: false,
              error: "Message is too long."
            }, 400);

          }

          const original =
            await env.DB.prepare(`
              SELECT
                id,
                user_id
              FROM business_chat_messages
              WHERE id=?
            `)
              .bind(messageId)
              .first();

          if (!original) {

            return json({
              success: false,
              error: "Chat message not found."
            }, 404);

          }

          await env.DB.prepare(`
            INSERT INTO business_chat_messages(
              user_id,
              sender_type,
              message,
              status
            )
            VALUES(?,?,?,?)
          `)
            .bind(
              original.user_id,
              "admin",
              message,
              "unread"
            )
            .run();

          await env.DB.prepare(`
            UPDATE business_chat_messages
            SET
              status='read',
              read_at=CURRENT_TIMESTAMP
            WHERE
              user_id=?
              AND sender_type='user'
              AND status='unread'
          `)
            .bind(original.user_id)
            .run();

          return json({
            success: true,
            message:
              "Reply sent successfully."
          });

        } catch (e) {

          return json({
            success: false,
            error: "Could not send reply.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         MARK BUSINESS CHAT AS READ
      =================================================== */

      if (
        /^\/api\/admin\/business-chat\/\d+\/read\/?$/.test(
          url.pathname
        ) &&
        request.method === "POST"
      ) {

        const admin =
          await requireAdmin(request, env);

        if (!admin) {

          return json({
            success: false,
            error: "Admin authentication required."
          }, 401);

        }

        try {

          const messageId =
            Number(
              url.pathname
                .split("/")
                .filter(Boolean)
                .slice(-2, -1)[0]
            );

          if (
            !Number.isInteger(messageId) ||
            messageId < 1
          ) {

            return json({
              success: false,
              error: "Invalid message ID."
            }, 400);

          }

          const result =
            await env.DB.prepare(`
              UPDATE business_chat_messages
              SET
                status='read',
                read_at=CURRENT_TIMESTAMP
              WHERE id=?
            `)
              .bind(messageId)
              .run();

          if (
            Number(
              result.meta?.changes || 0
            ) < 1
          ) {

            return json({
              success: false,
              error: "Chat message not found."
            }, 404);

          }

          return json({
            success: true,
            message:
              "Message marked as read."
          });

        } catch (e) {

          return json({
            success: false,
            error: "Could not mark message as read.",
            detail: safeError(e)
          }, 500);

        }

      }
      
      /* ===================================================
         ADMIN LOGIN
      =================================================== */

      if (
        url.pathname === "/api/admin/login" &&
        request.method === "POST"
      ) {

        try {

          const b =
            await readJson(request);

          const u =
            String(
              b?.username || ""
            )
              .trim()
              .toLowerCase();

          const p =
            String(
              b?.password || ""
            );

          if (!u || !p) {

            return json({
              success: false,
              error:
                "Username and password are required."
            }, 400);

          }

          const user =
            await env.DB.prepare(`
              SELECT
                id,
                username,
                password_hash,
                password_salt,
                active
              FROM admin_users
              WHERE username=?
                AND active=1
            `)
              .bind(u)
              .first();

          if (
            !user ||
            !(await verifyPassword(
              p,
              user.password_hash,
              user.password_salt
            ))
          ) {

            return json({
              success: false,
              error:
                "Invalid username or password."
            }, 401);

          }

          const token =
            randomToken();

          const expires =
            Math.floor(Date.now() / 1000) +
            SESSION_MAX_AGE;

          await env.DB.prepare(`
            INSERT INTO admin_sessions(
              token,
              admin_id,
              expires_at
            )
            VALUES(?,?,?)
          `)
            .bind(
              token,
              user.id,
              expires
            )
            .run();

          await env.DB.prepare(`
            UPDATE admin_users
            SET last_login_at=CURRENT_TIMESTAMP
            WHERE id=?
          `)
            .bind(user.id)
            .run();

          return json(
            {
              success: true,
              user: {
                id: user.id,
                username: user.username
              }
            },
            200,
            {
              "Set-Cookie":
                sessionCookie(token)
            }
          );

        } catch (e) {

          return json({
            success: false,
            error:
              "Admin login server error.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         ADMIN LOGOUT
      =================================================== */

      if (
        url.pathname === "/api/admin/logout" &&
        request.method === "POST"
      ) {

        try {

          const t =
            parseCookies(request)[SESSION_COOKIE];

          if (t) {

            await env.DB.prepare(`
              DELETE FROM admin_sessions
              WHERE token=?
            `)
              .bind(t)
              .run();

          }

          return json(
            {
              success: true
            },
            200,
            {
              "Set-Cookie":
                clearSessionCookie()
            }
          );

        } catch (e) {

          return json({
            success: false,
            error: "Logout failed.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         CURRENT ADMIN
      =================================================== */

      if (
        url.pathname === "/api/admin/me" &&
        request.method === "GET"
      ) {

        try {

          const a =
            await getAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          return json({
            success: true,
            user: a
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not validate admin session.",
            detail: safeError(e)
          }, 500);

        }

      }

/* CREATE USER */

if (
  url.pathname === "/api/admin/users" &&
  request.method === "POST"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json(
      {
        success: false,
        error: "Admin authentication required."
      },
      401
    );
  }

  try {

    const body = await request.json();

    const username = String(body.username || "").trim();
    const email = String(body.email || "").trim();
    const phone = String(body.phone || "").trim();
    const password = String(body.password || "");
    const vipPlan = String(body.vip_plan || "None").trim() || "None";
    const status = String(body.status || "active").trim();

    const balance = Number(body.balance ?? 0);

    if (!username) {
      return json(
        {
          success: false,
          error: "Username is required."
        },
        400
      );
    }

    if (username.length > 50) {
      return json(
        {
          success: false,
          error: "Username must be 50 characters or less."
        },
        400
      );
    }

    if (!password || password.length < 6) {
      return json(
        {
          success: false,
          error: "Password must be at least 6 characters."
        },
        400
      );
    }

    if (!Number.isFinite(balance) || balance < 0) {
      return json(
        {
          success: false,
          error: "Starting balance must be 0 or greater."
        },
        400
      );
    }

    if (
      status !== "active" &&
      status !== "suspended"
    ) {
      return json(
        {
          success: false,
          error: "Invalid user status."
        },
        400
      );
    }

    const passwordData = await hashPassword(password);

    let referralCode = "";

    for (let attempt = 0; attempt < 5; attempt++) {

      const randomBytes =
        crypto.getRandomValues(new Uint8Array(5));

      referralCode =
        "EDX" +
        Array.from(randomBytes)
          .map(byte =>
            byte
              .toString(36)
              .toUpperCase()
          )
          .join("")
          .slice(0, 8);

      const existing =
        await env.DB
          .prepare(`
            SELECT id
            FROM users
            WHERE referral_code=?
            LIMIT 1
          `)
          .bind(referralCode)
          .first();

      if (!existing) {
        break;
      }

      referralCode = "";
    }

    if (!referralCode) {
      return json(
        {
          success: false,
          error: "Could not generate a unique referral code."
        },
        500
      );
    }

    const result =
      await env.DB
        .prepare(`
          INSERT INTO users (
            username,
            email,
            phone,
            password_hash,
            password_salt,
            balance,
            vip_plan,
            referral_code,
            referred_by,
            status
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        `)
        .bind(
          username,
          email || null,
          phone || null,
          passwordData.hash,
          passwordData.salt,
          balance,
          vipPlan,
          referralCode,
          status
        )
        .run();

    return json(
      {
        success: true,
        message: "User created successfully.",
        user: {
          id: result.meta.last_row_id,
          username,
          email,
          phone,
          balance,
          vip_plan: vipPlan,
          referral_code: referralCode,
          status
        }
      },
      201
    );

  } catch (error) {

    console.error(
      "Create user error:",
      error
    );

    const message =
      String(error?.message || "");

    if (
      message.includes("UNIQUE constraint failed") &&
      message.includes("username")
    ) {
      return json(
        {
          success: false,
          error: "Username already exists."
        },
        409
      );
    }

    return json(
      {
        success: false,
        error: "Failed to create user."
      },
      500
    );
  }
}
      /* ===================================================
         USERS LIST
      =================================================== */

      if (
        url.pathname === "/api/admin/users" &&
        request.method === "GET"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const search =
            String(
              url.searchParams.get("search") || ""
            ).trim();

          const status =
            String(
              url.searchParams.get("status") || "all"
            )
              .trim()
              .toLowerCase();

          let sql = `
            SELECT
              id,
              username,
              email,
              phone,
              balance,
              vip_plan,
              referral_code,
              referred_by,
              status,
              created_at,
              last_login_at
            FROM users
            WHERE 1=1
          `;

          const binds = [];

          if (search) {

            sql += `
              AND (
                username LIKE ?
                OR email LIKE ?
                OR phone LIKE ?
                OR referral_code LIKE ?
              )
            `;

            const q =
              "%" + search + "%";

            binds.push(
              q,
              q,
              q,
              q
            );

          }

          if (
            status === "active" ||
            status === "suspended"
          ) {

            sql += ` AND status=?`;

            binds.push(status);

          }

          sql += `
            ORDER BY id DESC
            LIMIT 100
          `;

          const r =
            await env.DB
              .prepare(sql)
              .bind(...binds)
              .all();

          const c =
            await env.DB
              .prepare(
                "SELECT COUNT(*) AS count FROM users"
              )
              .first();

          return json({
            success: true,
            users: r.results || [],
            total: Number(c?.count || 0)
          });

        } catch (e) {

          return json({
            success: false,
            error: "Could not load users.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         SINGLE USER
      =================================================== */

      if (
        /^\/api\/admin\/users\/\d+$/.test(url.pathname) &&
        request.method === "GET"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/").pop()
            );

          const u =
            await env.DB.prepare(`
              SELECT
                id,
                username,
                email,
                phone,
                balance,
                vip_plan,
                referral_code,
                referred_by,
                status,
                created_at,
                last_login_at
              FROM users
              WHERE id=?
            `)
              .bind(id)
              .first();

          if (!u) {

            return json({
              success: false,
              error: "User not found."
            }, 404);

          }

          return json({
            success: true,
            user: u
          });

        } catch (e) {

          return json({
            success: false,
            error: "Could not load user.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         USER STATUS
      =================================================== */

      if (
        /^\/api\/admin\/users\/\d+\/status$/.test(url.pathname) &&
        request.method === "POST"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/")[4]
            );

          const b =
            await readJson(request);

          const s =
            String(
              b?.status || ""
            )
              .trim()
              .toLowerCase();

          if (
            !["active", "suspended"].includes(s)
          ) {

            return json({
              success: false,
              error:
                "Status must be active or suspended."
            }, 400);

          }

          const r =
            await env.DB.prepare(`
              UPDATE users
              SET status=?
              WHERE id=?
            `)
              .bind(
                s,
                id
              )
              .run();

          if (!r.meta?.changes) {

            return json({
              success: false,
              error: "User not found."
            }, 404);

          }

          return json({
            success: true,
            message:
              "User status changed to " +
              s +
              "."
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not update user status.",
            detail: safeError(e)
          }, 500);

        }

      }
/* ===================================================
   USER ADD BALANCE
=================================================== */

if (
  /^\/api\/admin\/users\/\d+\/add-balance$/.test(url.pathname) &&
  request.method === "POST"
) {

  try {

    const a = await requireAdmin(request, env);

    if (!a) {
      return json({
        success: false,
        error: "Admin authentication required."
      }, 401);
    }

    const id = Number(url.pathname.split("/")[4]);
    const body = await readJson(request);
    const amount = Number(body?.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return json({
        success: false,
        error: "Addition amount must be greater than 0."
      }, 400);
    }

    if (amount > 100000000) {
      return json({
        success: false,
        error: "Addition amount is too large."
      }, 400);
    }

    const user = await env.DB.prepare(`
      SELECT id, username, balance
      FROM users
      WHERE id=?
    `).bind(id).first();

    if (!user) {
      return json({
        success: false,
        error: "User not found."
      }, 404);
    }

    const result = await env.DB.prepare(`
      UPDATE users
      SET balance = balance + ?
      WHERE id=?
    `).bind(amount, id).run();

    if (!result.meta?.changes) {
      return json({
        success: false,
        error: "Balance was not changed."
      }, 400);
    }

    const updated = await env.DB.prepare(`
      SELECT id, username, balance
      FROM users
      WHERE id=?
    `).bind(id).first();

    return json({
      success: true,
      message: "User balance added successfully.",
      user: updated
    });

  } catch (e) {

    return json({
      success: false,
      error: "Could not add user balance.",
      detail: safeError(e)
    }, 500);

  }

}
      /* ===================================================
   USER REDUCE BALANCE
=================================================== */

if (
  /^\/api\/admin\/users\/\d+\/reduce-balance$/.test(url.pathname) &&
  request.method === "POST"
) {

  try {

    const a = await requireAdmin(request, env);

    if (!a) {
      return json({
        success: false,
        error: "Admin authentication required."
      }, 401);
    }

    const id = Number(url.pathname.split("/")[4]);
    const body = await readJson(request);
    const amount = Number(body?.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return json({
        success: false,
        error: "Reduction amount must be greater than 0."
      }, 400);
    }

    if (amount > 100000000) {
      return json({
        success: false,
        error: "Reduction amount is too large."
      }, 400);
    }

    const user = await env.DB.prepare(`
      SELECT id, username, balance
      FROM users
      WHERE id=?
    `).bind(id).first();

    if (!user) {
      return json({
        success: false,
        error: "User not found."
      }, 404);
    }

    const currentBalance = Number(user.balance || 0);

    if (amount > currentBalance) {
      return json({
        success: false,
        error: "Reduction amount cannot be greater than the current balance."
      }, 400);
    }

    const result = await env.DB.prepare(`
      UPDATE users
      SET balance = balance - ?
      WHERE id=?
      AND balance >= ?
    `).bind(amount, id, amount).run();

    if (!result.meta?.changes) {
      return json({
        success: false,
        error: "Balance was not changed."
      }, 400);
    }

    const updated = await env.DB.prepare(`
      SELECT id, username, balance
      FROM users
      WHERE id=?
    `).bind(id).first();

    return json({
      success: true,
      message: "User balance reduced successfully.",
      user: updated
    });

  } catch (e) {

    return json({
      success: false,
      error: "Could not reduce user balance.",
      detail: safeError(e)
    }, 500);

  }

}

/* ===================================================
   PAYMENT METHODS
=================================================== */

/* GET PAYMENT METHODS */

if (
  url.pathname === "/api/admin/payment-methods" &&
  request.method === "GET"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const result =
      await env.DB.prepare(`
        SELECT
          id,
          name,
          type,
          account_name,
          account_number,
          bank_name,
          branch_name,
          routing_number,
          qr_image,
          instructions,
          active,
          display_order,
          created_at,
          updated_at
        FROM payment_methods
        ORDER BY display_order ASC, id ASC
      `).all();

    return json({
      success: true,
      methods:
        result.results || []
    });

  } catch (error) {

    console.error(
      "Payment methods load error:",
      error
    );

    return json({
      success: false,
      error:
        "Failed to load payment methods."
    }, 500);

  }

}


/* ADD PAYMENT METHOD */

if (
  url.pathname === "/api/admin/payment-methods" &&
  request.method === "POST"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const body =
      await request.json();

    const name =
      String(
        body.name || ""
      ).trim();

    const type =
      String(
        body.type || "other"
      ).trim();

    const accountName =
      String(
        body.account_name || ""
      ).trim();

    const accountNumber =
      String(
        body.account_number || ""
      ).trim();

    const bankName =
      String(
        body.bank_name || ""
      ).trim();

    const branchName =
      String(
        body.branch_name || ""
      ).trim();

    const routingNumber =
      String(
        body.routing_number || ""
      ).trim();

    const qrImage =
      String(
        body.qr_image || ""
      ).trim();

    const instructions =
      String(
        body.instructions || ""
      ).trim();

    const active =
      Number(body.active) ? 1 : 0;

    const displayOrder =
      Number(
        body.display_order || 0
      );

    if (!name) {

      return json({
        success: false,
        error:
          "Payment method name is required."
      }, 400);

    }

    if (
      !Number.isInteger(displayOrder) ||
      displayOrder < 0
    ) {

      return json({
        success: false,
        error:
          "Display order must be 0 or greater."
      }, 400);

    }

    const result =
      await env.DB.prepare(`
        INSERT INTO payment_methods (
          name,
          type,
          account_name,
          account_number,
          bank_name,
          branch_name,
          routing_number,
          qr_image,
          instructions,
          active,
          display_order,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `)
      .bind(
        name,
        type,
        accountName,
        accountNumber,
        bankName,
        branchName,
        routingNumber,
        qrImage,
        instructions,
        active,
        displayOrder
      )
      .run();

    return json({
      success: true,
      message:
        "Payment method added successfully.",
      method: {
        id: result.meta.last_row_id
      }
    }, 201);

  } catch (error) {

    console.error(
      "Payment method add error:",
      error
    );

    return json({
      success: false,
      error:
        "Failed to add payment method."
    }, 500);

  }

}


/* UPDATE PAYMENT METHOD */

if (
  url.pathname.match(
    /^\/api\/admin\/payment-methods\/\d+$/
  ) &&
  request.method === "POST"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const id =
      Number(
        url.pathname.split("/").pop()
      );

    if (
      !Number.isInteger(id) ||
      id <= 0
    ) {

      return json({
        success: false,
        error:
          "Invalid payment method ID."
      }, 400);

    }

    const body =
      await request.json();

    const name =
      String(
        body.name || ""
      ).trim();

    const type =
      String(
        body.type || "other"
      ).trim();

    const accountName =
      String(
        body.account_name || ""
      ).trim();

    const accountNumber =
      String(
        body.account_number || ""
      ).trim();

    const bankName =
      String(
        body.bank_name || ""
      ).trim();

    const branchName =
      String(
        body.branch_name || ""
      ).trim();

    const routingNumber =
      String(
        body.routing_number || ""
      ).trim();

    const qrImage =
      String(
        body.qr_image || ""
      ).trim();

    const instructions =
      String(
        body.instructions || ""
      ).trim();

    const active =
      Number(body.active) ? 1 : 0;

    const displayOrder =
      Number(
        body.display_order || 0
      );

    if (!name) {

      return json({
        success: false,
        error:
          "Payment method name is required."
      }, 400);

    }

    if (
      !Number.isInteger(displayOrder) ||
      displayOrder < 0
    ) {

      return json({
        success: false,
        error:
          "Display order must be 0 or greater."
      }, 400);

    }

    const existing =
      await env.DB.prepare(`
        SELECT id
        FROM payment_methods
        WHERE id=?
        LIMIT 1
      `)
      .bind(id)
      .first();

    if (!existing) {

      return json({
        success: false,
        error:
          "Payment method not found."
      }, 404);

    }

    await env.DB.prepare(`
      UPDATE payment_methods
      SET
        name=?,
        type=?,
        account_name=?,
        account_number=?,
        bank_name=?,
        branch_name=?,
        routing_number=?,
        qr_image=?,
        instructions=?,
        active=?,
        display_order=?,
        updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `)
    .bind(
      name,
      type,
      accountName,
      accountNumber,
      bankName,
      branchName,
      routingNumber,
      qrImage,
      instructions,
      active,
      displayOrder,
      id
    )
    .run();

    return json({
      success: true,
      message:
        "Payment method updated successfully."
    });

  } catch (error) {

    console.error(
      "Payment method update error:",
      error
    );

    return json({
      success: false,
      error:
        "Failed to update payment method."
    }, 500);

  }

}


/* DELETE PAYMENT METHOD */

if (
  url.pathname.match(
    /^\/api\/admin\/payment-methods\/\d+$/
  ) &&
  request.method === "DELETE"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const id =
      Number(
        url.pathname.split("/").pop()
      );

    if (
      !Number.isInteger(id) ||
      id <= 0
    ) {

      return json({
        success: false,
        error:
          "Invalid payment method ID."
      }, 400);

    }

    const existing =
      await env.DB.prepare(`
        SELECT id
        FROM payment_methods
        WHERE id=?
        LIMIT 1
      `)
      .bind(id)
      .first();

    if (!existing) {

      return json({
        success: false,
        error:
          "Payment method not found."
      }, 404);

    }

    await env.DB.prepare(`
      DELETE FROM payment_methods
      WHERE id=?
    `)
    .bind(id)
    .run();

    return json({
      success: true,
      message:
        "Payment method deleted successfully."
    });

  } catch (error) {

    console.error(
      "Payment method delete error:",
      error
    );

    return json({
      success: false,
      error:
        "Failed to delete payment method."
    }, 500);

  }

}
       
/* ===================================================
   VIP PLANS
=================================================== */

if (
  url.pathname === "/api/admin/vip-plans" &&
  request.method === "GET"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const result =
      await env.DB.prepare(`
        SELECT
          id,
          name,
          price,
          duration_days,
          tasks_per_day,
          reward_per_task,
          active,
          created_at,
          updated_at
        FROM vip_plans
        ORDER BY id ASC
      `).all();

    return json({
      success: true,
      plans: result.results || []
    });

  } catch (error) {

    console.error(
      "VIP plans error:",
      error
    );

    return json({
      success: false,
      error:
        "Failed to load VIP plans."
    }, 500);

  }
}


/* ===================================================
   UPDATE VIP PLAN
=================================================== */

if (
  url.pathname.match(
    /^\/api\/admin\/vip-plans\/\d+$/
  ) &&
  request.method === "POST"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const id =
      Number(
        url.pathname.split("/").pop()
      );

    const body =
      await request.json();

    const price =
      Number(body.price);

    const durationDays =
      Number(body.duration_days);

    const tasksPerDay =
      Number(body.tasks_per_day);

    const rewardPerTask =
      Number(body.reward_per_task);

    const active =
      Number(body.active) ? 1 : 0;

    if (!Number.isInteger(id) || id <= 0) {

      return json({
        success: false,
        error:
          "Invalid VIP plan ID."
      }, 400);

    }

    if (
      !Number.isFinite(price) ||
      price < 0
    ) {

      return json({
        success: false,
        error:
          "Invalid VIP price."
      }, 400);

    }

    if (
      !Number.isInteger(durationDays) ||
      durationDays <= 0
    ) {

      return json({
        success: false,
        error:
          "Duration must be greater than 0."
      }, 400);

    }

    if (
      !Number.isInteger(tasksPerDay) ||
      tasksPerDay <= 0
    ) {

      return json({
        success: false,
        error:
          "Tasks per day must be greater than 0."
      }, 400);

    }

    if (
      !Number.isFinite(rewardPerTask) ||
      rewardPerTask < 0
    ) {

      return json({
        success: false,
        error:
          "Invalid reward per task."
      }, 400);

    }

    const existing =
      await env.DB.prepare(`
        SELECT id
        FROM vip_plans
        WHERE id=?
        LIMIT 1
      `)
      .bind(id)
      .first();

    if (!existing) {

      return json({
        success: false,
        error:
          "VIP plan not found."
      }, 404);

    }

    await env.DB.prepare(`
      UPDATE vip_plans
      SET
        price=?,
        duration_days=?,
        tasks_per_day=?,
        reward_per_task=?,
        active=?,
        updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `)
    .bind(
      price,
      durationDays,
      tasksPerDay,
      rewardPerTask,
      active,
      id
    )
    .run();

    return json({
      success: true,
      message:
        "VIP plan updated successfully."
    });

  } catch (error) {

    console.error(
      "VIP plan update error:",
      error
    );

    return json({
      success: false,
      error:
        "Failed to update VIP plan."
    }, 500);

  }
}


/* ===================================================
   WITHDRAWALS
=================================================== */

if (url.pathname === "/api/admin/dashboard-stats" && request.method === "GET") {
  const admin = await requireAdmin(request, env);
  if (!admin) {
    return json({ success: false, error: "Admin authentication required." }, 401);
  }

  try {
    const vip = await env.DB.prepare(`
      SELECT COUNT(DISTINCT user_id) AS count
      FROM vip_memberships
      WHERE status = 'active'
        AND datetime(expires_at) > datetime('now')
    `).first();

    const withdrawals = await env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM withdrawals
      WHERE status = 'pending'
    `).first();

    return json({
      success: true,
      active_vip_members: Number(vip?.count || 0),
      pending_withdrawals: Number(withdrawals?.count || 0)
    });
  } catch (error) {
    return json({
      success: false,
      error: error?.message || "Failed to load dashboard stats."
    }, 500);
  }
}
/* ===================================================
   ADMIN ANNOUNCEMENTS
=================================================== */

/* GET ANNOUNCEMENTS */
if (
  url.pathname === "/api/admin/announcements" &&
  request.method === "GET"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json({
      success: false,
      error: "Admin authentication required."
    }, 401);
  }

  try {

    const result = await env.DB.prepare(`
      SELECT
        id,
        title,
        message,
        image_url,
        status,
        created_at,
        updated_at
      FROM announcements
      ORDER BY id DESC
    `).all();

    return json({
      success: true,
      announcements: result.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to load announcements."
    }, 500);
  }
}


/* CREATE ANNOUNCEMENT */
if (
  url.pathname === "/api/admin/announcements" &&
  request.method === "POST"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json({
      success: false,
      error: "Admin authentication required."
    }, 401);
  }

  try {

    const body = await request.json();

    const title =
      String(body.title || "").trim();

    const message =
      String(body.message || "").trim();

    const imageUrl =
      body.image_url
        ? String(body.image_url).trim()
        : null;

    const status =
      body.status === "inactive"
        ? "inactive"
        : "active";

    if (!title || !message) {

      return json({
        success: false,
        error: "Title and message are required."
      }, 400);
    }

    const result =
      await env.DB.prepare(`
        INSERT INTO announcements
        (
          title,
          message,
          image_url,
          status,
          created_at,
          updated_at
        )
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `)
      .bind(
        title,
        message,
        imageUrl,
        status
      )
      .run();

    return json({
      success: true,
      message: "Announcement created successfully.",
      id: result.meta?.last_row_id || null
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to create announcement."
    }, 500);
  }
}


/* UPDATE ANNOUNCEMENT */
if (
  url.pathname.startsWith(
    "/api/admin/announcements/"
  ) &&
  request.method === "PUT"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json({
      success: false,
      error: "Admin authentication required."
    }, 401);
  }

  try {

    const id =
      Number(
        url.pathname.split("/").pop()
      );

    if (!Number.isInteger(id) || id <= 0) {

      return json({
        success: false,
        error: "Invalid announcement ID."
      }, 400);
    }

    const body = await request.json();

    const title =
      String(body.title || "").trim();

    const message =
      String(body.message || "").trim();

    const imageUrl =
      body.image_url
        ? String(body.image_url).trim()
        : null;

    const status =
      body.status === "inactive"
        ? "inactive"
        : "active";

    if (!title || !message) {

      return json({
        success: false,
        error: "Title and message are required."
      }, 400);
    }

    const result =
      await env.DB.prepare(`
        UPDATE announcements
        SET
          title = ?,
          message = ?,
          image_url = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .bind(
        title,
        message,
        imageUrl,
        status,
        id
      )
      .run();

    if (!result.meta?.changes) {

      return json({
        success: false,
        error: "Announcement not found."
      }, 404);
    }

    return json({
      success: true,
      message: "Announcement updated successfully."
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to update announcement."
    }, 500);
  }
}


/* DELETE ANNOUNCEMENT */
if (
  url.pathname.startsWith(
    "/api/admin/announcements/"
  ) &&
  request.method === "DELETE"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json({
      success: false,
      error: "Admin authentication required."
    }, 401);
  }

  try {

    const id =
      Number(
        url.pathname.split("/").pop()
      );

    if (!Number.isInteger(id) || id <= 0) {

      return json({
        success: false,
        error: "Invalid announcement ID."
      }, 400);
    }

    const result =
      await env.DB.prepare(`
        DELETE FROM announcements
        WHERE id = ?
      `)
      .bind(id)
      .run();

    if (!result.meta?.changes) {

      return json({
        success: false,
        error: "Announcement not found."
      }, 404);
    }

    return json({
      success: true,
      message: "Announcement deleted successfully."
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to delete announcement."
    }, 500);
  }
}      
/* ===================================================
   ADMIN WITHDRAWAL LIST
=================================================== */

if (
  url.pathname ===
    "/api/admin/withdrawals" &&
  request.method === "GET"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const status =
      url.searchParams.get(
        "status"
      ) || "";

    const withdrawals =
      await listWithdrawals(
        env,
        {
          status,
          limit: 300
        }
      );

    return json({
      success: true,
      withdrawals
    });

  } catch (error) {

    console.error(
      "Withdrawal list error:",
      error
    );

    return json({
      success: false,
      error:
        error.message ||
        "Failed to load withdrawals."
    }, 500);

  }

}


/* ===================================================
   ADMIN APPROVE WITHDRAWAL
=================================================== */

if (
  url.pathname.match(
    /^\/api\/admin\/withdrawals\/\d+\/approve$/
  ) &&
  request.method === "POST"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const id =
      Number(
        url.pathname.split("/")[4]
      );

    const body =
      await request.json()
        .catch(
          () => ({})
        );

    const adminNote =
      String(
        body.admin_note || ""
      ).trim();


    const withdrawal =
      await approveWithdrawal(
        env,
        id,
        admin.id,
        adminNote
      );


    return json({
      success: true,
      message:
        "Withdrawal approved successfully.",
      withdrawal
    });

  } catch (error) {

    console.error(
      "Withdrawal approval error:",
      error
    );

    return json({
      success: false,
      error:
        error.message ||
        "Failed to approve withdrawal."
    }, 400);

  }

}


/* ===================================================
   ADMIN REJECT WITHDRAWAL
=================================================== */

if (
  url.pathname.match(
    /^\/api\/admin\/withdrawals\/\d+\/reject$/
  ) &&
  request.method === "POST"
) {

  const admin =
    await requireAdmin(
      request,
      env
    );

  if (!admin) {

    return json({
      success: false,
      error:
        "Admin authentication required."
    }, 401);

  }

  try {

    const id =
      Number(
        url.pathname.split("/")[4]
      );

    const body =
      await request.json()
        .catch(
          () => ({})
        );

    const adminNote =
      String(
        body.admin_note || ""
      ).trim();


    const withdrawal =
      await rejectWithdrawal(
        env,
        id,
        admin.id,
        adminNote
      );


    return json({
      success: true,
      message:
        "Withdrawal rejected successfully.",
      withdrawal
    });

  } catch (error) {

    console.error(
      "Withdrawal rejection error:",
      error
    );

    return json({
      success: false,
      error:
        error.message ||
        "Failed to reject withdrawal."
    }, 400);

  }

}


/* ===================================================
   USER WITHDRAWAL ELIGIBILITY
=================================================== */
if (
  url.pathname.match(
    /^\/api\/users\/\d+\/withdrawal-eligibility$/
  ) &&
  request.method === "GET"
) {

  try {

    const userId =
      Number(
        url.pathname.split("/")[3]
      );


    const eligibility =
      await getWithdrawalEligibility(
        env,
        userId
      );


    return json({
      success: true,
      eligibility
    });

  } catch (error) {

    console.error(
      "Withdrawal eligibility error:",
      error
    );

    return json({
      success: false,
      error:
        error.message ||
        "Failed to check withdrawal eligibility."
    }, 500);

  }

}

/* ===================================================
   TASK LIST
      =================================================== */

      if (
        url.pathname === "/api/admin/tasks" &&
        request.method === "GET"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const search =
            String(
              url.searchParams.get("search") || ""
            ).trim();

          const status =
            String(
              url.searchParams.get("status") || "all"
            )
              .trim()
              .toLowerCase();

          let sql = `
            SELECT
              id,
              title,
              description,
              category,
              reward,
              daily_limit,
              task_link,
              status,
              created_at,
              updated_at
            FROM tasks
            WHERE 1=1
          `;

          const binds = [];

          if (search) {

            sql += `
              AND (
                title LIKE ?
                OR description LIKE ?
                OR category LIKE ?
              )
            `;

            const q =
              "%" + search + "%";

            binds.push(
              q,
              q,
              q
            );

          }

          if (
            status === "active" ||
            status === "inactive"
          ) {

            sql += ` AND status=?`;

            binds.push(status);

          }

          sql += `
            ORDER BY id DESC
            LIMIT 200
          `;

          const r =
            await env.DB
              .prepare(sql)
              .bind(...binds)
              .all();

          const stats =
            await env.DB.prepare(`
              SELECT
                COUNT(*) AS total,
                SUM(
                  CASE
                    WHEN status='active'
                    THEN 1
                    ELSE 0
                  END
                ) AS active,
                SUM(
                  CASE
                    WHEN status='inactive'
                    THEN 1
                    ELSE 0
                  END
                ) AS inactive
              FROM tasks
            `)
              .first();

          return json({
            success: true,
            tasks: r.results || [],
            total:
              Number(stats?.total || 0),
            active:
              Number(stats?.active || 0),
            inactive:
              Number(stats?.inactive || 0)
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not load tasks.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         SINGLE TASK
      =================================================== */

      if (
        /^\/api\/admin\/tasks\/\d+$/.test(url.pathname) &&
        request.method === "GET"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/").pop()
            );

          const task =
            await env.DB.prepare(`
              SELECT
                id,
                title,
                description,
                category,
                reward,
                daily_limit,
                task_link,
                status,
                created_at,
                updated_at
              FROM tasks
              WHERE id=?
            `)
              .bind(id)
              .first();

          if (!task) {

            return json({
              success: false,
              error: "Task not found."
            }, 404);

          }

          return json({
            success: true,
            task
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not load task.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         CREATE TASK
      =================================================== */

      if (
        url.pathname === "/api/admin/tasks" &&
        request.method === "POST"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const b =
            await readJson(request);

          const p =
            taskPayload(b);

          const error =
            validateTask(p);

          if (error) {

            return json({
              success: false,
              error
            }, 400);

          }

          const result =
            await env.DB.prepare(`
              INSERT INTO tasks(
                title,
                description,
                category,
                reward,
                daily_limit,
                task_link,
                status
              )
              VALUES(?,?,?,?,?,?,?)
            `)
              .bind(
                p.title,
                p.description,
                p.category,
                p.reward,
                p.dailyLimit,
                p.taskLink,
                p.status
              )
              .run();

          const task =
            await env.DB.prepare(`
              SELECT *
              FROM tasks
              WHERE id=?
            `)
              .bind(
                result.meta.last_row_id
              )
              .first();

          return json({
            success: true,
            message:
              "Task created successfully.",
            task
          }, 201);

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not create task.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         UPDATE TASK
      =================================================== */

      if (
        /^\/api\/admin\/tasks\/\d+$/.test(url.pathname) &&
        request.method === "PUT"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/").pop()
            );

          const existing =
            await env.DB.prepare(`
              SELECT id
              FROM tasks
              WHERE id=?
            `)
              .bind(id)
              .first();

          if (!existing) {

            return json({
              success: false,
              error: "Task not found."
            }, 404);

          }

          const b =
            await readJson(request);

          const p =
            taskPayload(b);

          const error =
            validateTask(p);

          if (error) {

            return json({
              success: false,
              error
            }, 400);

          }

          await env.DB.prepare(`
            UPDATE tasks
            SET
              title=?,
              description=?,
              category=?,
              reward=?,
              daily_limit=?,
              task_link=?,
              status=?,
              updated_at=CURRENT_TIMESTAMP
            WHERE id=?
          `)
            .bind(
              p.title,
              p.description,
              p.category,
              p.reward,
              p.dailyLimit,
              p.taskLink,
              p.status,
              id
            )
            .run();

          const task =
            await env.DB.prepare(`
              SELECT *
              FROM tasks
              WHERE id=?
            `)
              .bind(id)
              .first();

          return json({
            success: true,
            message:
              "Task updated successfully.",
            task
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not update task.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         DELETE TASK
      =================================================== */

      if (
        /^\/api\/admin\/tasks\/\d+$/.test(url.pathname) &&
        request.method === "DELETE"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/").pop()
            );

          const result =
            await env.DB.prepare(`
              DELETE FROM tasks
              WHERE id=?
            `)
              .bind(id)
              .run();

          if (!result.meta?.changes) {

            return json({
              success: false,
              error:
                "Task not found."
            }, 404);

          }

          return json({
            success: true,
            message:
              "Task deleted successfully."
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not delete task.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         TASK STATUS
      =================================================== */

      if (
        /^\/api\/admin\/tasks\/\d+\/status$/.test(url.pathname) &&
        request.method === "POST"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/")[4]
            );

          const b =
            await readJson(request);

          const status =
            String(
              b?.status || ""
            )
              .trim()
              .toLowerCase();

          if (
            !["active", "inactive"].includes(status)
          ) {

            return json({
              success: false,
              error:
                "Status must be active or inactive."
            }, 400);

          }

          const result =
            await env.DB.prepare(`
              UPDATE tasks
              SET
                status=?,
                updated_at=CURRENT_TIMESTAMP
              WHERE id=?
            `)
              .bind(
                status,
                id
              )
              .run();

          if (!result.meta?.changes) {

            return json({
              success: false,
              error:
                "Task not found."
            }, 404);

          }

          return json({
            success: true,
            message:
              "Task status changed to " +
              status +
              "."
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not update task status.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         ====================================================
         EARNINGS MANAGEMENT
         ====================================================
      */


      /* ===================================================
         EARNINGS LIST
      =================================================== */

      if (
        url.pathname === "/api/admin/earnings" &&
        request.method === "GET"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const search =
            String(
              url.searchParams.get("search") || ""
            ).trim();

          const status =
            String(
              url.searchParams.get("status") || "all"
            )
              .trim()
              .toLowerCase();

          let sql = `
            SELECT
              id,
              user_id,
              username,
              task_id,
              task_title,
              amount,
              status,
              note,
              created_at,
              updated_at
            FROM earnings
            WHERE 1=1
          `;

          const binds = [];

          if (search) {

            sql += `
              AND (
                username LIKE ?
                OR task_title LIKE ?
                OR note LIKE ?
              )
            `;

            const q =
              "%" + search + "%";

            binds.push(
              q,
              q,
              q
            );

          }

          if (
            status === "paid" ||
            status === "pending" ||
            status === "cancelled"
          ) {

            sql += `
              AND status=?
            `;

            binds.push(status);

          }

          sql += `
            ORDER BY id DESC
            LIMIT 300
          `;

          const records =
            await env.DB
              .prepare(sql)
              .bind(...binds)
              .all();


          const stats =
            await env.DB.prepare(`
              SELECT
                COUNT(*) AS total_records,

                COALESCE(
                  SUM(
                    CASE
                      WHEN status='paid'
                      THEN amount
                      ELSE 0
                    END
                  ),
                  0
                ) AS total_paid,

                COALESCE(
                  SUM(
                    CASE
                      WHEN status='pending'
                      THEN amount
                      ELSE 0
                    END
                  ),
                  0
                ) AS total_pending,

                COALESCE(
                  SUM(
                    CASE
                      WHEN status='cancelled'
                      THEN amount
                      ELSE 0
                    END
                  ),
                  0
                ) AS total_cancelled,

                COALESCE(
                  SUM(
                    CASE
                      WHEN status='paid'
                      AND date(created_at)=date('now')
                      THEN amount
                      ELSE 0
                    END
                  ),
                  0
                ) AS today_paid,

                SUM(
                  CASE
                    WHEN status='paid'
                    THEN 1
                    ELSE 0
                  END
                ) AS paid_count,

                SUM(
                  CASE
                    WHEN status='pending'
                    THEN 1
                    ELSE 0
                  END
                ) AS pending_count,

                SUM(
                  CASE
                    WHEN status='cancelled'
                    THEN 1
                    ELSE 0
                  END
                ) AS cancelled_count

              FROM earnings
            `)
              .first();


          return json({
            success: true,
            earnings:
              records.results || [],

            stats: {
              total_records:
                Number(
                  stats?.total_records || 0
                ),

              total_paid:
                Number(
                  stats?.total_paid || 0
                ),

              total_pending:
                Number(
                  stats?.total_pending || 0
                ),

              total_cancelled:
                Number(
                  stats?.total_cancelled || 0
                ),

              today_paid:
                Number(
                  stats?.today_paid || 0
                ),

              paid_count:
                Number(
                  stats?.paid_count || 0
                ),

              pending_count:
                Number(
                  stats?.pending_count || 0
                ),

              cancelled_count:
                Number(
                  stats?.cancelled_count || 0
                )
            }

          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not load earnings.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         SINGLE EARNING
      =================================================== */

      if (
        /^\/api\/admin\/earnings\/\d+$/.test(url.pathname) &&
        request.method === "GET"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/").pop()
            );

          const earning =
            await env.DB.prepare(`
              SELECT
                id,
                user_id,
                username,
                task_id,
                task_title,
                amount,
                status,
                note,
                created_at,
                updated_at
              FROM earnings
              WHERE id=?
            `)
              .bind(id)
              .first();

          if (!earning) {

            return json({
              success: false,
              error:
                "Earning record not found."
            }, 404);

          }

          return json({
            success: true,
            earning
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not load earning.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         CREATE MANUAL EARNING
      =================================================== */

      if (
        url.pathname === "/api/admin/earnings" &&
        request.method === "POST"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const body =
            await readJson(request);

          const p =
            earningPayload(body);

          const validation =
            validateEarning(p);

          if (validation) {

            return json({
              success: false,
              error: validation
            }, 400);

          }

          const context =
            await getEarningContext(
              env,
              p.userId,
              p.taskId
            );

          const username =
            context.user?.username || "";

          const taskTitle =
            context.task?.title || "";


          /*
             IMPORTANT:

             Manual earnings with status "paid"
             increase the user's balance.

             Pending/cancelled records do not.
          */

          const result =
            await env.DB.prepare(`
              INSERT INTO earnings(
                user_id,
                username,
                task_id,
                task_title,
                amount,
                status,
                note
              )
              VALUES(?,?,?,?,?,?,?)
            `)
              .bind(
                p.userId,
                username,
                p.taskId,
                taskTitle,
                p.amount,
                p.status,
                p.note
              )
              .run();

          const earningId =
            Number(
              result.meta.last_row_id
            );


          if (
            p.userId !== null &&
            p.status === "paid" &&
            p.amount > 0
          ) {

            await env.DB.prepare(`
              UPDATE users
              SET balance=balance+?
              WHERE id=?
            `)
              .bind(
                p.amount,
                p.userId
              )
              .run();

          }


          const earning =
            await env.DB.prepare(`
              SELECT *
              FROM earnings
              WHERE id=?
            `)
              .bind(earningId)
              .first();


          return json({
            success: true,
            message:
              "Earning created successfully.",
            earning
          }, 201);

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not create earning.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         UPDATE EARNING
      =================================================== */

      if (
        /^\/api\/admin\/earnings\/\d+$/.test(url.pathname) &&
        request.method === "PUT"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/").pop()
            );

          const existing =
            await env.DB.prepare(`
              SELECT *
              FROM earnings
              WHERE id=?
            `)
              .bind(id)
              .first();

          if (!existing) {

            return json({
              success: false,
              error:
                "Earning record not found."
            }, 404);

          }

          const body =
            await readJson(request);

          const p =
            earningPayload(body);

          const validation =
            validateEarning(p);

          if (validation) {

            return json({
              success: false,
              error: validation
            }, 400);

          }

          const context =
            await getEarningContext(
              env,
              p.userId,
              p.taskId
            );

          const username =
            context.user?.username || "";

          const taskTitle =
            context.task?.title || "";


          /*
             Determine old balance effect.

             Old paid earning may already have
             credited the user.

             We reverse old paid amount first,
             then apply new paid amount.
          */

          if (
            existing.user_id !== null &&
            existing.status === "paid" &&
            Number(existing.amount || 0) > 0
          ) {

            await env.DB.prepare(`
              UPDATE users
              SET balance=balance-?
              WHERE id=?
            `)
              .bind(
                Number(existing.amount),
                Number(existing.user_id)
              )
              .run();

          }


          await env.DB.prepare(`
            UPDATE earnings
            SET
              user_id=?,
              username=?,
              task_id=?,
              task_title=?,
              amount=?,
              status=?,
              note=?,
              updated_at=CURRENT_TIMESTAMP
            WHERE id=?
          `)
            .bind(
              p.userId,
              username,
              p.taskId,
              taskTitle,
              p.amount,
              p.status,
              p.note,
              id
            )
            .run();


          if (
            p.userId !== null &&
            p.status === "paid" &&
            p.amount > 0
          ) {

            await env.DB.prepare(`
              UPDATE users
              SET balance=balance+?
              WHERE id=?
            `)
              .bind(
                p.amount,
                p.userId
              )
              .run();

          }


          const earning =
            await env.DB.prepare(`
              SELECT *
              FROM earnings
              WHERE id=?
            `)
              .bind(id)
              .first();


          return json({
            success: true,
            message:
              "Earning updated successfully.",
            earning
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not update earning.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         DELETE EARNING
      =================================================== */

      if (
        /^\/api\/admin\/earnings\/\d+$/.test(url.pathname) &&
        request.method === "DELETE"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/").pop()
            );

          const existing =
            await env.DB.prepare(`
              SELECT *
              FROM earnings
              WHERE id=?
            `)
              .bind(id)
              .first();

          if (!existing) {

            return json({
              success: false,
              error:
                "Earning record not found."
            }, 404);

          }


          /*
             If a paid earning is deleted,
             reverse the balance.
          */

          if (
            existing.user_id !== null &&
            existing.status === "paid" &&
            Number(existing.amount || 0) > 0
          ) {

            await env.DB.prepare(`
              UPDATE users
              SET balance=balance-?
              WHERE id=?
            `)
              .bind(
                Number(existing.amount),
                Number(existing.user_id)
              )
              .run();

          }


          await env.DB.prepare(`
            DELETE FROM earnings
            WHERE id=?
          `)
            .bind(id)
            .run();


          /*
             Remove completion reference if one exists.
          */

          await env.DB.prepare(`
            UPDATE task_completions
            SET earning_id=NULL
            WHERE earning_id=?
          `)
            .bind(id)
            .run();


          return json({
            success: true,
            message:
              "Earning deleted successfully."
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not delete earning.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         EARNING STATUS
      =================================================== */

      if (
        /^\/api\/admin\/earnings\/\d+\/status$/.test(url.pathname) &&
        request.method === "POST"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const id =
            Number(
              url.pathname.split("/")[4]
            );

          const body =
            await readJson(request);

          const newStatus =
            String(
              body?.status || ""
            )
              .trim()
              .toLowerCase();

          if (
            ![
              "paid",
              "pending",
              "cancelled"
            ].includes(newStatus)
          ) {

            return json({
              success: false,
              error:
                "Invalid earning status."
            }, 400);

          }

          const existing =
            await env.DB.prepare(`
              SELECT *
              FROM earnings
              WHERE id=?
            `)
              .bind(id)
              .first();

          if (!existing) {

            return json({
              success: false,
              error:
                "Earning record not found."
            }, 404);

          }


          /*
             If old state was paid,
             remove old credit first.
          */

          if (
            existing.user_id !== null &&
            existing.status === "paid" &&
            Number(existing.amount || 0) > 0
          ) {

            await env.DB.prepare(`
              UPDATE users
              SET balance=balance-?
              WHERE id=?
            `)
              .bind(
                Number(existing.amount),
                Number(existing.user_id)
              )
              .run();

          }


          await env.DB.prepare(`
            UPDATE earnings
            SET
              status=?,
              updated_at=CURRENT_TIMESTAMP
            WHERE id=?
          `)
            .bind(
              newStatus,
              id
            )
            .run();


          /*
             If new state is paid,
             credit the user.
          */

          if (
            existing.user_id !== null &&
            newStatus === "paid" &&
            Number(existing.amount || 0) > 0
          ) {

            await env.DB.prepare(`
              UPDATE users
              SET balance=balance+?
              WHERE id=?
            `)
              .bind(
                Number(existing.amount),
                Number(existing.user_id)
              )
              .run();

          }


          return json({
            success: true,
            message:
              "Earning status changed to " +
              newStatus +
              "."
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not update earning status.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         TASK COMPLETION LIST
         ADMIN ONLY
      =================================================== */

      if (
        url.pathname === "/api/admin/task-completions" &&
        request.method === "GET"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const records =
            await env.DB.prepare(`
              SELECT
                c.id,
                c.user_id,
                u.username,
                c.task_id,
                t.title AS task_title,
                c.status,
                c.completed_at,
                c.earning_id,
                c.note,
                c.created_at
              FROM task_completions c
              LEFT JOIN users u
                ON u.id=c.user_id
              LEFT JOIN tasks t
                ON t.id=c.task_id
              ORDER BY c.id DESC
              LIMIT 300
            `)
              .all();

          return json({
            success: true,
            completions:
              records.results || []
          });

        } catch (e) {

          return json({
            success: false,
            error:
              "Could not load task completions.",
            detail: safeError(e)
          }, 500);

        }

      }


      /* ===================================================
         INTERNAL ADMIN TEST / CONTROL

         This route lets the admin securely trigger the
         automatic earning engine for testing.

         It is NOT a public customer endpoint.

         Later the authenticated customer task flow will
         use the same internal function.
      =================================================== */

      if (
        url.pathname === "/api/admin/test-auto-earning" &&
        request.method === "POST"
      ) {

        try {

          const a =
            await requireAdmin(
              request,
              env
            );

          if (!a) {

            return json({
              success: false,
              error:
                "Admin authentication required."
            }, 401);

          }

          const body =
            await readJson(request);

          const userId =
            Number(body?.user_id);

          const taskId =
            Number(body?.task_id);

          if (
            !Number.isInteger(userId) ||
            userId < 1
          ) {

            return json({
              success: false,
              error:
                "Valid user_id is required."
            }, 400);

          }

          if (
            !Number.isInteger(taskId) ||
            taskId < 1
          ) {

            return json({
              success: false,
              error:
                "Valid task_id is required."
            }, 400);

          }

          const result =
            await createAutomaticEarning(
              env,
              userId,
              taskId,
              "Automatic earning test"
            );

          return json({
            success: true,
            message:
              "Automatic earning created successfully.",
            result
          }, 201);

        } catch (e) {

          return json({
            success: false,
            error:
              "Automatic earning failed.",
            detail: safeError(e)
          }, 400);

        }

      }

/* ===================================================
   ADMIN RESET CUSTOMER PASSWORD
=================================================== */

if (
  url.pathname === "/api/admin/users/reset-password" &&
  request.method === "POST"
) {

  try {

    const admin =
      await requireAdmin(
        request,
        env
      );

    if (!admin) {
      return json({
        success: false,
        error:
          "Admin authentication required."
      }, 401);
    }

    const body =
      await readJson(request);

    const username =
      String(
        body?.username || ""
      ).trim();

    const newPassword =
      String(
        body?.new_password || ""
      );

    if (!username) {
      return json({
        success: false,
        error:
          "Username is required."
      }, 400);
    }

    if (!newPassword) {
      return json({
        success: false,
        error:
          "New password is required."
      }, 400);
    }

    if (newPassword.length < 6) {
      return json({
        success: false,
        error:
          "Password must be at least 6 characters."
      }, 400);
    }

    const user =
      await env.DB.prepare(`
        SELECT
          id,
          username
        FROM users
        WHERE username=?
        LIMIT 1
      `)
      .bind(username)
      .first();

    if (!user) {
      return json({
        success: false,
        error:
          "Customer not found."
      }, 404);
    }

    const passwordData =
      await hashPassword(
        newPassword
      );

    await env.DB.prepare(`
      UPDATE users
      SET
        password_hash=?,
        password_salt=?
      WHERE id=?
    `)
    .bind(
      passwordData.hash,
      passwordData.salt,
      user.id
    )
    .run();

    /* Remove old customer sessions */
    await env.DB.prepare(`
      DELETE FROM customer_sessions
      WHERE user_id=?
    `)
    .bind(user.id)
    .run();

    return json({
      success: true,
      message:
        "Customer password reset successfully.",
      username: user.username
    });

  } catch (e) {

    return json({
      success: false,
      error:
        "Could not reset customer password.",
      detail:
        safeError(e)
    }, 500);

  }

}
      /* ===================================================
   ADMIN REFERRAL DIAGNOSTIC
=================================================== */

if (
  url.pathname === "/api/admin/referrals-debug" &&
  request.method === "GET"
) {

  try {

    const admin =
      await requireAdmin(
        request,
        env
      );

    if (!admin) {

      return json({
        success: false,
        error:
          "Admin authentication required."
      }, 401);

    }

    const plans =
      await env.DB.prepare(`
        SELECT
          id,
          name,
          active
        FROM vip_plans
        ORDER BY id ASC
      `)
      .all();

    const commissions =
      await env.DB.prepare(`
        SELECT
          id,
          vip_plan_id,
          generation,
          amount,
          active,
          created_at,
          updated_at
        FROM vip_plan_commissions
        ORDER BY
          vip_plan_id ASC,
          generation ASC,
          id ASC
      `)
      .all();

    return json({
      success: true,
      plans:
        plans.results || [],
      commissions:
        commissions.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to load referral diagnostic."
    }, 500);

  }

}
      /* ===================================================
   ADMIN REFERRAL COMMISSION SETTINGS
=================================================== */

if (
  url.pathname === "/api/admin/referrals" &&
  request.method === "GET"
) {

  try {

    const admin =
      await requireAdmin(
        request,
        env
      );

    if (!admin) {

      return json({
        success: false,
        error:
          "Admin authentication required."
      }, 401);

    }

    const plan =
      await env.DB.prepare(`
        SELECT
          id,
          name
        FROM vip_plans
        WHERE active=1
        ORDER BY id ASC
        LIMIT 1
      `)
      .first();

    if (!plan) {

      return json({
        success: false,
        error:
          "No active VIP plan found."
      }, 404);

    }

    const result =
      await env.DB.prepare(`
        SELECT
          generation,
          amount,
          active
        FROM vip_plan_commissions
        WHERE vip_plan_id=?
        ORDER BY generation ASC
      `)
      .bind(plan.id)
      .all();

    return json({
      success: true,
      vip_plan: plan,
      commissions:
        result.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to load referral settings."
    }, 500);

  }

}


if (
  url.pathname === "/api/admin/referrals" &&
  request.method === "POST"
) {

  try {

    const admin =
      await requireAdmin(
        request,
        env
      );

    if (!admin) {

      return json({
        success: false,
        error:
          "Admin authentication required."
      }, 401);

    }

    const body =
      await readJson(request);

    const plan =
      await env.DB.prepare(`
        SELECT
          id,
          name
        FROM vip_plans
        WHERE active=1
        ORDER BY id ASC
        LIMIT 1
      `)
      .first();

    if (!plan) {

      return json({
        success: false,
        error:
          "No active VIP plan found."
      }, 404);

    }

    const levels = [
      {
        generation: 1,
        amount: Number(body?.level1 || 0)
      },
      {
        generation: 2,
        amount: Number(body?.level2 || 0)
      },
      {
        generation: 3,
        amount: Number(body?.level3 || 0)
      },
      {
        generation: 4,
        amount: Number(body?.level4 || 0)
      }
    ];

    for (const level of levels) {

      if (
        !Number.isFinite(level.amount) ||
        level.amount < 0
      ) {

        return json({
          success: false,
          error:
            `Invalid Level ${level.generation} commission.`
        }, 400);

      }

      await env.DB.prepare(`
        INSERT INTO vip_plan_commissions (
          vip_plan_id,
          generation,
          amount,
          active,
          updated_at
        )
        VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)

        ON CONFLICT(vip_plan_id, generation)
        DO UPDATE SET
          amount=excluded.amount,
          active=1,
          updated_at=CURRENT_TIMESTAMP
      `)
      .bind(
        plan.id,
        level.generation,
        level.amount
      )
      .run();

    }

    const saved =
  await env.DB.prepare(`
    SELECT
      generation,
      amount,
      active
    FROM vip_plan_commissions
    WHERE vip_plan_id=?
    ORDER BY generation ASC
  `)
  .bind(plan.id)
  .all();

return json({
  success: true,
  message:
    "Referral settings saved successfully.",
  vip_plan: plan,
  commissions:
    saved.results || []
});

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to save referral settings."
    }, 500);

  }

}
   /* ===================================================
   ADMIN VIP PAYMENTS
   LIST
=================================================== */

if (
  url.pathname === "/api/admin/vip-payments" &&
  request.method === "GET"
) {

  try {

    const admin =
      await requireAdmin(
        request,
        env
      );

    if (!admin) {
      return json({
        success: false,
        error:
          "Admin authentication required."
      }, 401);
    }


    const status =
      String(
        new URL(request.url)
          .searchParams
          .get("status") || ""
      )
      .trim()
      .toLowerCase();


    let query = `
      SELECT
        vp.id,
        vp.user_id,
        u.username,
        u.email,
        u.phone,

        vp.vip_plan_id,
        p.name AS vip_plan,
        p.price AS plan_price,

        vp.amount,
        vp.payment_method,
        vp.transaction_id,
        vp.proof,
        vp.status,
        vp.admin_note,
        vp.created_at,
        vp.reviewed_at

      FROM vip_payments vp

      JOIN users u
        ON u.id = vp.user_id

      JOIN vip_plans p
        ON p.id = vp.vip_plan_id
    `;


    const params = [];


    if (
      status &&
      [
        "pending",
        "approved",
        "rejected"
      ].includes(status)
    ) {

      query += `
        WHERE vp.status=?
      `;

      params.push(status);

    }


    query += `
      ORDER BY
        CASE
          WHEN vp.status='pending'
          THEN 0
          ELSE 1
        END,
        vp.created_at DESC
    `;


    const statement =
      env.DB.prepare(query);


    const result =
      params.length
        ? await statement.bind(...params).all()
        : await statement.all();


    return json({
      success: true,
      payments:
        result.results || []
    });


  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to load VIP payments."
    }, 500);

  }

}  
/* ===================================================
   ADMIN VIP PAYMENT APPROVE
=================================================== */

if (
  url.pathname.match(
    /^\/api\/admin\/vip-payments\/\d+\/approve$/
  ) &&
  request.method === "POST"
) {

  try {

    const admin =
      await requireAdmin(
        request,
        env
      );

    if (!admin) {
      return json({
        success: false,
        error:
          "Admin authentication required."
      }, 401);
    }


    const paymentId =
      Number(
        url.pathname.split("/").slice(-2)[0]
      );


    if (
      !Number.isInteger(paymentId) ||
      paymentId < 1
    ) {
      return json({
        success: false,
        error:
          "Invalid VIP payment ID."
      }, 400);
    }


    const body =
      await readJson(request);

    const adminNote =
      String(
        body?.admin_note || ""
      ).trim();


    /* -----------------------------------------------
       GET PAYMENT
    ------------------------------------------------ */

    const payment =
      await env.DB.prepare(`
        SELECT
          vp.id,
          vp.user_id,
          vp.vip_plan_id,
          vp.amount,
          vp.status,

          u.username,
          u.referred_by,

          p.name AS vip_plan,
          p.duration_days,
          p.active AS plan_active

        FROM vip_payments vp

        JOIN users u
          ON u.id = vp.user_id

        JOIN vip_plans p
          ON p.id = vp.vip_plan_id

        WHERE vp.id=?

        LIMIT 1
      `)
      .bind(paymentId)
      .first();


    if (!payment) {
      return json({
        success: false,
        error:
          "VIP payment not found."
      }, 404);
    }


    /* -----------------------------------------------
       PREVENT DOUBLE APPROVAL
    ------------------------------------------------ */

    if (
      payment.status === "approved"
    ) {
      return json({
        success: false,
        error:
          "This VIP payment has already been approved."
      }, 409);
    }


    if (
      payment.status !== "pending"
    ) {
      return json({
        success: false,
        error:
          `This VIP payment cannot be approved because its status is "${payment.status}".`
      }, 409);
    }


    if (
      Number(payment.plan_active) !== 1
    ) {
      return json({
        success: false,
        error:
          "This VIP plan is no longer active."
      }, 400);
    }


    /* -----------------------------------------------
       FIND EXISTING MEMBERSHIP
    ------------------------------------------------ */

    const existingMembership =
      await env.DB.prepare(`
        SELECT
          id,
          expires_at,
          status
        FROM vip_memberships
        WHERE
          user_id=?
          AND status='active'
        ORDER BY expires_at DESC
        LIMIT 1
      `)
      .bind(payment.user_id)
      .first();


    const now =
      new Date();


    let startAt =
      now;


    if (
      existingMembership?.expires_at
    ) {

      const existingExpiry =
        new Date(
          existingMembership.expires_at
        );


      if (
        !Number.isNaN(
          existingExpiry.getTime()
        ) &&
        existingExpiry > now
      ) {
        startAt =
          existingExpiry;
      }

    }


    const expiresAt =
      new Date(
        startAt.getTime() +
        (
          Number(payment.duration_days) *
          24 *
          60 *
          60 *
          1000
        )
      );


    const startAtSql =
      startAt.toISOString();


    const expiresAtSql =
      expiresAt.toISOString();


    /* -----------------------------------------------
       BUILD REFERRAL COMMISSIONS
    ------------------------------------------------ */

    const commissionRows = [];

    let currentReferrerId =
      payment.referred_by;


    for (
      let generation = 1;
      generation <= 4;
      generation++
    ) {

      if (
        !currentReferrerId
      ) {
        break;
      }


      const referrer =
        await env.DB.prepare(`
          SELECT
            id,
            referred_by,
            status
          FROM users
          WHERE id=?
          LIMIT 1
        `)
        .bind(currentReferrerId)
        .first();


      if (!referrer) {
        break;
      }


      const commission =
        await env.DB.prepare(`
          SELECT
            amount,
            active
          FROM vip_plan_commissions
          WHERE
            vip_plan_id=?
            AND generation=?
          LIMIT 1
        `)
        .bind(
          payment.vip_plan_id,
          generation
        )
        .first();


      const amount =
        commission &&
        Number(commission.active) === 1
          ? Number(commission.amount || 0)
          : 0;


      if (
        amount > 0 &&
        referrer.status === "active"
      ) {

        const existingCommission =
          await env.DB.prepare(`
            SELECT
              id
            FROM referral_commissions
            WHERE
              vip_payment_id=?
              AND generation=?
            LIMIT 1
          `)
          .bind(
            payment.id,
            generation
          )
          .first();


        if (!existingCommission) {

          commissionRows.push({
            userId: referrer.id,
            sourceUserId: payment.user_id,
            generation,
            amount
          });

        }

      }


      currentReferrerId =
        referrer.referred_by;

    }


    /* -----------------------------------------------
       CREATE DATABASE OPERATIONS
    ------------------------------------------------ */

    const statements = [];


    /*
       Mark payment approved.
    */

    statements.push(
      env.DB.prepare(`
        UPDATE vip_payments
        SET
          status='approved',
          admin_note=?,
          reviewed_at=CURRENT_TIMESTAMP
        WHERE
          id=?
          AND status='pending'
      `)
      .bind(
        adminNote,
        payment.id
      )
    );


    /*
       Expire previous active memberships.
    */

    statements.push(
      env.DB.prepare(`
        UPDATE vip_memberships
        SET status='expired'
        WHERE
          user_id=?
          AND status='active'
      `)
      .bind(
        payment.user_id
      )
    );


    /*
       Create the new VIP membership.
    */

    statements.push(
      env.DB.prepare(`
        INSERT INTO vip_memberships (
          user_id,
          vip_plan_id,
          payment_id,
          start_at,
          expires_at,
          status
        )
        VALUES (?, ?, ?, ?, ?, 'active')
      `)
      .bind(
        payment.user_id,
        payment.vip_plan_id,
        payment.id,
        startAtSql,
        expiresAtSql
      )
    );


    /*
       Update customer's VIP plan.
       IMPORTANT:
       This does NOT change the balance.
    */

    statements.push(
      env.DB.prepare(`
        UPDATE users
        SET vip_plan=?
        WHERE id=?
      `)
      .bind(
        payment.vip_plan,
        payment.user_id
      )
    );


    /*
       Add referral commissions.
       These are the earnings of the referrers.
    */

    for (
      const row of commissionRows
    ) {

      statements.push(
        env.DB.prepare(`
          INSERT INTO referral_commissions (
            user_id,
            source_user_id,
            generation,
            amount,
            vip_payment_id,
            status
          )
          VALUES (?, ?, ?, ?, ?, 'paid')
        `)
        .bind(
          row.userId,
          row.sourceUserId,
          row.generation,
          row.amount,
          payment.id
        )
      );


      statements.push(
        env.DB.prepare(`
          UPDATE users
          SET balance = balance + ?
          WHERE id=?
        `)
        .bind(
          row.amount,
          row.userId
        )
      );

    }


    /* -----------------------------------------------
       EXECUTE TOGETHER
    ------------------------------------------------ */

    await env.DB.batch(
      statements
    );


    return json({
      success: true,
      message:
        "VIP payment approved successfully.",
      payment_id:
        payment.id,
      username:
        payment.username,
      vip_plan:
        payment.vip_plan,
      membership: {
        start_at:
          startAtSql,
        expires_at:
          expiresAtSql
      },
      referral_commissions:
        commissionRows.map(row => ({
          generation:
            row.generation,
          user_id:
            row.userId,
          amount:
            row.amount
        }))
    });


  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to approve VIP payment."
    }, 500);

  }

}


/* ===================================================
   ADMIN VIP PAYMENT REJECT
=================================================== */

      if (
  /^\/api\/admin\/vip-payments\/\d+\/reject\/?$/.test(
    url.pathname
  ) &&
  request.method === "POST"
) {

  try {

    const admin =
      await requireAdmin(
        request,
        env
      );

    if (!admin) {
      return json({
        success: false,
        error:
          "Admin authentication required."
      }, 401);
    }


    const paymentId =
      Number(
        url.pathname.split("/").slice(-2)[0]
      );


    if (
      !Number.isInteger(paymentId) ||
      paymentId < 1
    ) {
      return json({
        success: false,
        error:
          "Invalid VIP payment ID."
      }, 400);
    }


    const body =
      await readJson(request);

    const adminNote =
      String(
        body?.admin_note || ""
      ).trim();


    const payment =
      await env.DB.prepare(`
        SELECT
          id,
          status
        FROM vip_payments
        WHERE id=?
        LIMIT 1
      `)
      .bind(paymentId)
      .first();


    if (!payment) {
      return json({
        success: false,
        error:
          "VIP payment not found."
      }, 404);
    }


    if (
      payment.status === "rejected"
    ) {
      return json({
        success: false,
        error:
          "This VIP payment has already been rejected."
      }, 409);
    }


    if (
      payment.status !== "pending"
    ) {
      return json({
        success: false,
        error:
          `This VIP payment cannot be rejected because its status is "${payment.status}".`
      }, 409);
    }


    await env.DB.prepare(`
      UPDATE vip_payments
      SET
        status='rejected',
        admin_note=?,
        reviewed_at=CURRENT_TIMESTAMP
      WHERE
        id=?
        AND status='pending'
    `)
    .bind(
      adminNote,
      paymentId
    )
    .run();


    return json({
      success: true,
      message:
        "VIP payment rejected successfully.",
      payment_id:
        paymentId
    });


  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to reject VIP payment."
    }, 500);

  }

}
/* =====================================================
   CUSTOMER ANNOUNCEMENTS
===================================================== */

if (
  url.pathname === "/api/announcements" &&
  request.method === "GET"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const customer =
      await getCustomer(
        request,
        env
      );

    if (!customer) {
      return json({
        success: false,
        error:
          "Customer authentication required."
      }, 401);
    }

    const result =
      await env.DB.prepare(`
        SELECT
          id,
          title,
          message,
          image_url,
          created_at
        FROM announcements
        WHERE status='active'
        ORDER BY
          datetime(created_at) DESC,
          id DESC
      `)
      .all();

    return json({
      success: true,
      announcements:
        result.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to load announcements."
    }, 500);

  }

}
/* =====================================================
   ADMIN ANNOUNCEMENTS
===================================================== */

if (
  url.pathname === "/api/admin/announcements" &&
  request.method === "GET"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json({
      success: false,
      error: "Admin authentication required."
    }, 401);
  }

  try {

    await ensureSchema(env);

    const result = await env.DB.prepare(`
      SELECT
        id,
        title,
        message,
        image_url,
        status,
        created_at,
        updated_at
      FROM announcements
      ORDER BY
        datetime(created_at) DESC,
        id DESC
    `).all();

    return json({
      success: true,
      announcements: result.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error: safeError(error)
    }, 500);

  }

}


/* =====================================================
   ADD ANNOUNCEMENT
===================================================== */

if (
  url.pathname === "/api/admin/announcements" &&
  request.method === "POST"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json({
      success: false,
      error: "Admin authentication required."
    }, 401);
  }

  try {

    await ensureSchema(env);

    const body = await readJson(request);

    const title =
      String(body?.title || "").trim();

    const message =
      String(body?.message || "").trim();

    const imageUrl =
      String(body?.image_url || "").trim();

    const active =
      Number(body?.active ?? 1) === 1;

    if (!title) {
      return json({
        success: false,
        error: "Announcement title is required."
      }, 400);
    }

    if (!message) {
      return json({
        success: false,
        error: "Announcement message is required."
      }, 400);
    }

    if (title.length > 200) {
      return json({
        success: false,
        error: "Announcement title is too long."
      }, 400);
    }

    if (message.length > 5000) {
      return json({
        success: false,
        error: "Announcement message is too long."
      }, 400);
    }

    const result = await env.DB.prepare(`
      INSERT INTO announcements (
        title,
        message,
        image_url,
        status,
        created_at
      )
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    `)
      .bind(
        title,
        message,
        imageUrl,
        active ? "active" : "inactive"
      )
      .run();

    return json({
      success: true,
      message: "Announcement added successfully.",
      announcement_id: result.meta?.last_row_id || null
    });

  } catch (error) {

    return json({
      success: false,
      error: safeError(error)
    }, 500);

  }

}


/* =====================================================
   EDIT ANNOUNCEMENT
===================================================== */

if (
  url.pathname.startsWith("/api/admin/announcements/") &&
  request.method === "PUT"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json({
      success: false,
      error: "Admin authentication required."
    }, 401);
  }

  try {

    await ensureSchema(env);

    const parts =
      url.pathname.split("/");

    const announcementId =
      Number(parts[parts.length - 1]);

    if (
      !Number.isInteger(announcementId) ||
      announcementId < 1
    ) {
      return json({
        success: false,
        error: "Invalid announcement ID."
      }, 400);
    }

    const body = await readJson(request);

    const title =
      String(body?.title || "").trim();

    const message =
      String(body?.message || "").trim();

    const imageUrl =
      String(body?.image_url || "").trim();

    const active =
      Number(body?.active ?? 1) === 1;

    if (!title) {
      return json({
        success: false,
        error: "Announcement title is required."
      }, 400);
    }

    if (!message) {
      return json({
        success: false,
        error: "Announcement message is required."
      }, 400);
    }

    const existing =
      await env.DB.prepare(`
        SELECT id
        FROM announcements
        WHERE id=?
        LIMIT 1
      `)
        .bind(announcementId)
        .first();

    if (!existing) {
      return json({
        success: false,
        error: "Announcement not found."
      }, 404);
    }

    await env.DB.prepare(`
      UPDATE announcements
      SET
        title=?,
        message=?,
        image_url=?,
        status=?,
        updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `)
      .bind(
        title,
        message,
        imageUrl,
        active ? "active" : "inactive",
        announcementId
      )
      .run();

    return json({
      success: true,
      message: "Announcement updated successfully."
    });

  } catch (error) {

    return json({
      success: false,
      error: safeError(error)
    }, 500);

  }

}


/* =====================================================
   DELETE ANNOUNCEMENT
===================================================== */

if (
  url.pathname.startsWith("/api/admin/announcements/") &&
  request.method === "DELETE"
) {

  const admin = await requireAdmin(request, env);

  if (!admin) {
    return json({
      success: false,
      error: "Admin authentication required."
    }, 401);
  }

  try {

    await ensureSchema(env);

    const parts =
      url.pathname.split("/");

    const announcementId =
      Number(parts[parts.length - 1]);

    if (
      !Number.isInteger(announcementId) ||
      announcementId < 1
    ) {
      return json({
        success: false,
        error: "Invalid announcement ID."
      }, 400);
    }

    const existing =
      await env.DB.prepare(`
        SELECT id
        FROM announcements
        WHERE id=?
        LIMIT 1
      `)
        .bind(announcementId)
        .first();

    if (!existing) {
      return json({
        success: false,
        error: "Announcement not found."
      }, 404);
    }

    await env.DB.prepare(`
      DELETE FROM announcements
      WHERE id=?
    `)
      .bind(announcementId)
      .run();

    return json({
      success: true,
      message: "Announcement deleted successfully."
    });

  } catch (error) {

    return json({
      success: false,
      error: safeError(error)
    }, 500);

  }

}     
      /* ===================================================
         ADMIN API FALLBACK
      =================================================== */

      return json({
        success: false,
        error:
          "Admin API route not found."
      }, 404);

    }
/* =====================================================
   CUSTOMER ANNOUNCEMENTS
===================================================== */

if (
  url.pathname === "/api/announcements" &&
  request.method === "GET"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const customer =
      await getCustomer(
        request,
        env
      );

    if (!customer) {
      return json({
        success: false,
        error: "Customer authentication required."
      }, 401);
    }

    const result =
      await env.DB.prepare(`
        SELECT
          id,
          title,
          message,
          image_url,
          created_at
        FROM announcements
        WHERE status = 'active'
        ORDER BY
          datetime(created_at) DESC,
          id DESC
      `)
      .all();

    return json({
      success: true,
      announcements:
        result.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to load announcements."
    }, 500);

  }

}
    /* =====================================================
   CUSTOMER REGISTRATION
===================================================== */

if (
  url.pathname === "/api/register" &&
  request.method === "POST"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const body = await request.json();

    const username =
      String(body.username || "").trim();

    const email =
      String(body.email || "").trim();

    const phone =
      String(body.phone || "").trim();

    const password =
      String(body.password || "");

    const referralInput =
      String(
        body.referral_code ||
        body.referralCode ||
        ""
      ).trim().toUpperCase();

    if (!username) {
      return json({
        success: false,
        error: "Username is required."
      }, 400);
    }

    if (!password) {
      return json({
        success: false,
        error: "Password is required."
      }, 400);
    }

    if (password.length < 6) {
      return json({
        success: false,
        error: "Password must be at least 6 characters."
      }, 400);
    }

    if (username.length < 3) {
      return json({
        success: false,
        error: "Username must be at least 3 characters."
      }, 400);
    }

    const existingUsername =
      await env.DB.prepare(`
        SELECT id
        FROM users
        WHERE username=?
        LIMIT 1
      `)
      .bind(username)
      .first();

    if (existingUsername) {
      return json({
        success: false,
        error: "Username already exists."
      }, 409);
    }

    if (email) {

      const existingEmail =
        await env.DB.prepare(`
          SELECT id
          FROM users
          WHERE LOWER(email)=LOWER(?)
          LIMIT 1
        `)
        .bind(email)
        .first();

      if (existingEmail) {
        return json({
          success: false,
          error: "Email already exists."
        }, 409);
      }
    }

    if (phone) {

      const existingPhone =
        await env.DB.prepare(`
          SELECT id
          FROM users
          WHERE phone=?
          LIMIT 1
        `)
        .bind(phone)
        .first();

      if (existingPhone) {
        return json({
          success: false,
          error: "Phone number already exists."
        }, 409);
      }
    }

    let referredBy = null;

    if (referralInput) {

      const referrer =
        await env.DB.prepare(`
          SELECT id
          FROM users
          WHERE referral_code=?
          AND status='active'
          LIMIT 1
        `)
        .bind(referralInput)
        .first();

      if (!referrer) {
        return json({
          success: false,
          error: "Invalid referral code."
        }, 400);
      }

      referredBy = referrer.id;
    }

    const passwordData =
      await hashPassword(password);

    let referralCode = "";

    for (let attempt = 0; attempt < 5; attempt++) {

      const randomBytes =
        crypto.getRandomValues(
          new Uint8Array(5)
        );

      referralCode =
        "EDX" +
        Array.from(randomBytes)
          .map(byte =>
            byte
              .toString(36)
              .toUpperCase()
          )
          .join("")
          .slice(0, 8);

      const existing =
        await env.DB.prepare(`
          SELECT id
          FROM users
          WHERE referral_code=?
          LIMIT 1
        `)
        .bind(referralCode)
        .first();

      if (!existing) {
        break;
      }

      referralCode = "";
    }

    if (!referralCode) {
      return json({
        success: false,
        error:
          "Could not generate a unique referral code."
      }, 500);
    }

    const result =
      await env.DB.prepare(`
        INSERT INTO users (
          username,
          email,
          phone,
          password_hash,
          password_salt,
          balance,
          vip_plan,
          referral_code,
          referred_by,
          status
        )
        VALUES (?, ?, ?, ?, ?, 0, 'None', ?, ?, 'active')
      `)
      .bind(
        username,
        email || null,
        phone || null,
        passwordData.hash,
        passwordData.salt,
        referralCode,
        referredBy
      )
      .run();

    return json({
      success: true,
      message: "Registration successful.",
      user: {
        id: result.meta?.last_row_id || null,
        username,
        email: email || null,
        phone: phone || null,
        referral_code: referralCode,
        referred_by: referredBy,
        vip_plan: "None",
        balance: 0,
        status: "active"
      }
    }, 201);

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Registration failed."
    }, 500);

  }
}


/* =====================================================
   CUSTOMER LOGIN
===================================================== */

if (
  url.pathname === "/api/login" &&
  request.method === "POST"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const body = await request.json();

    const username =
      String(body.username || "").trim();

    const password =
      String(body.password || "");

    if (!username) {
      return json({
        success: false,
        error: "Username is required."
      }, 400);
    }

    if (!password) {
      return json({
        success: false,
        error: "Password is required."
      }, 400);
    }

    const user =
      await env.DB.prepare(`
        SELECT
          id,
          username,
          email,
          phone,
          password_hash,
          password_salt,
          balance,
          vip_plan,
          referral_code,
          referred_by,
          status
        FROM users
        WHERE username=?
        LIMIT 1
      `)
      .bind(username)
      .first();

    if (!user) {
      return json({
        success: false,
        error: "Invalid username or password."
      }, 401);
    }

    if (user.status !== "active") {
      return json({
        success: false,
        error: "This account is not active."
      }, 403);
    }

    const passwordData =
      await hashPassword(
        password,
        base64urlToBytes(
          user.password_salt
        )
      );

    if (
      passwordData.hash !==
      user.password_hash
    ) {
      return json({
        success: false,
        error: "Invalid username or password."
      }, 401);
    }

    await env.DB.prepare(`
      UPDATE users
      SET last_login_at=CURRENT_TIMESTAMP
      WHERE id=?
    `)
    .bind(user.id)
    .run();
/* =====================================================
   CREATE CUSTOMER SESSION
===================================================== */

const sessionToken =
  randomToken(32);

const sessionExpiresAt =
  Math.floor(Date.now() / 1000) +
  (7 * 24 * 60 * 60);

await env.DB.prepare(`
  INSERT INTO customer_sessions (
    user_id,
    token,
    expires_at
  )
  VALUES (?, ?, ?)
`)
.bind(
  user.id,
  sessionToken,
  sessionExpiresAt
)
.run();
  return new Response(
  JSON.stringify({
    success: true,
    message: "Login successful.",
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      phone: user.phone,
      balance: user.balance,
      vip_plan: user.vip_plan,
      referral_code: user.referral_code,
      referred_by: user.referred_by,
      status: user.status
    }
  }),
  {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie":
        `earndailyx_customer_session=${sessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`
    }
  }
);
  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Login failed."
    }, 500);

  }
}
/* =====================================================
   CUSTOMER ME
===================================================== */

if (
  url.pathname === "/api/me" &&
  request.method === "GET"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const customer =
      await getCustomer(request, env);

    if (!customer) {
      return json({
        success: false,
        error: "Not authenticated."
      }, 401);
    }

    return json({
      success: true,
      user: customer
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to load customer."
    }, 500);

  }
}
/* =====================================================
   CUSTOMER BUSINESS CHAT
===================================================== */

if (
  url.pathname === "/api/business-chat" &&
  request.method === "GET"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const customer =
      await getCustomer(
        request,
        env
      );

    if (!customer) {
      return json({
        success: false,
        error: "Not authenticated."
      }, 401);
    }

    const messages =
      await env.DB.prepare(`
        SELECT
          id,
          user_id,
          sender_type,
          message,
          status,
          created_at,
          read_at
        FROM business_chat_messages
        WHERE user_id=?
        ORDER BY created_at ASC, id ASC
      `)
        .bind(customer.id)
        .all();

    return json({
      success: true,
      messages:
        messages.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Could not load business chat."
    }, 500);

  }
}


/* =====================================================
   CUSTOMER BUSINESS CHAT MESSAGE
===================================================== */

if (
  url.pathname === "/api/business-chat" &&
  request.method === "POST"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const customer =
      await getCustomer(
        request,
        env
      );

    if (!customer) {
      return json({
        success: false,
        error: "Not authenticated."
      }, 401);
    }

    const body =
      await readJson(request);

    const message =
      String(
        body?.message || ""
      ).trim();

    if (!message) {
      return json({
        success: false,
        error: "Message is required."
      }, 400);
    }

    if (message.length > 5000) {
      return json({
        success: false,
        error: "Message is too long."
      }, 400);
    }

    await env.DB.prepare(`
      INSERT INTO business_chat_messages(
        user_id,
        sender_type,
        message,
        status
      )
      VALUES(?,?,?,?)
    `)
      .bind(
        customer.id,
        "user",
        message,
        "unread"
      )
      .run();

    return json({
      success: true,
      message:
        "Message sent successfully."
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Could not send message."
    }, 500);

  }
}
/* =====================================================
   CUSTOMER PAYMENT METHODS
===================================================== */

if (
  url.pathname === "/api/payment-methods" &&
  request.method === "GET"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const result =
      await env.DB.prepare(`
        SELECT
          id,
          name,
          type,
          account_name,
          account_number,
          bank_name,
          branch_name,
          routing_number,
          qr_image,
          instructions
        FROM payment_methods
        WHERE active=1
        ORDER BY display_order ASC, id ASC
      `)
      .all();

    return json({
      success: true,
      methods:
        result.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Could not load payment methods."
    }, 500);

  }
}    
/* =====================================================
   CUSTOMER VIP PLANS
===================================================== */

if (
  url.pathname === "/api/vip/plans" &&
  request.method === "GET"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    const plans =
      await env.DB.prepare(`
        SELECT
          id,
          name,
          price,
          duration_days,
          tasks_per_day,
          reward_per_task
        FROM vip_plans
        WHERE active=1
        ORDER BY id ASC
      `)
      .all();

    return json({
      success: true,
      plans:
        plans.results || []
    });

  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Could not load VIP plans."
    }, 500);

  }
} 
 /* =====================================================
CUSTOMER REFERRAL SYSTEM
===================================================== */

if (
url.pathname === "/api/referrals" &&
request.method === "GET"
) {

if (!env.DB) {
return json({
success: false,
error: "D1 binding DB is missing."
}, 500);
}

try {

await ensureSchema(env);


/* -----------------------------------------------
   CHECK CUSTOMER LOGIN
------------------------------------------------ */

const customer =
  await getCustomer(
    request,
    env
  );

if (!customer) {
  return json({
    success: false,
    error:
      "Customer authentication required."
  }, 401);
}


/* -----------------------------------------------
   TOTAL REFERRALS
------------------------------------------------ */

const totalReferrals =
  await env.DB.prepare(`
    SELECT
      COUNT(*) AS total
    FROM users
    WHERE referred_by=?
  `)
  .bind(customer.id)
  .first();


/* -----------------------------------------------
   VALID VIP REFERRALS
   A referral becomes valid after the referred
   user has an approved VIP membership.
------------------------------------------------ */

const validReferrals =
  await env.DB.prepare(`
    SELECT
      COUNT(DISTINCT u.id) AS total
    FROM users u
    JOIN vip_memberships vm
      ON vm.user_id=u.id
    WHERE
      u.referred_by=?
      AND vm.status IN ('active', 'expired')
  `)
  .bind(customer.id)
  .first();


/* -----------------------------------------------
   TOTAL REFERRAL EARNINGS
------------------------------------------------ */

const earnings =
  await env.DB.prepare(`
    SELECT
      COALESCE(
        SUM(amount),
        0
      ) AS total
    FROM referral_commissions
    WHERE
      user_id=?
      AND status='paid'
  `)
  .bind(customer.id)
  .first();


/* -----------------------------------------------
   REFERRAL LIST
------------------------------------------------ */

const referrals =
  await env.DB.prepare(`
    SELECT
      u.id,
      u.username,
      u.referral_code,
      u.vip_plan,
      u.created_at,

      CASE
        WHEN EXISTS (
          SELECT 1
          FROM vip_memberships vm
          WHERE
            vm.user_id=u.id
            AND vm.status IN ('active', 'expired')
        )
        THEN 1
        ELSE 0
      END AS valid_vip

    FROM users u

    WHERE
      u.referred_by=?

    ORDER BY
      u.created_at DESC,
      u.id DESC
  `)
  .bind(customer.id)
  .all();


/* -----------------------------------------------
   REFERRAL COMMISSION HISTORY
------------------------------------------------ */

const commissions =
  await env.DB.prepare(`
    SELECT
      rc.id,
      rc.source_user_id,
      rc.generation,
      rc.amount,
      rc.status,
      rc.vip_payment_id,
      rc.created_at,

      u.username AS source_username

    FROM referral_commissions rc

    LEFT JOIN users u
      ON u.id=rc.source_user_id

    WHERE
      rc.user_id=?

    ORDER BY
      rc.created_at DESC,
      rc.id DESC

    LIMIT 100
  `)
  .bind(customer.id)
  .all();


/* -----------------------------------------------
   LEVEL SUMMARY
------------------------------------------------ */

const levelSummary =
  await env.DB.prepare(`
    SELECT
      generation,
      COUNT(*) AS count,
      COALESCE(
        SUM(amount),
        0
      ) AS total

    FROM referral_commissions

    WHERE
      user_id=?
      AND status='paid'

    GROUP BY
      generation

    ORDER BY
      generation ASC
  `)
  .bind(customer.id)
  .all();


/* -----------------------------------------------
   RETURN REFERRAL DATA
------------------------------------------------ */

return json({
  success: true,

  referral: {
    code:
      customer.referral_code || "",

    total_referrals:
      Number(
        totalReferrals?.total || 0
      ),

    valid_vip_referrals:
      Number(
        validReferrals?.total || 0
      ),

    total_earnings:
      Number(
        earnings?.total || 0
      )
  },

  referrals:
    referrals.results || [],

  commissions:
    commissions.results || [],

  levels:
    levelSummary.results || []
});

} catch (error) {

return json({
  success: false,
  error:
    error?.message ||
    "Could not load referral information."
}, 500);

}

}   
/* =====================================================
   CUSTOMER VIP PAYMENT SUBMISSION
===================================================== */

if (
  url.pathname === "/api/vip/payments" &&
  request.method === "POST"
) {

  if (!env.DB) {
    return json({
      success: false,
      error: "D1 binding DB is missing."
    }, 500);
  }

  try {

    await ensureSchema(env);

    /* -----------------------------------------------
       CHECK CUSTOMER LOGIN
    ------------------------------------------------ */

    const customer =
      await getCustomer(
        request,
        env
      );

    if (!customer) {
      return json({
        success: false,
        error: "Customer authentication required."
      }, 401);
    }


    /* -----------------------------------------------
       READ REQUEST
    ------------------------------------------------ */

    const body =
      await readJson(request);

    const vipPlanId =
      Number(
        body?.vip_plan_id
      );

    const paymentMethod =
      String(
        body?.payment_method || ""
      ).trim();

    const transactionId =
      String(
        body?.transaction_id || ""
      ).trim();

    const proof =
      String(
        body?.proof || ""
      ).trim();


    /* -----------------------------------------------
       VALIDATE VIP PLAN
    ------------------------------------------------ */

    if (
      !Number.isInteger(vipPlanId) ||
      vipPlanId <= 0
    ) {
      return json({
        success: false,
        error: "Valid VIP plan is required."
      }, 400);
    }


    const plan =
      await env.DB.prepare(`
        SELECT
          id,
          name,
          price,
          duration_days,
          tasks_per_day,
          reward_per_task,
          active
        FROM vip_plans
        WHERE id=?
        LIMIT 1
      `)
      .bind(vipPlanId)
      .first();


    if (!plan) {
      return json({
        success: false,
        error: "VIP plan not found."
      }, 404);
    }


    if (
      Number(plan.active) !== 1
    ) {
      return json({
        success: false,
        error: "This VIP plan is not available."
      }, 400);
    }


    /* -----------------------------------------------
       VALIDATE PAYMENT METHOD
    ------------------------------------------------ */

    if (!paymentMethod) {
      return json({
        success: false,
        error: "Payment method is required."
      }, 400);
    }


    const method =
      await env.DB.prepare(`
        SELECT
          id,
          name,
          active
        FROM payment_methods
        WHERE
          LOWER(name)=LOWER(?)
          AND active=1
        LIMIT 1
      `)
      .bind(paymentMethod)
      .first();


    if (!method) {
      return json({
        success: false,
        error: "Selected payment method is not available."
      }, 400);
    }


    /* -----------------------------------------------
       TRANSACTION ID REQUIRED
    ------------------------------------------------ */

    if (!transactionId) {
      return json({
        success: false,
        error: "Transaction ID is required."
      }, 400);
    }


    if (
      transactionId.length > 100
    ) {
      return json({
        success: false,
        error: "Transaction ID is too long."
      }, 400);
    }


    /* -----------------------------------------------
       PREVENT DUPLICATE PENDING PAYMENT
    ------------------------------------------------ */

    const existing =
      await env.DB.prepare(`
        SELECT
          id,
          status
        FROM vip_payments
        WHERE
          user_id=?
          AND vip_plan_id=?
          AND transaction_id=?
        LIMIT 1
      `)
      .bind(
        customer.id,
        vipPlanId,
        transactionId
      )
      .first();


    if (existing) {
      return json({
        success: false,
        error:
          "This transaction has already been submitted."
      }, 409);
    }


    /* -----------------------------------------------
       CREATE VIP PAYMENT
    ------------------------------------------------ */

    const result =
      await env.DB.prepare(`
        INSERT INTO vip_payments (
          user_id,
          vip_plan_id,
          amount,
          payment_method,
          transaction_id,
          proof,
          status
        )
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
      `)
      .bind(
        customer.id,
        vipPlanId,
        Number(plan.price),
        method.name,
        transactionId,
        proof
      )
      .run();


    return json({
      success: true,
      message:
        "VIP payment submitted successfully. Please wait for admin approval.",
      payment: {
        id: result.meta?.last_row_id || null,
        user_id: customer.id,
        vip_plan_id: plan.id,
        vip_plan: plan.name,
        amount: Number(plan.price),
        payment_method: method.name,
        transaction_id: transactionId,
        status: "pending"
      }
    }, 201);


  } catch (error) {

    return json({
      success: false,
      error:
        error?.message ||
        "Failed to submit VIP payment."
    }, 500);

  }

}

 /* =====================================================
       STATIC ASSETS
    ===================================================== */

    if (env.ASSETS) {

      const asset =
        await env.ASSETS.fetch(request);

      if (asset.status !== 404) {
        return asset;
      }

    }


    /* =====================================================
       404
    ===================================================== */

    return json({
      success: false,
      error: "Not found."
    }, 404);

  }

};
