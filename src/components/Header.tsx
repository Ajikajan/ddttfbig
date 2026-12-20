interface HeaderProps {
  onJumpToDownloader: () => void;
}

export function Header({ onJumpToDownloader }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#F7F8FA]/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="#unduh"
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F766E] rounded-sm"
        >
          Simpan Video
        </a>

        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <a
            href="#unduh"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 hover:underline underline-offset-4"
          >
            Unduh
          </a>
          <a
            href="#cara-pakai"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 hover:underline underline-offset-4"
          >
            Cara Pakai
          </a>
          <a
            href="#riwayat"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 hover:underline underline-offset-4"
          >
            Riwayat
          </a>
          <a
            href="#bantuan"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 hover:underline underline-offset-4"
          >
            Bantuan
          </a>
        </nav>

        <button
          type="button"
          onClick={onJumpToDownloader}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] active:scale-[0.98] text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
        >
          Mulai Unduh
        </button>
      </div>
    </header>
  );
}
