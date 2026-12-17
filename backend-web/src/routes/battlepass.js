import { Router } from "express";
import { query } from "../db.js";
import { optionalAuth, memberOnly } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { issueVoucher } from "../lib/vouchers.js";
import { checkAchievements } from "../lib/achievements.js";
import { missionsForMember } from "../lib/missions.js";

const router = Router();
const BP_VOUCHER_DAYS = 21; // masa berlaku voucher hadiah Battle Pass (sesuai frontend)

export const PASS_COLS = `id, name, description, start_date::text AS start_date, end_date::text AS end_date,
  max_level, xp_per_level, is_active`;

// GET /api/battle-pass/active  (publik; bila login sebagai member: + progres, status klaim, dan misi)
router.get("/active", optionalAuth, wrap(async (req, res) => {
  const pass = (await query(`SELECT ${PASS_COLS} FROM battle_passes WHERE is_active ORDER BY id DESC LIMIT 1`)).rows[0];
  if (!pass) throw new HttpError(404, "Belum ada Season Battle Pass yang aktif", "NOT_FOUND");
  const tiers = (await query(
    `SELECT id, level, required_xp, reward_type, reward_label, reward_value
     FROM battle_pass_tiers WHERE pass_id = $1 ORDER BY level`, [pass.id])).rows;

  if (req.user?.role !== "member") return res.json({ ...pass, tiers });

  const me = (await query("SELECT pass_xp FROM members WHERE user_id = $1", [req.user.id])).rows[0];
  const claimed = new Set((await query(
    "SELECT tier_id FROM battle_pass_claims WHERE member_id = $1", [req.user.id])).rows.map((r) => String(r.tier_id)));
  const level = Math.min(pass.max_level, Math.floor(me.pass_xp / pass.xp_per_level));
  res.json({
    ...pass,
    me: { pass_xp: me.pass_xp, level,
          xp_to_next_level: level >= pass.max_level ? 0 : pass.xp_per_level - (me.pass_xp % pass.xp_per_level) },
    tiers: tiers.map((t) => ({
      ...t, status: claimed.has(String(t.id)) ? "claimed" : me.pass_xp >= t.required_xp ? "claimable" : "locked" })),
    missions: await missionsForMember(req.user.id),
  });
}));

// POST /api/battle-pass/tiers/:tierId/claim  (member) -> Bonus Poin atau Voucher QR
router.post("/tiers/:tierId/claim", ...memberOnly, wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const t = (await c.query(
      `SELECT t.id, t.level, t.required_xp, t.reward_type, t.reward_label, t.reward_value, bp.is_active
       FROM battle_pass_tiers t JOIN battle_passes bp ON bp.id = t.pass_id WHERE t.id = $1`,
      [req.params.tierId])).rows[0];
    if (!t || !t.is_active) throw new HttpError(404, "Level reward tidak ditemukan", "NOT_FOUND");

    const me = (await c.query("SELECT pass_xp FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id])).rows[0];
    if (me.pass_xp < t.required_xp)
      throw new HttpError(400, `Pass XP belum cukup (${me.pass_xp}/${t.required_xp} XP).`, "TIER_LOCKED");

    const ins = await c.query(
      "INSERT INTO battle_pass_claims (member_id, tier_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING tier_id",
      [req.user.id, t.id]);
    if (!ins.rows[0]) throw new HttpError(409, "Hadiah level ini sudah pernah diklaim.", "ALREADY_CLAIMED");

    let voucher = null;
    if (t.reward_type === "points")
      await applyPoints(c, req.user.id, { type: "bonus", points: t.reward_value, note: `Battle Pass level ${t.level}` });
    else
      voucher = await issueVoucher(c, { memberId: req.user.id, label: t.reward_label, value: t.reward_value,
        source: "battle_pass", days: BP_VOUCHER_DAYS, level: t.level });
    return { level: t.level, reward_type: t.reward_type, reward_label: t.reward_label, reward_value: t.reward_value,
      voucher, achievements_unlocked: await checkAchievements(c, req.user.id) };
  });
  res.json(result);
}));

export default router;
