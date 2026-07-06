/**
 * One-time codemod: replace requireApiRoles(LEGACY_*_ROLES) with permission gates.
 * Run: npx tsx scripts/wire-api-permissions.ts
 */
import fs from "node:fs";
import path from "node:path";

const API_ROOT = path.join(process.cwd(), "src", "app", "api");

const REPLACEMENTS: Array<{
  pattern: RegExp;
  call: string;
  importName: string;
}> = [
  { pattern: /requireApiRoles\(\[\.\.\.HR_READ_ROLES,\s*\.\.\.ONBOARDING_SELF_ROLES\]\)/g, call: "requireHrOrOnboardingSelfAccess()", importName: "requireHrOrOnboardingSelfAccess" },
  { pattern: /requireApiRoles\(\[\.\.\.ONBOARDING_SELF_ROLES,\s*\.\.\.HR_READ_ROLES\]\)/g, call: "requireHrOrOnboardingSelfAccess()", importName: "requireHrOrOnboardingSelfAccess" },
  { pattern: /requireApiRoles\(\[\.\.\.HR_WRITE_ROLES,\s*\.\.\.ONBOARDING_SELF_ROLES\]\)/g, call: "requireHrOrOnboardingSelfAccess()", importName: "requireHrOrOnboardingSelfAccess" },
  { pattern: /requireApiRoles\(\[\.\.\.ONBOARDING_SELF_ROLES,\s*\.\.\.HR_WRITE_ROLES\]\)/g, call: "requireHrOrOnboardingSelfAccess()", importName: "requireHrOrOnboardingSelfAccess" },
  { pattern: /requireApiRoles\(\[\.\.\.LIVE_GPS_READ_ROLES\]\)/g, call: "requireLiveGpsReadAccess()", importName: "requireLiveGpsReadAccess" },
  { pattern: /requireApiRoles\(REPORT_READ_ROLES\)/g, call: "requireReportsReadAccess()", importName: "requireReportsReadAccess" },
  { pattern: /requireApiRoles\(AUDIT_READ_ROLES\)/g, call: "requireAuditReadAccess()", importName: "requireAuditReadAccess" },
  { pattern: /requireApiRoles\(WEBHOOK_MANAGE_ROLES\)/g, call: "requireWebhooksManageAccess()", importName: "requireWebhooksManageAccess" },
  { pattern: /requireApiRoles\(TENANT_SETTINGS_READ_ROLES\)/g, call: "requireSettingsReadAccess()", importName: "requireSettingsReadAccess" },
  { pattern: /requireApiRoles\(TENANT_SETTINGS_WRITE_ROLES\)/g, call: "requireSettingsWriteAccess()", importName: "requireSettingsWriteAccess" },
  { pattern: /requireApiRoles\(LOCATION_READ_ROLES\)/g, call: "requireLocationsReadAccess()", importName: "requireLocationsReadAccess" },
  { pattern: /requireApiRoles\(LOCATION_WRITE_ROLES\)/g, call: "requireLocationsWriteAccess()", importName: "requireLocationsWriteAccess" },
  { pattern: /requireApiRoles\(SHIFT_WRITE_ROLES\)/g, call: "requireSchedulingManageAccess()", importName: "requireSchedulingManageAccess" },
  { pattern: /requireApiRoles\(SHIFT_READ_ROLES\)/g, call: "requireSchedulingReadAccess()", importName: "requireSchedulingReadAccess" },
  { pattern: /requireApiRoles\(SHIFT_SELF_READ_ROLES\)/g, call: "requireSchedulingReadAccess()", importName: "requireSchedulingReadAccess" },
  { pattern: /requireApiRoles\(TIMESHEET_READ_ROLES\)/g, call: "requireTimesheetReadAccess()", importName: "requireTimesheetReadAccess" },
  { pattern: /requireApiRoles\(TIMESHEET_APPROVE_ROLES\)/g, call: "requireTimesheetApproveAccess()", importName: "requireTimesheetApproveAccess" },
  { pattern: /requireApiRoles\(TIMESHEET_GENERATE_ROLES\)/g, call: "requireTimesheetGenerateAccess()", importName: "requireTimesheetGenerateAccess" },
  { pattern: /requireApiRoles\(TIMESHEET_SUBMIT_ROLES\)/g, call: "requireTimesheetSubmitAccess()", importName: "requireTimesheetSubmitAccess" },
  { pattern: /requireApiRoles\(ATTENDANCE_PUNCH_ROLES\)/g, call: "requireAttendancePunchAccess()", importName: "requireAttendancePunchAccess" },
  { pattern: /requireApiRoles\(ATTENDANCE_READ_ROLES\)/g, call: "requireAttendanceReadAccess()", importName: "requireAttendanceReadAccess" },
  { pattern: /requireApiRoles\(MARKETPLACE_READ_ROLES\)/g, call: "requireMarketplaceReadAccess()", importName: "requireMarketplaceReadAccess" },
  { pattern: /requireApiRoles\(MARKETPLACE_CLAIM_ROLES\)/g, call: "requireMarketplaceClaimAccess()", importName: "requireMarketplaceClaimAccess" },
  { pattern: /requireApiRoles\(MARKETPLACE_APPROVE_ROLES\)/g, call: "requireMarketplaceApproveAccess()", importName: "requireMarketplaceApproveAccess" },
  { pattern: /requireApiRoles\(MARKETPLACE_WRITE_ROLES\)/g, call: "requireMarketplaceReadAccess()", importName: "requireMarketplaceReadAccess" },
  { pattern: /requireApiRoles\(LEAVE_READ_ROLES\)/g, call: "requireLeaveReadAccess()", importName: "requireLeaveReadAccess" },
  { pattern: /requireApiRoles\(LEAVE_SUBMIT_ROLES\)/g, call: "requireLeaveSubmitAccess()", importName: "requireLeaveSubmitAccess" },
  { pattern: /requireApiRoles\(LEAVE_APPROVE_ROLES\)/g, call: "requireLeaveApproveAccess()", importName: "requireLeaveApproveAccess" },
  { pattern: /requireApiRoles\(TASK_READ_ROLES\)/g, call: "requireTasksReadAccess()", importName: "requireTasksReadAccess" },
  { pattern: /requireApiRoles\(TASK_MANAGE_ROLES\)/g, call: "requireTasksManageAccess()", importName: "requireTasksManageAccess" },
  { pattern: /requireApiRoles\(TASK_UPDATE_OWN_ROLES\)/g, call: "requireTasksUpdateOwnAccess()", importName: "requireTasksUpdateOwnAccess" },
  { pattern: /requireApiRoles\(HR_READ_ROLES\)/g, call: "requireHrReadAccess()", importName: "requireHrReadAccess" },
  { pattern: /requireApiRoles\(HR_WRITE_ROLES\)/g, call: "requireHrWriteAccess()", importName: "requireHrWriteAccess" },
  { pattern: /requireApiRoles\(ONBOARDING_SELF_ROLES\)/g, call: "requireOnboardingSelfAccess()", importName: "requireOnboardingSelfAccess" },
  { pattern: /requireApiRoles\(INSPECTION_READ_ROLES\)/g, call: "requireInspectionReadAccess()", importName: "requireInspectionReadAccess" },
  { pattern: /requireApiRoles\(INSPECTION_WRITE_ROLES\)/g, call: "requireInspectionWriteAccess()", importName: "requireInspectionWriteAccess" },
  { pattern: /requireApiRoles\(COMMUNICATIONS_READ_ROLES\)/g, call: "requireCommunicationsReadAccess()", importName: "requireCommunicationsReadAccess" },
  { pattern: /requireApiRoles\(COMMUNICATIONS_WRITE_ROLES\)/g, call: "requireCommunicationsWriteAccess()", importName: "requireCommunicationsWriteAccess" },
  { pattern: /requireApiRoles\(ANNOUNCEMENT_POST_ROLES\)/g, call: "requireCommunicationsPostAccess()", importName: "requireCommunicationsPostAccess" },
  { pattern: /requireApiRoles\(EMPLOYEE_READ_ROLES\)/g, call: "requireEmployeesViewAccess()", importName: "requireEmployeesViewAccess" },
  { pattern: /requireApiRoles\(EMPLOYEE_WRITE_ROLES\)/g, call: "requireEmployeesManageAccess()", importName: "requireEmployeesManageAccess" },
  { pattern: /requireApiRoles\(VEHICLE_READ_ROLES\)/g, call: "requireVehiclesViewAccess()", importName: "requireVehiclesViewAccess" },
  { pattern: /requireApiRoles\(VEHICLE_WRITE_ROLES\)/g, call: "requireVehiclesManageAccess()", importName: "requireVehiclesManageAccess" },
  { pattern: /requireApiRoles\(PAYROLL_EXPORT_ROLES\)/g, call: "requirePayrollExportAccess()", importName: "requirePayrollExportAccess" },
  { pattern: /requireApiRoles\(ROUTE_READ_ROLES\)/g, call: "requireDispatchManageAccess()", importName: "requireDispatchManageAccess" },
  { pattern: /requireApiRoles\(ROUTE_WRITE_ROLES\)/g, call: "requireDispatchManageAccess()", importName: "requireDispatchManageAccess" },
  { pattern: /requireApiRoles\(COMPLIANCE_ADMIN_ROLES\)/g, call: "requireComplianceAdminAccess()", importName: "requireComplianceAdminAccess" },
];

