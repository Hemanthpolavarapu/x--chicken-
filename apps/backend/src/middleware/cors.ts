import { NextResponse } from "next/server";
import { getAllowedOrigins } from "@/config/env";
import { ApiError } from "@/lib/apiResponse";

export function isOriginAllowed(origin: string | null): origin is string {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, "");
  return getAllowedOrigins().includes(normalized);
}

export function applyCorsHeaders(request: Request, response: NextResponse): NextResponse {
  const origin = request.headers.get("origin");
  response.headers.set("Vary", "Origin");

  if (isOriginAllowed(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PATCH, PUT, DELETE, OPTIONS"
    );
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Requested-With, Idempotency-Key, X-Idempotency-Key"
    );
  }

  return response;
}

export function handleCorsPreflight(request: Request): NextResponse {
  const origin = request.headers.get("origin");
  if (origin && !isOriginAllowed(origin)) {
    return new NextResponse(null, { status: 403 });
  }
  const res = new NextResponse(null, { status: 204 });
  return applyCorsHeaders(request, res);
}

function extractOrigin(urlValue: string | null): string | null {
  if (!urlValue) return null;
  try {
    return new URL(urlValue).origin.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/**
 * CSRF protection for cookie-authenticated state-changing requests.
 * Allows requests from explicitly allowlisted Origin headers (even across sites),
 * and otherwise rejects cross-site Fetch metadata or untrusted Referer origins.
 * In production, requests must carry an allowed Origin or Referer when cookies may be attached.
 */
export function assertTrustedOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (origin) {
    if (!isOriginAllowed(origin)) {
      throw new ApiError("FORBIDDEN", "Untrusted request origin", 403);
    }
    return;
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") {
    throw new ApiError("FORBIDDEN", "Cross-site requests are not permitted", 403);
  }

  const refererOrigin = extractOrigin(request.headers.get("referer"));
  if (refererOrigin) {
    if (!isOriginAllowed(refererOrigin)) {
      throw new ApiError("FORBIDDEN", "Untrusted request referer", 403);
    }
    return;
  }

  if (process.env.NODE_ENV === "production" && request.headers.get("cookie")) {
    throw new ApiError("FORBIDDEN", "Missing trusted origin header", 403);
  }
}
