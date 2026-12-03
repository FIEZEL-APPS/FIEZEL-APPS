/**
 * FIEZEL m025-115 - set ikon duotone milik FIEZEL sendiri.
 *
 * Brief redesign OWNER, bagian 4: "Ganti seluruh ikon generik (bottom nav, ikon modul
 * Grammar/Vocab/Reading) dari outline system-icon menjadi satu set ikon custom duotone
 * yang konsisten: garis + isian warna aksen, sudut membulat, terasa dirancang khusus
 * untuk FIEZEL - bukan dari icon library umum. Ini salah satu titik ungkit termurah untuk
 * mengubah kesan dari 'template' menjadi 'eksklusif' - prioritaskan."
 *
 * Aturan gambar, dipegang seluruh set supaya terbaca satu keluarga:
 *   - kanvas 24x24, semua bentuk hidup di dalam kotak 3..21 (tidak menyentuh tepi);
 *   - SATU bidang pastel (.fz-fill) per ikon, sisanya garis coklat (.fz-line);
 *   - tebal garis 1,7 dan seluruh ujung membulat - inilah yang membuat set ini terbaca
 *     hangat, bukan teknis;
 *   - tidak ada warna yang dipaku di dalam SVG. Warnanya datang dari CSS
 *     (--fz-i-fill / --fz-i-line), jadi ikon aktif di tab bar cukup ganti dua variabel,
 *     dan mode gelap ikut sendiri.
 *
 * Lucide TIDAK dilepas: ia masih dipakai untuk ikon sekali-pakai di dalam layar (panah,
 * centang, ikon pengaturan). Yang pindah ke set ini adalah kroma yang dilihat murid tiap
 * hari - tab bar, kartu modul, kartu skill, dan wajah pembimbing.
 */
