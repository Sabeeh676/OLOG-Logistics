import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireTasksReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { sessionHasPermission } from "@/lib/security/require-permission";
import { getTask } from "@/lib/tasks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { readTaskFile } from "@/lib/storage/local-files";

type RouteContext = {
  params: Promise<{ tenantId: string; taskId: string; filename: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireTasksReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { tenantId: pathTenantId, taskId, filename } = await context.params;

    if (pathTenantId !== tenantId) {
      throw new ApiError(403, "Access denied.");
    }

    const task = await getTask(tenantId, taskId);
    const isManager = await sessionHasPermission(session.user, "tasks.manage");

    if (!isManager) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (task.assigneeId !== employee.id) {
        throw new ApiError(403, "You can only access files for your own tasks.");
      }
    }

    const buffer = await readTaskFile(tenantId, taskId, filename);
    const ext = filename.split(".").pop()?.toLowerCase();
    const contentType =
      ext === "png"
        ? "image/png"
        : ext === "jpg" || ext === "jpeg"
          ? "image/jpeg"
          : ext === "svg"
            ? "image/svg+xml"
            : "application/octet-stream";

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
