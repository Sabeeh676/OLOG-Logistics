"use client";

import Link from "next/link";
import { FileText, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { DriverLicenseUploads } from "@/components/employees/driver-license-uploads";
import { apiClient } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import { formatEmployeeDocumentCategory } from "@/lib/hr/document-categories";
import {
  formatOnboardingStatus,
  getOnboardingStatusBadge,
} from "@/lib/hr/onboarding-status";
import { cn } from "@/lib/utils";

type EmployeeHrPanelProps = {
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    onboardingStatus: string;
  };
  onClose: () => void;
};

type OnboardingItem = {
  id: string;
  status: string;
  requirement: { title: string };
  document: { downloadUrl: string; title: string } | null;
};

type EmployeeDocument = {
  id: string;
  title: string;
  category: string;
  fileSize: number;
  downloadUrl: string;
  createdAt: string;
};

export function EmployeeHrPanel({ employee, onClose }: EmployeeHrPanelProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState<OnboardingItem[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [status, setStatus] = useState(employee.onboardingStatus);

  const load = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const [onboarding, docs] = await Promise.all([
        apiClient<{
          onboardingStatus: string;
          items: OnboardingItem[];
        }>(`/api/v1/hr/onboarding/employees/${employee.id}`),
        apiClient<EmployeeDocument[]>(`/api/v1/hr/employees/${employee.id}/documents`),
      ]);
      setStatus(onboarding.onboardingStatus);
      setItems(onboarding.items);
      setDocuments(docs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load HR records.");
    } finally {
      setLoading(false);
    }
  }, [employee.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const badge = getOnboardingStatusBadge(status);
  const name = formatFullName(employee.firstName, employee.lastName);

  return (
    <>
      <div className="fixed inset-0 z-40 bg-navy/40 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-lg font-semibold text-navy">{name}</h3>
            <p className="font-mono text-xs font-medium text-navy">{employee.employeeCode}</p>
            <p className="text-xs text-muted-foreground">HR & onboarding</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-navy"
            aria-label="Close panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading…
            </div>
          ) : error ? (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span
                  className={cn(
                    "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
                    badge.className
                  )}
                >
                  {badge.label}
                </span>
                <Link
                  href="/dashboard/hr"
                  className="text-sm font-medium text-orange hover:underline"
                >
                  Open HR dashboard
                </Link>
              </div>

              <section>
                <h4 className="text-sm font-semibold text-navy">Onboarding checklist</h4>
                {items.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    No onboarding requirements configured.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm"
                      >
                        <div className="font-medium text-navy">{item.requirement.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatOnboardingStatus(item.status)}
                        </div>
                        {item.document && (
                          <a
                            href={item.document.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-xs text-orange hover:underline"
                          >
                            <FileText className="h-3 w-3" />
                            {item.document.title}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <DriverLicenseUploads employeeId={employee.id} />
              </section>

              <section>
                <h4 className="text-sm font-semibold text-navy">Document vault</h4>
                {documents.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">No documents on file.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {documents.map((doc) => (
                      <li
                        key={doc.id}
                        className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium text-navy">{doc.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatEmployeeDocumentCategory(doc.category)} ·{" "}
                            {(doc.fileSize / 1024).toFixed(0)} KB
                          </p>
                        </div>
                        <a
                          href={doc.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-orange hover:underline"
                        >
                          Open
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
