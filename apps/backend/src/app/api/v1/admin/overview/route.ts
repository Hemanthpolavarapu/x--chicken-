import { USER_ROLES } from "@x-chicken/shared";
import { getCollection } from "@/database/client";
import { COLLECTIONS, SessionDocument, UserDocument } from "@/database/collections";
import { PHASE3_COLLECTIONS, ProductDocument } from "@/database/phase3Collections";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { handleCorsPreflight } from "@/middleware/cors";
import { toPublicUser } from "@/modules/auth/service";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const { user } = await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);

    const users = await getCollection<UserDocument>(COLLECTIONS.USERS);
    const sessions = await getCollection<SessionDocument>(COLLECTIONS.SESSIONS);
    const productsCol = await getCollection<ProductDocument>(PHASE3_COLLECTIONS.PRODUCTS);

    const [totalCustomers, totalAdmins, activeSessions, totalProducts, recentCustomers, products] =
      await Promise.all([
        users.countDocuments({ role: USER_ROLES.CUSTOMER }),
        users.countDocuments({ role: USER_ROLES.ADMIN }),
        sessions.countDocuments({
          revokedAt: null,
          expiresAt: { $gt: new Date() },
        }),
        productsCol.countDocuments({ isActive: true }),
        users
          .find({ role: USER_ROLES.CUSTOMER })
          .sort({ createdAt: -1 })
          .limit(10)
          .toArray(),
        productsCol.find({}).sort({ name: 1 }).limit(100).toArray(),
      ]);

    return apiSuccess(
      {
        admin: toPublicUser(user),
        metrics: {
          totalCustomers,
          totalAdmins,
          activeSessions,
          totalProducts,
        },
        recentCustomers: recentCustomers.map(toPublicUser),
        products: products.map((p) => ({
          id: p.productId,
          name: p.name,
          category: p.category,
          image: p.image,
          basePrice: p.basePrice,
          netWeight: p.netWeight,
          variantsCount: p.variants?.length ?? 0,
          isActive: p.isActive,
        })),
      },
      200,
      request
    );
  } catch (error) {
    return handleApiError(error, request);
  }
}
