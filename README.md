# 📦 NYONYO WAREHOUSE

> Sistem manajemen inventori gudang berbasis web — realtime, ringan, dan mudah digunakan.

![Status](https://img.shields.io/badge/status-active-4ade80?style=flat-square)
![Firebase](https://img.shields.io/badge/Firebase-10.x-orange?style=flat-square&logo=firebase)
![Chart.js](https://img.shields.io/badge/Chart.js-4.x-ff6384?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-38bdf8?style=flat-square)

---

## ✨ Fitur

| Fitur | Deskripsi |
|-------|-----------|
| 🔐 **Auth Google** | Login & logout via Google OAuth (Firebase) |
| 📋 **Manajemen Produk** | Tambah, edit stok (masuk/keluar), dan hapus produk |
| 🗂️ **Kategori Dinamis** | Buat kategori sendiri, langsung sync ke semua dropdown |
| 🔍 **Search & Filter** | Cari produk by nama/lokasi/kategori secara realtime |
| 📊 **Grafik Stok** | Bar chart stok per kategori (Chart.js), update otomatis |
| 🕓 **Riwayat** | Log semua perubahan stok dalam 7 hari terakhir |
| 📤 **Export Templated** | Export ke `.xlsx` (2 sheet, berwarna, merged header) dan `.csv` (dengan metadata) |
| 📱 **Responsive** | Layout adaptif — desktop, tablet, mobile |
| 🛡️ **Keamanan** | XSS protection, admin-only form, validasi input, cek stok sebelum kurangi |

---

## 🖥️ Preview

```
┌─────────────────────────────────────────────────────┐
│  📦 NYONYO WAREHOUSE              [Avatar] [Logout]  │
├─────────────────────────────────────────────────────┤
│  [Total Barang]  [Total Unit]  [Total Nilai Aset]   │
├──────────────────────┬──────────────────────────────┤
│  Form Tambah Barang  │  Grafik Stok per Kategori    │
│  Daftar Barang       │  Info Sistem                 │
│  Riwayat Perubahan   │                              │
└──────────────────────┴──────────────────────────────┘
```

---

## 🚀 Cara Setup

### 1. Clone repository

```bash
git clone https://github.com/username/nyonyo-warehouse.git
cd nyonyo-warehouse
```

### 2. Setup Firebase

1. Buka [Firebase Console](https://console.firebase.google.com/)
2. Buat project baru
3. Aktifkan **Authentication → Google**
4. Aktifkan **Firestore Database** (mode production)
5. Salin konfigurasi Firebase kamu

### 3. Isi file `firebase.js`

```js
// js/firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "...";
import { getFirestore } from "...";

const firebaseConfig = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "YOUR_PROJECT.firebaseapp.com",
  projectId:         "YOUR_PROJECT_ID",
  storageBucket:     "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId:             "YOUR_APP_ID",
};

const app      = initializeApp(firebaseConfig);
export const auth     = getAuth(app);
export const provider = new GoogleAuthProvider();
export const db       = getFirestore(app);
```

### 4. Set email admin

Di `js/main.js`, ubah nilai `ADMIN_EMAILS`:

```js
const CONFIG = Object.freeze({
  ADMIN_EMAILS: ["emailkamu@gmail.com"],
  // ...
});
```

### 5. Jalankan

Buka `index.html` via **Live Server** (VS Code extension) atau server lokal apapun.

> ⚠️ File menggunakan ES Modules (`type="module"`), jadi **tidak bisa dibuka langsung** dengan `file://`. Wajib pakai server lokal.

---

## 📁 Struktur File

```
nyonyo-warehouse/
├── index.html          # Entry point & struktur UI
├── styles.css          # Semua styling (dark theme, responsive)
├── js/
│   ├── firebase.js     # Konfigurasi & export Firebase (isi sendiri)
│   └── main.js         # Logic utama: auth, CRUD, chart, export
└── README.md
```

---

## 🔒 Firestore Security Rules

Salin rules berikut ke **Firestore → Rules** di Firebase Console:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Kategori: semua user login bisa baca, hanya admin yang bisa tulis
    match /categories/{id} {
      allow read: if request.auth != null;
      allow write: if request.auth != null
                   && request.auth.token.email in [
                     "emailkamu@gmail.com"
                   ];
    }

    // Produk: semua user login bisa baca, hanya admin yang bisa tulis/hapus
    match /products/{id} {
      allow read: if request.auth != null;
      allow create, update, delete: if request.auth != null
                                    && request.auth.token.email in [
                                      "emailkamu@gmail.com"
                                    ];
    }

    // Riwayat: semua user login bisa baca & tulis
    match /history/{id} {
      allow read, write: if request.auth != null;
    }
  }
}
```

---

## 🛠️ Tech Stack

- **Frontend** — HTML, CSS (custom dark theme), Vanilla JS ES Modules
- **Auth & DB** — Firebase Authentication + Firestore (realtime)
- **Chart** — Chart.js 4.x
- **Export** — SheetJS (xlsx) untuk Excel, native Blob API untuk CSV
- **Font** — Syne (display) + DM Sans (body) via Google Fonts

---

## 📤 Format Export

### Excel (.xlsx)
- **Sheet 1 "Inventori"**: Header berwarna, baris selang-seling, kolom harga berformat `Rp #,##0`, baris summary total
- **Sheet 2 "Ringkasan"**: Total jenis barang, total unit, total nilai aset
- Nama file: `nyonyo-warehouse-YYYYMMDD.xlsx`

### CSV
- Metadata di baris awal (nama gudang, tanggal, user)
- Header kolom lengkap
- Baris summary di akhir
- UTF-8 BOM agar Excel membaca karakter Indonesia dengan benar
- Nama file: `nyonyo-warehouse-YYYYMMDD.csv`

---

## 🤝 Kontribusi

Pull request sangat disambut! Untuk perubahan besar, buka **Issue** terlebih dahulu untuk diskusi.

1. Fork repository ini
2. Buat branch baru: `git checkout -b fitur/nama-fitur`
3. Commit perubahan: `git commit -m "feat: tambah fitur X"`
4. Push: `git push origin fitur/nama-fitur`
5. Buat Pull Request

---

## 📄 Lisensi

Didistribusikan di bawah lisensi **MIT**. Lihat [`LICENSE`](./LICENSE) untuk detail.

---

<p align="center">
  Dibuat dengan ☕ oleh <a href="https://github.com/username">Reyhan</a>
</p>
