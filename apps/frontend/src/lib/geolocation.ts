export interface ReverseGeocodeResult {
  addressLine: string;
  area: string;
  city: string;
  pincode: string;
}

export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<ReverseGeocodeResult> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error("Geocode failed");
    const data = await res.json();
    const addr = data.address || {};
    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.road ||
      addr.village ||
      addr.city_district ||
      addr.town ||
      addr.city ||
      "Current Location";
    const city =
      addr.city || addr.town || addr.state_district || addr.state || "";
    const pincode = /^\d{6}$/.test(addr.postcode || "") ? addr.postcode : "";
    const addressLine = data.display_name
      ? String(data.display_name).split(",").slice(0, 3).join(", ").trim()
      : `${area}${city ? `, ${city}` : ""}`;
    return { addressLine, area, city, pincode };
  } catch {
    return {
      addressLine: `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      area: `GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
      city: "",
      pincode: "",
    };
  }
}
