import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Locale } from '../../types/dictionary';
import { TranslationBundle } from '../../i18n';
import { useAuth } from '../../lib/auth/AuthContext';

export type AppRoute =
  | { page: 'home' }
  | { page: 'dictionary' }
  | { page: 'entry'; slug: string }
  | { page: 'dialects' }
  | { page: 'datasets' }
  | { page: 'researchers' }
  | { page: 'assistant' }
  | { page: 'contribute' }
  | { page: 'about' }
  | { page: 'contact' }
  | { page: 'dashboard'; tab: DashboardTab }
  | { page: 'not-found' };

export type DashboardTab =
  | 'overview'
  | 'entries'
  | 'submissions'
  | 'governance'
  | 'sources'
  | 'contributors'
  | 'datasets'
  | 'dialects'
  | 'transparency'
  | 'settings';

interface SiteHeaderProps {
  locale: Locale;
  t: TranslationBundle;
  route: AppRoute;
  onNavigate: (path: string) => void;
}

export function SiteHeader({ locale, t, route, onNavigate }: SiteHeaderProps) {
  const { user, signInWithGoogle, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; path: string; active: boolean }[] = [
    {
      label: t.nav.dictionary,
      path: `/${locale}/dictionary`,
      active: route.page === 'dictionary' || route.page === 'entry',
    },
    {
      label: t.nav.dialects,
      path: `/${locale}/dialects`,
      active: route.page === 'dialects',
    },
    {
      label: t.nav.datasets,
      path: `/${locale}/datasets`,
      active: route.page === 'datasets',
    },
    {
      label: t.nav.contribute,
      path: `/${locale}/contribute`,
      active: route.page === 'contribute',
    },
    {
      label: t.nav.dashboard,
      path: '/dashboard',
      active: route.page === 'dashboard',
    },
  ];

  const handleLink = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header className="bg-white/95 dark:bg-[#1E1B18]/95 border-b border-[#E2DDD2] dark:border-[#332E28] backdrop-blur-sm">
      <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href={`/${locale}`}
          onClick={(e) => handleLink(e, `/${locale}`)}
          className="font-serif text-xl font-semibold tracking-tight text-[#1C1917] dark:text-[#F5F2EB] whitespace-nowrap shrink-0"
        >
          {t.brand}
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E] dark:text-[#C7C1B8]"
        >
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => handleLink(e, item.path)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 ${
                item.active
                  ? 'border-[#9A3412] dark:border-[#D97706] text-[#1C1917] dark:text-[#F5F2EB]'
                  : 'border-transparent hover:text-[#1C1917] dark:hover:text-[#F5F2EB] hover:border-[#D6CEBE] dark:hover:border-[#4A433B]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="hidden md:inline-flex items-center px-4 py-2 text-xs font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              {t.auth.signOut}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="hidden md:inline-flex items-center px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white hover:bg-[#7C2D12] dark:hover:bg-[#B45309] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              {t.auth.signIn}
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-md text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] px-6 py-4 space-y-2"
        >
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => handleLink(e, item.path)}
              className={`block py-2 text-sm font-medium ${
                item.active
                  ? 'text-[#9A3412] dark:text-[#D97706]'
                  : 'text-[#1C1917] dark:text-[#F5F2EB]'
              }`}
            >
              {item.label}
            </a>
          ))}
          <div className="pt-2 border-t border-[#E2DDD2] dark:border-[#332E28]">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  void logout();
                }}
                className="w-full text-left py-2 text-sm font-medium text-[#57534E] dark:text-[#C7C1B8]"
              >
                {t.auth.signOut} ({user.displayName || user.email})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  void signInWithGoogle();
                }}
                className="w-full px-4 py-2 text-sm font-medium rounded-md bg-[#9A3412] text-white"
              >
                {t.auth.signIn}
              </button>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
