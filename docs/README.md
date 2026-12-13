# Ilmora Cafe Loyalty Platform — SDD Documentation Hub

Dokumen di folder `docs/` ini merupakan **pedoman resmi dan kontrak pengembangan (Spec-Driven Development / SDD)** untuk proyek Capstone Asah 2026 **Tim A26-CS189 (Ilmora Dev)** bagi mitra UMKM **Ilmora Cafe**.

---

## 1. Peta Dokumen SDD

| Dokumen | Fokus Utama | Pemilik Utama |
| :--- | :--- | :--- |
| [requirement.md](./requirement.md) | Konteks UMKM, RBAC, fitur Wajib vs Tambahan, **Unified Battle Pass**, Out-of-Scope, & Acceptance Criteria | Seluruh Tim |
| [architecture.md](./architecture.md) | Struktur monorepo (`frontend`, `backend-web`, `backend-ai`, `data`, `docs`), stack *Don't Build from Zero*, dev lokal vs Docker | Fullstack & AE |
| [api-contract.md](./api-contract.md) | Desain konseptual tabel PostgreSQL murni (Better Auth + Sequelize), kontrak REST JSON, & fallback AI | Fullstack & AE |
| [design.md](./design.md) | Design System, link proyek & screen ID Google Stitch (`Ilmora Cafe Loyalty App`: https://stitch.withgoogle.com/projects/10000039357181934175) | Fullstack (UI/UX) |
| [task.md](./task.md) | Breakdown pekerjaan per fase (Fullstack First -> AI/DS Integration -> UAT & Demo UMKM) | Seluruh Tim |
| [agents.md](./agents.md) | Aturan kerja AI coding agent & developer, boundary monorepo, & standar perubahan spec | Seluruh Tim & Agent |
| [skills.md](./skills.md) | Kurasi local Antigravity skills + Playbook standar penulisan Express.js & FastAPI | Seluruh Tim & Agent |

---

## 2. Prinsip Flexible SDD Tim A26-CS189

1. **Contract-First di Batas Layanan**: Skema database PostgreSQL dan kontrak JSON (`frontend <-> backend-web <-> backend-ai`) disepakati terlebih dahulu di `api-contract.md` sebelum integrasi.
2. **Bebas Iterasi di Dalam Modul**: Perubahan tata letak internal komponen UI, refactor kode internal, atau eksperimen model ML tidak perlu mengubah spec selama kontrak JSON & acceptance criteria tetap terpenuhi.
3. **Prioritas Eksekusi Bertahap**:
   - **Fase Saat Ini (Prioritas 1)**: Fullstack (`frontend/` + `backend-web/` + PostgreSQL murni).
   - **Fase Berikutnya (Prioritas 2)**: Integrasi dataset sintetis `data/` (SDV) & AI microservice `backend-ai/` (FastAPI).
4. **Protokol Perubahan Spec**:
   - Catat perubahan fitur atau skema pada artefak draft/tracker atau ajukan PR update di `docs/`.
   - Konfirmasikan dampak kontrak ke pemilik modul terdampak (`FS`, `DS`, `AE`).
   - Perbarui `requirement.md`, `api-contract.md`, dan `task.md` sebelum mulai mengubah kode lintas batas layanan.
