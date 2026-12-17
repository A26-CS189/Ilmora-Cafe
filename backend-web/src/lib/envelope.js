// Format respons standar sesuai docs/api-contract.md:
//   sukses: { success: true, data, meta? }
//   gagal : { success: false, error: { code, message, details } }
const CODES = {
  400: "VALIDATION_ERROR", 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND",
  409: "CONFLICT", 410: "GONE", 429: "TOO_MANY_REQUESTS",
};

export function envelope(_req, res, next) {
  const original = res.json.bind(res);
  res.json = (body) => {
    if (res.locals.wrapped) return original(body);
    res.locals.wrapped = true;
    if (res.statusCode >= 400) {
      const e = body && typeof body.error === "object" && body.error ? body.error : { message: body?.error || body?.message };
      return original({
        success: false,
        error: {
          code: e.code || CODES[res.statusCode] || "INTERNAL_ERROR",
          message: e.message || "Terjadi kesalahan",
          details: e.details || [],
        },
      });
    }
    const out = { success: true, data: body };
    if (res.locals.meta) out.meta = res.locals.meta;
    return original(out);
  };
  next();
}
