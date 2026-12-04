import { z } from "zod";
import { USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  ensurePhase3Indexes,
  PHASE3_COLLECTIONS,
  ProductDocument,
} from "@/database/phase3Collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { ensureCanonicalProductsSeeded } from "@/modules/catalog/productsCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const productInputSchema = z.object({
  productId: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  basePrice: z.number().positive().max(100000),
  netWeight: z.string().trim().min(1).max(40),
  image: z.string().trim().min(1).default("/images/products/prod-2.jpg"),
  isActive: z.boolean().default(true),
});

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    await ensureCanonicalProductsSeeded();
    const db = await getDatabase();
    await ensurePhase3Indexes(db);
    const col = db.collection<ProductDocument>(PHASE3_COLLECTIONS.PRODUCTS);
    const docs = await col.find({}).sort({ name: 1 }).limit(200).toArray();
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
          variantsCount: p.variants?.length ?? 0,
          isActive: p.isActive,
        })),
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const body = await request.json();
    const parsed = productInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid product data", 400, parsed.error.flatten());
    }
    const db = await getDatabase();
    await ensurePhase3Indexes(db);
    const col = db.collection<ProductDocument>(PHASE3_COLLECTIONS.PRODUCTS);

    const existing = await col.findOne({ productId: parsed.data.productId });
    if (existing) {
      throw new ApiError("CONFLICT", "A product with this ID already exists.", 409);
    }

    const now = new Date();
    const doc: ProductDocument = {
      productId: parsed.data.productId,
      name: parsed.data.name,
      category: parsed.data.category,
      image: parsed.data.image,
      basePrice: parsed.data.basePrice,
      netWeight: parsed.data.netWeight,
      variants: [
        {
          id: parsed.data.netWeight.replace(/\s+/g, "").toLowerCase(),
          label: parsed.data.netWeight,
          netWeight: parsed.data.netWeight,
          price: parsed.data.basePrice,
          originalPrice: Math.round(parsed.data.basePrice * 1.15),
        },
      ],
      isActive: parsed.data.isActive,
      createdAt: now,
      updatedAt: now,
    };
    await col.insertOne(doc);
    return applyCorsHeaders(request, apiSuccess({ productId: doc.productId }, 201));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const body = await request.json();
    const parsed = productInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid product update", 400, parsed.error.flatten());
    }
    const db = await getDatabase();
    const col = db.collection<ProductDocument>(PHASE3_COLLECTIONS.PRODUCTS);
    const updated = await col.findOneAndUpdate(
      { productId: parsed.data.productId },
      {
        $set: {
          name: parsed.data.name,
          category: parsed.data.category,
          image: parsed.data.image,
          basePrice: parsed.data.basePrice,
          netWeight: parsed.data.netWeight,
          isActive: parsed.data.isActive,
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );
    if (!updated) {
      throw new ApiError("NOT_FOUND", "Product not found.", 404);
    }
    return applyCorsHeaders(request, apiSuccess({ productId: updated.productId }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function DELETE(request: Request) {
  try {
    assertTrustedOrigin(request);
    await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const url = new URL(request.url);
    const productId = url.searchParams.get("productId")?.trim();
    if (!productId) {
      throw new ApiError("BAD_REQUEST", "productId is required.", 400);
    }
    const db = await getDatabase();
    const col = db.collection<ProductDocument>(PHASE3_COLLECTIONS.PRODUCTS);
    const res = await col.deleteOne({ productId });
    if (res.deletedCount === 0) {
      throw new ApiError("NOT_FOUND", "Product not found.", 404);
    }
    return applyCorsHeaders(request, apiSuccess({ deleted: true, productId }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
