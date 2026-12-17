// Pemanggil layanan AI (backend-ai, FastAPI) dengan timeout dan fallback.
// Selama AI_ENABLED != "true" atau layanan tidak merespons, backend-web memakai fallback deterministik.
export const aiEnabled = () => String(process.env.AI_ENABLED).toLowerCase() === "true" && !!process.env.AI_SERVICE_URL;

export async function callAI(
  path,
  payload,
  timeoutMs = Number(process.env.AI_TIMEOUT_MS || 4000),
  opts = {}
) {
  const enabled = opts.enabled ?? aiEnabled();
  const baseUrl = opts.baseUrl ?? process.env.AI_SERVICE_URL;
  const fetchImpl = opts.fetchImpl ?? fetch;

  if (!enabled || !baseUrl) return null;
  const root = String(baseUrl).replace(/\/+$/, "");

  try {
    const res = await fetchImpl(`${root}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const body = await res.json();
    // backend-ai dapat membungkus respons { success, data }; terima juga bentuk langsung.
    return body?.data ?? body ?? null;
  } catch {
    return null; // AI mati/timeout -> pemanggil memakai fallback
  }
}
