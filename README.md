# Daily Tracker

Aplikasi jejak harian pribadi — todo, jadwal, keuangan, catatan, tools, dan media library Anime dari Telegram. Dibangun dengan **Tauri 2 + React 19**, berjalan di **Linux desktop** dan **Android**.

## Fitur utama

### Produktivitas
| Fitur | Keterangan |
|---|---|
| **Dashboard** | Ringkasan harian: waktu lokal, todo aktif, agenda terdekat, total saldo, cuaca |
| **Todo** | Daftar tugas dengan pengingat dan notifikasi |
| **Schedule** | Agenda dengan kategori, lokasi, tanggal/jam, dan reminder |
| **Editor** | Catatan rich-text (Tiptap) dengan daftar entri |
| **Finance** | Akun, transaksi, saldo, format Rupiah & bank Indonesia |
| **Notifikasi** | Pusat notifikasi dengan badge unread |

### Tools
- **Local Share (Wi-Fi)** – kirim teks, file, gambar, video antar perangkat satu jaringan; discovery otomatis, riwayat transfer, file masuk ke folder Download
- **Jam digital**, **Stopwatch** (floating window di desktop, Picture-in-Picture di Android), **Kalkulator**, **Password generator**
- **Cuaca** – prakiraan kota dengan pencarian (Open-Meteo)

### Anime — File Manager Telegram
- Login akun Telegram pribadi via MTProto (grammers): API ID/Hash → nomor HP → OTP → 2FA
- Sesi tersimpan permanen, tidak perlu login ulang setiap membuka aplikasi
- **File manager** dengan metadata di SQLite lokal: parser nama file (judul/season/episode), hierarki Anime → Season → Episode, pencarian judul, edit metadata manual; file tak dikenali masuk "Unsorted"
- Dua sumber: **Saved Messages** dan channel **Gudang Pribadi** (dibuat otomatis)
- **Upload semua tipe file** ke Gudang Pribadi: multi-upload, progress per file, maksimal 2 GB per file
- Impor file lama dari Telegram ke library lokal (tanpa mengubah isi Saved Messages)
- **Streaming** lewat server HTTP lokal dengan Range Request + cache chunk di disk, per sumber file
- **Player kustom**: play/pause, prev/next, ±10 detik, volume, kecepatan 0.5x–2x, PiP, fullscreen, mode landscape, kunci layar, wake lock, progress buffered, autoplay berikutnya, keyboard shortcut

### Umum
- Bottom navigation mobile dengan FAB tengah untuk semua halaman
- Tema light / dark / system (desain monokrom)
- Export & import backup data (JSON) dengan mode merge/replace
- Offline-first: data tersimpan di SQLite lokal perangkat

## Tech Stack

**Frontend**
- React 19, Vite 8, React Router 7
- TanStack Query 5, Tailwind CSS 3, Radix UI, lucide-react
- Tiptap 3 (editor rich-text)

**Backend (Tauri / Rust)**
- Tauri 2 (desktop + Android)
- Axum 0.7 (API lokal & server streaming), Tokio
- SQLx + SQLite
- grammers 0.12 (MTProto Telegram, pure Rust)
- Reqwest, Chrono, UUID

## Development

```bash
npm install
npm run tauri dev        # jalankan desktop
npm run tauri-apk        # build APK Android
npm run tauri-build-deb  # build .deb Linux
npm run apk:release      # align + sign APK (path keystore tetap)
npm run apk:release-local # align + sign pakai keystore $HOME/android-keys
```

Lihat `package.json` untuk seluruh script build.

## Struktur Singkat

```
src/                  # Frontend React
  features/           # dashboard, todos, schedules, finance, editor, tools, anime, ...
  components/         # AppShell + komponen UI
src-tauri/            # Backend Rust
  src/modules/        # modul API per fitur (Axum)
  src/telegram/       # integrasi Telegram + streaming video
  src/local_share.rs  # transfer file via Wi-Fi
```

## Lisensi

Project pribadi. Lihat `CHANGELOG.md` untuk riwayat perubahan.
