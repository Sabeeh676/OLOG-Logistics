import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireMobileAppAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import {
  registerPushTokenSchema,
  unregisterPushTokenSchema,
} from "@/lib/validations/mobile";

export async function POST(request: Request) {
  try {
    await requireMobileAppAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = registerPushTokenSchema.parse(await request.json());

    await prisma.mobilePushToken.upsert({
      where: { token: body.token },
      create: withTenant(tenantId, {
        userId: session.user.id,
        token: body.token,
        platform: body.platform,
      }),
      update: {
        tenantId,
        userId: session.user.id,
        platform: body.platform,
      },
    });

    return jsonOk({ registered: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await requireMobileAppAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = unregisterPushTokenSchema.parse(await request.json());

    await prisma.mobilePushToken.deleteMany({
      where: {
        tenantId,
        userId: session.user.id,
        token: body.token,
      },
    });

    return jsonOk({ removed: true });
  } catch (error) {
    return handleApiError(error);
  }
}
