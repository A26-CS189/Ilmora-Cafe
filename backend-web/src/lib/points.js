// Tambah/kurangi poin & XP member, catat di ledger, lalu hitung ulang level (tier).
// XP yang masuk juga menambah pass_xp (progres Battle Pass musim berjalan).
// Panggil di dalam withTx().
export async function applyPoints(
  client,
  memberId,
  { type, points = 0, xp = 0, passXp = xp, note = null, transactionId = null }
) {
  await client.query(
    `INSERT INTO point_ledger (member_id, type, points_delta, xp_delta, transaction_id, note)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [memberId, type, points, xp, transactionId, note]
  );
  await client.query(
    `UPDATE members SET points = GREATEST(0, points + $2), xp = GREATEST(0, xp + $3),
       pass_xp = GREATEST(0, pass_xp + $4)
     WHERE user_id = $1`,
    [memberId, points, xp, passXp]
  );
  await client.query(
    `UPDATE members
     SET level_id = (SELECT id FROM levels WHERE min_xp <= members.xp ORDER BY min_xp DESC LIMIT 1)
     WHERE user_id = $1`,
    [memberId]
  );
}
