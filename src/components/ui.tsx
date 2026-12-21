import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Link, useNavigate, type LinkProps } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';

export function cx(...c: Array<string | false | null | undefined>): string {
  return c.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';
const variantClass: Record<Variant, string> = {
  primary: 'bg-accent-600 text-white hover:bg-accent-700 active:bg-accent-800 border border-accent-600',
  secondary:
    'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600 dark:hover:bg-slate-700',
  danger: 'bg-red-700 text-white hover:bg-red-800 border border-red-700',
  success: 'bg-green-700 text-white hover:bg-green-800 border border-green-700',
  ghost:
    'bg-transparent text-slate-700 hover:bg-slate-100 border border-transparent dark:text-slate-200 dark:hover:bg-slate-800',
};
const baseBtn =
  'inline-flex items-center justify-center gap-2 rounded-lg px-4 min-h-11 text-base font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 select-none';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'md' | 'sm';
  block?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', block, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(baseBtn, variantClass[variant], size === 'sm' && 'px-3 text-sm', block && 'w-full', className)}
      {...rest}
    />
  );
});

export function LinkButton({
  variant = 'secondary',
  block,
  className,
  ...rest
}: LinkProps & { variant?: Variant; block?: boolean }) {
  return <Link className={cx(baseBtn, variantClass[variant], block && 'w-full', className)} {...rest} />;
}

export function AButton({
  variant = 'secondary',
  className,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant }) {
  return <a className={cx(baseBtn, variantClass[variant], className)} {...rest} />;
}

export const inputClass =
  'block w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus:border-accent-500 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-100 dark:placeholder:text-slate-400 disabled:opacity-60';

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
  required,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor: string;
  className?: string;
  required?: boolean;
}) {
  return (
    <div className={cx('flex flex-col gap-1 min-w-0', className)}>
      <div className="flex items-baseline gap-1">
        <label htmlFor={htmlFor} className="text-sm font-medium text-slate-800 dark:text-slate-200">
          {label}
        </label>
        {required && (
          <span className="text-sm text-red-700 dark:text-red-400" aria-hidden="true">
            *
          </span>
        )}
      </div>
      {children}
      {hint && !error && <p className="text-sm text-slate-600 dark:text-slate-400">{hint}</p>}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  wrapClass?: string;
};
export const TextInput = forwardRef<HTMLInputElement, InputProps>(function TextInput(
  { label, hint, error, wrapClass, id, className, required, ...rest },
  ref,
) {
  const auto = useId();
  const iid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={iid} className={wrapClass} required={required}>
      <input
        ref={ref}
        id={iid}
        className={cx(inputClass, error && 'border-red-600', className)}
        aria-invalid={error ? true : undefined}
        required={required}
        {...rest}
      />
    </Field>
  );
});

export function TextArea({
  label,
  hint,
  error,
  wrapClass,
  id,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  wrapClass?: string;
}) {
  const auto = useId();
  const iid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={iid} className={wrapClass}>
      <textarea id={iid} rows={3} className={cx(inputClass, 'min-h-[5.5rem]', className)} {...rest} />
    </Field>
  );
}

export function Select({
  label,
  hint,
  error,
  wrapClass,
  id,
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  wrapClass?: string;
}) {
  const auto = useId();
  const iid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={iid} className={wrapClass}>
      <select id={iid} className={cx(inputClass, 'pr-8', className)} {...rest}>
        {children}
      </select>
    </Field>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  id,
  description,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  id?: string;
  description?: ReactNode;
}) {
  const auto = useId();
  const iid = id ?? auto;
  return (
    <label
      htmlFor={iid}
      className="flex items-start gap-3 min-h-11 py-2 cursor-pointer text-slate-800 dark:text-slate-200"
    >
      <input
        id={iid}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-6 w-6 shrink-0 rounded border-slate-400 accent-accent-600 focus-visible:ring-2 focus-visible:ring-accent-500"
      />
      <span className="min-w-0">
        <span className="block">{label}</span>
        {description && <span className="block text-sm text-slate-600 dark:text-slate-400">{description}</span>}
      </span>
    </label>
  );
}

export function Card({ children, className, as: As = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'li' | 'article' }) {
  return (
    <As
      className={cx(
        'rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800/60',
        className,
      )}
    >
      {children}
    </As>
  );
}

