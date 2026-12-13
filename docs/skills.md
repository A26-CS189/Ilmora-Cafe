# Curated Skills & Backend Playbooks — Ilmora Cafe

Dokumen ini memetakan **local Antigravity skills** yang relevan untuk pengembangan Ilmora Cafe (dipilah agar fokus dari puluhan skill lokal lain yang tidak relevan) beserta **Playbook Standar Penulisan Backend (`Express.js` & `FastAPI`)**.

---

## 1. Local Antigravity Skills Terpilih (Verified)

### A. Frontend, UI & Design Quality
| Skill Name | Path Lokal | Kapan Digunakan |
| :--- | :--- | :--- |
| `antislop` + `antislop-ui` + `antislop-layoutmobile` + `antislop-human` + `antislop-copywriting` + `antislop-code` | `C:\Users\LENOVO\.gemini\config\plugins\antislop\skills\*\SKILL.md` | Saat migrasi & membangun komponen React/Tailwind dari Stitch: menjaga kontras WCAG AA, responsivitas mobile `390px`, aksesibilitas keyboard, & state Empty/Loading/Error. |
| `modern-web-guidance` | `C:\Users\LENOVO\.gemini\config\plugins\modern-web-guidance-plugin\skills\modern-web-guidance\SKILL.md` | Best practice arsitektur web modern React + Vite & performa bundle. |

### B. Database PostgreSQL Murni & API Contract
| Skill Name | Path Lokal | Catatan & Kapan Digunakan |
| :--- | :--- | :--- |
| `supabase-postgres-best-practices` | `C:\Users\LENOVO\.gemini\config\plugins\supabase\skills\supabase-postgres-best-practices\SKILL.md` | **Catatan Penting**: Proyek ini memakai **PostgreSQL murni** (bukan Supabase). Skill ini tetap digunakan khusus untuk aturan optimasi SQL PostgreSQL standar: B-Tree/composite indexing pada `point_logs`/`xp_logs`, `DATE_TRUNC` timezone query, locking transaksi, & connection pooling. |
| `api-engineer`, `api-documentation`, `api-mocking`, `api-testing` | `C:\Users\LENOVO\.gemini\config\plugins\postman\skills\*\SKILL.md` | Desain kontrak REST JSON, dokumentasi OpenAPI/Swagger, mocking `backend-ai` selama Fase 1 Fullstack, dan pengujian endpoint terotomasi. |

### C. Engineering Workflow & QA
| Skill Name | Path Lokal | Kapan Digunakan |
| :--- | :--- | :--- |
| `brainstorming`, `writing-plans`, `executing-plans` | `C:\Users\LENOVO\.gemini\config\plugins\superpowers\skills\*\SKILL.md` | Merancang fitur baru (seperti Battle Pass) atau perubahan arsitektur sebelum coding. |
| `test-driven-development`, `systematic-debugging`, `verification-before-completion` | `C:\Users\LENOVO\.gemini\config\plugins\superpowers\skills\*\SKILL.md` | Menulis tes validasi bisnis (poin, XP, roulette, voucher expired) dan memverifikasi hasil build/test sebelum commit. |

### D. Fase 2 — Data Science (`data/`) & AI (`backend-ai/` FastAPI)
| Skill Name | Path Lokal | Kapan Digunakan |
| :--- | :--- | :--- |
| `exploratory-data-analysis` | `C:\Users\LENOVO\.gemini\config\skills\exploratory-data-analysis\SKILL.md` | Audit kualitas data sintetis 90 hari hasil SDV + `Faker('id_ID')`. |
| `scikit-learn`, `statsmodels`, `ml-best-practices` | `C:\Users\LENOVO\.gemini\config\skills\*\SKILL.md` | Membangun model rekomendasi Cosine Similarity, forecasting Holt-Winters / regression lag-features, & evaluasi bebas data leakage. |
| `gemini-api-dev`, `gemini-api-cli` | `C:\Users\LENOVO\.gemini\config\plugins\gemini-api\skills\*\SKILL.md` | Integrasi `google-genai` SDK + Pydantic `response_schema` untuk narasi insight & chatbot opsional. |
| `managing-python-dependencies` | `C:\Users\LENOVO\.gemini\config\skills\managing-python-dependencies\SKILL.md` | Pengelolaan environment Python (`uv` / `venv`, `requirements.txt` / `pyproject.toml`) di `backend-ai/` dan `data/`. |

---

## 2. Playbook Standar Penulisan `backend-web/` (Express.js + Better Auth + Sequelize)

Karena tidak ada skill terpisah untuk Express.js di katalog lokal, gunakan pola arsitektur berlapis berikut di `backend-web/`:

```text
backend-web/src/
├── config/          # env, database.js (Sequelize + pg.Pool), auth.js (Better Auth), swagger.js
├── models/          # Definisi model Sequelize + relasi antar-tabel
├── middlewares/     # validate.js (Joi/Zod), requireAuth.js, requireRole.js, errorHandler.js
├── validators/      # Skema Joi/Zod per modul (transaction, battlePass, mission, promo, roulette)
├── services/        # Logika bisnis atomik (sequelize.transaction, row lock, fallback AI client)
├── controllers/     # Tipis: parse request -> panggil service -> kirim format JSON standar
├── routes/          # Definisi Express Router + anotasi JSDoc Swagger
└── seeders/         # Lightweight seed script untuk fase Fullstack
```

**Aturan Wajib Express.js:**
1. Controller **dilarang** berisi query SQL/Sequelize langsung atau logika kalkulasi poin — pindahkan ke `services/`.
2. Selalu pasang middleware `validate(schema)` sebelum controller.
3. Setiap error dilempar ke `next(err)` (gunakan custom `AppError(statusCode, code, message)`) agar ditangani satu Global Error Handler.
4. Untuk transaksi yang mengubah saldo (`points_balance`, `total_xp`, `vouchers`, `member_mission_progress`), bungkus dengan `await sequelize.transaction(async (t) => { ... })` dan kunci baris member memakai `{ transaction: t, lock: t.LOCK.UPDATE }`.

---

## 3. Playbook Standar Penulisan `backend-ai/` (Python + FastAPI)

Gunakan struktur modular FastAPI berikut ketika memulai Fase 2 di `backend-ai/`:

```text
backend-ai/app/
├── main.py          # Inisialisasi FastAPI(), CORS, healthcheck /health, & register routers
├── core/            # config.py (BaseSettings), logging, cache (TTLCache), retry (tenacity)
├── schemas/         # Model Pydantic v2 (Request/Response & Gemini response_schema)
├── routers/         # APIRouter tipis: recommendations.py, forecast.py, chat.py
└── services/        # Logika ML (scikit-learn, statsmodels) & Gemini client (google-genai)
```

**Aturan Wajib FastAPI:**
1. Seluruh input & output router wajib didefinisikan dengan **Pydantic v2 `BaseModel`** agar OpenAPI `/docs` selalu akurat dan error validasi otomatis mengembalikan `HTTP 422`.
2. Endpoint yang memanggil Gemini API (`google-genai`) wajib menggunakan `async def`, `response_schema` Pydantic, `@retry` dari `tenacity`, `TTLCache` dari `cachetools`, serta **fallback deterministik** jika kuota/jaringan LLM gagal.
3. Pisahkan murni antara perhitungan numerik (`statsmodels` / `scikit-learn`) dan narasi teks (`google-genai`): jangan pernah meminta LLM menghitung angka prediksi stok atau skor kemiripan item.
