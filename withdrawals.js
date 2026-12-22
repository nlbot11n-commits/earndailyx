/* =========================================================
   EARNDAILYX WITHDRAWALS MODULE
========================================================= */

const WITHDRAWAL_MIN_REFERRALS = 7;

const WITHDRAWAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled"
];


/* =========================================================
   WITHDRAWAL DATABASE SCHEMA
========================================================= */

export async function ensureWithdrawalSchema(env) {

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS withdrawals(

      id INTEGER PRIMARY KEY AUTOINCREMENT,

      user_id INTEGER NOT NULL,

      username TEXT NOT NULL DEFAULT '',

      amount REAL NOT NULL DEFAULT 0,

      payment_method TEXT NOT NULL DEFAULT '',

      account_number TEXT NOT NULL DEFAULT '',

      account_name TEXT NOT NULL DEFAULT '',

      status TEXT NOT NULL DEFAULT 'pending',

      admin_note TEXT NOT NULL DEFAULT '',

      requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      reviewed_at TEXT,

      reviewed_by INTEGER,

      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      updated_at TEXT

    )
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS
    idx_withdrawals_user
    ON withdrawals(user_id)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS
    idx_withdrawals_status
    ON withdrawals(status)
  `).run();


  await env.DB.prepare(`
    CREATE INDEX IF NOT EXISTS
    idx_withdrawals_created
    ON withdrawals(created_at)
  `).run();

}


/* =========================================================
   STATUS HELPERS
========================================================= */

export function withdrawalStatuses() {

  return [
    ...WITHDRAWAL_STATUSES
  ];

}


export function validWithdrawalStatus(status) {

  return WITHDRAWAL_STATUSES.includes(
    String(status || "")
      .trim()
      .toLowerCase()
  );

}


/* =========================================================
   COUNT VALID VIP REFERRALS
=========================================================

   A valid referral means:

   The referred user has an approved VIP payment.

   DISTINCT source users are counted so one user cannot
   be counted multiple times.
========================================================= */

export async function getValidVipReferralCount(
  env,
  userId
) {

  const row =
    await env.DB.prepare(`
      SELECT
        COUNT(
          DISTINCT rc.source_user_id
        ) AS count

      FROM referral_commissions rc

      WHERE
        rc.user_id=?

        AND rc.status='paid'

        AND EXISTS (

          SELECT 1

          FROM vip_payments vp

          WHERE
            vp.id=rc.vip_payment_id

            AND vp.status='approved'

        )
    `)
      .bind(Number(userId))
      .first();


  return Number(
    row?.count || 0
  );

}


/* =========================================================
   CHECK WITHDRAWAL ELIGIBILITY
========================================================= */

export async function getWithdrawalEligibility(
  env,
  userId
) {

  const user =
    await env.DB.prepare(`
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

    return {

      eligible: false,

      reason:
        "User not found.",

      referral_count: 0,

      required_referrals:
        WITHDRAWAL_MIN_REFERRALS,

      balance: 0

    };

  }


  const referralCount =
    await getValidVipReferralCount(
      env,
      Number(userId)
    );


  if (user.status !== "active") {

    return {

      eligible: false,

      reason:
        "User account is not active.",

      referral_count:
        referralCount,

      required_referrals:
        WITHDRAWAL_MIN_REFERRALS,

      balance:
        Number(user.balance || 0)

    };

  }


  if (
    referralCount <
    WITHDRAWAL_MIN_REFERRALS
  ) {

    return {

      eligible: false,

      reason:
        "You need at least " +
        WITHDRAWAL_MIN_REFERRALS +
        " valid VIP referrals to withdraw.",

      referral_count:
        referralCount,

      required_referrals:
        WITHDRAWAL_MIN_REFERRALS,

      balance:
        Number(user.balance || 0)

    };

  }


  if (
    Number(user.balance || 0) <= 0
  ) {

    return {

      eligible: false,

      reason:
        "Insufficient balance.",

      referral_count:
        referralCount,

      required_referrals:
        WITHDRAWAL_MIN_REFERRALS,

      balance:
        Number(user.balance || 0)

    };

  }


  return {

    eligible: true,

    reason: "",

    referral_count:
      referralCount,

    required_referrals:
      WITHDRAWAL_MIN_REFERRALS,

    balance:
      Number(user.balance || 0)

  };

}


/* =========================================================
   CREATE WITHDRAWAL REQUEST
=========================================================

   IMPORTANT:

   Balance is NOT deducted when a withdrawal is created.

   Balance is deducted only after admin approval.
========================================================= */