(function (global) {
  'use strict';

  var ICONS = {
    /**
     * m025-128 PAW - maskot pembimbing FIEZEL. Arah 02, dipilih OWNER dari lima arah.
     *
     * KENAPA BENTUKNYA BEGINI. Keempat jarinya bukan bulatan melainkan balok bersudut
     * bulat dengan tinggi berbeda - bentuk yang sudah ada di logotype FIEZEL sendiri (dua
     * balok emas di antara hurufnya, yang juga jadi ikon "Tanya FIEZEL" di topbar). Itulah
     * klaim otentisitas yang diminta brief A.3: bentuknya tidak dipinjam dari icon library
     * mana pun, ia diambil dari wordmark FIEZEL. Sebagai bonus ia terbaca sebagai gelombang
     * suara naik - Listening dan Speaking - tanpa satu elemen tambahan.
     *
     * KENAPA PEKAT, BUKAN DUOTONE seperti ikon lain di berkas ini. PAW bukan ikon UI, ia
     * MARKA - sekelas wordmark, bukan sekelas tombol. Lagi pula bidangnya duduk di atas
     * lingkaran --yellow, dan .fz-fill default-nya juga --yellow: duotone di sini berarti
     * bantalannya hilang. Warnanya tetap tidak dipaku; ia mengikuti --fz-i-line.
     *
     * Tiap balok punya kelasnya sendiri karena sistem gerak per-halaman (style.css,
     * "PAW - gerak per halaman") menggerakkannya satu per satu.
     */
    paw: '<g class="fz-paw-sparks" aria-hidden="true">' +
      /* m025-129: dua belas partikel. Titik cx/cy tiap partikel BUKAN acak - ia simpul
         bentuk PAW itu sendiri (ujung tiap balok, dan enam titik keliling bantalan).
         Itulah kenapa mereka bisa "membentuk" marka: mereka memang sudah berdiri di
         tempat marka akan muncul, dan yang dianimasikan justru perjalanan MENJAUH lalu
         KEMBALI. Menganimasikan arah sebaliknya - lahir acak lalu dicari tempatnya -
         akan meleset satu-dua piksel pada tiap partikel dan terlihat seperti kotoran.
         --sx/--sy arah lontarnya, --sd giliran berangkatnya. */
      '<circle class="fz-paw-spark" cx="6.15" cy="9.8" r="1.05" style="--sx:-5.29px;--sy:-3.61px;--sd:0s"/>' +
      '<circle class="fz-paw-spark" cx="10.45" cy="8.6" r="1.05" style="--sx:-2.94px;--sy:-7.66px;--sd:.028s"/>' +
      '<circle class="fz-paw-spark" cx="14.75" cy="7.75" r="1.05" style="--sx:3.16px;--sy:-9.49px;--sd:.056s"/>' +
      '<circle class="fz-paw-spark" cx="19.05" cy="9.15" r="1.05" style="--sx:5.75px;--sy:-4.5px;--sd:.084s"/>' +
      '<circle class="fz-paw-spark" cx="8.4" cy="17.2" r="1.05" style="--sx:-7.4px;--sy:5.29px;--sd:.112s"/>' +
      '<circle class="fz-paw-spark" cx="12.6" cy="14.9" r="1.05" style="--sx:0px;--sy:6.4px;--sd:.14s"/>' +
      '<circle class="fz-paw-spark" cx="16.8" cy="17.2" r="1.05" style="--sx:6.67px;--sy:4.77px;--sd:.168s"/>' +
      '<circle class="fz-paw-spark" cx="12.6" cy="20.6" r="1.05" style="--sx:0px;--sy:10px;--sd:.196s"/>' +
      '<circle class="fz-paw-spark" cx="9.9" cy="19.9" r="1.05" style="--sx:-3.13px;--sy:6.6px;--sd:.224s"/>' +
      '<circle class="fz-paw-spark" cx="15.3" cy="19.9" r="1.05" style="--sx:3.9px;--sy:8.22px;--sd:.252s"/>' +
      '<circle class="fz-paw-spark" cx="7.3" cy="15.6" r="1.05" style="--sx:-6.19px;--sy:1.63px;--sd:.28s"/>' +
      '<circle class="fz-paw-spark" cx="17.9" cy="15.6" r="1.05" style="--sx:7.93px;--sy:2.09px;--sd:.308s"/>' +
      '</g>' +
      '<g class="fz-paw">' +
      '<rect class="fz-paw-bar" x="4.6" y="7.5" width="3.1" height="4.6" rx="1.55"/>' +
      '<rect class="fz-paw-bar" x="8.9" y="5.1" width="3.1" height="7" rx="1.55"/>' +
      '<rect class="fz-paw-bar" x="13.2" y="3.4" width="3.1" height="8.7" rx="1.55"/>' +
      '<rect class="fz-paw-bar" x="17.5" y="6.2" width="3.1" height="5.9" rx="1.55"/>' +
      '<path class="fz-paw-pad" d="M12.6 14c3.5 0 5.9 1.9 5.9 4.1 0 2-2 3.4-5.9 3.4s-5.9-1.4-5.9-3.4c0-2.2 2.4-4.1 5.9-4.1Z"/>' +
      '</g>',
    /* Tab bar.
       m025-129: kelima ikon ini digambar ULANG. OWNER: "icon taskbarnya terlalu jadul
       kurang modern dan eye catching."

       Ia benar, dan sebabnya bisa disebut: versi sebelumnya garis tipis 1,7 dengan satu
       bidang pastel kecil di belakangnya. Bahasa itu - outline tipis, bidang malu-malu -
       memang bahasa ikon 2020, dan pada 24 px di atas kapsul kuning ia nyaris tidak
       punya berat sama sekali.

       Yang berubah: BIDANG jadi bentuk utamanya, garis tinggal menegaskan tepi. Siluetnya
       dibuat lebih gemuk dan lubangnya lebih besar supaya tetap terbaca saat mengecil.
       Ini bahasa ikon yang dipakai aplikasi belajar yang jadi acuan brief (Duolingo), dan
       ia jauh lebih tahan di ukuran kecil daripada garis tipis.

       Aturan keluarga tetap: kanvas 24x24, isi di dalam kotak 3..21, satu bidang per
       ikon, sudut membulat, tidak ada warna yang dipaku. */
    /* m025-266: dua ikon tab bar baru. Kelima ikon nav harus terbaca SATU keluarga pada
       24 px: siluet bidang yang sebanding, satu detail garis, tidak ada yang lebih ramai
       sendiri. `skills` (lima batang tipis) dan `map` (lipatan + dua garis) melanggar
       itu - yang satu terlalu ringan, yang lain terlalu ramai - jadi tab Latihan dan
       Progres pindah ke dua ikon ini. Keduanya TETAP tersedia untuk kartu di dalam layar. */
    practice: '<circle class="fz-fill" cx="12" cy="12" r="8.5" opacity="0.16"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="8.5"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="5.2"/>' +
      '<circle class="fz-fill" cx="12" cy="12" r="2.2"/>',
    test: '<rect class="fz-fill" x="4.5" y="3.5" width="15" height="17" rx="3" opacity="0.18"/>' +
      '<rect class="fz-line" x="4.5" y="3.5" width="15" height="17" rx="3"/>' +
      '<path class="fz-line" d="M8.5 8.5h7M8.5 12h4.2M9 16l1.8 1.8L15.5 13"/>',
    progress: '<rect class="fz-fill" x="15.5" y="5.5" width="3.5" height="13.5" rx="1.5" opacity="0.26"/>' +
      '<rect class="fz-line" x="5" y="13" width="3.5" height="6" rx="1.5"/>' +
      '<rect class="fz-line" x="10.25" y="9.5" width="3.5" height="9.5" rx="1.5"/>' +
      '<rect class="fz-line" x="15.5" y="5.5" width="3.5" height="13.5" rx="1.5"/>',
    home: '<path class="fz-fill" d="M12 3.8 20.5 10.5v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-8.5z" opacity="0.12"/>' +
      '<path class="fz-line" d="M3.5 10.5 12 3.8l8.5 6.7v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>' +
      '<path class="fz-line" d="M9.5 21v-5.5a1.5 1.5 0 0 1 1.5-1.5h2a1.5 1.5 0 0 1 1.5 1.5V21"/>',
    vocab: '<rect class="fz-fill" x="4.5" y="6" width="12.5" height="14" rx="3" opacity="0.22"/>' +
      '<path class="fz-line" d="M8 6V5a2.5 2.5 0 0 1 2.5-2.5h6A2.5 2.5 0 0 1 19 5v10.5a2.5 2.5 0 0 1-2.5 2.5H17"/>' +
      '<rect class="fz-line" x="4.5" y="6" width="12.5" height="14" rx="3"/>' +
      '<path class="fz-line" d="M7.8 11h6M7.8 14.5h4"/>',
    grammar: '<path class="fz-fill" d="M6 3.9h12a3.3 3.3 0 0 1 3.3 3.3v6.2a3.3 3.3 0 0 1-3.3 3.3h-4.6L8.5 20.4v-3.7H6a3.3 3.3 0 0 1-3.3-3.3V7.2A3.3 3.3 0 0 1 6 3.9Z"/>' +
      '<path class="fz-line" d="M6 3.9h12a3.3 3.3 0 0 1 3.3 3.3v6.2a3.3 3.3 0 0 1-3.3 3.3h-4.6L8.5 20.4v-3.7H6a3.3 3.3 0 0 1-3.3-3.3V7.2A3.3 3.3 0 0 1 6 3.9Z"/>' +
      '<path class="fz-line" d="M7.6 8.9h8.8M7.6 12.3h5.4"/>',
    reading: '<path class="fz-fill" d="M12 6.6C10 4.9 7.6 4.2 3.6 4.2v13.2c4 0 6.4.7 8.4 2.4 2-1.7 4.4-2.4 8.4-2.4V4.2c-4 0-6.4.7-8.4 2.4Z"/>' +
      '<path class="fz-line" d="M12 6.6C10 4.9 7.6 4.2 3.6 4.2v13.2c4 0 6.4.7 8.4 2.4 2-1.7 4.4-2.4 8.4-2.4V4.2c-4 0-6.4.7-8.4 2.4Z"/>' +
      '<path class="fz-line" d="M12 6.6v13.2"/>',
    map: '<path class="fz-fill" d="M8.9 3.9 15.1 6.4l5.3-2.2v12.6l-5.3 2.2-6.2-2.5-5.3 2.2V6.1z"/>' +
      '<path class="fz-line" d="M8.9 3.9 15.1 6.4l5.3-2.2v12.6l-5.3 2.2-6.2-2.5-5.3 2.2V6.1z"/>' +
      '<path class="fz-line" d="M8.9 3.9v14.6M15.1 6.4V21"/>',
    /* Empat skill inti tes */
    listening: '<rect class="fz-fill" x="4" y="12" width="4" height="6.5" rx="2" opacity="0.24"/>' +
      '<rect class="fz-fill" x="16" y="12" width="4" height="6.5" rx="2" opacity="0.24"/>' +
      '<path class="fz-line" d="M4.5 13.5V12a7.5 7.5 0 0 1 15 0v1.5"/>' +
      '<rect class="fz-line" x="4" y="12" width="4" height="6.5" rx="2"/>' +
      '<rect class="fz-line" x="16" y="12" width="4" height="6.5" rx="2"/>',
    speaking: '<rect class="fz-fill" x="9.4" y="3.6" width="5.2" height="9.4" rx="2.6"/>' +
      '<rect class="fz-line" x="9.4" y="3.6" width="5.2" height="9.4" rx="2.6"/>' +
      '<path class="fz-line" d="M6.4 11.4a5.6 5.6 0 0 0 11.2 0M12 17v3.2M9.4 20.2h5.2"/>',
    kaiwa_mic: '<rect class="fz-fill" x="3.2" y="6.8" width="11.8" height="10.4" rx="2.8" opacity="0.24"/>' +
      '<rect class="fz-line" x="3.2" y="6.8" width="11.8" height="10.4" rx="2.8"/>' +
      '<path class="fz-fill" d="M16.2 10.3 20 7.9c.5-.3 1 .1 1 .7v6.8c0 .6-.5 1-1 .7l-3.8-2.4z" opacity="0.24"/>' +
      '<path class="fz-line" d="M16.2 10.3 20 7.9c.5-.3 1 .1 1 .7v6.8c0 .6-.5 1-1 .7l-3.8-2.4z"/>',
    reading_skill: '<path class="fz-fill" d="M5.4 5.6h6.6v12.9c-1.6-1.1-3.4-1.6-6.6-1.6z"/>' +
      '<path class="fz-line" d="M12 7.4C10.4 6.1 8.6 5.6 5.4 5.6a.9.9 0 0 0-.9.9v9.6c0 .5.4.9.9.9 3.1 0 4.9.5 6.6 1.6 1.7-1.1 3.5-1.6 6.6-1.6.5 0 .9-.4.9-.9V6.5a.9.9 0 0 0-.9-.9c-3.2 0-5 .5-6.6 1.8z"/>' +
      '<path class="fz-line" d="M12 7.4v11.6"/>',
    writing: '<path class="fz-fill" d="m13.4 6.2 4.4 4.4-7.6 7.6-4.4.9.9-4.4z"/>' +
      '<path class="fz-line" d="m14.6 5 4.4 4.4M13.4 6.2l4.4 4.4-7.6 7.6-4.4.9.9-4.4z"/>' +
      '<path class="fz-line" d="M4.6 20.4h7.2"/>',
    /* Modul pendukung */
    library: '<path class="fz-fill" d="M5.4 6h4v13h-4zM11 6h3.4v13H11z"/>' +
      '<path class="fz-line" d="M5.4 6.9c0-.5.4-.9.9-.9h2.2c.5 0 .9.4.9.9v11.2c0 .5-.4.9-.9.9H6.3a.9.9 0 0 1-.9-.9z"/>' +
      '<path class="fz-line" d="M11 6.9c0-.5.4-.9.9-.9h1.6c.5 0 .9.4.9.9v11.2c0 .5-.4.9-.9.9h-1.6a.9.9 0 0 1-.9-.9z"/>' +
      '<path class="fz-line" d="m16.4 7.6 1.7-.4c.5-.1 1 .2 1.1.7l2 9.6c.1.5-.2 1-.7 1.1l-1.4.3"/>',
    classroom: '<rect class="fz-fill" x="3.5" y="4" width="17" height="11.5" rx="2" opacity="0.16"/>' +
      '<rect class="fz-line" x="3.5" y="4" width="17" height="11.5" rx="2"/>' +
      '<line class="fz-line" x1="6.8" y1="8" x2="13.2" y2="8"/>' +
      '<line class="fz-line" x1="6.8" y1="11.5" x2="10.8" y2="11.5"/>' +
      '<path class="fz-line" d="M7 15.5v4.5M17 15.5v4.5M9.5 20h5"/>',
    skills: '<path class="fz-fill" d="M6 10h2.2v4H6zM10.9 7.4h2.2v9.2h-2.2zM15.8 9h2.2v6h-2.2z"/>' +
      '<path class="fz-line" d="M6.9 9.4v5.2M12 6.6v10.8M17.1 8.4v7.2M3.6 11.2v1.6M20.4 11.2v1.6"/>',
    settings: '<path class="fz-fill" d="M4.2 7.2h15.6v2.4H4.2zM4.2 14.4h15.6v2.4H4.2z"/>' +
      '<path class="fz-line" d="M3.6 8.4h16.8M3.6 15.6h16.8"/>' +
      '<circle class="fz-line" cx="9.2" cy="8.4" r="2.3"/>' +
      '<circle class="fz-line" cx="15" cy="15.6" r="2.3"/>',
    coach: '<rect class="fz-fill" x="4.2" y="4.6" width="15.6" height="14.4" rx="5"/>' +
      '<rect class="fz-line" x="4.2" y="4.6" width="15.6" height="14.4" rx="5"/>' +
      '<path class="fz-line" d="M9.2 11.4v1.4M14.8 11.4v1.4M10.2 15.4c1.1.9 2.5.9 3.6 0"/>' +
      '<path class="fz-line" d="m18.6 3.2.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/>',
    flame: '<path class="fz-fill" d="M12 3.8c3.4 3 5 5.3 5 7.9a5 5 0 0 1-10 0c0-1.5.6-2.9 1.8-4.4.5 1 .9 1.6 1.6 2 .2-2.1.7-3.9 1.6-5.5z"/>' +
      '<path class="fz-line" d="M12 3.8c3.4 3 5 5.3 5 7.9a5 5 0 0 1-10 0c0-1.5.6-2.9 1.8-4.4.5 1 .9 1.6 1.6 2 .2-2.1.7-3.9 1.6-5.5z"/>' +
      '<path class="fz-line" d="M12 12.6c1.2 1 1.8 1.9 1.8 2.8a1.8 1.8 0 0 1-3.6 0c0-.9.6-1.8 1.8-2.8z"/>',
    profile: '<polygon class="fz-fill" points="12,2.8 19.5,7.1 19.5,16.9 12,21.2 4.5,16.9 4.5,7.1" opacity="0.15"/>' +
      '<polygon class="fz-line" points="12,2.8 19.5,7.1 19.5,16.9 12,21.2 4.5,16.9 4.5,7.1"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="3.2"/>',
    scholarship: '<path class="fz-fill" d="M12 4.4 20.6 8.8 12 13.2 3.4 8.8Z" opacity="0.16"/>' +
      '<path class="fz-line" d="M12 4.4 20.6 8.8 12 13.2 3.4 8.8Z"/>' +
      '<path class="fz-line" d="M6.6 10.8v4.8c0 1.8 2.4 3.2 5.4 3.2s5.4-1.4 5.4-3.2v-4.8"/>' +
      '<path class="fz-line" d="M20.4 9v5.4"/>',
    game: '<rect class="fz-fill" x="3.5" y="7" width="17" height="10" rx="5" opacity="0.16"/>' +
      '<rect class="fz-line" x="3.5" y="7" width="17" height="10" rx="5"/>' +
      '<path class="fz-line" d="M7 12h4M9 10v4"/>' +
      '<circle class="fz-fill" cx="15.5" cy="10.5" r="1.1"/>' +
      '<circle class="fz-fill" cx="17.5" cy="13" r="1.1"/>',
    /* Exclusive Bespoke Duotone Emblem & Control Suite (Zero OS Emoji Standard) */
    gem: '<polygon class="fz-fill" points="6.5,4.2 17.5,4.2 21,9.5 12,20.4 3,9.5" opacity="0.24"/>' +
      '<polygon class="fz-line" points="6.5,4.2 17.5,4.2 21,9.5 12,20.4 3,9.5"/>' +
      '<path class="fz-line" d="M3 9.5h18M8.8 4.2 7.2 9.5 12 20.4l4.8-10.9-1.6-5.3"/>',
    compass: '<circle class="fz-fill" cx="12" cy="12" r="8.6" opacity="0.18"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="8.6"/>' +
      '<polygon class="fz-fill" points="15.8,8.2 13.5,13.5 8.2,15.8 10.5,10.5" opacity="0.34"/>' +
      '<polygon class="fz-line" points="15.8,8.2 13.5,13.5 8.2,15.8 10.5,10.5"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="1.1"/>',
    sprout: '<path class="fz-fill" d="M12 13.5c0-4.2 3-6.8 6.8-6.8 0 3.8-2.6 6.8-6.8 6.8ZM12 14.5c-3.5 0-6-2.3-6-5.8 3.5 0 6 2.3 6 5.8Z" opacity="0.24"/>' +
      '<path class="fz-line" d="M12 19.8v-8.5"/>' +
      '<path class="fz-line" d="M12 13.5c0-4.2 3-6.8 6.8-6.8 0 3.8-2.6 6.8-6.8 6.8Z"/>' +
      '<path class="fz-line" d="M12 14.5c-3.5 0-6-2.3-6-5.8 3.5 0 6 2.3 6 5.8Z"/>' +
      '<path class="fz-line" d="M7.8 19.8h8.4"/>',
    rocket: '<path class="fz-fill" d="M14.8 4.4c2.6-.4 4.4 0 4.8.4.4.4.8 2.2.4 4.8-.6 3.5-3.2 6.3-6.5 7.7L8.9 12.7c1.4-3.3 4.2-5.9 7.7-6.5Z" opacity="0.22"/>' +
      '<path class="fz-line" d="M14.2 4.5c2.8-.5 4.8-.1 5.2.3.4.4.8 2.4.3 5.2-.6 3.5-3.2 6.3-6.5 7.7l-4.9-4.9c1.4-3.3 4.2-5.9 5.9-8.3Z"/>' +
      '<circle class="fz-line" cx="14.5" cy="9.5" r="1.7"/>' +
      '<path class="fz-line" d="M8.3 12.8 5.2 13.6l-.8 2.4 3.4.4M11.2 15.7l-.8 3.1 2.4-.8M5.4 18.6c1-1 2.2-1.4 3.4-1.2"/>',
    trophy: '<path class="fz-fill" d="M7.2 4.5h9.6v5.2a4.8 4.8 0 0 1-9.6 0Z" opacity="0.24"/>' +
      '<path class="fz-line" d="M7.2 4.5h9.6v5.2a4.8 4.8 0 0 1-9.6 0Z"/>' +
      '<path class="fz-line" d="M7.2 6.2H4.8a1.8 1.8 0 0 0 0 3.6h2.4M16.8 6.2h2.4a1.8 1.8 0 0 1 0 3.6h-2.4"/>' +
      '<path class="fz-line" d="M12 14.5v4.3M8.4 19.6h7.2"/>',
    target: '<circle class="fz-fill" cx="12" cy="12" r="8.2" opacity="0.16"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="8.2"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="4.5"/>' +
      '<circle class="fz-fill" cx="12" cy="12" r="1.8"/>' +
      '<path class="fz-line" d="m15.2 8.8 4.3-4.3M16.8 4.5h2.7v2.7"/>',
    mochi_duo: '<path class="fz-fill" d="M6.2 12.8c0-3.4 2.5-5.8 5.8-5.8s5.8 2.4 5.8 5.8c0 3-2.3 5-5.8 5s-5.8-2-5.8-5Z" opacity="0.22"/>' +
      '<path class="fz-line" d="M7.4 8.2 6.4 5.1l3.1 1.3M16.6 8.2l1-3.1-3.1 1.3"/>' +
      '<path class="fz-line" d="M6.2 12.8c0-3.4 2.5-5.8 5.8-5.8s5.8 2.4 5.8 5.8c0 3-2.3 5-5.8 5s-5.8-2-5.8-5Z"/>' +
      '<circle class="fz-line" cx="9.8" cy="12.5" r="0.8"/><circle class="fz-line" cx="14.2" cy="12.5" r="0.8"/>' +
      '<path class="fz-line" d="M10.8 14.4c.7.6 1.7.6 2.4 0M4.2 11.8v2.4M19.8 11.8v2.4"/>',
    crown: '<path class="fz-fill" d="m4.2 17.5 1.4-9.2 4.2 3.4L12 6.2l2.2 5.5 4.2-3.4 1.4 9.2Z" opacity="0.24"/>' +
      '<path class="fz-line" d="m4.2 17.5 1.4-9.2 4.2 3.4L12 6.2l2.2 5.5 4.2-3.4 1.4 9.2Z"/>' +
      '<path class="fz-line" d="M4.6 20h14.8"/>',
    bolt: '<polygon class="fz-fill" points="13.2,3.6 5.8,13.2 11.6,13.2 10.8,20.4 18.2,10.8 12.4,10.8" opacity="0.24"/>' +
      '<polygon class="fz-line" points="13.2,3.6 5.8,13.2 11.6,13.2 10.8,20.4 18.2,10.8 12.4,10.8"/>',
    lock: '<rect class="fz-fill" x="5.2" y="10.6" width="13.6" height="9.4" rx="2.8" opacity="0.2"/>' +
      '<rect class="fz-line" x="5.2" y="10.6" width="13.6" height="9.4" rx="2.8"/>' +
      '<path class="fz-line" d="M8.2 10.6V7.8a3.8 3.8 0 0 1 7.6 0v2.8"/>' +
      '<circle class="fz-line" cx="12" cy="15.2" r="1.2"/>',
    edit: '<path class="fz-fill" d="m14.8 5.2 4 4-8.8 8.8-4.4.8.8-4.4Z" opacity="0.22"/>' +
      '<path class="fz-line" d="m14.8 5.2 4 4-8.8 8.8-4.4.8.8-4.4Z"/>' +
      '<path class="fz-line" d="M13.2 6.8l4 4M4.8 20.2h14.4"/>',
    camera: '<rect class="fz-fill" x="3.6" y="7.2" width="16.8" height="12.2" rx="3" opacity="0.2"/>' +
      '<path class="fz-line" d="M8.2 7.2 9.6 5h4.8l1.4 2.2h2.6a2 2 0 0 1 2 2v8.2a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2V9.2a2 2 0 0 1 2-2Z"/>' +
      '<circle class="fz-line" cx="12" cy="13.2" r="3.2"/>',
    mail: '<rect class="fz-fill" x="3.6" y="5.8" width="16.8" height="12.4" rx="2.6" opacity="0.18"/>' +
      '<rect class="fz-line" x="3.6" y="5.8" width="16.8" height="12.4" rx="2.6"/>' +
      '<path class="fz-line" d="m4.4 7 7.6 5.6L19.6 7"/>',
    mic: '<rect class="fz-fill" x="9.2" y="3.8" width="5.6" height="9.6" rx="2.8" opacity="0.24"/>' +
      '<rect class="fz-line" x="9.2" y="3.8" width="5.6" height="9.6" rx="2.8"/>' +
      '<path class="fz-line" d="M6.2 11.4a5.8 5.8 0 0 0 11.6 0M12 17.2v3M9.2 20.2h5.6"/>',
    mic_off: '<rect class="fz-fill" x="9.2" y="3.8" width="5.6" height="9.6" rx="2.8" opacity="0.14"/>' +
      '<path class="fz-line" d="M9.2 8.2V6.6a2.8 2.8 0 0 1 5.6 0v4.8M6.2 11.4a5.8 5.8 0 0 0 9.8 4.2M12 17.2v3M9.2 20.2h5.6M4.2 4.2l15.6 15.6"/>',
    users: '<circle class="fz-fill" cx="9.4" cy="8.6" r="3.2" opacity="0.2"/>' +
      '<circle class="fz-line" cx="9.4" cy="8.6" r="3.2"/>' +
      '<path class="fz-line" d="M4 18.8c0-2.8 2.4-4.8 5.4-4.8s5.4 2 5.4 4.8"/>' +
      '<path class="fz-line" d="M15.4 6.2a2.8 2.8 0 0 1 0 5.2M16.8 14.4c1.9.5 3.2 2 3.2 4.2"/>',
    hand: '<path class="fz-fill" d="M8.2 11.2V6.4a1.2 1.2 0 0 1 2.4 0V10V5.2a1.2 1.2 0 0 1 2.4 0V10V6.2a1.2 1.2 0 0 1 2.4 0v5.4l1.2-1a1.2 1.2 0 0 1 1.7 1.7l-3.2 4.8a5.2 5.2 0 0 1-4.3 2.3H10a4.6 4.6 0 0 1-4.6-4.6v-3.6a1.4 1.4 0 0 1 2.8 0Z" opacity="0.2"/>' +
      '<path class="fz-line" d="M8.2 11.2V6.4a1.2 1.2 0 0 1 2.4 0v3.8M10.6 6.4V5.2a1.2 1.2 0 0 1 2.4 0v5M13 6.6a1.2 1.2 0 0 1 2.4 0v5.2l1.2-1a1.2 1.2 0 0 1 1.7 1.7l-3.1 4.6a5 5 0 0 1-4.2 2.3h-.8a4.6 4.6 0 0 1-4.6-4.6v-3.4a1.3 1.3 0 0 1 2.6 0"/>',
    key: '<circle class="fz-fill" cx="8.6" cy="14.4" r="4" opacity="0.22"/>' +
      '<circle class="fz-line" cx="8.6" cy="14.4" r="4"/>' +
      '<path class="fz-line" d="m11.6 11.4 7.6-7.6M16.2 6.8l2.2 2.2M18.6 4.4l1.8 1.8"/>',
    door: '<rect class="fz-fill" x="5.2" y="4" width="9.8" height="16" rx="2" opacity="0.18"/>' +
      '<path class="fz-line" d="M14.2 7.2V5.8a1.8 1.8 0 0 0-1.8-1.8H6.8A1.8 1.8 0 0 0 5 5.8v12.4A1.8 1.8 0 0 0 6.8 20h5.6a1.8 1.8 0 0 0 1.8-1.8v-1.4"/>' +
      '<path class="fz-line" d="M11.2 12h8.4m-2.8-2.8L19.6 12l-2.8 2.8"/>',
    doc: '<path class="fz-fill" d="M6.2 3.8h7.8l4.2 4.2v11a1.8 1.8 0 0 1-1.8 1.8H6.2a1.8 1.8 0 0 1-1.8-1.8V5.6a1.8 1.8 0 0 1 1.8-1.8Z" opacity="0.18"/>' +
      '<path class="fz-line" d="M6.2 3.8h7.8l4.2 4.2v11a1.8 1.8 0 0 1-1.8 1.8H6.2a1.8 1.8 0 0 1-1.8-1.8V5.6a1.8 1.8 0 0 1 1.8-1.8Z"/>' +
      '<path class="fz-line" d="M13.8 3.8v4.2H18M8.2 12.2h7.6M8.2 15.6h5.2"/>',
    timer: '<circle class="fz-fill" cx="12" cy="13.2" r="7.2" opacity="0.18"/>' +
      '<circle class="fz-line" cx="12" cy="13.2" r="7.2"/>' +
      '<path class="fz-line" d="M9.6 3.6h4.8M12 3.6V6M12 9.6v3.8l2.4 1.6"/>',
    refresh: '<circle class="fz-fill" cx="12" cy="12" r="8.2" opacity="0.14"/>' +
      '<path class="fz-line" d="M19.2 10.2A7.4 7.4 0 0 0 6.4 7.2L4.8 8.8M4.8 5.2v3.6h3.6"/>' +
      '<path class="fz-line" d="M4.8 13.8a7.4 7.4 0 0 0 12.8 3l1.6-1.6M19.2 18.8v-3.6h-3.6"/>',
    cards: '<rect class="fz-fill" x="4.4" y="6.4" width="12.4" height="13.8" rx="2.8" opacity="0.22"/>' +
      '<rect class="fz-line" x="4.4" y="6.4" width="12.4" height="13.8" rx="2.8"/>' +
      '<path class="fz-line" d="M8.2 6.4V5.2a2.4 2.4 0 0 1 2.4-2.4h6.6a2.4 2.4 0 0 1 2.4 2.4v9.2a2.4 2.4 0 0 1-2.4 2.4h-.4"/>',
    star: '<polygon class="fz-fill" points="12,3.8 14.5,8.9 20.1,9.7 16,13.7 17,19.3 12,16.6 7,19.3 8,13.7 3.9,9.7 9.5,8.9" opacity="0.24"/>' +
      '<polygon class="fz-line" points="12,3.8 14.5,8.9 20.1,9.7 16,13.7 17,19.3 12,16.6 7,19.3 8,13.7 3.9,9.7 9.5,8.9"/>',
    bulb: '<path class="fz-fill" d="M9 14.8c-1.5-1.2-2.4-2.8-2.4-4.8a5.4 5.4 0 0 1 10.8 0c0 2-.9 3.6-2.4 4.8-.6.5-.9 1.2-.9 2H9.9c0-.8-.3-1.5-.9-2Z" opacity="0.24"/>' +
      '<path class="fz-line" d="M9 14.8c-1.5-1.2-2.4-2.8-2.4-4.8a5.4 5.4 0 0 1 10.8 0c0 2-.9 3.6-2.4 4.8-.6.5-.9 1.2-.9 2H9.9c0-.8-.3-1.5-.9-2Z"/>' +
      '<path class="fz-line" d="M9.6 19.2h4.8M10.6 21h2.8"/>',
    shield: '<path class="fz-fill" d="M12 3.6 19.2 6.4v5.2c0 4.4-3 7.6-7.2 9-4.2-1.4-7.2-4.6-7.2-9V6.4Z" opacity="0.22"/>' +
      '<path class="fz-line" d="M12 3.6 19.2 6.4v5.2c0 4.4-3 7.6-7.2 9-4.2-1.4-7.2-4.6-7.2-9V6.4Z"/>' +
      '<path class="fz-line" d="m9.2 12 2 2 3.8-3.8"/>',
    heart: '<path class="fz-fill" d="M12 19.8C6.4 15.8 4 12.9 4 9.4A4.4 4.4 0 0 1 12 6.9a4.4 4.4 0 0 1 8 2.5c0 3.5-2.4 6.4-8 10.4Z" opacity="0.24"/>' +
      '<path class="fz-line" d="M12 19.8C6.4 15.8 4 12.9 4 9.4A4.4 4.4 0 0 1 12 6.9a4.4 4.4 0 0 1 8 2.5c0 3.5-2.4 6.4-8 10.4Z"/>',
    clap: '<path class="fz-fill" d="m8.4 10.6 3.8-3.8a1.4 1.4 0 0 1 2 2l2.2-2.2a1.4 1.4 0 0 1 2 2l-4.4 6.8a4.6 4.6 0 0 1-6.5.4l-2-2a4.4 4.4 0 0 1 .4-5.8l2.5-2.5a1.3 1.3 0 0 1 1.8 1.8Z" opacity="0.22"/>' +
      '<path class="fz-line" d="m8.4 10.6 3.8-3.8a1.4 1.4 0 0 1 2 2l2.2-2.2a1.4 1.4 0 0 1 2 2l-4.4 6.8a4.6 4.6 0 0 1-6.5.4l-2-2a4.4 4.4 0 0 1 .4-5.8l2.5-2.5a1.3 1.3 0 0 1 1.8 1.8M11 3.6v1.8M6.2 4.8l1.2 1.2M16.8 3.8l-1 1.4"/>',
    smile: '<circle class="fz-fill" cx="12" cy="12" r="8.4" opacity="0.2"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="8.4"/>' +
      '<path class="fz-line" d="M8.6 13.8c.9 1.6 2.1 2.4 3.4 2.4s2.5-.8 3.4-2.4M9.2 9.8h.1M14.7 9.8h.1"/>',
    globe: '<circle class="fz-fill" cx="12" cy="12" r="8.4" opacity="0.18"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="8.4"/>' +
      '<ellipse class="fz-line" cx="12" cy="12" rx="3.8" ry="8.4"/>' +
      '<path class="fz-line" d="M4 12h16"/>',
    radio: '<rect class="fz-fill" x="3.8" y="8.4" width="16.4" height="11.2" rx="2.8" opacity="0.2"/>' +
      '<rect class="fz-line" x="3.8" y="8.4" width="16.4" height="11.2" rx="2.8"/>' +
      '<path class="fz-line" d="m6.4 8.4 9.8-4.2M8.2 14h3.2M15.8 14a1.8 1.8 0 1 0 0 .01"/>',
    pin: '<path class="fz-fill" d="m9.2 4.4 6.4 2.2-1.8 4.6 2.4 2.8-8.8-3.1 2.2-2Z" opacity="0.22"/>' +
      '<path class="fz-line" d="m9.2 4.4 6.4 2.2-1.8 4.6 2.4 2.8-8.8-3.1 2.2-2ZM10.8 12.6 8.2 19.8"/>',
    puzzle: '<path class="fz-fill" d="M6.4 6.4h4a1.8 1.8 0 1 1 3.2 0h4v4a1.8 1.8 0 1 1 0 3.2v4H6.4v-4a1.8 1.8 0 1 0 0-3.2Z" opacity="0.2"/>' +
      '<path class="fz-line" d="M6.4 6.4h4a1.8 1.8 0 1 1 3.2 0h4v4a1.8 1.8 0 1 1 0 3.2v4H6.4v-4a1.8 1.8 0 1 0 0-3.2Z"/>',
    brain: '<path class="fz-fill" d="M9.5 4.6a3.2 3.2 0 0 0-3.1 2.6A3.4 3.4 0 0 0 5 13.4a3.2 3.2 0 0 0 2.2 5.4c1.2.8 2.8.6 3.8-.4V5.6a2.4 2.4 0 0 0-1.5-1Zm5 0a2.4 2.4 0 0 0-1.5 1v12.8c1 1 2.6 1.2 3.8.4a3.2 3.2 0 0 0 2.2-5.4 3.4 3.4 0 0 0-1.4-6.2 3.2 3.2 0 0 0-3.1-2.6Z" opacity="0.2"/>' +
      '<path class="fz-line" d="M12 5.6v13.2M9.5 4.6a3.2 3.2 0 0 0-3.1 2.6A3.4 3.4 0 0 0 5 13.4a3.2 3.2 0 0 0 2.2 5.4c1.2.8 2.8.6 3.8-.4M14.5 4.6a3.2 3.2 0 0 1 3.1 2.6 3.4 3.4 0 0 1 1.4 6.2 3.2 3.2 0 0 1-2.2 5.4c-1.2.8-2.8.6-3.8-.4"/>',
    eye: '<path class="fz-fill" d="M3.4 12c2-4 5.1-6 8.6-6s6.6 2 8.6 6c-2 4-5.1 6-8.6 6s-6.6-2-8.6-6Z" opacity="0.18"/>' +
      '<path class="fz-line" d="M3.4 12c2-4 5.1-6 8.6-6s6.6 2 8.6 6c-2 4-5.1 6-8.6 6s-6.6-2-8.6-6Z"/>' +
      '<circle class="fz-line" cx="12" cy="12" r="2.6"/>',
    gift: '<rect class="fz-fill" x="4.6" y="9.2" width="14.8" height="10.6" rx="2.2" opacity="0.2"/>' +
      '<path class="fz-line" d="M3.8 9.2h16.4v3H3.8ZM5.2 12.2v7.6h13.6v-7.6M12 9.2v10.6"/>' +
      '<path class="fz-line" d="M12 9.2H8.8a2.2 2.2 0 1 1 2-3.1L12 9.2Zm0 0h3.2a2.2 2.2 0 1 0-2-3.1L12 9.2Z"/>',
    cup: '<path class="fz-fill" d="M5.2 7.8h10.6v5.4a5.3 5.3 0 0 1-10.6 0Z" opacity="0.22"/>' +
      '<path class="fz-line" d="M5.2 7.8h10.6v5.4a5.3 5.3 0 0 1-10.6 0ZM15.8 9h1.8a2.2 2.2 0 0 1 0 4.4h-1.8M4.6 19.6h11.8"/>',
    torii: '<path class="fz-fill" d="M3.8 6.2c5.4 1 11 1 16.4 0v2.4H3.8Z" opacity="0.24"/>' +
      '<path class="fz-line" d="M3.8 6c5.4 1.2 11 1.2 16.4 0M5.2 9.4h13.6M7.6 6.8v13.2M16.4 6.8v13.2M12 6.8v2.6"/>',
    lantern: '<ellipse class="fz-fill" cx="12" cy="12.2" rx="5.8" ry="6.4" opacity="0.24"/>' +
      '<ellipse class="fz-line" cx="12" cy="12.2" rx="5.8" ry="6.4"/>' +
      '<path class="fz-line" d="M9.4 5.6h5.2M9.4 18.8h5.2M12 3.4v2.2M12 18.8v2.2M10 6c-1.4 3.8-1.4 8.6 0 12.4M14 6c1.4 3.8 1.4 8.6 0 12.4"/>',
    clipboard: '<rect class="fz-fill" x="5.4" y="5.4" width="13.2" height="15" rx="2.4" opacity="0.18"/>' +
      '<path class="fz-line" d="M9 5.4h6M9.4 3.8h5.2a1 1 0 0 1 1 1v1.8H8.4V4.8a1 1 0 0 1 1-1Z"/>' +
      '<path class="fz-line" d="M8.4 5.4H7.2a1.8 1.8 0 0 0-1.8 1.8v11.4a1.8 1.8 0 0 0 1.8 1.8h9.6a1.8 1.8 0 0 0 1.8-1.8V7.2a1.8 1.8 0 0 0-1.8-1.8h-1.2M8.6 11.4h6.8M8.6 15h4.6"/>',
    printer: '<rect class="fz-fill" x="4.4" y="8.8" width="15.2" height="7.4" rx="2.2" opacity="0.2"/>' +
      '<path class="fz-line" d="M7.6 8.8V4.6h8.8v4.2M6.8 16.2H5.6a1.8 1.8 0 0 1-1.8-1.8v-3.8a1.8 1.8 0 0 1 1.8-1.8h12.8a1.8 1.8 0 0 1 1.8 1.8v3.8a1.8 1.8 0 0 1-1.8 1.8h-1.2"/>' +
      '<rect class="fz-line" x="7.6" y="13.8" width="8.8" height="6" rx="1"/>',
    image: '<rect class="fz-fill" x="4" y="4.6" width="16" height="14.8" rx="2.8" opacity="0.18"/>' +
      '<rect class="fz-line" x="4" y="4.6" width="16" height="14.8" rx="2.8"/>' +
      '<circle class="fz-line" cx="9" cy="9.4" r="1.5"/>' +
      '<path class="fz-line" d="m4.8 17.4 4.8-4.6 3.2 3 2.4-2.2 4 3.8"/>',
    spy: '<path class="fz-fill" d="M5.4 10.6 7.8 5.2l4.2 1.4 4.2-1.4 2.4 5.4Z" opacity="0.22"/>' +
      '<path class="fz-line" d="M3.6 10.8h16.8M5.8 10.8 7.8 5.2l4.2 1.4 4.2-1.4 2 5.6"/>' +
      '<circle class="fz-line" cx="8.8" cy="15.6" r="2.4"/><circle class="fz-line" cx="15.2" cy="15.6" r="2.4"/>' +
      '<path class="fz-line" d="M11.2 15.6h1.6"/>',
    ghost: '<path class="fz-fill" d="M6 19.6v-8.2a6 6 0 0 1 12 0v8.2l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6Z" opacity="0.2"/>' +
      '<path class="fz-line" d="M6 19.6v-8.2a6 6 0 0 1 12 0v8.2l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6Z"/>' +
      '<circle class="fz-line" cx="9.8" cy="11.2" r="0.9"/><circle class="fz-line" cx="14.2" cy="11.2" r="0.9"/>',
    folder: '<path class="fz-fill" d="M4.2 6.4h5.4l2 2.2h8.2v9.8a1.8 1.8 0 0 1-1.8 1.8H6a1.8 1.8 0 0 1-1.8-1.8Z" opacity="0.2"/>' +
      '<path class="fz-line" d="M4.2 6.4h5.4l2 2.2h8.2v9.8a1.8 1.8 0 0 1-1.8 1.8H6a1.8 1.8 0 0 1-1.8-1.8Z"/>',
    speaker: '<polygon class="fz-fill" points="5,9.4 9.2,9.4 14,5.4 14,18.6 9.2,14.6 5,14.6" opacity="0.22"/>' +
      '<polygon class="fz-line" points="5,9.4 9.2,9.4 14,5.4 14,18.6 9.2,14.6 5,14.6"/>' +
      '<path class="fz-line" d="M16.8 9.2a4.2 4.2 0 0 1 0 5.6M19.2 6.8a7.4 7.4 0 0 1 0 10.4"/>'
  };

  var SVG_HEAD = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';

  function markup(name) {
    var body = ICONS[name];
    return body ? SVG_HEAD + body + '</svg>' : '';
  }

  function inline(name, size) {
    var body = ICONS[name];
    if (!body) return '';
    var px = Number(size) || 18;
    var styled = body
      .replace(/\s+opacity="[^"]*"/g, '')
      .replace(/class="fz-fill"/g, 'fill="currentColor" fill-opacity="0.22" stroke="none"')
      .replace(/class="fz-line"/g, 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"');
    return '<svg viewBox="0 0 24 24" width="' + px + '" height="' + px + '" aria-hidden="true" focusable="false" style="display:inline-block;vertical-align:-0.18em;flex-shrink:0;">' + styled + '</svg>';
  }

  /**
   * Mengisi setiap [data-fz-icon] yang belum terisi. Idempoten dengan sengaja: ia dipanggil
   * dari refreshIcons() setiap kali layar dicat ulang, dan mencat ulang SVG yang sudah benar
   * hanya membuang waktu render.
   */
  function hydrate(root) {
    var scope = root || (typeof document !== 'undefined' ? document : null);
    if (!scope || !scope.querySelectorAll) return 0;
    var nodes = scope.querySelectorAll('[data-fz-icon]');
    var filled = 0;
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var name = el.getAttribute('data-fz-icon');
      if (el.getAttribute('data-fz-icon-done') === name) continue;
      var svg = markup(name);
      if (!svg) continue;
      el.innerHTML = svg;
      el.classList.add('fz-i');
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('data-fz-icon-done', name);
      filled++;
    }
    return filled;
  }

  global.FiezelIcons = { icons: ICONS, markup: markup, inline: inline, hydrate: hydrate, names: Object.keys(ICONS) };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.FiezelIcons;
})(typeof self !== 'undefined' ? self : this);
