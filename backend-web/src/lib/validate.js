import Joi from "joi";
import { HttpError } from "./http.js";

const messages = {
  "any.required": "{{#label}} wajib diisi",
  "string.empty": "{{#label}} tidak boleh kosong",
  "string.base": "{{#label}} harus berupa teks",
  "string.email": "{{#label}} harus berupa email yang valid",
  "string.min": "{{#label}} minimal {{#limit}} karakter",
  "string.max": "{{#label}} maksimal {{#limit}} karakter",
  "number.base": "{{#label}} harus berupa angka",
  "number.min": "{{#label}} minimal {{#limit}}",
  "number.greater": "{{#label}} harus lebih dari {{#limit}}",
  "number.integer": "{{#label}} harus bilangan bulat",
  "array.min": "{{#label}} minimal {{#limit}} item",
  "array.base": "{{#label}} harus berupa daftar",
  "any.only": "{{#label}} tidak valid",
  "boolean.base": "{{#label}} harus true atau false",
  "object.missing": "Salah satu dari {{#peersWithLabels}} wajib diisi",
  "object.min": "Minimal satu field harus diisi",
};

// Middleware validasi Joi: data tidak valid -> 400 VALIDATION_ERROR + rincian per field
export const validate = (schema, where = "body") => (req, _res, next) => {
  const { value, error } = schema.validate(req[where] ?? {}, {
    abortEarly: false, stripUnknown: true, convert: true, messages,
  });
  if (error) {
    const details = error.details.map((d) => ({ field: d.path.join("."), message: d.message.replace(/"/g, "") }));
    return next(new HttpError(400, details[0].message, "VALIDATION_ERROR", details));
  }
  req[where] = value;
  next();
};

export { Joi };
