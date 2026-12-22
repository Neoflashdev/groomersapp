import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  CalendarDays,
  Calculator,
  ClipboardList,
  DatabaseBackup,
  FileText,
  Home,
  Menu,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Tags,
  Users,
  BarChart3,
  PawPrint,
} from 'lucide-react';
import { APP_NAME } from '@/config';
import { cx } from '@/components/ui';
import { GlobalSearch } from './GlobalSearch';
import { InstallButton } from '@/pwa/pwa';
import { LicenseBanner } from '@/license/LicenseBanner';

export const MAIN_TABS = [
  { to: '/', label: 'Today', icon: Home, end: true },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/rebook', label: 'Rebook', icon: ClipboardList },
  { to: '/more', label: 'More', icon: Menu },
] as const;

export const MORE_LINKS = [
  { to: '/vaccines', label: 'Vaccines', icon: ShieldCheck },
  { to: '/pricing', label: 'Price calculator', icon: Calculator },
  { to: '/services', label: 'Services & pricing', icon: Tags },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/forms', label: 'Forms', icon: FileText },
  { to: '/backup', label: 'Backup & data', icon: DatabaseBackup },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
  { to: '/deleted', label: 'Recently deleted', icon: RotateCcw },
] as const;

function SideLink({ to, label, icon: Icon, end }: { to: string; label: string; icon: typeof Home; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cx(
          'flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
          isActive
            ? 'bg-accent-100 text-accent-900 dark:bg-accent-900/60 dark:text-white'
            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
        )
      }
    >
      <Icon size={20} aria-hidden="true" />
      {label}
    </NavLink>
  );
}

export function Layout({ children }: { children?: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-slate-900"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center gap-2 px-3 md:pl-[16rem] md:pr-6">
          <NavLink to="/" className="flex items-center gap-2 font-bold text-lg text-accent-700 dark:text-accent-300 md:hidden min-h-11">
            <PawPrint aria-hidden="true" size={22} />
            {APP_NAME}
          </NavLink>
          <div className="flex-1" />
          <InstallButton compact />
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
            aria-label="Search clients and pets"
          >
            <Search size={18} aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
          </button>
        </div>
      </header>

      <aside
        aria-label="Main navigation"
        className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col gap-1 overflow-y-auto border-r border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 md:flex"
      >
        <NavLink to="/" className="mb-3 flex min-h-11 items-center gap-2 px-2 text-xl font-bold text-accent-700 dark:text-accent-300">
          <PawPrint aria-hidden="true" />
          {APP_NAME}
        </NavLink>
        <nav aria-label="Primary" className="flex flex-col gap-1">
          {MAIN_TABS.filter((t) => t.to !== '/more').map((t) => (
            <SideLink key={t.to} {...t} />
          ))}
        </nav>
        <div className="mt-4 mb-1 px-3 text-sm font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">More</div>
        <nav aria-label="More" className="flex flex-col gap-1">
          {MORE_LINKS.map((t) => (
            <SideLink key={t.to} {...t} />
          ))}
        </nav>
      </aside>

      <main id="main" ref={mainRef} className="pb-28 pt-4 md:pb-10 md:pl-60">
        <div className="mx-auto max-w-5xl px-3 md:px-6">
          <LicenseBanner />
          {children ?? <Outlet />}
        </div>
      </main>

      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 md:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid grid-cols-5">
          {MAIN_TABS.map(({ to, label, icon: Icon, ...rest }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={'end' in rest ? rest.end : undefined}
                className={({ isActive }) =>
                  cx(
                    'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500',
                    isActive ||
                      (to === '/more' && MORE_LINKS.some((l) => location.pathname.startsWith(l.to)))
                      ? 'text-accent-700 dark:text-accent-300'
                      : 'text-slate-600 dark:text-slate-400',
                  )
                }
              >
                <Icon size={22} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