const COMM_IMPORTS = new Set([
  "requireCommunicationsReadAccess",
  "requireCommunicationsWriteAccess",
]);

function walk(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (entry.name === "route.ts") files.push(full);
  }
  return files;
}

function cleanImports(content: string): string {
  const lines = content.split("\n");
  const roleImportPatterns = [
    /^import \{[^}]*(?:_ROLES|shift-auth|timesheet-auth|marketplace-auth|leave\/auth|tasks\/auth|hr\/auth|inspection-auth|communications-auth|settings-auth|reports\/auth|audit\/auth|webhooks\/auth|compliance\/auth|vehicle-auth|route-auth|attendance-auth)[^}]*\} from/,
    /^import \{[^}]*EMPLOYEE_(?:READ|WRITE)_ROLES[^}]*\} from "@\/lib\/auth\/api-auth";?$/,
    /^import \{ requireApiRoles(?:, requireApiSession)? \} from "@\/lib\/auth\/api-auth";$/,
    /^import \{ requireApiSession, requireApiRoles \} from "@\/lib\/auth\/api-auth";$/,
  ];

  let result = lines
    .filter((line) => !roleImportPatterns.some((re) => re.test(line.trim())))
    .join("\n");

  // Remove requireApiRoles from combined api-auth imports
  result = result.replace(
    /import \{([^}]*?)requireApiRoles,?\s*/g,
    "import {$1"
  );
  result = result.replace(
    /import \{([^}]*?),\s*requireApiRoles\s*\}/g,
    "import {$1}"
  );
  result = result.replace(/import \{\s*,/g, "import {");
  result = result.replace(/,\s*,/g, ",");
  result = result.replace(/import \{\s*\} from "@\/lib\/auth\/api-auth";\n/g, "");

  // Remove inline LIVE_GPS const blocks if unused
  result = result.replace(
    /\nconst LIVE_GPS_READ_ROLES = \["COMPANY_ADMIN", "SUPERVISOR"\] as const;\n/g,
    "\n"
  );

  return result;
}

