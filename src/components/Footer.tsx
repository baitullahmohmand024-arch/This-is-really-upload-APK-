interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="mt-20 border-t border-[#0D1930]/10 bg-white/60 dark:border-white/10 dark:bg-[#050C1B]/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <span className="font-display text-base font-bold tracking-tight text-[#0D1930] dark:text-white">
            BM Apps
          </span>
          <p className="mt-1 text-xs text-[#525E70] dark:text-slate-400">
            Your Apps. One Place.
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-6 text-sm font-medium text-[#4B5565] dark:text-slate-300">
          <button
            type="button"
            onClick={() => onNavigate('/about')}
            className="cursor-pointer transition-colors hover:text-[#936D1D] dark:hover:text-[#E7C878]"
          >
            About
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className="cursor-pointer transition-colors hover:text-[#936D1D] dark:hover:text-[#E7C878]"
          >
            Contact
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/privacy')}
            className="cursor-pointer transition-colors hover:text-[#936D1D] dark:hover:text-[#E7C878]"
          >
            Privacy Policy
          </button>
        </nav>

        <p className="text-xs text-[#525E70] dark:text-slate-400">
          © {new Date().getFullYear()} BM Apps
        </p>
      </div>
    </footer>
  );
}
