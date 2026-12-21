import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { Button, Modal, TextInput } from './ui';

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: { label: string; onClick: () => void };
}
interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Require the user to type this word to confirm (e.g. DELETE). */
  typeToConfirm?: string;
}

interface FeedbackCtx {
  toast: (message: string, tone?: ToastTone, action?: ToastItem['action']) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
}
const Ctx = createContext<FeedbackCtx | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState('');
  const counter = useRef(0);

  const toast = useCallback<FeedbackCtx['toast']>((message, tone = 'success', action) => {
    const id = ++counter.current;
    setToasts((t) => [...t, { id, message, tone, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 8000 : 4000);
  }, []);

  const confirm = useCallback<FeedbackCtx['confirm']>((opts) => {
    setTyped('');
    return new Promise<boolean>((resolve) => setDialog({ ...opts, resolve }));
  }, []);

  const close = (v: boolean) => {
    dialog?.resolve(v);
    setDialog(null);
  };
  const canConfirm = !dialog?.typeToConfirm || typed.trim() === dialog.typeToConfirm;

  return (
    <Ctx.Provider value={{ toast, confirm }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 md:bottom-4 z-50 flex flex-col items-center gap-2 px-3"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
          >
            {t.tone === 'success' && <CheckCircle2 aria-hidden="true" className="shrink-0 text-green-400 dark:text-green-700" />}
            {t.tone === 'error' && <AlertTriangle aria-hidden="true" className="shrink-0 text-red-400 dark:text-red-700" />}
            {t.tone === 'info' && <Info aria-hidden="true" className="shrink-0 text-blue-300 dark:text-blue-700" />}
            <span>{t.message}</span>
            {t.action && (
              <button
                type="button"
                className="ml-2 min-h-11 rounded-lg px-3 font-semibold underline"
                onClick={() => {
                  t.action!.onClick();
                  setToasts((all) => all.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
      <Modal
        open={!!dialog}
        onClose={() => close(false)}
        title={dialog?.title ?? ''}
        footer={
          <>
            <Button onClick={() => close(false)}>{dialog?.cancelLabel ?? 'Cancel'}</Button>
            <Button
              variant={dialog?.danger ? 'danger' : 'primary'}
              disabled={!canConfirm}
              onClick={() => close(true)}
              data-testid="confirm-ok"
            >
              {dialog?.confirmLabel ?? 'OK'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="text-slate-700 dark:text-slate-300">{dialog?.message}</div>
          {dialog?.typeToConfirm && (
            <TextInput
              label={`Type ${dialog.typeToConfirm} to confirm`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
            />
          )}
        </div>
      </Modal>
    </Ctx.Provider>
  );
}

export function useFeedback(): FeedbackCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFeedback must be used inside FeedbackProvider');
  return c;
}
