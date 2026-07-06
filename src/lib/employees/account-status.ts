export type AccountStatus = "ACTIVE" | "PENDING" | "NONE";

export function resolveAccountStatus(user: {
  id: string;
  passwordHash: string | null;
  mustChangePassword?: boolean;
} | null): AccountStatus {
  if (!user) return "NONE";
  if (user.passwordHash && user.mustChangePassword) return "PENDING";
  return user.passwordHash ? "ACTIVE" : "PENDING";
}

export function getAccountStatusBadge(status: AccountStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "ACTIVE":
      return { label: "Portal Active", className: "bg-emerald-50 text-emerald-700" };
    case "PENDING":
      return { label: "Invite Pending", className: "bg-amber-50 text-amber-800" };
    default:
      return { label: "No Portal Account", className: "bg-slate-100 text-slate-600" };
  }
}