export function SectionTitle({ children, action, id }: { children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-2 mt-6 flex-wrap">
      <h2 id={id} className="text-lg font-semibold text-slate-900 dark:text-slate-100">
        {children}
      </h2>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  back,
  actions,
  subtitle,
}: {
  title: ReactNode;
  back?: string | true;
  actions?: ReactNode;
  subtitle?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-2 min-w-0">
        {back && (
          <button
            type="button"
            onClick={() => (back === true ? navigate(-1) : navigate(back))}
            className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
            aria-label="Back"
          >
            <ArrowLeft aria-hidden="true" />
          </button>
        )}
        <div className="min-w-0 pt-1">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white break-words">{title}</h1>
          {subtitle && <div className="text-slate-600 dark:text-slate-400 mt-0.5">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const badgeTones = {
  blue: 'bg-blue-100 text-blue-900 border-blue-200 dark:bg-blue-900/40 dark:text-blue-100 dark:border-blue-800',
  amber: 'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-900/40 dark:text-amber-100 dark:border-amber-800',
  green: 'bg-green-100 text-green-900 border-green-200 dark:bg-green-900/40 dark:text-green-100 dark:border-green-800',
  red: 'bg-red-100 text-red-900 border-red-200 dark:bg-red-900/40 dark:text-red-100 dark:border-red-800',
  gray: 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-700 dark:text-slate-100 dark:border-slate-600',
  teal: 'bg-accent-100 text-accent-900 border-accent-200 dark:bg-accent-900/50 dark:text-accent-100 dark:border-accent-800',
  purple: 'bg-violet-100 text-violet-900 border-violet-200 dark:bg-violet-900/40 dark:text-violet-100 dark:border-violet-800',
} as const;
export type BadgeTone = keyof typeof badgeTones;

export function Badge({ tone = 'gray', children, icon, className, testId }: { tone?: BadgeTone; children: ReactNode; icon?: ReactNode; className?: string; testId?: string }) {
  return (
    <span
      data-testid={testId}
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm font-medium whitespace-nowrap',
        badgeTones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function EmptyState({ icon, title, children, actions }: { icon?: ReactNode; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 p-8 gap-3">
      {icon && <div className="text-accent-600 dark:text-accent-300">{icon}</div>}
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
      {children && <div className="text-slate-600 dark:text-slate-400 max-w-md">{children}</div>}
      {actions && <div className="flex flex-wrap justify-center gap-2 mt-2">{actions}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cx(
        'w-[calc(100%-1.5rem)] max-h-[90vh] rounded-2xl p-0 shadow-xl bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 backdrop:bg-black/50',
        wide ? 'max-w-3xl' : 'max-w-lg',
      )}
    >
      {open && (
        <div className="flex max-h-[90vh] flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 px-4 py-2">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="overflow-y-auto px-4 py-4">{children}</div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 dark:border-slate-700 px-4 py-3">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

export function Banner({
  tone = 'amber',
  children,
  action,
  icon,
  testId,
}: {
  tone?: 'amber' | 'red' | 'blue' | 'green';
  children: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  testId?: string;
}) {
  const tones = {
    amber: 'bg-amber-50 border-amber-300 text-amber-950 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-100',
    red: 'bg-red-50 border-red-300 text-red-950 dark:bg-red-950/40 dark:border-red-700 dark:text-red-100',
    blue: 'bg-blue-50 border-blue-300 text-blue-950 dark:bg-blue-950/40 dark:border-blue-700 dark:text-blue-100',
    green: 'bg-green-50 border-green-300 text-green-950 dark:bg-green-950/40 dark:border-green-700 dark:text-green-100',
  };
  return (
    <div
      role="status"
      data-testid={testId}
      className={cx('flex flex-wrap items-center gap-3 rounded-xl border p-3', tones[tone])}
    >
      {icon && <span aria-hidden="true" className="shrink-0">{icon}</span>}
      <div className="flex-1 min-w-[12rem]">{children}</div>
      {action}
    </div>
  );
}

export function Stat({ label, value, to, testId, tone }: { label: string; value: ReactNode; to?: string; testId?: string; tone?: 'red' | 'amber' }) {
  const inner = (
    <>
      <span
        className={cx(
          'text-3xl font-bold',
          tone === 'red' ? 'text-red-700 dark:text-red-400' : tone === 'amber' ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white',
        )}
        data-testid={testId}
      >
        {value}
      </span>
      <span className="text-sm text-slate-700 dark:text-slate-300">{label}</span>
    </>
  );
  const cls =
    'flex flex-col gap-1 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800/60 min-w-0';
  return to ? (
    <Link to={to} className={cx(cls, 'hover:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500')}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function DefinitionList({ items }: { items: Array<[string, ReactNode]> }) {
  const shown = items.filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
      {shown.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-sm text-slate-600 dark:text-slate-400">{k}</dt>
          <dd className="text-slate-900 dark:text-slate-100 break-words whitespace-pre-line">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
