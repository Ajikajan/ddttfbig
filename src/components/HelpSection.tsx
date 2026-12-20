const FAQ_ITEMS = [
  {
    question: 'Ke mana video tersimpan setelah diunduh?',
    answer:
      'Di HP Android atau iPhone, video otomatis masuk ke folder Unduhan (Downloads) atau aplikasi Galeri/Foto. Di laptop atau komputer, cek folder Downloads.',
  },
  {
    question: 'Apakah ada tanda air (watermark) di video?',
    answer:
      'Untuk TikTok dan video publik yang mendukung, tombol Video HD (Jernih) akan menyimpan file bersih tanpa tanda air dan langsung siap dibagikan ulang.',
  },
  {
    question: 'Kenapa ada video Facebook, Instagram, atau Shorts yang gagal diambil?',
    answer:
      'Beberapa akun dikunci (privat) atau dibatasi oleh aplikasinya sehingga tidak bisa dibaca langsung. Pastikan video bersifat publik. Jika Bapak tetap kesulitan, minta bantuan anak untuk mengaktifkan layanan tambahan di pengaturan server.',
  },
  {
    question: 'Tulisan terasa terlalu kecil untuk dibaca?',
    answer:
      'Tekan tombol Teks Besar di pojok kanan atas kotak Tempel Link. Semua huruf akan langsung membesar dan otomatis diingat oleh HP Bapak saat dibuka lagi nanti.',
  },
];

export function HelpSection() {
  return (
    <section
      id="bantuan"
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 border-t border-slate-200/80"
    >
      <div className="max-w-2xl">
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Pertanyaan yang Sering Muncul
        </h2>
        <p className="mt-2 text-base text-slate-600">
          Jawaban singkat dengan bahasa yang mudah dipahami.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
        {FAQ_ITEMS.map((item) => (
          <div
            key={item.question}
            className="bg-white rounded-2xl border border-slate-200/90 p-6"
          >
            <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {item.question}
            </h3>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
              {item.answer}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
