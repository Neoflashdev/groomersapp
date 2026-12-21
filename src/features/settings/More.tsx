import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { MORE_LINKS } from '@/app/Layout';
import { PageHeader } from '@/components/ui';

export function More() {
  return (
    <div>
      <PageHeader title="More" />
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800/60">
        {MORE_LINKS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="flex min-h-14 items-center gap-3 px-4 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500 dark:hover:bg-slate-800">
              <Icon size={22} aria-hidden="true" className="text-accent-700 dark:text-accent-300" />
              <span className="flex-1 font-medium">{label}</span>
              <ChevronRight size={20} aria-hidden="true" className="text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
