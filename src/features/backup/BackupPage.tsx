import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Trash2, Upload } from 'lucide-react';
import { deleteAllData, ensureInitialized } from '@/db/repo';
import { BACKUP_TABLE_LABELS, BACKUP_TABLES, backupFileName, parseBackup, type BackupFile, type BackupTableName } from '@/domain/backup';
import { formatDateTime } from '@/domain/format';
import { useSettings } from '@/hooks/data';
import { downloadBlob } from '@/lib/storage';
import { Banner, Button, Card, Modal, PageHeader, SectionTitle } from '@/components/ui';
import { useFeedback } from '@/components/feedback';
import { createBackup, importBackup } from './backupService';
import { LoadDemoButton } from './LoadDemoButton';
import { isDemoMode } from '@/license/demo';

export function BackupPage() {
  const settings = useSettings();
  const navigate = useNavigate();
  const { toast, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ backup: BackupFile; counts: Record<BackupTableName, number>; fileName: string } | null>(null);
  const [mode, setMode] = useState<'replace' | 'merge'>('merge');
  const demo = isDemoMode();

  const doExport = async () => {
    setBusy(true);
    try {
      const now = new Date();
      const backup = await createBackup(now);
      const name = backupFileName(now);
      downloadBlob(new Blob([JSON.stringify(backup)], { type: 'application/json' }), name);
      toast(`Backup saved: ${name}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Backup failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    setImportError(null);
    if (!file) return;
    const text = await file.text();
    const r = parseBackup(text);
    if (!r.ok) {
      setImportError(r.error);
      return;
    }
    setMode('merge');
    setPreview({ backup: r.backup, counts: r.counts, fileName: file.name });
  };

  const doImport = async () => {
    if (!preview) return;
    if (
      mode === 'replace' &&
      !(await confirm({
        title: 'Replace all data?',
        message: 'Everything currently in the app will be deleted and replaced with this backup. This cannot be undone.',
        confirmLabel: 'Replace all',
        danger: true,
      }))
    )
      return;
    setBusy(true);
    try {
      await importBackup(preview.backup, mode);
      setPreview(null);
      toast(mode === 'replace' ? 'Backup restored' : 'Backup merged');
    } catch (e) {
      setImportError(`Import failed, nothing was changed. ${e instanceof Error ? e.message : ''}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Backup & data" />
      <Banner tone="blue">
        Your data is stored only on this device. Export a backup regularly and keep it somewhere safe (email it to yourself or save it to cloud storage).
      </Banner>
      {demo && <p className="mt-2 font-medium">Backup export and import are turned off in demo mode.</p>}

      <SectionTitle>Export</SectionTitle>
      <Card className="space-y-3">
        <p>
          Last backup: <strong data-testid="last-backup">{settings.lastBackupAt ? formatDateTime(settings.lastBackupAt) : 'Never'}</strong>
        </p>
        <Button variant="primary" onClick={doExport} disabled={busy || demo}>
          <Download size={18} aria-hidden="true" /> Export full backup
        </Button>
        <p className="text-sm text-slate-600 dark:text-slate-400">Includes all clients, pets, appointments, payments, settings and photos.</p>
      </Card>

      <SectionTitle>Import</SectionTitle>
      <Card className="space-y-3">
        <label
          htmlFor="import-file"
          aria-disabled={demo}
          className="aria-disabled:pointer-events-none aria-disabled:opacity-50 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 font-medium hover:bg-slate-50 focus-within:ring-2 focus-within:ring-accent-500 dark:border-slate-600 dark:bg-slate-800"
        >
          <Upload size={18} aria-hidden="true" /> Choose backup file
        </label>
        <input
          id="import-file"
          type="file"
          accept="application/json,.json"
          className="sr-only"
          data-testid="import-input"
          disabled={demo}
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {importError && (
          <p role="alert" data-testid="import-error" className="rounded-lg bg-red-50 p-3 text-red-900 dark:bg-red-950/50 dark:text-red-100">
            {importError}
          </p>
        )}
      </Card>

      <SectionTitle>Other</SectionTitle>
      <Card className="flex flex-wrap gap-2">
        <LoadDemoButton />
        <Button
          variant="danger"
          onClick={async () => {
            if (
              await confirm({
                title: 'Delete all data?',
                message: 'This permanently deletes every client, pet, appointment, payment, photo and setting on this device.',
                confirmLabel: 'Delete everything',
                danger: true,
                typeToConfirm: 'DELETE',
              })
            ) {
              await deleteAllData();
              await ensureInitialized();
              toast('All data deleted');
              navigate('/');
            }
          }}
        >
          <Trash2 size={18} aria-hidden="true" /> Delete all data
        </Button>
      </Card>

      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        title="Import backup"
        footer={
          <>
            <Button onClick={() => setPreview(null)}>Cancel</Button>
            <Button variant={mode === 'replace' ? 'danger' : 'primary'} onClick={doImport} disabled={busy} data-testid="import-confirm">
              {mode === 'replace' ? 'Replace all data' : 'Merge into my data'}
            </Button>
          </>
        }
      >
        {preview && (
          <div className="space-y-3">
            <p>
              <strong>{preview.fileName}</strong>
              <br />
              Made {formatDateTime(preview.backup.exportedAt)} (app version {preview.backup.appVersion})
            </p>
            <p data-testid="import-preview">
              This file contains{' '}
              {BACKUP_TABLES.filter((t) => t !== 'settings')
                .map((t) => `${preview.counts[t]} ${BACKUP_TABLE_LABELS[t]}`)
                .join(', ')}
              .
            </p>
            <fieldset className="space-y-2">
              <legend className="font-medium">How to import</legend>
              <label className="flex items-start gap-3 min-h-11">
                <input type="radio" name="import-mode" className="mt-1 h-5 w-5 accent-accent-600" checked={mode === 'merge'} onChange={() => setMode('merge')} />
                <span>
                  <strong>Merge</strong> — keep my data and add records from the file. When the same record exists in both, the newer one wins.
                </span>
              </label>
              <label className="flex items-start gap-3 min-h-11">
                <input type="radio" name="import-mode" className="mt-1 h-5 w-5 accent-accent-600" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                <span>
                  <strong>Replace all</strong> — delete everything on this device and restore exactly what is in the file.
                </span>
              </label>
            </fieldset>
          </div>
        )}
      </Modal>
    </div>
  );
}
