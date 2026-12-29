# Morii 2.0 — Text Edition (DEV.68)

**Paket:** runtime PWA untuk hosting statis atau GitHub Pages.  
**Versi aplikasi:** `2.0.0-dev.68`  
**Service Worker cache:** `morii-v2-shell-79`  
**Tanggal build:** 29 Desember 2026

Morii adalah aplikasi belajar Bahasa Jepang dengan antarmuka Bahasa Indonesia. Paket ini mempertahankan alur Kanji, Kosakata, Kamus, Dokkai, Settings, progres lokal, backup/restore, audio, dan instalasi PWA. Build ini adalah **Text Edition**: foto Kosakata dan Flashcard berbasis foto belum disertakan.

## Perubahan DEV.68

### Warna ujung bawah Android
- Warna dasar ujung paling bawah disamakan persis dengan hasil Color Picker navigation bar tiga tombol Android: `#0B100C`.
- Titik tengah dan transisi bagian atas tetap mengikuti gradasi DEV.67; hanya titik akhir bagian bawah yang dikunci ke warna target.
- Lapisan vignette di bawah dihilangkan agar tidak menggelapkan warna akhir setelah komposit CSS.
- Meta theme-color, manifest PWA, dan background canvas menggunakan `#0B100C`; Service Worker dinaikkan ke `morii-v2-shell-79` untuk memastikan update terambil.

## Perubahan DEV.67

### Warna dasar perangkat dan jarak gulir
- Warna canvas paling bawah, theme color, dan splash background disamakan ke `#0B100C` agar menyatu dengan navigation bar tiga tombol Android; area atas tetap bernuansa hitam-hijau yang sama.
- Padding akhir semua halaman yang dapat digulir dipadatkan dari 104 px menjadi 18 px ditambah safe area. Detail dan reader Dokkai juga mendapat footer yang lebih rapat.
- Awal arti Kamus, gloss Flashcard Kosakata, detail Kamus, dan label antarmuka menggunakan kapital awal yang konsisten.

## Perubahan DEV.66

### Kamus Kosakata
- Label JLPT dan kelas kata dipindahkan ke rail metadata sisi kanan, tepat sebelum chevron, dan diratakan kanan agar satu tepi visual.
- Tinggi tile, batas ukuran huruf, serta skala teks Kosakata disamakan dengan Kamus Kanji.
- Tampilan ringkas memakai satu gloss utama; detail Kamus mempertahankan satu arti utama dan maksimal dua makna tambahan (tiga total).

### Dokkai dan latar
- Halaman detail bacaan menggunakan padding bawah khusus dan margin kartu yang lebih rapat, sehingga ruang kosong di atas navigasi bawah berkurang tanpa mengubah halaman reader/kuis.
- Warna ujung bawah dibuat sedikit lebih gelap menjadi `#111810`; DEV.67 kemudian menyamakan ujung canvas dan metadata perangkat ke warna navigation bar Android `#0B100C`.

## Isi pembelajaran

- **Kosakata JLPT N5–N1:** 7.808 entri OpenJLPT v0.3.0; 7.787 pasangan memiliki pengayaan Jitendex JP-ID berstatus draf dan 21 pasangan tetap berada di antrean unmatched untuk pemeriksaan.
- **Kanji:** deck sumber dan 14 pelajaran dipertahankan.
- **Dokkai:** 252 bacaan, ilustrasi sampul, dan materi evaluasi tetap ada.
- **Kamus:** detail Kosakata dan Kanji tersedia, termasuk bacaan Kanji.
- **Progress:** preferensi dan progres belajar disimpan lokal pada perangkat.

Arti, kelas kata, dan contoh yang masih berstatus draf bukan materi editorial yang sudah disahkan. Pemeriksaan manusia dan penerimaan pada perangkat nyata tetap diperlukan sebelum build disebut rilis produksi final.

## Perubahan DEV.65

### Dokkai dan tampilan
- Tombol Furigana dan Terjemahan di dalam reader mengubah state bacaan sekaligus preferensi Settings. Renderer tidak lagi menimpa pilihan aktif setiap kali halaman bacaan diperbarui.
- Halaman detail Dokkai kembali menampilkan ilustrasi sampul, judul Jepang, judul Indonesia, ringkasan, metadata pelajaran/tingkat/genre/estimasi, sasaran belajar, progres, bookmark, dan tombol Mulai Baca.
- Area latar paling bawah dinaikkan sedikit menjadi `#121913`, hanya dua sampai tiga tingkat warna lebih gelap daripada area tengah `#141B16`, agar lebih menyatu dengan dock Android. Warna tema bagian atas/status bar tetap `#0B100D`.

