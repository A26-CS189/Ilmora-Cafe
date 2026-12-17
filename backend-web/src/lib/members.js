// Potongan SQL & helper untuk data member
export const WIB = "NOW() AT TIME ZONE 'Asia/Jakarta'";
const wibDate = (col) => `(${col} AT TIME ZONE 'Asia/Jakarta')::date`;

// XP yang diperoleh hari ini / bulan ini (WIB) dari ledger
export const DAILY_XP = `COALESCE((SELECT SUM(l.xp_delta) FROM point_ledger l
  WHERE l.member_id = m.user_id AND l.xp_delta > 0
    AND ${wibDate("l.created_at")} = (${WIB})::date), 0)::int`;
export const MONTHLY_XP = `COALESCE((SELECT SUM(l.xp_delta) FROM point_ledger l
  WHERE l.member_id = m.user_id AND l.xp_delta > 0
    AND date_trunc('month', l.created_at AT TIME ZONE 'Asia/Jakarta') = date_trunc('month', ${WIB})), 0)::int`;

export const MEMBER_COLS = `u.id AS user_id, m.member_code, u.name, u.email, u.phone, u.is_active,
  lv.name AS tier, m.points, m.xp, m.pass_xp, m.visits, m.joined_at,
  ${DAILY_XP} AS daily_xp, ${MONTHLY_XP} AS monthly_xp`;

export const MEMBER_FROM = `members m JOIN users u ON u.id = m.user_id LEFT JOIN levels lv ON lv.id = m.level_id`;

export async function memberById(db, userId) {
  const { rows } = await db.query(`SELECT ${MEMBER_COLS} FROM ${MEMBER_FROM} WHERE m.user_id = $1`, [userId]);
  return rows[0];
}

export function maskName(name) {
  return String(name).split(" ")
    .map((w) => (w.length <= 2 ? w[0] + "*" : w[0] + "*".repeat(w.length - 2) + w[w.length - 1]))
    .join(" ");
}
