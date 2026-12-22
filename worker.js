const APP_NAME="EARNDAILYX",SESSION_COOKIE="earndailyx_admin_session",SESSION_MAX_AGE=604800;

const corsHeaders=()=>({
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"Content-Type, Authorization",
  "Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"
});

const json=(data,status=200,extra={})=>new Response(
  JSON.stringify(data),
  {
    status,
    headers:{
      "Content-Type":"application/json; charset=utf-8",
      "Cache-Control":"no-store",
      ...corsHeaders(),
      ...extra
    }
  }
);

const htmlRedirect=location=>new Response(null,{
  status:302,
  headers:{
    Location:location,
    "Cache-Control":"no-store"
  }
});

function parseCookies(request){
  const out={};

  for(const part of(request.headers.get("Cookie")||"").split(";")){
    const i=part.indexOf("=");

    if(i<0) continue;

    const k=part.slice(0,i).trim();

    if(k) out[k]=part.slice(i+1).trim();
  }

  return out;
}

function base64url(bytes){
  let s="";

  for(const b of bytes){
    s+=String.fromCharCode(b);
  }

  return btoa(s)
    .replace(/\+/g,"-")
    .replace(/\//g,"_")
    .replace(/=+$/g,"");
}

function base64urlToBytes(v){
  const n=String(v||"")
    .replace(/-/g,"+")
    .replace(/_/g,"/");

  const p=n+"=".repeat((4-n.length%4)%4);
  const b=atob(p);

  return Uint8Array.from(
    b,
    c=>c.charCodeAt(0)
  );
}

function randomToken(bytes=32){
  const a=new Uint8Array(bytes);

  crypto.getRandomValues(a);

  return base64url(a);
}

async function hashPassword(password,saltBytes=null){
  const salt=
    saltBytes ||
    crypto.getRandomValues(new Uint8Array(16));

  const key=await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits=await crypto.subtle.deriveBits(
    {
      name:"PBKDF2",
      salt,
      iterations:100000,
      hash:"SHA-256"
    },
    key,
    256
  );

  return{
    hash:base64url(new Uint8Array(bits)),
    salt:base64url(salt)
  };
}

async function verifyPassword(
  password,
  storedHash,
  storedSalt
){
  if(!storedHash||!storedSalt){
    return false;
  }

  return(
    await hashPassword(
      password,
      base64urlToBytes(storedSalt)
    )
  ).hash===storedHash;
}

async function ensureSchema(env){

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

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS admin_sessions(
      token TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();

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
}

async function getAdmin(request,env){

  const token=
    parseCookies(request)[SESSION_COOKIE];

  if(!token){
    return null;
  }

  return await env.DB.prepare(`
    SELECT
      u.id,
      u.username,
      u.active
    FROM admin_sessions s
    JOIN admin_users u
      ON u.id=s.admin_id
    WHERE
      s.token=?
      AND s.expires_at>?
      AND u.active=1
  `)
  .bind(
    token,
    Math.floor(Date.now()/1000)
  )
  .first();
}

const sessionCookie=t=>
  `${SESSION_COOKIE}=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`;

const clearSessionCookie=()=>
  `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

async function readJson(request){
  try{
    return await request.json();
  }catch{
    return null;
  }
}

async function adminStatus(env){
  const r=await env.DB
    .prepare("SELECT COUNT(*) AS count FROM admin_users")
    .first();

  return Number(r?.count||0)>0;
}

const safeError=e=>
  String(e?.message||e||"Unknown server error");


export default{
  async fetch(request,env){

    const url=new URL(request.url);

    if(request.method==="OPTIONS"){
      return new Response(null,{
        status:204,
        headers:corsHeaders()
      });
    }

    if(url.pathname==="/api/health"){
      return json({
        success:true,
        app:APP_NAME,
        status:"online"
      });
    }

    if(url.pathname==="/api"){
      return json({
        success:true,
        app:APP_NAME,
        message:"EARNDAILYX API is running."
      });
    }

    if(url.pathname.startsWith("/api/admin/")){

      if(!env.DB){
        return json({
          success:false,
          error:"D1 binding DB is missing."
        },500);
      }

      try{
        await ensureSchema(env);
      }catch(e){
        return json({
          success:false,
          error:"D1 schema error.",
          detail:safeError(e)
        },500);
      }

      /* ADMIN STATUS */

      if(
        url.pathname==="/api/admin/status" &&
        request.method==="GET"
      )
      try{
        return json({
          success:true,
          setup_required:!(await adminStatus(env))
        });
      }catch(e){
        return json({
          success:false,
          error:"Could not read admin status.",
          detail:safeError(e)
        },500);
      }

      /* ADMIN SETUP */

      if(
        url.pathname==="/api/admin/setup" &&
        request.method==="POST"
      )
      try{

        if(await adminStatus(env)){
          return json({
            success:false,
            error:"Admin account already exists."
          },409);
        }

        const b=await readJson(request);

        const u=String(
          b?.username||""
        ).trim().toLowerCase();

        const p=String(
          b?.password||""
        );

        if(!/^[a-z0-9._-]{3,40}$/.test(u)){
          return json({
            success:false,
            error:"Invalid username."
          },400);
        }

        if(p.length<8){
          return json({
            success:false,
            error:"Password must be at least 8 characters."
          },400);
        }

        const h=await hashPassword(p);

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
          success:true,
          message:"Admin account created. You can now log in."
        },201);

      }catch(e){

        return json({
          success:false,
          error:"Could not create admin account.",
          detail:safeError(e)
        },500);
      }

      /* ADMIN LOGIN */

      if(
        url.pathname==="/api/admin/login" &&
        request.method==="POST"
      )
      try{

        const b=await readJson(request);

        const u=String(
          b?.username||""
        ).trim().toLowerCase();

        const p=String(
          b?.password||""
        );

        if(!u||!p){
          return json({
            success:false,
            error:"Username and password are required."
          },400);
        }

        const user=await env.DB.prepare(`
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

        if(
          !user ||
          !(await verifyPassword(
            p,
            user.password_hash,
            user.password_salt
          ))
        ){
          return json({
            success:false,
            error:"Invalid username or password."
          },401);
        }

        const token=randomToken();

        const expires=
          Math.floor(Date.now()/1000)+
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
            success:true,
            user:{
              id:user.id,
              username:user.username
            }
          },
          200,
          {
            "Set-Cookie":sessionCookie(token)
          }
        );

      }catch(e){

        return json({
          success:false,
          error:"Admin login server error.",
          detail:safeError(e)
        },500);
      }

      /* ADMIN LOGOUT */

      if(
        url.pathname==="/api/admin/logout" &&
        request.method==="POST"
      )
      try{

        const t=
          parseCookies(request)[SESSION_COOKIE];

        if(t){
          await env.DB.prepare(`
            DELETE FROM admin_sessions
            WHERE token=?
          `)
          .bind(t)
          .run();
        }

        return json(
          {success:true},
          200,
          {
            "Set-Cookie":clearSessionCookie()
          }
        );

      }catch(e){

        return json({
          success:false,
          error:"Logout failed.",
          detail:safeError(e)
        },500);
      }

      /* CURRENT ADMIN */

      if(
        url.pathname==="/api/admin/me" &&
        request.method==="GET"
      )
      try{

        const a=await getAdmin(
          request,
          env
        );

        if(!a){
          return json({
            success:false,
            error:"Admin authentication required."
          },401);
        }

        return json({
          success:true,
          user:a
        });

      }catch(e){

        return json({
          success:false,
          error:"Could not validate admin session.",
          detail:safeError(e)
        },500);
      }

      /* USERS LIST */

      if(
        url.pathname==="/api/admin/users" &&
        request.method==="GET"
      )
      try{

        const a=await getAdmin(
          request,
          env
        );

        if(!a){
          return json({
            success:false,
            error:"Admin authentication required."
          },401);
        }

        const search=String(
          url.searchParams.get("search")||""
        ).trim();

        const status=String(
          url.searchParams.get("status")||"all"
        ).trim().toLowerCase();

        let sql=`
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

        const binds=[];

        if(search){

          sql+=`
            AND (
              username LIKE ?
              OR email LIKE ?
              OR phone LIKE ?
              OR referral_code LIKE ?
            )
          `;

          const q="%"+search+"%";

          binds.push(
            q,
            q,
            q,
            q
          );
        }

        if(
          status==="active" ||
          status==="suspended"
        ){

          sql+=` AND status=?`;

          binds.push(status);
        }

        sql+=`
          ORDER BY id DESC
          LIMIT 100
        `;

        const r=await env.DB
          .prepare(sql)
          .bind(...binds)
          .all();

        const c=await env.DB
          .prepare(
            "SELECT COUNT(*) AS count FROM users"
          )
          .first();

        return json({
          success:true,
          users:r.results||[],
          total:Number(c?.count||0)
        });

      }catch(e){

        return json({
          success:false,
          error:"Could not load users.",
          detail:safeError(e)
        },500);
      }

      /* SINGLE USER */

      if(
        /^\/api\/admin\/users\/\d+$/.test(url.pathname) &&
        request.method==="GET"
      )
      try{

        const a=await getAdmin(
          request,
          env
        );

        if(!a){
          return json({
            success:false,
            error:"Admin authentication required."
          },401);
        }

        const id=Number(
          url.pathname.split("/").pop()
        );

        const u=await env.DB.prepare(`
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

        if(!u){
          return json({
            success:false,
            error:"User not found."
          },404);
        }

        return json({
          success:true,
          user:u
        });

      }catch(e){

        return json({
          success:false,
          error:"Could not load user.",
          detail:safeError(e)
        },500);
      }

      /* USER STATUS */

      if(
        /^\/api\/admin\/users\/\d+\/status$/.test(url.pathname) &&
        request.method==="POST"
      )
      try{

        const a=await getAdmin(
          request,
          env
        );

        if(!a){
          return json({
            success:false,
            error:"Admin authentication required."
          },401);
        }

        const id=Number(
          url.pathname.split("/")[4]
        );

        const b=await readJson(request);

        const s=String(
          b?.status||""
        ).trim().toLowerCase();

        if(
          !["active","suspended"].includes(s)
        ){
          return json({
            success:false,
            error:"Status must be active or suspended."
          },400);
        }

        const r=await env.DB.prepare(`
          UPDATE users
          SET status=?
          WHERE id=?
        `)
        .bind(
          s,
          id
        )
        .run();

        if(!r.meta?.changes){
          return json({
            success:false,
            error:"User not found."
          },404);
        }

        return json({
          success:true,
          message:"User status changed to "+s+"."
        });

      }catch(e){

        return json({
          success:false,
          error:"Could not update user status.",
          detail:safeError(e)
        },500);
      }

      return json({
        success:false,
        error:"Admin API route not found."
      },404);
    }

    /* ADMIN PAGE */

    if(
      url.pathname==="/admin" ||
      url.pathname==="/admin/"
    ){
      return htmlRedirect(
        "/admin/admin.html"
      );
    }

    /* STATIC ASSETS */

    if(env.ASSETS){

      const asset=
        await env.ASSETS.fetch(request);

      if(asset.status!==404){
        return asset;
      }
    }

    return json({
      success:false,
      error:"Not found."
    },404);
  }
};
