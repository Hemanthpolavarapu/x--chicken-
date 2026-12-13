import { ObjectId } from "mongodb";
import { signupPartnerSchema, USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import { COLLECTIONS, ensureAuthIndexes, UserDocument } from "@/database/collections";
import {
  DELIVERY_COLLECTIONS,
  DeliveryPartnerDocument,
  ensureDeliveryIndexes,
} from "@/database/deliveryCollections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit, getClientIp } from "@/middleware/rateLimit";
import { hashPassword } from "@/modules/auth/password";
import { toPublicUser } from "@/modules/auth/service";
import { createSession, setSessionCookie } from "@/modules/auth/session";
import { parseRequestBody } from "@/validators/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const ip = getClientIp(request);
    await enforceRateLimit("partner_register", ip, 10, 15 * 60);

    const input = await parseRequestBody(request, signupPartnerSchema);
    const db = await getDatabase();
    await Promise.all([ensureAuthIndexes(db), ensureDeliveryIndexes(db)]);

    const users = db.collection<UserDocument>(COLLECTIONS.USERS);
    const partners = db.collection<DeliveryPartnerDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
    );

    const [existingUser, existingPartnerByPhone] = await Promise.all([
      users.findOne({ email: input.email }),
      partners.findOne({ phone: input.phone }),
    ]);

    if (existingUser) {
      throw new ApiError("CONFLICT", "An account with this email already exists.", 409);
    }
    if (existingPartnerByPhone) {
      throw new ApiError(
        "CONFLICT",
        "A delivery partner with this mobile number already exists.",
        409
      );
    }

    const now = new Date();
    const passwordHash = await hashPassword(input.password);

    const newUser: UserDocument = {
      email: input.email,
      name: input.fullName,
      phone: input.phone,
      passwordHash,
      role: USER_ROLES.DELIVERY_PARTNER,
      status: "ACTIVE",
      failedLoginAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    };

    let userId: ObjectId;
    try {
      const userRes = await users.insertOne(newUser);
      userId = userRes.insertedId;
    } catch (err) {
      const e = err as { code?: number };
      if (e?.code === 11000) {
        throw new ApiError("CONFLICT", "An account with this email already exists.", 409);
      }
      throw err;
    }
    newUser._id = userId;

    const newPartner: DeliveryPartnerDocument = {
      userId,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email,
      ...(input.city ? { city: input.city } : {}),
      ...(input.pincode ? { pincode: input.pincode } : {}),
      vehicleType: input.vehicleType,
      ...(input.vehicleRegistrationNumber
        ? { vehicleRegistrationNumber: input.vehicleRegistrationNumber }
        : {}),
      approvalStatus: "APPROVED",
      isOnline: false,
      todayOnlineMinutes: 0,
      activeDeliveryCount: 0,
      maxConcurrentDeliveries: 2,
      ratingAverage: 0,
      ratingCount: 0,
      totalDeliveries: 0,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await partners.insertOne(newPartner);
    } catch (err) {
      await users.deleteOne({ _id: userId }).catch(() => {});
      const e = err as { code?: number };
      if (e?.code === 11000) {
        throw new ApiError(
          "CONFLICT",
          "A delivery partner with this email or mobile number already exists.",
          409
        );
      }
      throw err;
    }

    const sessionToken = await createSession({
      userId,
      role: USER_ROLES.DELIVERY_PARTNER,
      scope: "PARTNER",
      ip,
      userAgent: request.headers.get("user-agent") || undefined,
    });

    const response = apiSuccess({ user: toPublicUser(newUser) }, 201, request);
    setSessionCookie(response, "PARTNER", sessionToken);
    return response;
  } catch (error) {
    return handleApiError(error, request);
  }
}
