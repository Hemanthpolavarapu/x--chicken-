"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signupPartnerSchema, type AuthUser, type VehicleType } from "@x-chicken/shared";
import { apiRequest, ApiClientError } from "@/lib/apiClient";
import { ArrowLeft, Bike, Mail, Phone, User, UserPlus } from "lucide-react";

const VEHICLE_OPTIONS: { value: VehicleType; label: string }[] = [
  { value: "BIKE", label: "Motorcycle / Bike" },
  { value: "SCOOTER", label: "Scooter" },
  { value: "EV_BIKE", label: "Electric Bike (EV)" },
  { value: "BICYCLE", label: "Bicycle" },
];

export default function DeliveryPartnerSignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("BIKE");
  const [vehicleRegistrationNumber, setVehicleRegistrationNumber] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = signupPartnerSchema.safeParse({
      fullName,
      email,
      phone,
      password,
      vehicleType,
      vehicleRegistrationNumber: vehicleRegistrationNumber || undefined,
      city: city || undefined,
      pincode: pincode || undefined,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Please check your details");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest<{ user: AuthUser }>("/api/v1/delivery/partner/auth/register", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      router.push("/delivery-partner");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to create partner account"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 shadow-xs space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/delivery-partner"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sign In</span>
          </Link>
          <span className="text-[11px] font-bold text-[#D11243] bg-red-50 px-2.5 py-1 rounded-full">
            Partner Onboarding
          </span>
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-extrabold text-gray-900">
            Become a Delivery Partner
          </h1>
          <p className="text-xs text-gray-500">
            Create your X-Chicken delivery partner account to start accepting orders.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-[#D11243]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-700">Full Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ravi Kumar"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#D11243]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="partner@xchicken.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#D11243]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700">Mobile (10 digits)</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                  placeholder="9876543210"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#D11243]"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-700">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars, upper, lower & number"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#D11243]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700">Vehicle Type</label>
              <div className="relative">
                <Bike className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 bg-white focus:outline-none focus:border-[#D11243]"
                >
                  {VEHICLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700">
                Vehicle No. <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={vehicleRegistrationNumber}
                onChange={(e) => setVehicleRegistrationNumber(e.target.value.toUpperCase())}
                placeholder="TS09AB1234"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 uppercase focus:outline-none focus:border-[#D11243]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700">
                City <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Hyderabad"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#D11243]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700">
                Pincode <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                placeholder="500081"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#D11243]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#D11243] hover:bg-[#B00E37] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{submitting ? "Creating account..." : "Create Partner Account"}</span>
          </button>
        </form>

        <p className="text-center text-xs text-gray-500">
          Already registered?{" "}
          <Link href="/delivery-partner" className="font-bold text-[#D11243] hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
