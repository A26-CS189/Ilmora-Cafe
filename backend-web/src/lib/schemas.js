import { Joi } from "./validate.js";

const id = Joi.alternatives(Joi.number().integer().positive(), Joi.string().pattern(/^\d+$/));
const optStr = Joi.string().trim().allow("", null);

export const register = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().label("Nama"),
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).required().label("Email"),
  phone: optStr.max(20).label("Telepon"),
  password: Joi.string().min(6).max(100).required().label("Kata sandi"),
});
export const login = Joi.object({
  email: Joi.string().trim().lowercase().required().label("Email"),
  password: Joi.string().required().label("Kata sandi"),
});
export const profile = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().label("Nama"),
  phone: optStr.max(20).label("Telepon"),
});

export const transaction = Joi.object({
  member_code: optStr.label("Kode member"),
  payment: Joi.string().valid("cash", "qris", "debit", "other").default("cash").label("Metode bayar"),
  promo_code: optStr.label("Kode promo"),
  voucher_code: optStr.label("Kode voucher"),
  custom_amount: Joi.number().min(0).default(0).label("Nominal"),
  items: Joi.array().items(Joi.object({
    menu_item_id: id.required().label("Menu"),
    qty: Joi.number().integer().min(1).required().label("Jumlah"),
  })).default([]).label("Item"),
});
export const voucherRedeem = Joi.object({
  code: Joi.string().trim().required().label("Kode voucher"),
  member_code: optStr,
});

export const adjustMember = Joi.object({
  delta_points: Joi.number().integer().default(0).label("Selisih poin"),
  delta_xp: Joi.number().integer().default(0).label("Selisih XP"),
  is_active: Joi.boolean(),
}).min(1);
export const staffCreate = Joi.object({
  name: Joi.string().trim().min(2).required().label("Nama"),
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).required().label("Email"),
  password: Joi.string().min(6).required().label("Kata sandi"),
  role: Joi.string().valid("kasir", "admin").default("kasir").label("Role"),
});
export const staffPatch = Joi.object({
  is_active: Joi.boolean(),
  role: Joi.string().valid("kasir", "admin"),
}).min(1);

export const passPatch = Joi.object({
  name: Joi.string().trim().min(2).label("Nama season"),
  description: optStr,
  start_date: Joi.date().iso().label("Tanggal mulai"),
  end_date: Joi.date().iso().label("Tanggal berakhir"),
  max_level: Joi.number().integer().min(1),
  xp_per_level: Joi.number().integer().min(1),
  is_active: Joi.boolean(),
}).min(1);
export const tierCreate = Joi.object({
  level: Joi.number().integer().min(1).required().label("Level"),
  required_xp: Joi.number().integer().min(0).required().label("XP dibutuhkan"),
  reward_type: Joi.string().valid("points", "voucher").required().label("Tipe hadiah"),
  reward_label: Joi.string().trim().min(1).required().label("Label hadiah"),
  reward_value: Joi.number().integer().min(0).default(0).label("Nilai hadiah"),
});
export const tierPatch = tierCreate.fork(["level", "required_xp", "reward_type", "reward_label"], (s) => s.optional()).min(1);

const RULES = ["tx_count", "min_spend", "category_combo", "spend_total"];
export const missionCreate = Joi.object({
  title: Joi.string().trim().min(1).required().label("Judul misi"),
  description: optStr,
  cadence: Joi.string().valid("daily", "weekly", "special").default("daily").label("Siklus"),
  rule_type: Joi.string().valid(...RULES).default("tx_count").label("Aturan"),
  target_value: Joi.number().integer().greater(0).required().label("Target"),
  reward_points: Joi.number().integer().min(0).default(0).label("Poin hadiah"),
  reward_xp: Joi.number().integer().min(0).default(0).label("XP hadiah"),
  is_active: Joi.boolean().default(true),
});
export const missionPatch = missionCreate.fork(["title", "target_value"], (s) => s.optional()).min(1);

export const rewardCreate = Joi.object({
  name: Joi.string().trim().min(1).required().label("Nama reward"),
  description: optStr,
  points_cost: Joi.number().integer().greater(0).required().label("Biaya poin"),
  valid_days: Joi.number().integer().min(1).default(14).label("Masa berlaku"),
  stock: Joi.number().integer().min(0).allow(null),
  is_active: Joi.boolean().default(true),
});
export const rewardPatch = rewardCreate.fork(["name", "points_cost"], (s) => s.optional()).min(1);

export const prizeCreate = Joi.object({
  label: Joi.string().trim().min(1).required().label("Label hadiah"),
  prize_type: Joi.string().valid("points", "xp", "voucher", "none").required().label("Tipe hadiah"),
  value: Joi.number().integer().min(0).default(0).label("Nilai"),
  weight: Joi.number().integer().greater(0).required().label("Bobot"),
  color_hex: Joi.string().trim().default("#286B80"),
  text_color: Joi.string().trim().default("#FFFFFF"),
  is_active: Joi.boolean().default(true),
});
export const prizePatch = prizeCreate.fork(["label", "prize_type", "weight"], (s) => s.optional()).min(1);

export const promoCreate = Joi.object({
  code: Joi.string().trim().uppercase().min(2).required().label("Kode promo"),
  tag: optStr,
  title: Joi.string().trim().min(1).required().label("Judul promo"),
  description: optStr,
  bonus_points: Joi.number().integer().min(0).default(0).label("Bonus poin"),
  start_date: Joi.date().iso().required().label("Tanggal mulai"),
  end_date: Joi.date().iso().min(Joi.ref("start_date")).required().label("Tanggal kedaluwarsa")
    .messages({ "date.min": "Tanggal kedaluwarsa tidak boleh lebih awal dari tanggal mulai" }),
  is_active: Joi.boolean().default(true),
});
export const promoPatch = Joi.object({
  code: Joi.string().trim().uppercase().min(2),
  tag: optStr, title: Joi.string().trim().min(1), description: optStr,
  bonus_points: Joi.number().integer().min(0),
  start_date: Joi.date().iso(), end_date: Joi.date().iso(), is_active: Joi.boolean(),
}).min(1);

export const conversion = Joi.object({
  idr_per_unit: Joi.number().integer().greater(0).required().label("Nominal per unit"),
  points_per_unit: Joi.number().integer().min(0).required().label("Poin per unit"),
  xp_per_unit: Joi.number().integer().min(0).required().label("XP per unit"),
});
export const stockAdjust = Joi.object({
  type: Joi.string().valid("in", "out", "adjust", "waste").required(),
  qty: Joi.number().min(0).required(),
  note: optStr, reference: optStr,
});