function processFile(filePath: string): boolean {
  let content = fs.readFileSync(filePath, "utf8");
  if (!content.includes("requireApiRoles")) {
    return false;
  }

  // Skip system admin routes
  if (content.includes('requireApiRoles(["SYSTEM_ADMIN"])')) {
    // Still process other requireApiRoles in same file if any - admin files only have SYSTEM_ADMIN
    if (!/requireApiRoles\((?!.*SYSTEM_ADMIN)/.test(content.replace(/requireApiRoles\(\["SYSTEM_ADMIN"\]\)/g, ""))) {
      return false;
    }
  }

  const neededImports = new Set<string>();
  let changed = false;

  for (const { pattern, call, importName } of REPLACEMENTS) {
    if (pattern.test(content)) {
      content = content.replace(pattern, call);
      neededImports.add(importName);
      changed = true;
    }
  }

  if (!changed) return false;

  content = cleanImports(content);

  const apiAccessImports = [...neededImports].filter((n) => !COMM_IMPORTS.has(n));
  const commImports = [...neededImports].filter((n) => COMM_IMPORTS.has(n));

  const insertLines: string[] = [];
  if (apiAccessImports.length > 0) {
    insertLines.push(
      `import { ${apiAccessImports.sort().join(", ")} } from "@/lib/security/api-access";`
    );
  }
  if (commImports.length > 0) {
    insertLines.push(
      `import { ${commImports.sort().join(", ")} } from "@/lib/security/communications-access";`
    );
  }

  if (!content.includes('from "@/lib/auth/api-auth"') && content.includes("requireApiSession")) {
    insertLines.push('import { requireApiSession } from "@/lib/auth/api-auth";');
  }

  const firstImport = content.indexOf("import ");
  if (firstImport >= 0) {
    const lineEnd = content.indexOf("\n", firstImport);
    content =
      content.slice(0, lineEnd + 1) +
      insertLines.join("\n") +
      "\n" +
      content.slice(lineEnd + 1);
  }

  fs.writeFileSync(filePath, content);
  return true;
}

const files = walk(API_ROOT);
let count = 0;
for (const file of files) {
  if (processFile(file)) {
    count++;
    console.log("updated", path.relative(process.cwd(), file));
  }
}
console.log(`Done. Updated ${count} route files.`);

const remaining = files.filter((f) =>
  fs.readFileSync(f, "utf8").includes("requireApiRoles")
);
if (remaining.length > 0) {
  console.log("Still using requireApiRoles:");
  for (const f of remaining) {
    console.log(" -", path.relative(process.cwd(), f));
  }
}
