"use client";

import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileText,
  FolderOpen,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import type { HrReviewQueueItem } from "@/lib/hr/reconcile-document-reviews";
import { SopsPanel } from "@/components/hr/sops-panel";
import { formatEmployeeDocumentCategory } from "@/lib/hr/document-categories";
import { cn } from "@/lib/utils";

type OnboardingRequirement = {
  id: string;
  title: string;
  description: string | null;
  sortOrder: number;
  requiresUpload: boolean;
  requiresSignature: boolean;
  documentCategory: string | null;
  isRequired: boolean;
  isActive: boolean;
};

type TeamSummary = {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  onboardingStatus: string;
  onboardingCompletedAt: string | null;
  completedCount: number;
  requiredCount: number;
};

type OnboardingItem = {
  id: string;
  status: string;
  requirement: OnboardingRequirement;
  document: { id: string; title: string; downloadUrl: string } | null;
  signatureName: string | null;
  waivedAt: string | null;
  waiveNote: string | null;
};

type EmployeeDocument = {
  id: string;
  title: string;
  category: string;
  fileName: string;
  fileSize: number;
  downloadUrl: string;
  createdAt: string;
  expiresAt?: string | null;
  reviewStatus?: string;
  rejectionNote?: string | null;
};

type PendingReviewDocument = HrReviewQueueItem;

type HrModuleProps = {
  initialRequirements: OnboardingRequirement[];
  initialTeam: TeamSummary[];
  employees: { id: string; label: string }[];
  canManage: boolean;
  canManageSops?: boolean;
  sopViewerOnly?: boolean;
};

type TabId = "team" | "review" | "requirements" | "documents" | "sops";

const REVIEW_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-red-100 text-red-700",
};

const STATUS_STYLES: Record<string, string> = {
  NOT_STARTED: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  COMPLETE: "bg-emerald-100 text-emerald-800",
  WAIVED: "bg-blue-100 text-blue-800",
};

