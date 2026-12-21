import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Ban,
  Camera,
  CheckCircle2,
  CircleDot,
  Clock,
  Dog,
  Cat,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Trash2,
  UserX,
  XCircle,
} from 'lucide-react';
import { db } from '@/db/db';
import type { AppointmentStatus, Pet } from '@/db/schema';
import { STATUS_LABELS } from '@/domain/appointments';
import { PET_VACCINE_STATUS_LABELS, type PetVaccineStatus } from '@/domain/vaccines';
import { centsToDollarsString, dollarsToCents, formatPhone, normalizePhone } from '@/domain/format';
import { savePhotoFile } from '@/lib/photos';
import { Badge, Button, Field, Modal, cx, inputClass, type BadgeTone } from './ui';
import { useFeedback } from './feedback';

const STATUS_TONE: Record<AppointmentStatus, BadgeTone> = {
  booked: 'blue',
  checked_in: 'amber',
  completed: 'green',
  no_show: 'red',
  cancelled: 'gray',
};
const STATUS_ICON: Record<AppointmentStatus, ReactNode> = {
  booked: <CircleDot size={14} aria-hidden="true" />,
  checked_in: <Clock size={14} aria-hidden="true" />,
  completed: <CheckCircle2 size={14} aria-hidden="true" />,
  no_show: <UserX size={14} aria-hidden="true" />,
  cancelled: <Ban size={14} aria-hidden="true" />,
};
export const STATUS_BORDER: Record<AppointmentStatus, string> = {
  booked: 'border-l-blue-500',
  checked_in: 'border-l-amber-500',
  completed: 'border-l-green-600',
  no_show: 'border-l-red-600',
  cancelled: 'border-l-slate-400',
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]} icon={STATUS_ICON[status]} testId="status-badge">
      {STATUS_LABELS[status]}
    </Badge>
  );
}

const VAX_TONE: Record<PetVaccineStatus, BadgeTone> = {
  ok: 'green',
  expiring: 'amber',
  expired: 'red',
  missing_rabies: 'purple',
};
const VAX_ICON: Record<PetVaccineStatus, ReactNode> = {
  ok: <ShieldCheck size={14} aria-hidden="true" />,
  expiring: <AlertTriangle size={14} aria-hidden="true" />,
  expired: <ShieldAlert size={14} aria-hidden="true" />,
  missing_rabies: <ShieldQuestion size={14} aria-hidden="true" />,
};
export function VaccineChip({ status, label }: { status: PetVaccineStatus; label?: string }) {
  return (
    <Badge tone={VAX_TONE[status]} icon={VAX_ICON[status]} testId={`vax-${status}`}>
      {label ?? PET_VACCINE_STATUS_LABELS[status]}
    </Badge>
  );
}

export function RecordStatusChip({ status }: { status: 'ok' | 'expiring' | 'expired' }) {
  const label = status === 'ok' ? 'Valid' : status === 'expiring' ? 'Expiring soon' : 'Expired';
  return <VaccineChip status={status} label={label} />;
}

/** Phone input: shows US format while typing, emits digits only. */
export function PhoneInput({
  label,
  value,
  onChange,
  error,
  required,
  id,
}: {
  label: string;
  value: string;
  onChange: (digits: string) => void;
  error?: string | null;
  required?: boolean;
  id?: string;
}) {
  const auto = useId();
  const iid = id ?? auto;
  return (
    <Field label={label} htmlFor={iid} error={error} required={required}>
      <input
        id={iid}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        className={cx(inputClass, error && 'border-red-600')}
        value={formatPhone(value)}
        placeholder="(555) 123-4567"
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(normalizePhone(e.target.value).slice(0, 10))}
      />
    </Field>
  );
}

/** Dollar input that stores integer cents. */
export function MoneyInput({
  label,
  cents,
  onChange,
  id,
  wrapClass,
  hint,
}: {
  label: string;
  cents: number;
  onChange: (cents: number) => void;
  id?: string;
  wrapClass?: string;
  hint?: string;
}) {
  const auto = useId();
  const iid = id ?? auto;
  const [text, setText] = useState(centsToDollarsString(cents));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(centsToDollarsString(cents));
  }, [cents]);
  return (
    <Field label={label} htmlFor={iid} className={wrapClass} hint={hint}>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400" aria-hidden="true">
          $
        </span>
        <input
          id={iid}
          inputMode="decimal"
          className={cx(inputClass, 'pl-7')}
          value={text}
          onFocus={(e) => {
            focused.current = true;
            e.currentTarget.select();
          }}
          onBlur={() => {
            focused.current = false;
            setText(centsToDollarsString(Math.max(0, dollarsToCents(text))));
          }}
          onChange={(e) => {
            setText(e.target.value);
            onChange(Math.max(0, dollarsToCents(e.target.value)));
          }}
        />
      </div>
    </Field>
  );
}

/** Object URL for a stored photo, revoked on unmount. */
export function usePhotoUrl(photoId: string | null | undefined): string | null {
  const photo = useLiveQuery(() => (photoId ? db.photos.get(photoId) : undefined), [photoId]);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photo?.blob) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(photo.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);
  return url;
}

