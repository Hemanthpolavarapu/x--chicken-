import { ApiClientError } from "./apiClient";

export function customerAuthError(error: unknown, fallback: string) {
  if (!(error instanceof ApiClientError)) return fallback;
  if (error.status === 0) {
    return "We couldn't reach the account service. Check your connection and try again.";
  }
  if (error.status >= 500 || error.code === "INVALID_RESPONSE") {
    return "Customer accounts are temporarily unavailable. Please try again in a few minutes.";
  }
  return error.message;
}

export function customerDestination(next: string | null) {
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\"))
    return "/";
  const url = new URL(next, "https://store.invalid");
  if (
    url.origin !== "https://store.invalid" ||
    !/^\/(?:account|checkout|orders|shop|about|product\/[^/]+)?\/?$/.test(
      url.pathname,
    )
  )
    return "/";
  return url.pathname + url.search + url.hash;
}
