import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool, query } from "../db.js";
import { authenticate, signToken } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";
import { validate } from "../lib/validate.js";
import * as S from "../lib/schemas.js";
import { applyPoints } from "../lib/points.js";

const router = Router();
const SIGNUP_BONUS_POINTS = 100; // bonus member baru (sesuai frontend)

// POST /api/auth/register  -> selalu role member; kode member ILM-001, ILM-002, ...
router.post("/register", validate(S.register), wrap(async (req, res) => {
  const { name, email, phone, password } = req.body;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const u = await client.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'member') RETURNING id, name, email, role`,
      [name, email, phone || null, await bcrypt.hash(password, 10)]
    );
    const m = await client.query(
      `INSERT INTO members (user_id, member_code, level_id)
       VALUES ($1, 'ILM-' || LPAD(nextval('member_code_seq')::text, 3, '0'),
               (SELECT id FROM levels ORDER BY min_xp LIMIT 1))
       RETURNING member_code`,
      [u.rows[0].id]
    );
    await applyPoints(client, u.rows[0].id, { type: "bonus", points: SIGNUP_BONUS_POINTS, note: "Bonus member baru" });
    await client.query("COMMIT");
    res.status(201).json({
      token: signToken(u.rows[0]),
      user: { ...u.rows[0], member_code: m.rows[0].member_code },
      bonus_points: SIGNUP_BONUS_POINTS,
    });
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    if (e.code === "23505") throw new HttpError(409, "Email sudah terdaftar sebagai member Ilmora Cafe.", "EMAIL_TAKEN");
    throw e;
  } finally {
    client.release();
  }
}));

// POST /api/auth/login  (member, kasir, admin)
router.post("/login", validate(S.login), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.role, u.password_hash, u.is_active, m.member_code
     FROM users u LEFT JOIN members m ON m.user_id = u.id WHERE u.email = $1`,
    [req.body.email]
  );
  const u = rows[0];
  if (!u || !(await bcrypt.compare(req.body.password, u.password_hash)))
    throw new HttpError(401, "Email atau kata sandi tidak sesuai.", "INVALID_CREDENTIALS");
  if (!u.is_active) throw new HttpError(403, "Akun sedang dinonaktifkan oleh Admin.", "ACCOUNT_DISABLED");
  delete u.password_hash;
  res.json({ token: signToken(u), user: u });
}));

// GET /api/auth/me
router.get("/me", authenticate, wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.phone, u.role, m.member_code
     FROM users u LEFT JOIN members m ON m.user_id = u.id WHERE u.id = $1`, [req.user.id]);
  if (!rows[0]) throw new HttpError(401, "Akun tidak ditemukan", "UNAUTHORIZED");
  res.json(rows[0]);
}));

export default router;
