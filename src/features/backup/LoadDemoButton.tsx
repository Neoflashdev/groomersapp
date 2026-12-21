import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { db } from '@/db/db';
import { loadDemoData } from '@/db/seed/loadDemo';
import { Button, type ButtonProps } from '@/components/ui';
import { useFeedback } from '@/components/feedback';

export function LoadDemoButton({ variant = 'secondary' }: { variant?: ButtonProps['variant'] }) {
  const { confirm, toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      disabled={busy}
      onClick={async () => {
        const hasData = (await db.owners.count()) > 0;
        if (
          hasData &&
          !(await confirm({
            title: 'Load demo data?',
            message: 'This replaces ALL your current data with demo data. Export a backup first if you want to keep it.',
            confirmLabel: 'Replace with demo data',
            danger: true,
          }))
        )
          return;
        setBusy(true);
        try {
          await loadDemoData();
          toast('Demo data loaded');
        } catch (e) {
          toast(e instanceof Error ? e.message : 'Could not load demo data', 'error');
        } finally {
          setBusy(false);
        }
      }}
    >
      <Sparkles size={18} aria-hidden="true" /> {busy ? 'Loading…' : 'Load demo data'}
    </Button>
  );
}
