# Pemberitahuan Sumber Data Pihak Ketiga — Morii Text Edition DEV.63

Tanggal status: 29 Desember 2026.

## Ruang lingkup edisi teks

Foto Kosakata, pencarian kandidat foto, kurasi foto Kosakata, dan pengunduhan paket foto Kosakata dihentikan dan tidak disertakan dalam edisi ini. Daftar Kosakata dan Flashcard menggunakan teks. Ilustrasi sampul Dokkai, ikon aplikasi, serta fitur gambar pada detail Kamus Kanji yang sudah ada dipertahankan.

## OpenJLPT v0.3.0

Katalog kosakata, Kanji, dan tata bahasa menggunakan [OpenJLPT v0.3.0](https://github.com/evanclan/OpenJLPT), lisensi [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Katalog JLPT merupakan klasifikasi komunitas/referensi, bukan daftar kosakata resmi yang diterbitkan penyelenggara JLPT. Data runtime memuat 7.808 pasangan kosakata-bacaan dari lima tingkat: N5 674, N4 630, N3 1.658, N2 1.776, dan N1 3.070. Dataset runtime disimpan sekali dalam bundle JavaScript per level; salinan JSON duplikat tidak disertakan dalam paket produksi.

## Jitendex JP-ID, JMdict, dan EDRDG

Draf arti Indonesia, rincian sense, POS, catatan penggunaan, bentuk tertulis alternatif, dan contoh dipadankan dari [Jitendex JP-ID](https://github.com/philiaspaceai/jitendex-jp-id), berbasis Jitendex JP–EN © Stephen Kraus serta [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html) © Electronic Dictionary Research and Development Group (EDRDG). Data terkait didistribusikan di bawah [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Padanan utama menggunakan identitas JMdict + bacaan; bentuk sumber OpenJLPT dipertahankan. Alias/redirect tidak disamakan dengan padanan yang telah disetujui.

Terjemahan Indonesia dari Jitendex dalam aplikasi tetap merupakan draf yang perlu pemeriksaan manusia. Pencocokan data tidak otomatis menyetujui arti, POS, contoh, atau status editorial. Dari katalog OpenJLPT, 7.787 pasangan memiliki draf padanan Jitendex dan 21 pasangan tetap berada dalam antrean unmatched.

## KANJIDIC2 / EDRDG

Referensi bacaan karakter Jepang berasal dari [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project), © EDRDG, lisensi [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Paket runtime memuat 12.792 catatan karakter yang digunakan untuk referensi Onyomi/Kunyomi dan pemeriksaan bacaan; bukan keseluruhan berkas sumber XML.

## Tatoeba

Contoh kalimat mempertahankan ID sumber, URL kalimat, atribusi, dan metadata lisensi per rekaman. Metadata sumber menyatakan [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/). Terjemahan Indonesia dan Furigana usulan tetap berstatus draf; usulan Furigana tidak mengubah kalimat Jepang sumber. Contoh kalimat ditampilkan di detail Kamus, bukan di Flashcard Kosakata.

## Dokkai reading reference lexicon

`morii-dokkai-reading-lexicon.js` memuat pasangan kata-bacaan Jepang utuh dari Jitendex JP-ID/JMdict (CC BY-SA 4.0) dan contoh ber-Furigana OpenJLPT v0.3.0 (CC BY-SA 4.0). Tambahan OpenJLPT hanya mencakup headword ber-Kanji dengan satu bacaan unik yang sama di seluruh contoh sumber; 19 bentuk yang memiliki bacaan berbeda dikeluarkan. Renderer mengutamakan kecocokan kata utuh terpanjang agar kata majemuk tidak terpecah menjadi ruby per karakter. Referensi ini membantu tampilan Furigana dan bukan pengganti proofreading.

## Draf editorial OpenJLPT unmatched

`morii-unmatched-editorial-drafts.js` memuat 19 draf arti/POS Indonesia dari gloss OpenJLPT dan konteks untuk 21 pasangan yang tidak memiliki padanan Jitendex exact. Dua pasangan yang memiliki konflik antara ejaan/bacaan, gloss, dan contoh sengaja tidak diberi arti/POS final. Draf tersebut tidak dianggap sebagai match Jitendex dan belum disetujui manusia.

## Data materi dan batas editorial

- OpenJLPT v0.3.0: 7.808 pasangan kata-bacaan unik tanpa duplikasi exact lintas level.
- Jitendex JP-ID: 7.787 draf padanan; 21 pasangan belum mempunyai padanan exact. Sebagian padanan kanonis/alias tetap memerlukan perhatian editor.
- Kumpulan pengayaan mencakup 10.024 contoh Jepang–Indonesia berterjemahan dengan atribusi sumber.
- Sebanyak 4.149 rekaman contoh memiliki markup Furigana sumber yang lolos pemeriksaan struktur. Usulan Furigana otomatis yang tersedia tetap memerlukan pemeriksaan manusia.
- Kosakata Lesson 1–45: 1.349 rekaman, 1.343 pasangan unik; 658 exact matches ditautkan sebagai kandidat arti ke entri JLPT yang telah ada dan 685 tetap menjadi antrean manual. Tidak ada fuzzy import atau duplikasi baru.
- Dokkai: 252 bacaan, 4.116 paragraf, dan 1.260 soal. Audit struktur Furigana menemukan nol Kanji tanpa anotasi pada output renderer; ini bukan pengganti proofreading bahasa penuh.

## Flashcard Kosakata

Flashcard Kosakata menggunakan format teks biasa. Sisi depan menampilkan bentuk kata Jepang; sisi belakang menampilkan bacaan, arti Indonesia, dan kelas kata. Contoh kalimat tidak ditampilkan pada Flashcard dan tetap tersedia di detail Kamus. Status draf arti atau kelas kata ditandai sebagai belum diverifikasi. Tidak ada foto kosakata yang didistribusikan dalam edisi ini.

## Distribusi DEV.57

Daftar Kosakata dan Kamus memakai tile yang menyesuaikan panjang kata dalam satu baris. Tile Kanji mempertahankan ukuran dasar 72 px; Kosakata memakai 64 px. Bacaan/furigana tampil di kolom kanan meskipun headword tidak memiliki Kanji. Status review tetap tersimpan dalam metadata, sedangkan label editorial tidak ditampilkan pada tampilan belajar normal. Navigasi bawah mengikuti lebar area konten.

Katalog OpenJLPT dan overlay Jitendex dimuat langsung dari bundle JavaScript per tingkat dan diprecache oleh Service Worker. Paket produksi tidak menyertakan salinan JSON identik yang sebelumnya berada di `data/openjlpt/` dan `data/jitendex/`; konten sumber serta atribusi dataset tidak berubah.


## Perubahan tampilan DEV.57

Detail Kamus Kosakata dan Kanji memakai tipografi serta jarak yang lebih ringkas dan seragam. Tampilan contoh memilih Furigana kata utuh dengan prioritas kecocokan terpanjang dari referensi sumber yang tidak ambigu. Label kelas kata utama ditampilkan satu saja; metadata penuh tetap dipertahankan dalam data. Navigasi bawah diselaraskan dengan lebar konten.
