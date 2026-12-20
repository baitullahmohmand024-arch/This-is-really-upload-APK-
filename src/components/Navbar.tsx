import { Moon, ShieldCheck, Sun } from 'lucide-react';
import { DEFAULT_APP_ICON_SRC } from '../lib/assets';

interface NavbarProps {
  pathname: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}

export function Navbar({ pathname, isDark, onToggleTheme, onNavigate }: NavbarProps) {
  const isActive = (target: string) => pathname === target;

  return (
    <header className="sticky top-0 z-40 border-b border-[#0D1930]/10 bg-white/85 backdrop-blur-md dark:border-white/10 dark:bg-[#071022]/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 sm:px-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex cursor-pointer items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9AF52]"
        >
          <img
            src={DEFAULT_APP_ICON_SRC}
            alt="BM Apps"
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-lg border border-[#D9AF52]/40 object-cover"
          />
          <span className="font-display text-lg font-bold tracking-tight text-[#0D1930] dark:text-white">
            BM Apps
          </span>
        </button>

        {/* Zone 2: Primary navigation links */}
        <nav className="hidden items-center gap-7 text-sm font-medium md:flex">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-[#936D1D] dark:hover:text-[#E7C878] ${
              isActive('/') ? 'text-[#936D1D] dark:text-[#E7C878]' : 'text-[#4B5565] dark:text-slate-300'
            }`}
          >
            Apps
          </button>
          <a
            href="/#featured"
            onClick={(event) => {
              if (pathname !== '/') {
                event.preventDefault();
                onNavigate('/');
                window.setTimeout(() => {
                  document.getElementById('featured')?.scrollIntoView({ behavior: 'smooth' });
                }, 80);
              }
            }}
            className="whitespace-nowrap shrink-0 text-[#4B5565] transition-colors hover:text-[#936D1D] dark:text-slate-300 dark:hover:text-[#E7C878]"
          >
            Featured
          </a>
          <button
            type="button"
            onClick={() => onNavigate('/about')}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-[#936D1D] dark:hover:text-[#E7C878] ${
              isActive('/about') ? 'text-[#936D1D] dark:text-[#E7C878]' : 'text-[#4B5565] dark:text-slate-300'
            }`}
          >
            About
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-[#936D1D] dark:hover:text-[#E7C878] ${
              isActive('/contact') ? 'text-[#936D1D] dark:text-[#E7C878]' : 'text-[#4B5565] dark:text-slate-300'
            }`}
          >
            Contact
          </button>
        </nav>

        {/* Zone 3: Theme toggle + primary Admin CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#0D1930]/12 bg-white text-[#0D1930] transition-colors hover:border-[#936D1D]/50 hover:text-[#936D1D] dark:border-white/12 dark:bg-[#0D1930] dark:text-slate-200 dark:hover:border-[#D9AF52]/50 dark:hover:text-[#E7C878]"
          >
            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="gold-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AF52]"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Admin</span>
          </button>
        </div>
      </div>
    </header>
  );
}
