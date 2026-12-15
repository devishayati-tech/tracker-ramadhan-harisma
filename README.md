# Tracker Ramadhan 1448 H HARISMA

Situs: https://tracker-ramadhan-harisma.github.io/

Halaman web untuk memantau progres kegiatan Ramadhan HARISMA Masjid Al-Muslimin: countdown menuju 1 Ramadhan, checklist tiap kegiatan, timeline rapat, anggaran, dan pelacakan donatur. Data disimpan di **Google Sheets** lewat **Google Apps Script**, sedangkan halamannya bisa di-hosting gratis di **GitHub Pages**.

## Isi folder

| File | Keterangan | Upload ke GitHub? |
|---|---|---|
| `index.html` | Halaman tracker (satu file) | ✅ Ya |
| `apps-script/Code.gs` | Backend Apps Script | ✅ Ya |
| `apps-script/Seed.gs` | Data awal donatur (nama & lokasi warga) | ❌ **Jangan**: hanya ditempel di Apps Script |
| `.gitignore` | Mencegah `Seed.gs` ikut ter-upload | ✅ Ya |

## Siapa bisa apa

Setiap pengurus punya kode sendiri (disimpan di Apps Script → Project Settings → Script properties, `KODE_<PERAN>`):

| Peran | Hak akses |
|---|---|
| Ketua & Wakil (`KODE_KETUA`, `KODE_WAKIL`) | Semua tugas, timeline rapat, pengumuman, notulensi, status kontak donatur. Tidak bisa: status "Diterima", nominal donasi, keuangan |
| Sekretaris (`KODE_SEKRETARIS`) | Pengumuman rapat, notulensi, timeline rapat, tugas semua tim (termasuk hapus), status kontak donatur |
| Bendahara (`KODE_BENDAHARA`) | Penerimaan donasi (status Diterima + nominal), tambahan anggaran, pengeluaran/realisasi, pemasukan lain, status kontak donatur |
| Ketua divisi (`KODE_FIKRAH`, `KODE_ATHA`, `KODE_QUDWAH`, `KODE_WIDAD`, `KODE_KHIDMAH`) | Tugas timnya sendiri (centang/tambah/hapus), status kontak donatur timnya |
| Tanpa kode | Melihat semua kecuali daftar donatur |

Izin diperiksa di server (Apps Script), jadi tidak bisa dilewati dari browser. Jalankan `lihatKode()` di Apps Script untuk melihat semua kode di log; hapus salah satu property lalu jalankan `setup()` untuk membuat kode baru bagi peran itu.

## Langkah 1: Siapkan Google Sheets dan Apps Script

1. Buka spreadsheet **LIST DONATUR** (atau buat spreadsheet baru khusus tracker).
2. Klik menu **Ekstensi → Apps Script**.
3. Hapus isi file `Code.gs` bawaan, lalu tempel isi `apps-script/Code.gs`.
4. Klik **+ → Script**, beri nama `Seed`, lalu tempel isi `apps-script/Seed.gs`.
5. Simpan (Ctrl+S). Pilih fungsi **`setup`** di toolbar, lalu klik **Run**. Izinkan akses saat diminta (klik *Advanced → Go to … (unsafe)*; aman karena skrip ini milik kalian sendiri).
6. Tab baru akan muncul: **Tracker**, **Tugas Tambahan**, **Donatur Tracker** (44 donatur), **Keuangan**, **Pengumuman**, **Notulensi**.
7. `setup()` membuat tab *Keuangan*, *Pengumuman*, *Notulensi*, dan kode acak untuk tiap peran (lihat di Execution log).

## Langkah 2: Deploy sebagai Web App

1. Di Apps Script, klik **Deploy → New deployment**.
2. Pada *Select type* (ikon ⚙), pilih **Web app**.
3. Isi:
   - **Execute as:** *Me*
   - **Who has access:** *Anyone*
4. Klik **Deploy**, lalu salin **Web app URL** (berakhiran `/exec`).

## Langkah 3: Hubungkan halaman

Buka `index.html`, cari baris berikut di bagian `<script>`:

