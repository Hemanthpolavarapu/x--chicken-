import crypto from "node:crypto";

const OTP_SECRET =
  process.env.OTP_HASH_SECRET || "x-chicken-delivery-otp-dev-pepper-change-in-prod";

export function generateDeliveryOtp(): string {
  return crypto.randomInt(1000, 10000).toString();
}

export function hashDeliveryOtp(orderIdHex: string, otp: string): string {
  return crypto
    .createHmac("sha256", OTP_SECRET)
    .update(`${orderIdHex}:${otp.trim()}`)
    .digest("hex");
}

export function verifyDeliveryOtpHash(
  orderIdHex: string,
  candidateOtp: string,
  storedHash: string
): boolean {
  const candidateHash = hashDeliveryOtp(orderIdHex, candidateOtp);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
