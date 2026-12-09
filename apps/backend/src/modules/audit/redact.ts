const SENSITIVE_KEY_PATTERN =
  /(password|passwordHash|token|tokenHash|rawToken|otp|otpHash|secret|cookie|authorization|accountNumber|aadhaar|drivingLicenceNumber|panNumber)/i;

/**
 * Recursively masks or removes sensitive fields before persisting audit logs or diagnostic output.
 */
export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.length > 512 ? `${value.slice(0, 512)}…[truncated]` : value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    // Handle MongoDB ObjectId or custom toHexString objects without importing mongodb
    const maybeHex = (value as { toHexString?: () => string }).toHexString;
    if (typeof maybeHex === "function") {
      return maybeHex.call(value);
    }
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}