export async function createWithdrawal(
  env,
  {
    userId,
    amount,
    paymentMethod,
    accountNumber,
    accountName
  }
) {

  const numericUserId =
    Number(userId);

  const numericAmount =
    Number(amount);


  if (
    !Number.isInteger(
      numericUserId
    ) ||
    numericUserId < 1
  ) {

    throw new Error(
      "Invalid user ID."
    );

  }


  if (
    !Number.isFinite(
      numericAmount
    ) ||
    numericAmount <= 0
  ) {

    throw new Error(
      "Withdrawal amount must be greater than 0."
    );

  }


  const method =
    String(
      paymentMethod || ""
    ).trim();


  const number =
    String(
      accountNumber || ""
    ).trim();


  const name =
    String(
      accountName || ""
    ).trim();


  if (!method) {

    throw new Error(
      "Payment method is required."
    );

  }


  if (!number) {

    throw new Error(
      "Payment account number is required."
    );

  }


  const eligibility =
    await getWithdrawalEligibility(
      env,
      numericUserId
    );


  if (
    !eligibility.eligible
  ) {

    throw new Error(
      eligibility.reason
    );

  }


  if (
    numericAmount >
    Number(
      eligibility.balance || 0
    )
  ) {

    throw new Error(
      "Withdrawal amount exceeds available balance."
    );

  }


  /*
     Only one pending withdrawal
     is allowed at a time.
  */

  const pending =
    await env.DB.prepare(`
      SELECT id

      FROM withdrawals

      WHERE
        user_id=?

        AND status='pending'

      LIMIT 1
    `)
      .bind(numericUserId)
      .first();


  if (pending) {

    throw new Error(
      "You already have a pending withdrawal request."
    );

  }


  const user =
    await env.DB.prepare(`
      SELECT
        id,
        username,
        balance

      FROM users

      WHERE id=?
    `)
      .bind(numericUserId)
      .first();


  if (!user) {

    throw new Error(
      "User not found."
    );

  }


  const result =
    await env.DB.prepare(`
      INSERT INTO withdrawals(

        user_id,

        username,

        amount,

        payment_method,

        account_number,

        account_name,

        status

      )

      VALUES(

        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?

      )
    `)
      .bind(

        user.id,

        user.username,

        numericAmount,

        method,

        number,

        name,

        "pending"

      )
      .run();


  const withdrawalId =
    Number(
      result.meta.last_row_id
    );


  return {

    id:
      withdrawalId,

    user_id:
      user.id,

    username:
      user.username,

    amount:
      numericAmount,

    payment_method:
      method,

    account_number:
      number,

    account_name:
      name,

    status:
      "pending"

  };

}


/* =========================================================
   APPROVE WITHDRAWAL
=========================================================

   Balance is deducted only once.

   The pending-status check prevents
   repeated approval.
========================================================= */

export async function approveWithdrawal(
  env,
  withdrawalId,
  adminId,
  adminNote = ""
) {

  const id =
    Number(withdrawalId);

  const reviewerId =
    Number(adminId);


  if (
    !Number.isInteger(id) ||
    id < 1
  ) {

    throw new Error(
      "Invalid withdrawal ID."
    );

  }


  if (
    !Number.isInteger(
      reviewerId
    ) ||
    reviewerId < 1
  ) {

    throw new Error(
      "Invalid admin ID."
    );

  }


  const withdrawal =
    await env.DB.prepare(`
      SELECT *

      FROM withdrawals

      WHERE id=?
    `)
      .bind(id)
      .first();


  if (!withdrawal) {

    throw new Error(
      "Withdrawal request not found."
    );

  }


  if (
    withdrawal.status !==
    "pending"
  ) {

    throw new Error(
      "Only pending withdrawals can be approved."
    );

  }


  const amount =
    Number(
      withdrawal.amount || 0
    );


  if (
    !Number.isFinite(amount) ||
    amount <= 0
  ) {

    throw new Error(
      "Invalid withdrawal amount."
    );

  }


  /*
     Deduct balance only when enough
     balance exists.
  */

  const balanceUpdate =
    await env.DB.prepare(`
      UPDATE users

      SET
        balance = balance - ?

      WHERE
        id = ?

        AND balance >= ?
    `)
      .bind(

        amount,

        Number(
          withdrawal.user_id
        ),

        amount

      )
      .run();


  if (
    Number(
      balanceUpdate.meta?.changes || 0
    ) !== 1
  ) {

    throw new Error(
      "Insufficient user balance."
    );

  }


  const note =
    String(
      adminNote || ""
    ).trim();


  const update =
    await env.DB.prepare(`
      UPDATE withdrawals

      SET

        status='approved',

        admin_note=?,

        reviewed_at=CURRENT_TIMESTAMP,

        reviewed_by=?,

        updated_at=CURRENT_TIMESTAMP

      WHERE

        id=?

        AND status='pending'
    `)
      .bind(

        note,

        reviewerId,

        id

      )
      .run();


  /*
     Safety rollback:

     If the request was changed by another process,
     restore the deducted balance.
  */

  if (
    Number(
      update.meta?.changes || 0
    ) !== 1
  ) {

    await env.DB.prepare(`
      UPDATE users

      SET
        balance = balance + ?

      WHERE id=?
    `)
      .bind(

        amount,

        Number(
          withdrawal.user_id
        )

      )
      .run();


    throw new Error(
      "Withdrawal was already processed."
    );

  }


  return await env.DB.prepare(`
    SELECT *

    FROM withdrawals

    WHERE id=?
  `)
    .bind(id)
    .first();

}


