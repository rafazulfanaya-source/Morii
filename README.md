# Morii 2.0 — Text Edition (DEV.63)

**Paket:** runtime PWA siap diunggah ke hosting statis atau GitHub Pages.  
**Versi aplikasi:** `2.0.0-dev.63`  
**Service Worker cache:** `morii-v2-shell-74`

Morii adalah aplikasi belajar Bahasa Jepang dengan antarmuka Bahasa Indonesia. Paket ini mempertahankan seluruh alur teks Kanji, Kosakata, Kamus, Dokkai, Settings, progres lokal, backup/restore, audio, dan instalasi PWA. Build ini adalah **Text Edition**: foto Kosakata dan Flashcard berbasis foto belum disertakan.

## Isi pembelajaran

- **Kosakata JLPT N5–N1:** 7.808 entri OpenJLPT v0.3.0; 7.787 pasangan memiliki pengayaan Jitendex JP-ID berstatus draf dan 21 pasangan tetap berada di antrean unmatched untuk pemeriksaan.
- **Kanji:** deck dan 14 pelajaran sumber dipertahankan.
- **Dokkai:** 252 bacaan beserta ilustrasi dan materi evaluasinya dipertahankan.
- **Kamus:** detail Kosakata dan Kanji tetap tersedia, termasuk informasi bacaan Kanji.
- **Progress:** preferensi dan progres belajar disimpan lokal pada perangkat.

Arti, kelas kata, dan contoh yang masih berstatus draf bukan materi editorial yang sudah disahkan. Pemeriksaan manual dan penerimaan pada perangkat nyata tetap diperlukan sebelum menyebut build ini rilis produksi final.

## Perubahan DEV.63

- Mode Kuis Kalimat kembali berfungsi dengan kumpulan template kalimat; Campuran juga dapat memilih variasi Kalimat tanpa menyebabkan kegagalan.
- Renderer detail Dokkai diselaraskan dengan markup yang benar-benar ada di halaman. Judul Jepang, judul Indonesia, ringkasan, metadata, progres, bookmark, dan tombol mulai membaca kembali terisi.
- Tombol Furigana dan Terjemahan pada halaman bacaan kini mengelola status reader secara langsung dan menyimpan perubahan ke preferensi Settings tanpa ditimpa oleh state lama.
- Kartu Flashcard dan kontrol sebelumnya terlalu kecil di layar ponsel. Ukuran kartu, tombol navigasi kartu, serta tombol penilaian diperbesar; halaman tetap dikunci tanpa scroll vertikal. Tombol bantuan tanda tanya dihapus dari tampilan.
- Lapisan latar paling bawah kini berakhir pada hitam murni agar menyatu dengan area navigasi tiga tombol Android. Warna tema atas/status bar tetap Subtle Forest; background splash PWA menggunakan hitam.

## Perubahan DEV.62

- Logo utama menggunakan karakter `森` putih tanpa garis bawah kuning.
- Logo di kiri atas header menyatu dengan latar tanpa tile, border, atau bayangan.
- Logo di Settings/About tetap memakai tile berbingkai.
- Kamus dalam mode Dokkai selalu menggunakan koleksi, label, daftar, selector pelajaran, dan alur detail Kanji. Perilaku ini tidak lagi bergantung pada deck Flashcard terakhir yang dipakai.
- Selector Kamus Dokkai menampilkan pelajaran Kanji; saat masuk Dokkai, filter dimulai dari Semua Pelajaran. Filter pelajaran Kanji yang valid tetap bisa dipilih.
- Versi aplikasi dan cache Service Worker dinaikkan untuk mencegah shell lama dipakai setelah pembaruan.

- Latar dasar memakai gradasi Mofira: hitam murni di tepi atas/bawah dengan transisi lembut ke charcoal/Subtle Forest di tengah; permukaan kartu dan panel tetap tidak berubah.

## Polishing UI DEV.62 (dipertahankan di DEV.63)

- Latar halaman dan intro memakai gradasi charcoal/Subtle Forest yang sama. Pada DEV.63, titik paling bawah dikembalikan ke hitam murni untuk menyesuaikan warna navigation bar Android; theme color di atas tetap `#0B100D`.
- Flashcard dan Kuis terkunci pada viewport seperti mode Kuis; kartu, kontrol, dan jarak bawah dipadatkan agar berakhir dekat dock navigasi.
- Panel pilihan mode pada Kuis dirapatkan; pada layar normal/besar, prompt dan target jawaban sedikit diperbesar.
- Gutter kiri/kanan baris Kamus dibuat simetris; chevron diposisikan ke tepi kanan dengan gutter yang konsisten.
- Detail Kamus menjadi sheet tinggi parsial (maksimum 68dvh), menyisakan header aplikasi dan dock navigasi terlihat.
- Intro tidak lagi menyediakan tombol skip mencolok. Teks “Lewati” muncul di pertengahan animasi; perpindahan Kanji/Kosakata/Dokkai mendapat transisi singkat dengan label mode saja.
- Pengaturan Volume ambient dan Volume efek suara dapat diubah. Keduanya memiliki nilai default 100; migrasi satu kali menaikkan nilai default ambient lama 40/50 ke 100 dan menjaga pilihan manual lain.
- Popup What's New tetap mengikuti versi: sekali setelah pembaruan, bukan setiap kali aplikasi dibuka.

## Struktur dan deployment

1. Unggah **seluruh isi folder ini** ke document root hosting HTTPS atau repository GitHub Pages. Jangan hanya mengunggah `index.html`.
2. Pertahankan nama file dan struktur folder, terutama `icons/`, seluruh bundle JavaScript, `manifest.webmanifest`, dan `sw.js`.
3. Buka `index.html` melalui HTTPS. PWA dan Service Worker tidak berjalan dari URL `file://`.
4. Setelah deploy, muat ulang aplikasi. Service Worker baru memakai cache `morii-v2-shell-74`.

`README.md` dan `THIRD-PARTY-NOTICES.md` adalah dokumentasi distribusi; seluruh file aplikasi yang dirujuk oleh HTML, manifest, dan Service Worker tetap berada di paket.

## Atribusi dan lisensi

Baca `THIRD-PARTY-NOTICES.md` sebelum mendistribusikan atau memodifikasi data pihak ketiga. Jangan menghapus atribusi atau mengubah status draf menjadi disetujui tanpa proses editorial dan pemeriksaan lisensi yang sesuai.
