# Changelog

Semua perubahan penting pada project ini didokumentasikan di file ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/),
dan versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [1.0.6] - 2026-12-20

### Added

**Anime (File Manager Telegram)**
- Metadata file tersimpan di SQLite lokal (judul, season, episode, tipe, ukuran); Telegram hanya menjadi penyimpanan.
- Parser nama file otomatis (`Naruto S2 E05`, `One Piece - 1071`, `Season 2 Episode 12`, dst.); file yang gagal dikenali masuk kategori "Unsorted".
- Tampilan hierarki Anime → Season → Episode dengan pencarian judul dan edit metadata manual.
- Dua sumber terpisah: **Saved Messages** dan channel **Gudang Pribadi**.
- Impor file lama dari Saved Messages maupun channel Gudang Pribadi ke library lokal.
- Upload semua tipe file ke channel "Gudang Pribadi" (dibuat otomatis): multi-upload, progress per file, maksimal 2 GB per file.
- Pemilihan file di Android mendukung URI `content://` lewat file descriptor.

### Fixed
- Progress bar player tidak akurat saat diseret: posisi pratinjau tidak lagi ditimpa update pemutaran, dan seek ke Telegram dilakukan sekali saat pointer dilepas.
- Nama file hasil upload dari Android kini memakai nama asli (`OpenableColumns.DISPLAY_NAME`), bukan URI ter-encode (`%3A`/`%2F`).

## [1.0.0] - 2026-12-19

Rilis pertama Daily Tracker untuk Linux desktop dan Android.

### Added

**Produktivitas**
- Dashboard ringkasan harian: waktu lokal, todo aktif, agenda terdekat, total saldo, dan cuaca.
- Todo list dengan pengingat (reminder) dan notifikasi sistem.
- Schedule/agenda dengan kategori, lokasi, tanggal & jam, serta pengingat.
- Editor catatan rich-text (Tiptap) dengan penyimpanan entri.
- Finance: akun, transaksi, saldo, dan format Rupiah/bank Indonesia.
- Pusat notifikasi dengan badge unread.

**Tools**
- Local Share via Wi-Fi: kirim teks, file, gambar, dan video antar perangkat dalam satu jaringan; discovery otomatis (UDP), riwayat kirim/terima, dan file tersimpan di folder Download.
- Jam digital, stopwatch (floating window di desktop, PiP di Android), kalkulator, dan password generator.
- Cuaca kota dengan pencarian (Open-Meteo).

**Anime (Media Library Telegram)**
- Integrasi Telegram via grammers (MTProto, pure Rust) sebagai user account pribadi.
- Login bertahap: API ID/Hash → nomor HP → kode OTP → password 2FA.
- Sesi login tersimpan permanen dan dipulihkan otomatis saat aplikasi dibuka.
- Library video dari Saved Messages: statistik jumlah video & total ukuran, pencarian judul/nama file, tampilan grid/list, thumbnail lazy-load, dan pagination.
- Server HTTP lokal untuk streaming video dengan dukungan HTTP Range Request (seek/resume) dan cache chunk 512 KB di disk.
- Player video kustom ala YouTube: play/pause, prev/next, maju/mundur 10 detik, volume/mute, kecepatan 0.5x–2x, Picture-in-Picture, fullscreen, mode landscape (fallback CSS), kunci layar, wake lock, progress bar dengan buffered, autoplay video berikutnya, dan keyboard shortcut.

**Umum**
- Bottom navbar mobile baru: Dashboard & Todo di kiri, FAB tengah (sheet berisi semua halaman lain), Schedule & Finance di kanan.
- Tema light/dark/system dengan desain monokrom.
- Export & import backup data (JSON) dengan mode merge/replace, termasuk daftar file backup di folder Download.
- Aplikasi berjalan offline-first: data tersimpan di SQLite lokal.

### Fixed
- Local Share menampilkan perangkat yang sama berulang kali sebagai riwayat; identitas perangkat kini stabil antar-restart dan entri lama dibersihkan otomatis.
- File JSON tidak muncul di dialog import pada Linux (WebKitGTK/GTK) karena filter MIME `*/*`; filter kini menyesuaikan platform.
- Streaming video Telegram kadang merespons 404 padahal video tampil di library; media kini di-cache dari hasil listing dengan fallback pencarian pesan.
- Fullscreen dan auto-rotate pada player tidak berfungsi di WebView Android; ditambahkan fallback mode landscape berbasis CSS.
