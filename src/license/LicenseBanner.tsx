import { Button } from '@/components/ui';
import { exitDemo, isDemoMode } from './demo';
import { buyUrl } from './Shell';

/** Shown on every screen while trying the demo. */
export function LicenseBanner() {
  if (!isDemoMode()) return null;
  return (
    <div
      role="status"
      data-testid="demo-banner"
      className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-amber-100 p-3 text-amber-950 dark:bg-amber-950 dark:text-amber-100"
    >
      <p className="min-w-0 flex-1 basis-60 font-medium">
        Demo mode — data resets every time you open the app. Buy a license to keep your clients.
      </p>
      {buyUrl() && (
        <a className="inline-flex min-h-11 items-center font-medium underline" href={buyUrl()} target="_blank" rel="noreferrer">
          Buy
        </a>
      )}
      <Button size="sm" variant="primary" onClick={exitDemo}>
        Activate
      </Button>
    </div>
  );
}
