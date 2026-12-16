import { Router } from "express";
import { query } from "../db.js";
import { optionalAuth } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";
import { maskName } from "../lib/members.js";

const router = Router();

// Batas awal periode (zona waktu Asia/Jakarta)
const SINCE = {
  daily: `date_trunc('day', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'`,
  monthly: `date_trunc('month', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'`,
  all: `'-infinity'::timestamptz`,
};

// GET /api/leaderboard?period=daily|monthly|all
// Agregasi dinamis dari ledger XP, jadi selalu real-time. Nama disamarkan untuk publik/member lain.
router.get("/", optionalAuth, wrap(async (req, res) => {
  const period = req.query.period || "monthly";
  if (!SINCE[period]) throw new HttpError(400, "period harus daily, monthly, atau all", "VALIDATION_ERROR");
  const { rows } = await query(
    `SELECT m.member_code, u.name, lv.name AS tier, m.visits, SUM(l.xp_delta)::int AS xp
     FROM point_ledger l
     JOIN members m ON m.user_id = l.member_id
     JOIN users u ON u.id = m.user_id
     LEFT JOIN levels lv ON lv.id = m.level_id
     WHERE l.xp_delta > 0 AND u.is_active AND l.created_at >= ${SINCE[period]}
     GROUP BY m.member_code, u.name, lv.name, m.visits
     ORDER BY xp DESC, u.name LIMIT 50`
  );
  const isStaff = ["kasir", "admin"].includes(req.user?.role);
  const myCode = req.user?.role === "member"
    ? (await query("SELECT member_code FROM members WHERE user_id = $1", [req.user.id])).rows[0]?.member_code
    : null;
  res.json({
    period,
    entries: rows.map((r, i) => ({
      rank: i + 1, member_code: r.member_code, tier: r.tier, visits: r.visits, xp: r.xp,
      is_me: r.member_code === myCode,
      name: isStaff || r.member_code === myCode ? r.name : maskName(r.name),
    })),
  });
}));

export default router;
