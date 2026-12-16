// Pemanggil layanan AI (backend-ai, FastAPI) dengan timeout dan fallback.
// Selama AI_ENABLED != "true" atau layanan tidak merespons, backend-web memakai fallback deterministik.
export const aiEnabled = () => String(process.env.AI_ENABLED).toLowerCase() === "true" && !!process.env.AI_SERVICE_URL;

export async function callAI(path, payload, timeoutMs = 4000) {
  if (!aiEnabled()) return null;
  try {
    const res = await fetch(`${process.env.AI_SERVICE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null; // AI mati/timeout -> pemanggil memakai fallback
  }
}
