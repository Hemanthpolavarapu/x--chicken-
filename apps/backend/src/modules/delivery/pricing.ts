export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const km = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number(km.toFixed(2));
}

export function calculateDeliveryEarning(input: {
  pickupDistanceKm: number;
  dropDistanceKm: number;
  basePayAmount: number;
  perKmRate: number;
  baseDistanceKm: number;
}): {
  basePay: number;
  distanceBonus: number;
  totalEarning: number;
} {
  const totalKm = Math.max(0, input.pickupDistanceKm + input.dropDistanceKm);
  const extraKm = Math.max(0, totalKm - input.baseDistanceKm);
  const basePay = Math.round(input.basePayAmount);
  const distanceBonus = Math.round(extraKm * input.perKmRate);
  return {
    basePay,
    distanceBonus,
    totalEarning: basePay + distanceBonus,
  };
}

export function estimateDeliveryDurationMins(pickupKm: number, dropKm: number): number {
  return Math.max(8, Math.round(6 + (pickupKm + dropKm) * 3));
}