/* =========================================================
   REJECT WITHDRAWAL
=========================================================

   Rejection does NOT change balance.

   Pending withdrawals never deducted balance.
========================================================= */

export async function rejectWithdrawal(
  env,
  withdrawalId,
  adminId,
  adminNote = ""
) {

  const id =
    Number(withdrawalId);

  const reviewerId =
    Number(adminId);


  if (
    !Number.isInteger(id) ||
    id < 1
  ) {

    throw new Error(
      "Invalid withdrawal ID."
    );

  }


  if (
    !Number.isInteger(
      reviewerId
    ) ||
    reviewerId < 1
  ) {

    throw new Error(
      "Invalid admin ID."
    );

  }


  const note =
    String(
      adminNote || ""
    ).trim();


  const result =
    await env.DB.prepare(`
      UPDATE withdrawals

      SET

        status='rejected',

        admin_note=?,

        reviewed_at=CURRENT_TIMESTAMP,

        reviewed_by=?,

        updated_at=CURRENT_TIMESTAMP

      WHERE

        id=?

        AND status='pending'
    `)
      .bind(

        note,

        reviewerId,

        id

      )
      .run();


  if (
    Number(
      result.meta?.changes || 0
    ) !== 1
  ) {

    throw new Error(
      "Only pending withdrawals can be rejected."
    );

  }


  return await env.DB.prepare(`
    SELECT *

    FROM withdrawals

    WHERE id=?
  `)
    .bind(id)
    .first();

}


/* =========================================================
   CANCEL WITHDRAWAL
=========================================================

   For future customer-side use.

   Only pending requests can be cancelled.
========================================================= */

export async function cancelWithdrawal(
  env,
  withdrawalId,
  userId
) {

  const id =
    Number(withdrawalId);

  const numericUserId =
    Number(userId);


  if (
    !Number.isInteger(id) ||
    id < 1
  ) {

    throw new Error(
      "Invalid withdrawal ID."
    );

  }


  if (
    !Number.isInteger(
      numericUserId
    ) ||
    numericUserId < 1
  ) {

    throw new Error(
      "Invalid user ID."
    );

  }


  const result =
    await env.DB.prepare(`
      UPDATE withdrawals

      SET

        status='cancelled',

        reviewed_at=CURRENT_TIMESTAMP,

        updated_at=CURRENT_TIMESTAMP

      WHERE

        id=?

        AND user_id=?

        AND status='pending'
    `)
      .bind(

        id,

        numericUserId

      )
      .run();


  if (
    Number(
      result.meta?.changes || 0
    ) !== 1
  ) {

    throw new Error(
      "Only your pending withdrawal can be cancelled."
    );

  }


  return await env.DB.prepare(`
    SELECT *

    FROM withdrawals

    WHERE id=?
  `)
    .bind(id)
    .first();

}


/* =========================================================
   ADMIN WITHDRAWAL LIST
========================================================= */

export async function listWithdrawals(
  env,
  {
    status = "",
    limit = 300
  } = {}
) {

  const safeLimit =
    Math.min(

      Math.max(
        Number(limit) || 300,
        1
      ),

      500

    );


  const cleanStatus =
    String(
      status || ""
    )
      .trim()
      .toLowerCase();


  if (
    cleanStatus &&
    !validWithdrawalStatus(
      cleanStatus
    )
  ) {

    throw new Error(
      "Invalid withdrawal status."
    );

  }


  if (cleanStatus) {

    const rows =
      await env.DB.prepare(`
        SELECT *

        FROM withdrawals

        WHERE status=?

        ORDER BY id DESC

        LIMIT ?
      `)
        .bind(

          cleanStatus,

          safeLimit

        )
        .all();


    return rows.results || [];

  }


  const rows =
    await env.DB.prepare(`
      SELECT *

      FROM withdrawals

      ORDER BY id DESC

      LIMIT ?
    `)
      .bind(safeLimit)
      .all();


  return rows.results || [];

}
