# Morii 2.0 — Text Edition (DEV.60)

**Paket:** runtime PWA siap diunggah ke hosting statis atau GitHub Pages.  
**Versi aplikasi:** `2.0.0-dev.60`  
**Service Worker cache:** `morii-v2-shell-71`

Morii adalah aplikasi belajar Bahasa Jepang dengan antarmuka Bahasa Indonesia. Paket ini mempertahankan seluruh alur teks Kanji, Kosakata, Kamus, Dokkai, Settings, progres lokal, backup/restore, audio, dan instalasi PWA. Build ini adalah **Text Edition**: foto Kosakata dan Flashcard berbasis foto belum disertakan.

## Isi pembelajaran

- **Kosakata JLPT N5–N1:** 7.808 entri OpenJLPT v0.3.0; 7.787 pasangan memiliki pengayaan Jitendex JP-ID berstatus draf dan 21 pasangan tetap berada di antrean unmatched untuk pemeriksaan.
- **Kanji:** deck dan 14 pelajaran sumber dipertahankan.
- **Dokkai:** 252 bacaan beserta ilustrasi dan materi evaluasinya dipertahankan.
- **Kamus:** detail Kosakata dan Kanji tetap tersedia, termasuk informasi bacaan Kanji.
- **Progress:** preferensi dan progres belajar disimpan lokal pada perangkat.

Arti, kelas kata, dan contoh yang masih berstatus draf bukan materi editorial yang sudah disahkan. Pemeriksaan manual dan penerimaan pada perangkat nyata tetap diperlukan sebelum menyebut build ini rilis produksi final.

## Perubahan DEV.60

- Logo utama menggunakan karakter `森` putih tanpa garis bawah kuning.
- Logo di kiri atas header menyatu dengan latar tanpa tile, border, atau bayangan.
- Logo di Settings/About tetap memakai tile berbingkai.
- Kamus dalam mode Dokkai selalu menggunakan koleksi, label, daftar, selector pelajaran, dan alur detail Kanji. Perilaku ini tidak lagi bergantung pada deck Flashcard terakhir yang dipakai.
- Selector Kamus Dokkai menampilkan pelajaran Kanji; saat masuk Dokkai, filter dimulai dari Semua Pelajaran. Filter pelajaran Kanji yang valid tetap bisa dipilih.
- Versi aplikasi dan cache Service Worker dinaikkan untuk mencegah shell lama dipakai setelah pembaruan.

## Struktur dan deployment

1. Unggah **seluruh isi folder ini** ke document root hosting HTTPS atau repository GitHub Pages. Jangan hanya mengunggah `index.html`.
2. Pertahankan nama file dan struktur folder, terutama `icons/`, seluruh bundle JavaScript, `manifest.webmanifest`, dan `sw.js`.
3. Buka `index.html` melalui HTTPS. PWA dan Service Worker tidak berjalan dari URL `file://`.
4. Setelah deploy, muat ulang aplikasi. Service Worker baru memakai cache `morii-v2-shell-71`.

`README.md` dan `THIRD-PARTY-NOTICES.md` adalah dokumentasi distribusi; seluruh file aplikasi yang dirujuk oleh HTML, manifest, dan Service Worker tetap berada di paket.

## Atribusi dan lisensi

Baca `THIRD-PARTY-NOTICES.md` sebelum mendistribusikan atau memodifikasi data pihak ketiga. Jangan menghapus atribusi atau mengubah status draf menjadi disetujui tanpa proses editorial dan pemeriksaan lisensi yang sesuai.
