import { cn } from "@/lib/utils";

export function SettingsPageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-navy">{title}</h1>
        {description ? (
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function SettingsCard({
  title,
  description,
  children,
  className,
  footer,
}: {
  title?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  footer?: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-border bg-white shadow-sm",
        className
      )}
    >
      {title ? (
        <header className="border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold text-navy">{title}</h2>
          {description ? (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </header>
      ) : null}
      <div className="px-5 py-4">{children}</div>
      {footer ? (
        <footer className="border-t border-border bg-muted/30 px-5 py-3">{footer}</footer>
      ) : null}
    </section>
  );
}

export function SettingsField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-navy">{label}</label>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function SettingsInput({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-navy shadow-sm",
        "focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/20",
        className
      )}
      {...props}
    />
  );
}

export function SettingsSelect({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-navy shadow-sm",
        "focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/20",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function SettingsTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: string; label: string }>;
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={cn(
            "shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            active === tab.id
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsSaveRow({
  saving,
  message,
  error,
  onSave,
  label = "Save",
}: {
  saving: boolean;
  message?: string;
  error?: string;
  onSave: () => void;
  label?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={saving}
        onClick={onSave}
        className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
      >
        {saving ? "Saving…" : label}
      </button>
      {message ? <span className="text-sm text-emerald-700">{message}</span> : null}
      {error ? <span className="text-sm text-red-600">{error}</span> : null}
    </div>
  );
}

export function SettingsAlert({
  variant = "info",
  children,
}: {
  variant?: "info" | "warn";
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border px-4 py-3 text-sm leading-relaxed",
        variant === "info" && "border-violet-200 bg-violet-50 text-violet-950",
        variant === "warn" && "border-amber-200 bg-amber-50 text-amber-950"
      )}
    >
      {children}
    </div>
  );
}