// Buka achievement member yang syaratnya sudah terpenuhi. Panggil di dalam withTx().
// Format kolom achievements.condition: {"type":"transactions|xp|visits|pass_level","gte":angka}
export async function checkAchievements(client, memberId) {
  const { rows } = await client.query(
    `SELECT m.xp, m.visits, m.pass_xp,
            (SELECT COUNT(*) FROM transactions t WHERE t.member_id = m.user_id)::int AS tx_count,
            bp.xp_per_level, bp.max_level
     FROM members m
     LEFT JOIN LATERAL (
       SELECT xp_per_level, max_level FROM battle_passes WHERE is_active ORDER BY id DESC LIMIT 1
     ) bp ON TRUE
     WHERE m.user_id = $1`,
    [memberId]
  );
  const s = rows[0];
  if (!s) return [];

  const passLevel = s.xp_per_level ? Math.min(s.max_level, Math.floor(s.pass_xp / s.xp_per_level)) : 0;
  const stat = { transactions: s.tx_count, xp: s.xp, visits: s.visits, pass_level: passLevel };

  const { rows: pending } = await client.query(
    `SELECT a.id, a.title, a.condition FROM achievements a
     WHERE NOT EXISTS (SELECT 1 FROM member_achievements ma
                       WHERE ma.achievement_id = a.id AND ma.member_id = $1)`,
    [memberId]
  );

  const unlocked = [];
  for (const a of pending) {
    const c = a.condition;
    if (c && stat[c.type] !== undefined && stat[c.type] >= c.gte) {
      await client.query(
        `INSERT INTO member_achievements (member_id, achievement_id) VALUES ($1,$2)
         ON CONFLICT DO NOTHING`,
        [memberId, a.id]
      );
      unlocked.push(a.title);
    }
  }
  return unlocked;
}
