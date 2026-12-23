import { SettingsNav } from "@/components/settings/shell/settings-nav";

export function SettingsShell({
  tenantName,
  children,
}: {
  tenantName?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 lg:flex-row lg:items-start">
      <aside className="w-full shrink-0 lg:sticky lg:top-4 lg:w-64 xl:w-72">
        <SettingsNav tenantName={tenantName} />
      </aside>
      <main className="min-w-0 flex-1 space-y-6">{children}</main>
    </div>
  );
}