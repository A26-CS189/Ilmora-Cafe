// Pengaturan aplikasi yang bisa diubah admin (tabel app_settings)
const DEFAULTS = {
  conversion_ratio: { idrPerUnit: 1000, pointsPerUnit: 1, xpPerUnit: 2 },
  roulette_spin_cost: { points: 50 },
};

export async function getSetting(db, key) {
  const { rows } = await db.query("SELECT value FROM app_settings WHERE key = $1", [key]);
  return rows[0]?.value ?? DEFAULTS[key];
}
export const setSetting = (db, key, value) =>
  db.query(
    `INSERT INTO app_settings (key, value) VALUES ($1, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, JSON.stringify(value)]
  );
export const getConversion = (db) => getSetting(db, "conversion_ratio");
export const getSpinCost = async (db) => (await getSetting(db, "roulette_spin_cost")).points;
