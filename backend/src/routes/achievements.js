import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { wrap } from "../lib/http.js";

const router = Router();

// GET /api/achievements  (member) -> semua achievement + status terbuka
router.get("/", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.code, a.title, a.description AS desc, a.badge,
            (ma.member_id IS NOT NULL) AS unlocked, ma.unlocked_at
     FROM achievements a
     LEFT JOIN member_achievements ma ON ma.achievement_id = a.id AND ma.member_id = $1
     ORDER BY a.id`,
    [req.user.id]
  );
  res.json(rows);
}));

export default router;