/** Lazily-loaded thumbnail: the blob is only read once the element scrolls into view. */
export function PhotoThumb({
  photoId,
  alt,
  size = 80,
  onRemove,
}: {
  photoId: string;
  alt: string;
  size?: number;
  onRemove?: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (visible || !ref.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true);
        io.disconnect();
      }
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [visible]);
  const url = usePhotoUrl(visible ? photoId : null);
  return (
    <span className="relative inline-block">
      <button
        ref={ref}
        type="button"
        onClick={() => setOpen(true)}
        className="block overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
        style={{ width: size, height: size }}
        aria-label={`View photo: ${alt}`}
      >
        {url && <img src={url} alt={alt} loading="lazy" className="h-full w-full object-cover" />}
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove photo: ${alt}`}
          className="absolute -right-2 -top-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-red-700 text-white shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      )}
      <PhotoViewer open={open} onClose={() => setOpen(false)} photoId={photoId} alt={alt} />
    </span>
  );
}

export function PhotoViewer({ open, onClose, photoId, alt }: { open: boolean; onClose: () => void; photoId: string; alt: string }) {
  const url = usePhotoUrl(open ? photoId : null);
  return (
    <Modal open={open} onClose={onClose} title={alt} wide>
      {url ? <img src={url} alt={alt} className="mx-auto max-h-[70vh] w-auto rounded-lg" /> : <p>Loading…</p>}
    </Modal>
  );
}

/** Camera / file picker that compresses and stores photos. */
export function PhotoPicker({
  label,
  onAdded,
  multiple,
  testId,
}: {
  label: string;
  onAdded: (ids: string[]) => void;
  multiple?: boolean;
  testId?: string;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  return (
    <div>
      <label
        htmlFor={id}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 font-medium text-slate-800 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-accent-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
      >
        <Camera size={18} aria-hidden="true" />
        {busy ? 'Saving…' : label}
      </label>
      <input
        id={id}
        data-testid={testId}
        type="file"
        accept="image/*"
        capture="environment"
        multiple={multiple}
        className="sr-only"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (!files.length) return;
          setBusy(true);
          try {
            const ids: string[] = [];
            for (const f of files) ids.push(await savePhotoFile(f));
            onAdded(ids);
          } catch (err) {
            toast(err instanceof Error ? err.message : 'Could not save photo.', 'error');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

export function PetAvatar({ pet, size = 48 }: { pet: Pick<Pet, 'photoId' | 'name' | 'species'>; size?: number }) {
  const url = usePhotoUrl(pet.photoId);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-100 text-accent-800 dark:bg-accent-900 dark:text-accent-100"
      style={{ width: size, height: size }}
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : pet.species === 'cat' ? (
        <Cat size={size * 0.55} aria-hidden="true" />
      ) : (
        <Dog size={size * 0.55} aria-hidden="true" />
      )}
    </span>
  );
}

/** Canvas signature pad (touch, pen and mouse via Pointer Events). */
export function SignaturePad({ onChange, label = 'Signature' }: { onChange: (dataUrl: string | null) => void; label?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasInk = useRef(false);
  const labelId = useId();

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    const rect = c.getBoundingClientRect();
    c.width = Math.max(1, Math.round(rect.width * ratio));
    c.height = Math.max(1, Math.round(rect.height * ratio));
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const clear = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const r = c.getBoundingClientRect();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, r.width, r.height);
    hasInk.current = false;
    onChange(null);
  };

  return (
    <div>
      <p id={labelId} className="mb-1 text-sm font-medium text-slate-800 dark:text-slate-200">
        {label}
      </p>
      <canvas
        ref={canvasRef}
        role="img"
        aria-labelledby={labelId}
        data-testid="signature-pad"
        className="h-44 w-full touch-none rounded-lg border-2 border-dashed border-slate-400 bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          drawing.current = true;
          const ctx = e.currentTarget.getContext('2d');
          const p = pos(e);
          ctx?.beginPath();
          ctx?.moveTo(p.x, p.y);
          ctx?.lineTo(p.x + 0.1, p.y + 0.1);
          ctx?.stroke();
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = e.currentTarget.getContext('2d');
          const p = pos(e);
          ctx?.lineTo(p.x, p.y);
          ctx?.stroke();
          hasInk.current = true;
        }}
        onPointerUp={(e) => {
          if (!drawing.current) return;
          drawing.current = false;
          hasInk.current = true;
          onChange(e.currentTarget.toDataURL('image/png'));
        }}
        onPointerLeave={(e) => {
          if (drawing.current) {
            drawing.current = false;
            onChange(e.currentTarget.toDataURL('image/png'));
          }
        }}
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-sm text-slate-600 dark:text-slate-400">Sign with a finger, pen or mouse.</span>
        <Button size="sm" variant="ghost" onClick={clear}>
          <XCircle size={16} aria-hidden="true" /> Clear
        </Button>
      </div>
    </div>
  );
}
