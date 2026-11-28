import { ObjectId } from "mongodb";
import { z } from "zod";
import { USER_ROLES } from "@x-chicken/shared";
import { getCollection } from "@/database/client";
import { COLLECTIONS, UserDocument } from "@/database/collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { toPublicUser } from "@/modules/auth/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateRoleSchema = z.object({
  userId: z.string().trim().min(1),
  role: z.enum([USER_ROLES.CUSTOMER, USER_ROLES.VENDOR, USER_ROLES.ADMIN]),
});

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const usersCol = await getCollection<UserDocument>(COLLECTIONS.USERS);
    const docs = await usersCol.find({}).sort({ createdAt: -1 }).limit(200).toArray();
    return applyCorsHeaders(
      request,
      apiSuccess({
        customers: docs.map(toPublicUser),
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const body = await request.json();
    const parsed = updateRoleSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid role update payload", 400, parsed.error.flatten());
    }
    if (!ObjectId.isValid(parsed.data.userId)) {
      throw new ApiError("BAD_REQUEST", "Invalid userId.", 400);
    }
    const targetId = new ObjectId(parsed.data.userId);
    if (targetId.equals(auth.user._id!) && parsed.data.role !== USER_ROLES.ADMIN) {
      throw new ApiError("CONFLICT", "You cannot remove your own Admin role.", 409);
    }

    const usersCol = await getCollection<UserDocument>(COLLECTIONS.USERS);
    const updated = await usersCol.findOneAndUpdate(
      { _id: targetId },
      { $set: { role: parsed.data.role, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!updated) {
      throw new ApiError("NOT_FOUND", "Account not found.", 404);
    }

    return applyCorsHeaders(request, apiSuccess({ customer: toPublicUser(updated) }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
