import jwt from "jsonwebtoken";

// Kompatibel dengan docker-compose (BETTER_AUTH_SECRET) maupun JWT_SECRET
const secret = () => process.env.JWT_SECRET || process.env.BETTER_AUTH_SECRET;

export const signToken = (u) =>
  jwt.sign({ id: u.id, role: u.role, name: u.name }, secret(), { expiresIn: "7d" });

const readToken = (req) => {
  const h = req.headers.authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7) : null;
};

export function authenticate(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu" } });
  try {
    req.user = jwt.verify(token, secret());
    next();
  } catch {
    res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Sesi berakhir, silakan login ulang" } });
  }
}

// Untuk endpoint publik yang menampilkan data tambahan bila pengguna login
export function optionalAuth(req, _res, next) {
  const token = readToken(req);
  if (token) {
    try { req.user = jwt.verify(token, secret()); } catch { /* abaikan token rusak */ }
  }
  next();
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role)
    ? next()
    : res.status(403).json({ error: { code: "FORBIDDEN", message: "Anda tidak memiliki akses ke fitur ini" } });

export const staffOnly = [authenticate, requireRole("kasir", "admin")];
export const adminOnly = [authenticate, requireRole("admin")];
export const memberOnly = [authenticate, requireRole("member")];

// Untuk tim DS / AI: header  x-api-key: <DS_API_KEY>
export function requireApiKey(req, res, next) {
  if (!process.env.DS_API_KEY || req.headers["x-api-key"] !== process.env.DS_API_KEY)
    return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "API key salah" } });
  next();
}