### Kosakata, Kamus, dan Flashcard
- Permukaan ringkas (kartu dan daftar) menampilkan satu padanan arti utama. Detail Kamus dapat menampilkan maksimal dua padanan tambahan; data sumber tidak dihapus.
- Baris instruksi berulang di atas kontrol Flashcard dihilangkan. Tombol navigasi dan penilaian diperbesar untuk target sentuh yang lebih nyaman.
- Teks penjelasan Indonesia di area Dokkai, Settings, dan detail Kamus menggunakan perataan kiri-kanan.
- Judul kecil Jepang `プロジェクトについて` di bagian About dipaksa tetap satu baris pada layar Android.

### Kuis
- Prompt Kuis Kalimat memakai skala teks paragraf yang lebih kecil agar kalimat tidak memenuhi kartu. Mode soal lain tidak diubah.

### Performa pemuatan Kosakata
- Saat pertama masuk mode Kosakata, katalog dimulai dari tingkat prioritas (default N5) agar halaman bisa digunakan lebih cepat. Tingkat lain dimuat satu per satu saat browser idle dan mode Kosakata berada di depan.
- Bundle besar OpenJLPT/Jitendex tidak lagi dipaksa masuk cache app-shell pada instalasi pertama. Bundle disimpan ke cache setelah diminta oleh loader tingkat yang relevan.
- Pemetaan pasangan kata+bacaan menggunakan indeks `Map`, bukan pemindaian array berulang untuk setiap baris. Pemuatan level diserialkan agar perubahan katalog tidak saling bertabrakan.
- Pemrosesan katalog dan katalog impor memberi kesempatan browser menggambar UI setiap 120 entri. Rendering Flashcard/Kamus tersembunyi dilewati selama pemuatan latar.
- Pembersihan data foto lama Text Edition dilakukan satu kali melalui cursor transaction IndexedDB, bukan menghapus gambar satu per satu pada setiap pembukaan aplikasi.

## Perubahan yang tetap dipertahankan dari build sebelumnya

- **Identitas:** logo `森` putih tanpa garis bawah kuning; logo di header menyatu dengan background; logo Settings/About tetap memakai tile berbingkai.
- **Mode Dokkai:** Kamus selalu memakai koleksi dan tampilan Kanji, tidak mengikuti deck Flashcard Kosakata terakhir.
- **Opening dan mode:** tombol Lewati berupa teks sederhana yang muncul di pertengahan intro; pergantian mode menampilkan transisi nama mode.
- **What's New:** pemberitahuan versi tampil sekali setelah pembaruan versi, bukan setiap kali aplikasi dibuka.
- **Audio:** Volume ambient dan efek suara dapat diatur; nilai bawaan 100%. Migrasi nilai ambient bawaan lama ke 100 dilakukan satu kali dan pilihan manual lain dipertahankan.
- **Kamus:** detail dibuka sebagai sheet parsial, tidak menutupi header dan dock navigasi; baris daftar memakai gutter kiri/kanan simetris.
- **PWA:** tetap installable; progres dan preferensi belajar disimpan lokal.

## Struktur dan deployment

1. Unggah **seluruh isi folder hasil ekstraksi** ke document root hosting HTTPS atau repository GitHub Pages. Jangan hanya mengunggah `index.html`.
2. Pertahankan nama file dan struktur folder, terutama `icons/`, bundle JavaScript, `manifest.webmanifest`, dan `sw.js`.
3. Buka aplikasi melalui HTTPS. PWA dan Service Worker tidak berjalan dari URL `file://`.
4. Setelah deployment, muat ulang aplikasi agar Service Worker `morii-v2-shell-78` aktif. Jika aplikasi masih menampilkan versi lama, tutup aplikasi/PWA lalu buka kembali setelah service worker baru selesai memasang cache.

Paket berisi 32 file: 20 aset app-shell serta bundle data yang dimuat per tingkat sesuai kebutuhan.

## Atribusi dan lisensi

Baca `THIRD-PARTY-NOTICES.md` sebelum mendistribusikan atau memodifikasi data pihak ketiga. Jangan menghapus atribusi atau mengubah status draf menjadi disetujui tanpa proses editorial dan pemeriksaan lisensi yang sesuai.


## DEV.67 — jarak gulir dan warna dasar perangkat

- Ujung bawah canvas memakai `#0B100C`, sesuai warna area tiga tombol Android pada referensi layar. Theme color dan manifest background disamakan; bagian atas tetap sangat dekat dengan warna sebelumnya.
- Padding akhir seluruh halaman scroll dipadatkan dari 104 px menjadi 18 px + safe area; detail dan reader Dokkai diberi ruang akhir khusus yang lebih pendek.
- Awal teks makna Kamus, detail, dan label antarmuka menggunakan kapital awal yang konsisten.
- Cache Service Worker dinaikkan ke `morii-v2-shell-78`.
