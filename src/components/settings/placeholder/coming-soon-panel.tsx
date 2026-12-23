import Link from "next/link";
import { SettingsCard, SettingsPageHeader } from "@/components/settings/shell/settings-ui";

export function ComingSoonSettingsPanel({
  title,
  description,
  links,
}: {
  title: string;
  description: string;
  links?: Array<{ href: string; label: string }>;
}) {
  return (
    <div className="space-y-6">
      <SettingsPageHeader title={title} description={description} />
      <SettingsCard title="Coming in the next release">
        <p className="text-sm text-muted-foreground">
          This section matches DriveIQ settings. Core company, Amazon sync, checklist, and vans
          settings are available now. Tell us if you need this module prioritized.
        </p>
        {links?.length ? (
          <ul className="mt-4 space-y-2">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-sm font-medium text-orange hover:underline"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </SettingsCard>
    </div>
  );
}