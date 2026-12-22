import { useState } from 'react';
import { Download } from 'lucide-react';
import { createBackup } from '@/features/backup/backupService';
import { backupFileName } from '@/domain/backup';
import { downloadBlob } from '@/lib/storage';
import { Button } from '@/components/ui';
import { useFeedback } from '@/components/feedback';

/** The groomer's data is theirs: this stays available whatever the license says. */
export function ExportBackupButton() {
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      block
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const now = new Date();
          const backup = await createBackup(now);
          downloadBlob(new Blob([JSON.stringify(backup)], { type: 'application/json' }), backupFileName(now));
          toast(`Backup saved: ${backupFileName(now)}`);
        } catch (e) {
          toast(e instanceof Error ? e.message : 'Backup failed', 'error');
        } finally {
          setBusy(false);
        }
      }}
    >
      <Download size={18} aria-hidden="true" /> Export backup
    </Button>
  );
}
