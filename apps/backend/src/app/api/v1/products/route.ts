import { getDatabase } from "@/database/client";
import {
  ensurePhase3Indexes,
  PHASE3_COLLECTIONS,
  ProductDocument,
} from "@/database/phase3Collections";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { ensureCanonicalProductsSeeded } from "@/modules/catalog/productsCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    await ensureCanonicalProductsSeeded();
    const db = await getDatabase();
    await ensurePhase3Indexes(db);
    const col = db.collection<ProductDocument>(PHASE3_COLLECTIONS.PRODUCTS);
    const docs = await col
      .find({ isActive: true })
      .sort({ createdAt: -1, name: 1 })
      .limit(200)
      .toArray();

    return applyCorsHeaders(
      request,
      apiSuccess({
        products: docs.map((p) => ({
          id: p.productId,
          name: p.name,
          category: p.category,
          image: p.image,
          basePrice: p.basePrice,
          netWeight: p.netWeight,
          variants: p.variants ?? [],
          isActive: p.isActive,
        })),
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
