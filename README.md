# Aurum Hold'em Solo

Versi single-player Texas Hold'em dengan tampilan kartu hitam/gelap, aksen emas, kredit play-money lokal, dan 3 bot adaptif.

## Cara menjalankan

Tidak perlu Node.js, npm, server, atau install package.

1. Extract ZIP.
2. Buka folder `texas-holdem-solo-gold`.
3. Klik dua kali `index.html`.
4. Pilih **Mulai Single Player**.

## Fitur

- Single player melawan 3 bot.
- Kartu gelap dengan aksen emas.
- Kredit play-money tersimpan di browser lewat localStorage.
- Bot adaptif membaca pola agresi, fold, call, dan check pemain.
- Evaluator kombinasi Texas Hold'em 7 kartu.
- Side pot dasar untuk kondisi all-in.
- Tidak ada multiplayer, tidak ada koneksi jaringan, tidak ada uang asli.

## Catatan

Kredit memakai simbol `$` hanya sebagai play-credit visual. Game ini tidak menyediakan pembelian chip, cash-out, taruhan uang asli, atau koneksi ke layanan eksternal.


Patch v2: kartu bot sekarang tetap tersembunyi sampai showdown, tata letak meja desktop diperlebar, dan border meja tidak lagi menutupi seat atas.

Patch responsive: ukuran meja, kartu, seat, panel, dan tombol mengikuti viewport desktop dengan variabel --ui-scale dan resize handler.
