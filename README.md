# Healio Web — Fase 2 (Fullstack TypeScript)

Svelte 5 + Vite · Elysia.js · Bun (atau Node.js) · PostgreSQL 16 (fallback PGlite)

Healio adalah alat bantu skrining awal gangguan pencernaan, **bukan** alat diagnosis.

## Struktur

```
healio-web/
├─ kb/                # Basis pengetahuan (20 gejala, 5 penyakit, 20 aturan) + kasus regresi
├─ shared/            # Kode isomorfik (dipakai server, web, dan tes)
│  ├─ forwardChainingEngine.ts   # Mesin inferensi forward chaining (CNF, prioritas, early-stop red flag)
│  ├─ clinicalVignettes.ts       # 13 test case + 36 vinyet klinis + runRegressionSuite()
│  ├─ complaints.ts, expression.ts, types.ts, api.ts
├─ server/            # API Elysia
│  ├─ index.ts        # Entry: Bun (app.listen) atau Node (jembatan http)
│  ├─ app.ts          # createApp() — dipakai server & tes (app.handle)
│  ├─ routes/         # auth, screening, sharing, admin, kb
│  ├─ services/       # kbService (tata kelola versi KB), sessionService
│  └─ db/             # schema.pg.sql, client (pg | PGlite), seed
├─ src/               # Frontend Svelte 5 (router hash, tanpa dependensi tambahan)
└─ tests/             # suite.ts (satu sumber) → healio.test.ts (Bun) & run-tests.ts (Node)
```

Basis pengetahuan awal dibaca dari `kb/knowledge_base.json` saat seed pertama. Folder `kb/` juga dipakai aplikasi Android
([screna-mobile-app](https://github.com/relfaza/screna-mobile-app)); bila KB atau `kb/regression_cases.json` berubah, salin ke repo itu juga.

## Menjalankan

```bash
npm install

# (opsional) PostgreSQL via Docker — bila tidak menyala, server otomatis memakai PGlite di ./data/pglite
docker compose up -d

# Pengembangan: dua terminal
npm run dev:api        # Bun  (atau: npm run dev:api:node  → Node/tsx)
npm run dev:web        # Vite di http://localhost:5173 (proxy /api & /kb → :3000)

# Produksi: build UI lalu disajikan oleh Elysia di http://localhost:3000
npm run build
npm start              # Bun  (atau: npm run start:node)
```

Konfigurasi di `.env` (lihat `.env.example`): `DATABASE_URL`, `PORT`, `HEALIO_JWT_SECRET`, `PGLITE_DATA_DIR`.
**Ganti `HEALIO_JWT_SECRET` sebelum dipakai di luar lingkungan lokal.**

Catatan: data PGlite dan PostgreSQL terpisah. Bila Postgres baru dinyalakan setelah sempat memakai fallback,
server akan memakai database Postgres (di-seed ulang otomatis bila kosong).

## Akun demo (seed)

Kata sandi semua akun: `Healio123!`

| Email | Peran |
|---|---|
| dina@healio.id | Pasien (20 thn) |
| budi@healio.id | Pasien (62 thn, kelompok rentan) |
| sari@healio.id | Dokter terverifikasi |
| hendra@healio.id | Dokter menunggu verifikasi STR |
| admin@healio.id | Admin |

## Pengujian & pemeriksaan

```bash
npm run test:node      # 41 tes: mesin, 36 vinyet, lapisan PostgreSQL (PGlite in-memory), API end-to-end
npm test               # rangkaian yang sama via `bun test`
npm run typecheck      # tsc
npm run check          # svelte-check
```

## Fitur utama

- **Skrining**: keluhan utama → 4 pertanyaan tanda bahaya lebih dulu (jawaban "Ya" langsung T1) → konteks
  (durasi, kelompok rentan, tanda waspada) → gejala sesuai keluhan → triase T1/T2/T3, dugaan + persentase kecocokan,
  edukasi, dan penjelasan "Mengapa hasilnya seperti ini?" dari jejak aturan.
- **Pasien**: simpan ke riwayat dengan persetujuan eksplisit, pengingat cek ulang (T2 12 jam, T3 24 jam),
  bagikan ke dokter (1/3/7 hari, pilih data yang dibagikan, cabut kapan saja), hapus data.
- **Dokter** (setelah STR diverifikasi admin): kotak masuk hasil pasien, buka via kode, kirim catatan.
- **Tata kelola basis pengetahuan**: draf → uji regresi (sensitivitas red flag wajib 100%, akurasi triase ≥ 90%,
  13 test case lulus) → validasi klinis dokter → publikasi admin (diuji ulang sebelum terbit; versi lama diarsipkan).
  Riwayat lama tetap menampilkan hasil versi KB saat skrining dilakukan.
- **Admin**: statistik, verifikasi STR, log audit (login, berbagi, perubahan KB, penghapusan data).

## API ringkas

| Metode | Path | Akses |
|---|---|---|
| GET | `/api/health`, `/api/kb`, `/kb/knowledge_base.json`, `/kb/version.json` | publik |
| POST | `/api/screening/infer` | publik |
| POST | `/api/auth/register`, `/api/auth/login` · GET `/api/auth/me` · PATCH `/api/users/me` | — |
| GET/POST/DELETE | `/api/screenings[/:id]` | pasien |
| GET | `/api/doctors` | masuk |
| GET/POST | `/api/shares`, `/api/shares/:id/revoke` | pasien |
| GET/POST | `/api/doctor/inbox`, `/api/doctor/shares/:token[/note]` | dokter terverifikasi |
| GET/POST | `/api/admin/stats`, `/api/admin/doctors[/:id/verify]`, `/api/admin/audit` | admin |
| GET/POST/PUT/DELETE | `/api/kb-admin/versions[/:v[/rules[/:code]]]`, `…/regression`, `…/validate`, `…/publish` | admin / dokter terverifikasi |
