import type { ReactNode } from 'react';
import { PawPrint } from 'lucide-react';
import { APP_NAME } from '@/config';
import { Card } from '@/components/ui';

/** Centered full-page layout for the activation and blocking screens. */
export function LicenseShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-slate-50 px-3 py-8 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <div className="mx-auto max-w-md space-y-4">
        <p className="flex items-center justify-center gap-2 text-2xl font-bold text-accent-700 dark:text-accent-300">
          <PawPrint aria-hidden="true" /> {APP_NAME}
        </p>
        <Card className="space-y-4">
          <h1 className="text-xl font-bold">{title}</h1>
          {children}
        </Card>
      </div>
    </main>
  );
}

export const supportEmail = (): string | undefined => import.meta.env.VITE_SUPPORT_EMAIL as string | undefined;
export const buyUrl = (): string | undefined => import.meta.env.VITE_BUY_URL as string | undefined;

export function SupportLink() {
  const email = supportEmail();
  return email ? (
    <p>
      Need help?{' '}
      <a className="inline-flex min-h-11 items-center font-medium underline" href={`mailto:${email}`}>
        Email support
      </a>
    </p>
  ) : (
    <p>Need help? Contact the seller through your Gumroad receipt email.</p>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" data-testid="license-error" className="rounded-lg bg-red-50 p-3 text-red-900 dark:bg-red-950/50 dark:text-red-100">
      {children}
    </p>
  );
}