```js
const API_URL='';
```

Tempel URL tadi di antara tanda kutip:

```js
const API_URL='https://script.google.com/macros/s/XXXXXXXX/exec';
```

## Langkah 4: Upload ke GitHub Pages

1. Buat repository baru di GitHub (misalnya `tracker-ramadhan-harisma`), dengan visibilitas **Public**.
2. Upload `index.html`, `README.md`, `.gitignore`, dan `apps-script/Code.gs`. **Jangan upload `Seed.gs`.**
3. Buka **Settings → Pages**, pilih *Source: Deploy from a branch*, branch `main`, folder `/ (root)`, lalu **Save**.
4. Tunggu 1–2 menit. Halaman akan tersedia di `https://<username>.github.io/tracker-ramadhan-harisma/`.

## Fitur tambahan (v4)

- **Bagikan ke WhatsApp**: tiap pengumuman rapat punya tombol kirim ke WA dan salin teks.
- **PJ dan tenggat tugas**: klik ✎ di samping tugas. Tugas yang lewat tenggat atau tinggal 3 hari muncul di kotak "Perlu perhatian".
- **Nota pengeluaran**: bendahara bisa melampirkan foto/PDF nota. File disimpan di Google Drive folder "Nota Tracker Ramadhan HARISMA" (link hanya terlihat oleh pemegang kode).
- **Cetak laporan keuangan**: tombol di bagian Keuangan, bisa disimpan sebagai PDF untuk Report DKM dan LPJ.
- **Absensi rapat**: sekretaris klik nama panitia (hadir → izin → alpa). Jumlah hadir/izin terisi otomatis dan ada rekap kehadiran tiap anggota. Daftar panitia disimpan di sheet "Panitia".
- **Tindak lanjut donatur**: catat petugas, catatan, dan tanggal kontak. Donatur berstatus "Proposal diserahkan"/"Menunggu jawaban" yang lebih dari 7 hari tanpa kabar ditandai "Perlu follow-up".

Fitur nota memakai Google Drive, jadi Apps Script perlu izin Drive (diminta saat menjalankan `setup()`).

## Memakai halaman

- Pengurus klik **Masuk panitia** di menu atas lalu memasukkan kodenya. Kode diingat di browser masing-masing; klik **Keluar** untuk menghapusnya.
- Halaman memuat ulang data otomatis setiap 30 detik.
- Data juga bisa diedit langsung di Google Sheets, misalnya di tab **Donatur Tracker**. Kolom *status* punya dropdown, dan perubahan muncul di web dalam 30 detik.
- **Menambah donatur baru:** tambahkan baris di tab *Donatur Tracker* dengan `id` unik (misalnya `d_baru_1`), lalu isi nama, tim, jenis (`Perusahaan`/`Warga`), keterangan, status, dan nominal.

## Mengubah isi kegiatan, tanggal, atau anggaran

Daftar kegiatan, checklist awal, timeline rapat, dan anggaran ada di bagian atas `<script>` pada `index.html`:

- `TARGET`: tanggal countdown 1 Ramadhan (sesuaikan setelah sidang isbat)
- `P`: daftar kegiatan, tim, tanggal, anggaran, dan checklist awal
- `EV`: urutan kegiatan utama
- `MT`: timeline rapat dan tenggat
- `DANA_AWAL`: dana awal dari DKM

> Jangan mengubah urutan atau menghapus item checklist yang sudah ada; status centangnya disimpan berdasarkan urutan. Untuk menambah item, tambahkan di **akhir** daftar.

## Jika Apps Script diubah

Setelah mengedit `Code.gs`, buka **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**. Dengan cara ini URL tetap sama dan `index.html` tidak perlu diubah.

## Catatan keamanan

- Kode hanya melindungi pengeditan dan daftar donatur. Bagikan tiap kode hanya ke pemegang perannya, dan ganti di Script properties bila bocor.
- Siapa pun yang punya akses edit ke spreadsheet bisa melihat semua data. Atur berbagi spreadsheet seperti biasa.
