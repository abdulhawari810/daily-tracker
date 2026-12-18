Karena project **Daily Tracker** menggunakan **Tauri v2** dengan `"targets": "all"` di `tauri.conf.json`, Anda bisa langsung melakukan build menjadi installer Linux (`.deb`, `.AppImage`, atau `.rpm`) dalam satu perintah.

### 1. Build ke Linux

1. **Masuk ke folder project** di terminal:

```bash
cd ~/data/project/daily-tracker

```

_Verifikasi:_ Pastikan prompt terminal sudah berada di folder `daily-tracker` dan terdapat file `package.json`. 2. **Jalankan perintah build Tauri**:

```bash
npm run tauri build

```

Tauri akan otomatis menjalankan `npm run build` (Vite) terlebih dahulu, meng-compile kode Rust di `src-tauri`, lalu membuat paket installer Linux.
_Verifikasi:_ Di akhir output terminal akan muncul daftar path file hasil build di bawah folder `src-tauri/target/release/bundle/`.

_(Catatan: Jika muncul error library sistem yang kurang saat build di Ubuntu/Debian, pastikan dependensi Tauri seperti `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, dan `patchelf` sudah terpasang.)_

---

### 2. Cara Memasang (Install) di Linux

Hasil build tersedia di folder `src-tauri/target/release/bundle/`. Pilih salah satu format sesuai distro Linux yang Anda pakai:

- **Format `.deb` (Ubuntu, Debian, Linux Mint, Pop!\_OS)** — _Paling direkomendasikan_:

```bash
sudo dpkg -i "src-tauri/target/release/bundle/deb/Daily Tracker_0.1.0_amd64.deb"

```

Jika ada peringatan dependensi yang belum lengkap, jalankan:

```bash
sudo apt-get install -f

```

_Verifikasi:_ Aplikasi **Daily Tracker** akan muncul di menu aplikasi (Application Launcher) desktop Anda.

- **Format `.AppImage` (Portable, semua distro Linux)**:

```bash
chmod +x "src-tauri/target/release/bundle/appimage/Daily Tracker_0.1.0_amd64.AppImage"
./"src-tauri/target/release/bundle/appimage/Daily Tracker_0.1.0_amd64.AppImage"

```

_Verifikasi:_ Jendela aplikasi **Daily Tracker** langsung terbuka tanpa perlu instalasi ke sistem.

- **Format `.rpm` (Fedora, openSUSE, RHEL)**:

```bash
sudo rpm -i "src-tauri/target/release/bundle/rpm/Daily Tracker-0.1.0-1.x86_64.rpm"

```

_Verifikasi:_ Jalankan perintah `which daily-tracker` atau cari **Daily Tracker** di menu aplikasi.

Untuk build dan _sign_ aplikasi **Daily Tracker** (Tauri v2) ke **Android (`.apk` / `.aab`)** menggunakan keystore di `/home/kingmrx/android-keys/daily-tracker.keystore`, berikut langkah-langkah lengkapnya:

### 1. Inisialisasi & Build Android di Tauri v2

Jika belum pernah menginisialisasi target Android, jalankan sekali saja di folder project:

```bash
cd ~/data/project/daily-tracker
npm run tauri android init

```

Lalu build versi release (`.apk` & `.aab`):

```bash
npm run tauri android build -- --apk

```

_(Ganti `--apk` dengan `--aab` jika Anda ingin file Android App Bundle untuk Google Play Store.)_

Hasil build yang belum ditandatangani (_unsigned_) biasanya berada di:

- `src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk`

---

### 2. Konfigurasi Signing via `keystore.properties` (Otomatis saat Build)

Agar Tauri / Gradle otomatis melakukan _signing_ setiap kali Anda menjalankan `npm run tauri android build`, buat file `src-tauri/gen/android/keystore.properties`:

```properties
password=PASSWORD_KEYSTORE_ANDA
keyAlias=ALIAS_KEY_ANDA
storeFile=/home/kingmrx/android-keys/daily-tracker.keystore

```

_(Pastikan `storeFile` mengarah ke path absolut keystore Anda dan jangan pernah commit file `keystore.properties` ke Git.)_

---

### 3. Cara Sign Manual (Jika Menggunakan File `*-unsigned.apk`)

Jika Anda sudah punya file `.apk` yang belum di-sign, Anda bisa menandatanganinya langsung dengan `apksigner` (bawaan Android SDK Build-Tools):

1. **Zipalign** (optimasi struktur APK sebelum di-sign):

```bash
zipalign -v 4 \
  src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk \
  daily-tracker-aligned.apk

```

2. **Sign dengan keystore**:

```bash
apksigner sign \
  --ks /home/kingmrx/android-keys/daily-tracker.keystore \
  --out daily-tracker-signed.apk \
  daily-tracker-aligned.apk

```

_(Masukkan password keystore dan passphrase alias saat diminta.)_

---

### 4. Verifikasi Signature APK

Untuk memastikan APK benar-benar sudah ditandatangani dengan valid menggunakan keystore Anda:

```bash
apksigner verify --verbose --print-certs daily-tracker-signed.apk

```

- **Tanda berhasil:** Muncul tulisan `Verifies` beserta detail SHA-256 fingerprint sertifikat dari `daily-tracker.keystore`.
- Untuk mencocokkan fingerprint dengan keystore asli, Anda bisa bandingkan dengan output:

```bash
keytool -list -v -keystore /home/kingmrx/android-keys/daily-tracker.keystore

```

---

### 5. Install ke HP Android via ADB

Sambungkan HP (dengan USB Debugging aktif), lalu install:

```bash
adb install -r daily-tracker-signed.apk

```

Untuk menghapus (uninstall) aplikasi **Daily Tracker** yang sebelumnya dipasang dengan `dpkg -i` di Zorin OS, Anda bisa menggunakan terminal. Nama paket yang didaftarkan oleh Tauri biasanya adalah `daily-tracker`.

### Langkah-langkah Uninstall via Terminal

1. **Cek nama paket yang tepat** (opsional, untuk memastikan):
```bash
dpkg -l | grep -i tracker

```


*Verifikasi:* Akan muncul baris dengan status `ii` diikuti nama paket pastinya (umumnya `daily-tracker`).
2. **Hapus aplikasi menggunakan `apt` atau `dpkg`**:
Jalankan salah satu perintah berikut (ganti `daily-tracker` jika nama paket di langkah 1 berbeda):
```bash
sudo apt remove daily-tracker

```


Atau jika ingin menghapus sekaligus file konfigurasi bawaan paketnya:
```bash
sudo apt purge daily-tracker

```


*Verifikasi:* Terminal akan menampilkan pesan `Removing daily-tracker ...` dan ikon **Daily Tracker** akan hilang dari menu aplikasi Zorin OS.
3. **Bersihkan dependensi yang tidak terpakai** (opsional):
```bash
sudo apt autoremove

```


*Verifikasi:* Terminal akan menampilkan `0 upgraded, 0 newly installed, ... to remove`.

### Menghapus Data Lokal / Database (Jika Ingin Bersih Total)

Perintah `apt remove` / `purge` tidak menghapus database SQLite lokal (`tracker.sqlite`) yang dibuat saat aplikasi dijalankan. Jika Anda juga ingin menghapus semua data tersimpan, jalankan:

```bash
rm -rf ~/.local/share/com.kingmrx.daily-tracker

```

*Verifikasi:* Pastikan folder tersebut sudah tidak ada saat Anda mengeceknya dengan `ls ~/.local/share/ | grep daily`.
