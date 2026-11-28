import { z } from "zod";
import { emailSchema, passwordSchema, USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import { COLLECTIONS, ensureAuthIndexes, UserDocument } from "@/database/collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit, getClientIp } from "@/middleware/rateLimit";
import { hashPassword } from "@/modules/auth/password";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const adminSetupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const db = await getDatabase();
    await ensureAuthIndexes(db);
    const usersCol = db.collection<UserDocument>(COLLECTIONS.USERS);
    const adminCount = await usersCol.countDocuments({ role: USER_ROLES.ADMIN });
    return applyCorsHeaders(request, apiSuccess({ setupRequired: adminCount === 0 }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const ip = getClientIp(request);
    await enforceRateLimit("admin_setup", ip, 5, 15 * 60);

    const db = await getDatabase();
    await ensureAuthIndexes(db);
    const usersCol = db.collection<UserDocument>(COLLECTIONS.USERS);

    const existingAdminCount = await usersCol.countDocuments({ role: USER_ROLES.ADMIN });
    if (existingAdminCount > 0) {
      throw new ApiError(
        "FORBIDDEN",
        "An Admin account already exists. Public admin registration is disabled.",
        403
      );
    }

    const body = await request.json();
    const parsed = adminSetupSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid email or password",
        400,
        parsed.error.flatten()
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existingEmail = await usersCol.findOne({ email });
    if (existingEmail) {
      throw new ApiError(
        "CONFLICT",
        "This email is already registered under another account.",
        409
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const now = new Date();

    await usersCol.insertOne({
      email,
      name: "X-Chicken Admin",
      passwordHash,
      role: USER_ROLES.ADMIN,
      status: "ACTIVE",
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    return applyCorsHeaders(
      request,
      apiSuccess({ created: true, email }, 201)
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
