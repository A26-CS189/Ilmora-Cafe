import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { issueVoucher } from "../lib/vouchers.js";
import { checkAchievements } from "../lib/achievements.js";

const router = Router();
const BP_VOUCHER_DAYS = 14; // masa berlaku voucher hadiah Battle Pass

const PASS_COLS = `id, name, description, start_date::text AS start_date, end_date::text AS end_date,
  max_level, xp_per_level, is_active`;

async function activePass(db) {
  const { rows } = await db.query(
    `SELECT ${PASS_COLS} FROM battle_passes WHERE is_active ORDER BY id DESC LIMIT 1`
  );
  return rows[0];
}

// GET /api/battle-pass  -> season aktif + semua tier (+ progres bila member)
router.get("/", authenticate, wrap(async (req, res) => {
  const pass = await activePass({ query });
  if (!pass) throw new HttpError(404, "Belum ada Battle Pass aktif");
  const { rows: tiers } = await query(
    `SELECT id, level, required_xp, reward_type, reward_label, reward_value
     FROM battle_pass_tiers WHERE pass_id = $1 ORDER BY level`,
    [pass.id]
  );

  if (req.user.role !== "member") return res.json({ ...pass, tiers });

  const me = (await query("SELECT pass_xp FROM members WHERE user_id = $1", [req.user.id])).rows[0];
  const claimed = new Set(
    (await query(
      `SELECT tier_id FROM battle_pass_claims WHERE member_id = $1`, [req.user.id]
    )).rows.map((r) => String(r.tier_id))
  );
  const level = Math.min(pass.max_level, Math.floor(me.pass_xp / pass.xp_per_level));
  res.json({
    ...pass,
    me: { pass_xp: me.pass_xp, level, xp_to_next_level: level >= pass.max_level ? 0 : pass.xp_per_level - (me.pass_xp % pass.xp_per_level) },
    tiers: tiers.map((t) => ({
      ...t,
      status: claimed.has(String(t.id)) ? "claimed" : me.pass_xp >= t.required_xp ? "claimable" : "locked",
    })),
  });
}));

// POST /api/battle-pass/tiers/:id/claim  (member)
router.post("/tiers/:id/claim", authenticate, requireRole("member"), wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const t = (await c.query(
      `SELECT t.id, t.level, t.required_xp, t.reward_type, t.reward_label, t.reward_value, bp.is_active
       FROM battle_pass_tiers t JOIN battle_passes bp ON bp.id = t.pass_id WHERE t.id = $1`,
      [req.params.id]
    )).rows[0];
    if (!t || !t.is_active) throw new HttpError(404, "Tier tidak ditemukan");

    const me = (await c.query("SELECT pass_xp FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id])).rows[0];
    if (me.pass_xp < t.required_xp)
      throw new HttpError(400, `Pass XP belum cukup (${me.pass_xp}/${t.required_xp})`);

    const ins = await c.query(
      `INSERT INTO battle_pass_claims (member_id, tier_id) VALUES ($1,$2)
       ON CONFLICT DO NOTHING RETURNING tier_id`,
      [req.user.id, t.id]
    );
    if (!ins.rows[0]) throw new HttpError(409, "Hadiah tier ini sudah diklaim");

    let voucher = null;
    if (t.reward_type === "points")
      await applyPoints(c, req.user.id, { type: "bonus", points: t.reward_value, note: `Battle Pass level ${t.level}` });
    else
      voucher = await issueVoucher(c, {
        memberId: req.user.id, label: t.reward_label, value: t.reward_value, source: "battle_pass", days: BP_VOUCHER_DAYS,
      });

    const unlocked = await checkAchievements(c, req.user.id);
    return { level: t.level, reward: t.reward_label, voucher, achievements_unlocked: unlocked };
  });
  res.json(result);
}));

// ---------- ADMIN ----------
router.put("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE battle_passes SET
       name = COALESCE($2, name), description = COALESCE($3, description),
       start_date = COALESCE($4, start_date), end_date = COALESCE($5, end_date),
       max_level = COALESCE($6, max_level), xp_per_level = COALESCE($7, xp_per_level),
       is_active = COALESCE($8, is_active)
     WHERE id = $1 RETURNING ${PASS_COLS}`,
    [req.params.id, b.name ?? null, b.description ?? null, b.start_date ?? null, b.end_date ?? null,
     b.max_level ?? null, b.xp_per_level ?? null, b.is_active ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Battle Pass tidak ditemukan");
  res.json(rows[0]);
}));

router.post("/:id/tiers", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { level, required_xp, reward_type, reward_label, reward_value = 0 } = req.body;
  if (!(level > 0) || !(required_xp >= 0) || !["points", "voucher"].includes(reward_type) || !reward_label)
    throw new HttpError(400, "level, required_xp, reward_type (points/voucher), reward_label wajib");
  try {
    const { rows } = await query(
      `INSERT INTO battle_pass_tiers (pass_id, level, required_xp, reward_type, reward_label, reward_value)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.params.id, level, required_xp, reward_type, reward_label, reward_value]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, "Level itu sudah punya tier");
    if (e.code === "23503") throw new HttpError(404, "Battle Pass tidak ditemukan");
    throw e;
  }
}));

router.put("/tiers/:tierId", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE battle_pass_tiers SET
       required_xp = COALESCE($2, required_xp), reward_type = COALESCE($3, reward_type),
       reward_label = COALESCE($4, reward_label), reward_value = COALESCE($5, reward_value)
     WHERE id = $1 RETURNING *`,
    [req.params.tierId, b.required_xp ?? null, b.reward_type ?? null, b.reward_label ?? null, b.reward_value ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Tier tidak ditemukan");
  res.json(rows[0]);
}));

export default router;
