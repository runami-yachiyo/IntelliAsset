import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from 'react';
import { api, errorText, type Envelope } from './api';
import { useLanguage } from './providers';
export function useLoad<T>(url: string) {
  const [data, setData] = useState<T>(),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    const control = new AbortController();
    setLoading(true);
    setError('');
    void api
      .get<Envelope<T>>(url, { signal: control.signal })
      .then((r) => {
        if (!control.signal.aborted) setData(r.data.data);
      })
      .catch((e) => {
        if (!control.signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!control.signal.aborted) setLoading(false);
      });
    return () => control.abort();
  }, [url, version]);
  return { data, error, loading, reload };
}
export function ErrorNotice({ message }: { message?: string }) {
  const { t } = useLanguage();
  return message ? (
    <p
      role="alert"
      className="my-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
    >
      {t(message)}
    </p>
  ) : null;
}
export function Loading() {
  const { t } = useLanguage();
  return (
    <p role="status" className="py-8 text-sm text-slate-500">
      <span className="spinner mr-2" />
      {t('Loading…')}
    </p>
  );
}
export function PageTitle({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <header className="page-heading mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">{t('Your workspace')}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{t(title)}</h1>
        {description && <p className="mt-2 text-sm text-slate-500">{t(description)}</p>}
      </div>
      {children}
    </header>
  );
}
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={'panel ' + className}>{children}</section>;
}
export function Badge({ status }: { status: string }) {
  const { t } = useLanguage();
  return (
    <span
      className={
        'inline-block rounded-md px-2.5 py-1 text-xs ' +
        (['Attention', 'Expired', 'Overdue', 'Expiring', 'Due soon'].includes(status)
          ? 'bg-amber-50 text-amber-800'
          : 'bg-[#e5f0fc] text-[#2563a6]')
      }
    >
      {t(status)}
    </span>
  );
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    { t } = useLanguage();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => {
      if (d?.open) d.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={t(title)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(94vw,680px)] overflow-y-auto rounded-xl border-0 bg-[#f4f8fd] p-0 text-[#203247] shadow-xl backdrop:bg-black/30"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
        <h2 className="text-xl font-semibold">{t(title)}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('Close')}>
          ×
        </button>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
}
export function Field({
  label,
  name,
  type = 'text',
  defaultValue = '',
  required = false,
  children,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string | number | null;
  required?: boolean;
  children?: ReactNode;
}) {
  const { t } = useLanguage(),
    id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>
        {t(label)}
        {required ? ' *' : ''}
      </label>
      {children ? (
        <select id={id} name={name} defaultValue={defaultValue ?? ''} required={required}>
          {children}
        </select>
      ) : type === 'textarea' ? (
        <textarea id={id} name={name} rows={3} defaultValue={defaultValue ?? ''} />
      ) : (
        <input
          id={id}
          name={name}
          type={type}
          defaultValue={defaultValue ?? ''}
          required={required}
          {...(type === 'number' ? { min: 0, step: '.01' } : {})}
        />
      )}
    </div>
  );
}
export function SaveButton({ busy, label = 'Save' }: { busy: boolean; label?: string }) {
  const { t } = useLanguage();
  return (
    <button className="btn btn-primary" disabled={busy} aria-busy={busy} type="submit">
      {busy && <span className="spinner mr-2" />}
      {t(busy ? 'Saving…' : label)}
    </button>
  );
}
export function useSubmit() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const { t } = useLanguage();
  return {
    busy,
    error,
    setError,
    async submit(
      event: FormEvent<HTMLFormElement>,
      action: (body: Record<string, FormDataEntryValue>) => Promise<void>,
    ) {
      event.preventDefault();
      if (pending.current) return;
      const values = Object.fromEntries(new FormData(event.currentTarget));
      pending.current = true;
      setBusy(true);
      setError('');
      try {
        await action(values);
      } catch (e) {
        setError(t(errorText(e)));
      } finally {
        pending.current = false;
        setBusy(false);
      }
    },
  };
}
export const day = (v: string | null | undefined) => (v ? v.slice(0, 10) : '');
export function useMoney() {
  const { lang } = useLanguage();
  return (value: number | string | null | undefined) =>
    new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-GB', {
      style: 'currency',
      currency: 'THB',
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);
}