function formatStatus(status: string) {
  return status.replace(/_/g, " ");
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

export function HrModule({
  initialRequirements,
  initialTeam,
  employees,
  canManage,
  canManageSops = false,
  sopViewerOnly = false,
}: HrModuleProps) {
  const [tab, setTab] = useState<TabId>(sopViewerOnly ? "sops" : "team");
  const [requirements, setRequirements] = useState(initialRequirements);
  const [team, setTeam] = useState(initialTeam);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    employees[0]?.id ?? ""
  );
  const [employeeItems, setEmployeeItems] = useState<OnboardingItem[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [waiveItemId, setWaiveItemId] = useState<string | null>(null);
  const [waiveNote, setWaiveNote] = useState("");
  const [pendingReviews, setPendingReviews] = useState<PendingReviewDocument[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [rejectDocId, setRejectDocId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [docExpiresAt, setDocExpiresAt] = useState("");

  const selectedEmployee = useMemo(
    () => team.find((row) => row.employeeId === selectedEmployeeId) ?? null,
    [team, selectedEmployeeId]
  );

  const refreshTeam = useCallback(async () => {
    const data = await apiClient<TeamSummary[]>("/api/v1/hr/onboarding/team");
    setTeam(data);
  }, []);

  const loadPendingReviews = useCallback(async () => {
    setLoadingReviews(true);
    setError("");
    try {
      const data = await apiClient<PendingReviewDocument[]>(
        "/api/v1/hr/documents/pending-review"
      );
      setPendingReviews(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load review queue.");
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  const loadEmployeeDetail = useCallback(async (employeeId: string) => {
    if (!employeeId) return;
    setLoadingDetail(true);
    setError("");
    try {
      const [onboarding, docs] = await Promise.all([
        apiClient<{ items: OnboardingItem[] }>(
          `/api/v1/hr/onboarding/employees/${employeeId}`
        ),
        apiClient<EmployeeDocument[]>(
          `/api/v1/hr/employees/${employeeId}/documents`
        ),
      ]);
      setEmployeeItems(onboarding.items);
      setDocuments(docs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load employee HR data.");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  async function seedDefaults() {
    setSeeding(true);
    setError("");
    try {
      const data = await apiClient<OnboardingRequirement[]>(
        "/api/v1/hr/onboarding/requirements",
        { method: "PUT" }
      );
      setRequirements(data);
      setMessage("Default onboarding packet loaded.");
      await refreshTeam();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to seed defaults.");
    } finally {
      setSeeding(false);
    }
  }

  async function handleApproveDocument(documentId: string) {
    setError("");
    try {
      await apiClient(`/api/v1/hr/documents/${documentId}/approve`, {
        method: "POST",
      });
      setMessage("Document approved.");
      await Promise.all([
        loadPendingReviews(),
        selectedEmployeeId ? loadEmployeeDetail(selectedEmployeeId) : Promise.resolve(),
        refreshTeam(),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to approve document.");
    }
  }

  async function handleRejectDocument(documentId: string) {
    if (!rejectNote.trim()) return;
    setError("");
    try {
      await apiClient(`/api/v1/hr/documents/${documentId}/reject`, {
        method: "POST",
        body: JSON.stringify({ note: rejectNote.trim() }),
      });
      setRejectDocId(null);
      setRejectNote("");
      setMessage("Document rejected — employee can re-upload.");
      await Promise.all([
        loadPendingReviews(),
        selectedEmployeeId ? loadEmployeeDetail(selectedEmployeeId) : Promise.resolve(),
        refreshTeam(),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reject document.");
    }
  }

  async function handleDeleteDocument(documentId: string) {
    if (!window.confirm("Delete this document permanently?")) return;
    setError("");
    try {
      await apiClient(`/api/v1/hr/documents/${documentId}`, { method: "DELETE" });
      setMessage("Document deleted.");
      if (selectedEmployeeId) {
        await loadEmployeeDetail(selectedEmployeeId);
      }
      await loadPendingReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete document.");
    }
  }

  async function handleWaive(itemId: string) {
    if (!selectedEmployeeId || !waiveNote.trim()) return;
    setError("");
    try {
      await apiClient(
        `/api/v1/hr/onboarding/employees/${selectedEmployeeId}/items/${itemId}/waive`,
        {
          method: "POST",
          body: JSON.stringify({ note: waiveNote.trim() }),
        }
      );
      setWaiveItemId(null);
      setWaiveNote("");
      setMessage("Requirement waived.");
      await Promise.all([refreshTeam(), loadEmployeeDetail(selectedEmployeeId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to waive requirement.");
    }
  }

  async function handleDocumentUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selectedEmployeeId) return;

    setError("");
    try {
      const contentBase64 = await readFileAsDataUrl(file);
      await apiClient(`/api/v1/hr/employees/${selectedEmployeeId}/documents`, {
        method: "POST",
        body: JSON.stringify({
          title: file.name.replace(/\.[^.]+$/, ""),
          category: "OTHER",
          fileName: file.name,
          contentBase64,
          ...(docExpiresAt
            ? { expiresAt: new Date(`${docExpiresAt}T12:00:00`).toISOString() }
            : {}),
        }),
      });
      setDocExpiresAt("");
      setMessage("Document uploaded.");
      await loadEmployeeDetail(selectedEmployeeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">
            {sopViewerOnly ? "Company SOPs" : "HR & Documents"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {sopViewerOnly
              ? "Standard operating procedures and company work rules."
              : "Onboarding checklists, employee document vault, SOPs, and scheduling gates."}
          </p>
        </div>
        {canManage && !sopViewerOnly && requirements.length === 0 && (
          <button
            type="button"
            onClick={seedDefaults}
            disabled={seeding}
            className="inline-flex items-center gap-2 rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
          >
            {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardList className="h-4 w-4" />}
            Load default packet
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {(
          (
            sopViewerOnly
              ? ([["sops", "SOPs"]] as const)
              : ([
                  ["team", "Team onboarding"],
                  ["review", "Pending review"],
                  ["requirements", "Requirements"],
                  ["documents", "Document vault"],
                  ["sops", "SOPs"],
                ] as const)
          )
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              if (id === "review") {
                void loadPendingReviews();
              } else if (
                id !== "requirements" &&
                id !== "sops" &&
                selectedEmployeeId
              ) {
                void loadEmployeeDetail(selectedEmployeeId);
              }
            }}
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-medium",
              tab === id
                ? "bg-navy text-white"
                : "text-muted-foreground hover:bg-canvas"
            )}
          >
            {id === "sops" ? (
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5" />
                {label}
              </span>
            ) : (
              label
            )}
          </button>
        ))}
      </div>

      {message && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>
      )}
      {error && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      )}

      {tab === "team" && (
        <div className="overflow-hidden rounded-xl border border-border bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {team.map((row) => (
                <tr key={row.employeeId} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="font-medium text-navy">
                      {formatFullName(row.firstName, row.lastName)}
                    </div>
                    <div className="text-xs text-muted-foreground">{row.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-medium",
                        STATUS_STYLES[row.onboardingStatus] ?? STATUS_STYLES.NOT_STARTED
                      )}
                    >
                      {formatStatus(row.onboardingStatus)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {row.completedCount}/{row.requiredCount}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEmployeeId(row.employeeId);
                        setTab("documents");
                        void loadEmployeeDetail(row.employeeId);
                      }}
                      className="text-sm font-medium text-orange hover:underline"
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "review" && (
        <div className="space-y-3">
          {loadingReviews ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading review queue…
            </div>
          ) : pendingReviews.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-canvas px-4 py-8 text-center text-sm text-muted-foreground">
              No onboarding uploads awaiting HR review.
            </p>
          ) : (
            pendingReviews.map((entry) => (
              <div
                key={`${entry.kind}-${entry.id}`}
                className={cn(
                  "rounded-xl border p-4",
                  entry.canApprove
                    ? "border-amber-200 bg-amber-50/40"
                    : "border-slate-200 bg-slate-50"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-navy">{entry.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {entry.employeeName} ({entry.employeeCode})
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{entry.subtitle}</p>
                  </div>
                  {entry.downloadUrl ? (
                    <a
                      href={entry.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium text-orange hover:underline"
                    >
                      Preview
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEmployeeId(entry.employeeId);
                        setTab("documents");
                        void loadEmployeeDetail(entry.employeeId);
                      }}
                      className="text-sm font-medium text-orange hover:underline"
                    >
                      Open employee
                    </button>
                  )}
                </div>
                {entry.canApprove && entry.documentId ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleApproveDocument(entry.documentId!)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Approve
                    </button>
                    {rejectDocId === entry.documentId ? (
                      <div className="flex w-full flex-wrap items-end gap-2">
                        <input
                          value={rejectNote}
                          onChange={(e) => setRejectNote(e.target.value)}
                          placeholder="Reason for rejection"
                          className="min-w-[200px] flex-1 rounded-lg border border-border px-3 py-2 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRejectDocument(entry.documentId!)}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Confirm reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectDocId(null);
                            setRejectNote("");
                          }}
                          className="text-xs text-muted-foreground"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRejectDocId(entry.documentId)}
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-amber-800">
                    Ask the employee to re-upload from My Onboarding — no file is stored yet.
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "requirements" && (
        <div className="space-y-3">
          {requirements.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-canvas px-4 py-8 text-center text-sm text-muted-foreground">
              No onboarding requirements yet. Load the default packet to get started.
            </p>
          ) : (
            requirements.map((req) => (
              <div
                key={req.id}
                className="flex items-start gap-3 rounded-xl border border-border bg-white p-4"
              >
                <ShieldCheck className="mt-0.5 h-5 w-5 text-orange" />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-navy">{req.title}</h3>
                    {!req.isActive && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        Inactive
                      </span>
                    )}
                  </div>
                  {req.description && (
                    <p className="mt-1 text-sm text-muted-foreground">{req.description}</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                    {req.requiresUpload && <span>Upload required</span>}
                    {req.requiresSignature && <span>Signature required</span>}
                    {req.isRequired && <span>Required</span>}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "documents" && (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <div className="rounded-xl border border-border bg-white p-4">
            <label className="mb-1.5 block text-sm font-medium text-navy">Employee</label>
            <select
              value={selectedEmployeeId}
              onChange={(e) => {
                setSelectedEmployeeId(e.target.value);
                void loadEmployeeDetail(e.target.value);
              }}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            >
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.label}
                </option>
              ))}
            </select>
            {selectedEmployee && (
              <p className="mt-3 text-xs text-muted-foreground">
                Onboarding: {formatStatus(selectedEmployee.onboardingStatus)} (
                {selectedEmployee.completedCount}/{selectedEmployee.requiredCount})
              </p>
            )}
          </div>

          <div className="space-y-6">
            {loadingDetail ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading…
              </div>
            ) : (
              <>
                <section className="rounded-xl border border-border bg-white p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-semibold text-navy">Onboarding checklist</h2>
                  </div>
                  <div className="space-y-3">
                    {employeeItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-border bg-canvas px-3 py-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium text-navy">{item.requirement.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatStatus(item.status)}
                            </p>
                          </div>
                          {item.status === "COMPLETED" || item.status === "WAIVED" ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                          ) : null}
                        </div>
                        {item.document && (
                          <a
                            href={item.document.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-1 text-xs text-orange hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {item.document.title}
                          </a>
                        )}
                        {canManage &&
                          item.status !== "COMPLETED" &&
                          item.status !== "WAIVED" && (
                            <div className="mt-2">
                              {waiveItemId === item.id ? (
                                <div className="space-y-2">
                                  <input
                                    value={waiveNote}
                                    onChange={(e) => setWaiveNote(e.target.value)}
                                    placeholder="Reason for waiver"
                                    className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleWaive(item.id)}
                                      className="rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white"
                                    >
                                      Confirm waive
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setWaiveItemId(null);
                                        setWaiveNote("");
                                      }}
                                      className="text-xs text-muted-foreground"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setWaiveItemId(item.id)}
                                  className="text-xs font-medium text-orange hover:underline"
                                >
                                  Waive requirement
                                </button>
                              )}
                            </div>
                          )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-xl border border-border bg-white p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 font-semibold text-navy">
                      <FolderOpen className="h-4 w-4" />
                      Document vault
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={docExpiresAt}
                        onChange={(e) => setDocExpiresAt(e.target.value)}
                        className="rounded-lg border border-border px-2 py-1 text-xs"
                        title="Optional expiration date"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-navy hover:bg-canvas">
                      <Upload className="h-3.5 w-3.5" />
                      Upload
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="hidden"
                        onChange={handleDocumentUpload}
                      />
                    </label>
                    </div>
                  </div>
                  {documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No documents on file.</p>
                  ) : (
                    <ul className="space-y-2">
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
                              {doc.expiresAt
                                ? ` · Expires ${new Date(doc.expiresAt).toLocaleDateString()}`
                                : ""}
                            </p>
                            {doc.reviewStatus ? (
                              <span
                                className={cn(
                                  "mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium",
                                  REVIEW_STYLES[doc.reviewStatus] ?? "bg-slate-100"
                                )}
                              >
                                {formatStatus(doc.reviewStatus)}
                              </span>
                            ) : null}
                            {doc.rejectionNote ? (
                              <p className="mt-1 text-xs text-red-700">{doc.rejectionNote}</p>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-3">
                            <a
                              href={doc.downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-medium text-orange hover:underline"
                            >
                              Open
                            </a>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={() => void handleDeleteDocument(doc.id)}
                                className="text-xs font-medium text-red-700 hover:underline"
                              >
                                Delete
                              </button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      )}

      {tab === "sops" && <SopsPanel canManageSops={canManageSops} />}
    </div>
  );
}
