"use client";

import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Info, Loader2, ShieldCheck, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import {
  BUILD_LABEL,
  ROLE_LABEL,
  SEVERITY_LABEL,
  STATUS_LABEL,
  type BuildStatus,
  type Role,
  type Severity,
  type TicketStatus,
} from "@/lib/types";

/* ---------------- Logo ---------------- */

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-display font-bold tracking-tight">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#1c2535" />
        <path d="M9 11h14M9 16h9M9 21h5" stroke="#dff566" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="22.5" cy="21" r="3.6" fill="none" stroke="#dff566" strokeWidth="2.2" />
        <path d="M25 23.6l2.6 2.6" stroke="#dff566" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span style={{ fontSize: size * 0.72 }}>InspectFlow</span>
    </span>
  );
}

/* ---------------- Buttons ---------------- */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "accent" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  loading?: boolean;
};

export function Button({ variant = "secondary", size = "md", loading, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-[background-color,border-color,color,transform] duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0",
        size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2 text-sm",
        variant === "primary" && "bg-brand text-white hover:bg-brandstrong",
        variant === "accent" && "release-accent font-semibold",
        variant === "secondary" && "border border-line bg-surface text-ink hover:border-muted hover:bg-surface2",
        variant === "danger" && "bg-danger text-white hover:opacity-90",
        variant === "ghost" && "text-muted hover:bg-surface2 hover:text-ink",
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

/* ---------------- Form fields ---------------- */

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
}

const inputClass =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted transition-colors hover:border-muted focus:border-brand disabled:opacity-60";

export function Field({ label, hint, error, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input id={id} {...rest} aria-invalid={!!error} aria-describedby={error ? id + "-err" : hint ? id + "-hint" : undefined} className={clsx(inputClass, error && "border-danger")} />
      {hint && !error && <p id={id + "-hint"} className="text-xs text-muted">{hint}</p>}
      {error && <p id={id + "-err"} className="text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}

export function TextArea({ label, hint, error, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <textarea id={id} {...rest} aria-invalid={!!error} aria-describedby={error ? id + "-err" : hint ? id + "-hint" : undefined} className={clsx(inputClass, "min-h-24", error && "border-danger")} />
      {hint && !error && <p id={id + "-hint"} className="text-xs text-muted">{hint}</p>}
      {error && <p id={id + "-err"} className="text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}

export function Select({
  label,
  hint,
  children,
  className,
  ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className="space-y-1">
      {label && <label htmlFor={id} className="text-sm font-medium">{label}</label>}
      <select id={id} {...rest} className={clsx(inputClass, className)}>{children}</select>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/* ---------------- Cards, badges, stats ---------------- */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx("rounded-xl border border-line bg-surface p-5", className)}>{children}</div>;
}

export function Badge({ tone, children, dot }: { tone: "neutral" | "brand" | "danger" | "warn" | "ok"; children: ReactNode; dot?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        tone === "neutral" && "bg-surface2 text-muted",
        tone === "brand" && "bg-brandsoft text-ink",
        tone === "danger" && "bg-dangersoft text-danger",
        tone === "warn" && "bg-warnsoft text-warn",
        tone === "ok" && "bg-oksoft text-ok",
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

export const SeverityBadge = ({ value }: { value: Severity }) => (
  <Badge tone={value === "BLOCKER" ? "danger" : value === "HIGH" ? "warn" : value === "MEDIUM" ? "brand" : "neutral"}>
    {SEVERITY_LABEL[value]}
  </Badge>
);
export const StatusBadge = ({ value }: { value: TicketStatus }) => (
  <Badge dot tone={value === "VERIFIED" ? "ok" : value === "RESOLVED" ? "brand" : value === "IN_PROGRESS" ? "warn" : "neutral"}>
    {STATUS_LABEL[value]}
  </Badge>
);
export const BuildBadge = ({ value }: { value: BuildStatus }) => (
  <Badge dot tone={value === "APPROVED" ? "ok" : value === "REJECTED" ? "danger" : value === "IN_REVIEW" ? "brand" : "neutral"}>
    {BUILD_LABEL[value]}
  </Badge>
);
export const RoleBadge = ({ value }: { value: Role }) => <Badge tone="brand">{ROLE_LABEL[value]}</Badge>;

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "danger" | "warn" | "ok" }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={clsx("font-display mt-1 text-3xl font-bold tabular-nums tracking-tight", tone === "danger" && "text-danger", tone === "warn" && "text-warn", tone === "ok" && "text-ok")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function ProgressBar({ value, max, label, tone = "ok" }: { value: number; max: number; label: string; tone?: "ok" | "warn" | "danger" }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 w-full overflow-hidden rounded-full bg-surface2">
      <div className={clsx("h-full rounded-full transition-[width] duration-500", tone === "ok" && "bg-ok", tone === "warn" && "bg-warn", tone === "danger" && "bg-danger")} style={{ width: pct + "%" }} />
    </div>
  );
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toUpperCase();
  return <span aria-hidden="true" className="inline-grid shrink-0 place-items-center rounded-full bg-lime font-bold text-[#1c2a0a]" style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials}</span>;
}

/** Inline message for permissions, warnings and results. */
export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "permission" | "warn" | "ok" | "danger"; title?: string; children?: ReactNode; action?: ReactNode }) {
  const Icon = tone === "permission" ? ShieldCheck : tone === "warn" || tone === "danger" ? AlertTriangle : tone === "ok" ? CheckCircle2 : Info;
  return (
    <div role={tone === "danger" ? "alert" : "note"} className={clsx("flex flex-wrap items-start gap-3 rounded-xl border px-4 py-3 text-sm",
      tone === "warn" && "border-warn/30 bg-warnsoft", tone === "danger" && "border-danger/30 bg-dangersoft", tone === "ok" && "border-ok/30 bg-oksoft",
      (tone === "info" || tone === "permission") && "border-line bg-surface2")}>
      <Icon className={clsx("mt-0.5 h-4 w-4 shrink-0", tone === "warn" && "text-warn", tone === "danger" && "text-danger", tone === "ok" && "text-ok", (tone === "info" || tone === "permission") && "text-muted")} aria-hidden="true" />
      <div className="min-w-0 flex-1">{title && <p className="font-semibold">{title}</p>}{children && <div className={clsx(title && "mt-0.5", "text-muted")}>{children}</div>}</div>
      {action}
    </div>
  );
}

/* ---------------- States ---------------- */

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3 py-4">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="skeleton h-9 w-1/3 rounded-lg" />
      <div aria-hidden="true" className="skeleton h-28 rounded-xl" />
      <div aria-hidden="true" className="skeleton h-28 rounded-xl" />
    </div>
  );
}

export function ErrorState({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div className="anim-fade flex flex-col items-center gap-3 rounded-xl border border-line bg-surface px-6 py-12 text-center" role="alert">
      <span className="grid size-12 place-items-center rounded-2xl bg-dangersoft text-danger"><AlertTriangle className="h-6 w-6" aria-hidden="true" /></span>
      <p className="max-w-md text-sm">{error.message}</p>
      {retry && <Button onClick={retry}>Try again</Button>}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="anim-fade flex flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      {icon && <div aria-hidden="true" className="mb-1 grid size-14 place-items-center rounded-2xl bg-brandsoft text-ink">{icon}</div>}
      <h3 className="font-display text-lg font-bold tracking-tight">{title}</h3>
      {text && <p className="max-w-md text-sm text-muted">{text}</p>}
      {action && <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, meta }: { title: string; subtitle?: ReactNode; actions?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {subtitle && <div className="mt-1.5 max-w-2xl text-sm text-muted">{subtitle}</div>}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/* ---------------- Modal ---------------- */

export function Modal({ open, title, onClose, children, wide = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const controls = () => Array.from(ref.current?.querySelectorAll<HTMLElement>(
      "a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex='0']",
    ) ?? []).filter((entry) => entry.getClientRects().length > 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); closeRef.current(); }
      if (e.key !== "Tab") return;
      const items = controls();
      const point = e.shiftKey ? items[0] : items.at(-1);
      if (!ref.current?.contains(document.activeElement) || point === document.activeElement) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const items = controls();
    (items.find((entry) => entry.matches("input, textarea, select")) ?? items[0])?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="anim-fade fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/55 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={clsx("anim-pop max-h-[92vh] w-full overflow-auto overscroll-contain rounded-2xl border border-line bg-surface p-6 shadow-xl", wide ? "max-w-6xl" : "max-w-lg")}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-surface2 hover:text-ink"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------------- Toasts ---------------- */

type Toast = { id: number; text: string; kind: "ok" | "error" };
const ToastContext = createContext<(text: string, kind?: Toast["kind"]) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: Toast["kind"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={clsx("anim-toast flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium shadow-lg", t.kind === "ok" ? "border-ok/40 bg-oksoft text-ok" : "border-danger/40 bg-dangersoft text-danger")}>
            {t.kind === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
