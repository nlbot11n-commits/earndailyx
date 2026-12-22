const APP_NAME = "EARNDAILYX";
const SESSION_COOKIE = "earndailyx_admin_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
  };
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(),
      ...extraHeaders
    }
  });
}

function htmlRedirect(location) {
  return new Response(null, {
    status: 302,
    headers: { Location: location, "Cache-Control": "no-store" }
  });
}

function parseCookies(request) {
  const header = request.headers.get("Cookie") || "";
  const out = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i === -1) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}

function base64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64urlToBytes(value) {
  const normalized = String(value || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

function randomToken(bytes = 32) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return base64url(a);
}

async function hashPassword(password, saltBytes = null) {
  const salt = saltBytes || crypto.getRandomValues(new Uint8Array(16));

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

async function verifyPassword(password, storedHash, storedSalt) {
  if (!storedHash || !storedSalt) return false;

  const salt = base64urlToBytes(storedSalt);
  const result = await hashPassword(password, salt);

  return result.hash === storedHash;
}

async function ensureSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login_at TEXT
  )`).run();

  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS admin_sessions (
    token TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
}

async function getAdmin(request, env) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return null;

  const row = await env.DB.prepare(`
    SELECT u.id, u.username, u.active
    FROM admin_sessions s
    JOIN admin_users u ON u.id = s.admin_id
    WHERE s.token = ? AND s.expires_at > ? AND u.active = 1
  `)
    .bind(token, Math.floor(Date.now() / 1000))
    .first();

  return row || null;
}

function sessionCookie(token) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function adminStatus(env) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM admin_users"
  ).first();

  return Number(row?.count || 0) > 0;
}

function safeError(error) {
  return String(error?.message || error || "Unknown server error");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders()
      });
    }

    if (url.pathname === "/api/health") {
      return json({
        success: true,
        app: APP_NAME,
        status: "online"
      });
    }

    if (url.pathname === "/api") {
      return json({
        success: true,
        app: APP_NAME,
        message: "EARNDAILYX API is running."
      });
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
      } catch (error) {
        return json({
          success: false,
          error: "D1 schema error.",
          detail: safeError(error)
        }, 500);
      }

      if (url.pathname === "/api/admin/status" && request.method === "GET") {
        try {
          return json({
            success: true,
            setup_required: !(await adminStatus(env))
          });
        } catch (error) {
          return json({
            success: false,
            error: "Could not read admin status.",
            detail: safeError(error)
          }, 500);
        }
      }

      if (url.pathname === "/api/admin/setup" && request.method === "POST") {
        try {
          if (await adminStatus(env)) {
            return json({
              success: false,
              error: "Admin account already exists."
            }, 409);
          }

          const body = await readJson(request);
          const username = String(body?.username || "").trim().toLowerCase();
          const password = String(body?.password || "");

          if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
            return json({
              success: false,
              error: "Username must be 3-40 characters using letters, numbers, dot, underscore or hyphen."
            }, 400);
          }

          if (password.length < 8) {
            return json({
              success: false,
              error: "Password must be at least 8 characters."
            }, 400);
          }

          const hp = await hashPassword(password);

          await env.DB.prepare(`
            INSERT INTO admin_users
              (username, password_hash, password_salt)
            VALUES (?, ?, ?)
          `)
            .bind(username, hp.hash, hp.salt)
            .run();

          return json({
            success: true,
            message: "Admin account created. You can now log in."
          }, 201);
        } catch (error) {
          return json({
            success: false,
            error: "Could not create admin account.",
            detail: safeError(error)
          }, 500);
        }
      }

      if (url.pathname === "/api/admin/login" && request.method === "POST") {
        try {
          const body = await readJson(request);
          const username = String(body?.username || "").trim().toLowerCase();
          const password = String(body?.password || "");

          if (!username || !password) {
            return json({
              success: false,
              error: "Username and password are required."
            }, 400);
          }

          const user = await env.DB.prepare(`
            SELECT id, username, password_hash, password_salt, active
            FROM admin_users
            WHERE username = ? AND active = 1
          `)
            .bind(username)
            .first();

          if (!user) {
            return json({
              success: false,
              error: "Invalid username or password."
            }, 401);
          }

          const valid = await verifyPassword(
            password,
            user.password_hash,
            user.password_salt
          );

          if (!valid) {
            return json({
              success: false,
              error: "Invalid username or password."
            }, 401);
          }

          const token = randomToken(32);
          const expires = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;

          await env.DB.prepare(`
            INSERT INTO admin_sessions
              (token, admin_id, expires_at)
            VALUES (?, ?, ?)
          `)
            .bind(token, user.id, expires)
            .run();

          await env.DB.prepare(`
            UPDATE admin_users
            SET last_login_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `)
            .bind(user.id)
            .run();

          return json({
            success: true,
            user: {
              id: user.id,
              username: user.username
            }
          }, 200, {
            "Set-Cookie": sessionCookie(token)
          });
        } catch (error) {
          return json({
            success: false,
            error: "Admin login server error.",
            detail: safeError(error)
          }, 500);
        }
      }

      if (url.pathname === "/api/admin/logout" && request.method === "POST") {
        try {
          const token = parseCookies(request)[SESSION_COOKIE];

          if (token) {
            await env.DB.prepare(
              "DELETE FROM admin_sessions WHERE token = ?"
            ).bind(token).run();
          }

          return json({
            success: true
          }, 200, {
            "Set-Cookie": clearSessionCookie()
          });
        } catch (error) {
          return json({
            success: false,
            error: "Logout failed.",
            detail: safeError(error)
          }, 500);
        }
      }

      if (url.pathname === "/api/admin/me" && request.method === "GET") {
        try {
          const admin = await getAdmin(request, env);

          if (!admin) {
            return json({
              success: false,
              error: "Admin authentication required."
            }, 401);
          }

          return json({
            success: true,
            user: admin
          });
        } catch (error) {
          return json({
            success: false,
            error: "Could not validate admin session.",
            detail: safeError(error)
          }, 500);
        }
      }

      return json({
        success: false,
        error: "Admin API route not found."
      }, 404);
    }

    if (url.pathname === "/admin" || url.pathname === "/admin/") {
      return htmlRedirect("/admin/admin.html");
    }

    if (env.ASSETS) {
      const asset = await env.ASSETS.fetch(request);

      if (asset.status !== 404) {
        return asset;
      }
    }

    return json({
      success: false,
      error: "Not found."
    }, 404);
  }
};
