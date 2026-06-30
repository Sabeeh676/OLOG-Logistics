import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";
import { changePasswordSchema } from "@/lib/validations/auth";

export async function POST(request: Request) {
  try {
    const session = await requireApiSession();
    const body = changePasswordSchema.parse(await request.json());

    const passwordError = validatePasswordStrength(body.newPassword);
    if (passwordError) {
      throw new ApiError(400, passwordError);
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { passwordHash: true },
    });

    if (!user?.passwordHash) {
      throw new ApiError(400, "Password change is not available for this account.");
    }

    const valid = await verifyPassword(body.currentPassword, user.passwordHash);
    if (!valid) {
      throw new ApiError(401, "Current password is incorrect.");
    }

    const passwordHash = await hashPassword(body.newPassword);
    await prisma.user.update({
      where: { id: session.user.id },
      data: { passwordHash },
    });

    return jsonOk({ message: "Password updated successfully." });
  } catch (error) {
    return handleApiError(error);
  }
}
