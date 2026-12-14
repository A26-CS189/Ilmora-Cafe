import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool, query } from "../db.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

const sign = (u) =>
  jwt.sign({ id: u.id, role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: "7d" });

// POST /api/auth/register  -> selalu role member, kode member ILM-001, ILM-002, ...
router.post("/register", async (req, res, next) => {
  const { name, email, phone, password } = req.body;
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ error: "name, email, password (min 6 karakter) wajib" });

  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const hash = await bcrypt.hash(password, 10);
    const u = await client.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ($1, LOWER($2), $3, $4, 'member') RETURNING id, name, email, role`,
      [name, email, phone || null, hash]
    );
    const m = await client.query(
      `INSERT INTO members (user_id, member_code, level_id)
       VALUES ($1, 'ILM-' || LPAD(nextval('member_code_seq')::text, 3, '0'),
               (SELECT id FROM levels ORDER BY min_xp LIMIT 1))
       RETURNING member_code`,
      [u.rows[0].id]
    );
    await client.query("COMMIT");
    res.status(201).json({ token: sign(u.rows[0]), user: { ...u.rows[0], member_code: m.rows[0].member_code } });
  } catch (e) {
    await client?.query("ROLLBACK").catch(() => {});
    if (e.code === "23505") return res.status(409).json({ error: "Email sudah terdaftar" });
    next(e);
  } finally {
    client?.release();
  }
});

// POST /api/auth/login
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { rows } = await query(
      "SELECT id, name, email, role, password_hash, is_active FROM users WHERE email = LOWER($1)",
      [email || ""]
    );
    const u = rows[0];
    if (!u || !u.is_active || !(await bcrypt.compare(password || "", u.password_hash)))
      return res.status(401).json({ error: "Email atau password salah" });
    delete u.password_hash;
    res.json({ token: sign(u), user: u });
  } catch (e) {
    next(e);
  }
});

// GET /api/auth/me
router.get("/me", authenticate, async (req, res, next) => {
  try {
    const { rows } = await query(
      "SELECT id, name, email, phone, role FROM users WHERE id = $1",
      [req.user.id]
    );
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

export default router;
