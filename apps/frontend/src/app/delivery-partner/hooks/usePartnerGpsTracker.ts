"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, ApiClientError } from "@/lib/apiClient";

export type GpsStatus =
  | "idle"
  | "requesting"
  | "active"
  | "weak_accuracy"
  | "permission_denied"
  | "unsupported"
  | "offline_buffered"
  | "error";

export interface TrackedCoords {
  lat: number;
  lng: number;
  accuracyMeters: number;
  heading?: number;
  speedMps?: number;
  recordedAt: string;
}

const ACTIVE_MIN_SYNC_INTERVAL_MS = 6_000;
const ACTIVE_HEARTBEAT_INTERVAL_MS = 10_000;
const IDLE_MIN_SYNC_INTERVAL_MS = 30_000;
const IDLE_HEARTBEAT_INTERVAL_MS = 45_000;
const MIN_MOVEMENT_METERS = 20;
const MAX_ACCEPTABLE_ACCURACY_METERS = 200;
const STALE_GPS_THRESHOLD_MS = 120_000;
const MAX_BUFFER_QUEUE = 15;

export function calculateHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function usePartnerGpsTracker(options: {
  enabled: boolean;
  hasActiveDelivery: boolean;
  activeOrderId?: string;
  initialLocation?: {
    lat: number;
    lng: number;
    accuracyMeters?: number;
    h3CellId?: string;
    recordedAt: string;
  };
  initialH3CellId?: string;
  initialH3Resolution?: number;
}) {
  const {
    enabled,
    hasActiveDelivery,
    activeOrderId,
    initialLocation,
    initialH3CellId,
    initialH3Resolution,
  } = options;

  const [gpsStatus, setGpsStatus] = useState<GpsStatus>(enabled ? "requesting" : "idle");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [currentCoords, setCurrentCoords] = useState<TrackedCoords | null>(() =>
    initialLocation
      ? {
          lat: initialLocation.lat,
          lng: initialLocation.lng,
          accuracyMeters: initialLocation.accuracyMeters ?? 0,
          recordedAt: initialLocation.recordedAt,
        }
      : null
  );
  const [currentH3CellId, setCurrentH3CellId] = useState<string | undefined>(
    initialLocation?.h3CellId ?? initialH3CellId
  );
  const [h3Resolution, setH3Resolution] = useState<number | undefined>(initialH3Resolution);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    initialLocation?.recordedAt ?? null
  );
  const [pendingBufferCount, setPendingBufferCount] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const lastSentRef = useRef<{ lat: number; lng: number; atMs: number } | null>(null);
  const bufferedQueueRef = useRef<TrackedCoords[]>([]);
  const inFlightRef = useRef(false);

  const enqueuePoint = useCallback((point: TrackedCoords) => {
    const queue = bufferedQueueRef.current;
    const last = queue[queue.length - 1];
    if (last && last.recordedAt === point.recordedAt) return;
    queue.push(point);
    if (queue.length > MAX_BUFFER_QUEUE) {
      queue.shift();
    }
    setPendingBufferCount(queue.length);
  }, []);

  const syncPointToServer = useCallback(
    async (point: TrackedCoords, force = false) => {
      if (inFlightRef.current) {
        enqueuePoint(point);
        return;
      }

      const minInterval = hasActiveDelivery
        ? ACTIVE_MIN_SYNC_INTERVAL_MS
        : IDLE_MIN_SYNC_INTERVAL_MS;
      const heartbeatInterval = hasActiveDelivery
        ? ACTIVE_HEARTBEAT_INTERVAL_MS
        : IDLE_HEARTBEAT_INTERVAL_MS;

      const now = Date.now();
      const last = lastSentRef.current;
      if (!force && last) {
        const elapsed = now - last.atMs;
        const movedMeters = calculateHaversineMeters(last.lat, last.lng, point.lat, point.lng);
        if (elapsed < minInterval) return;
        if (movedMeters < MIN_MOVEMENT_METERS && elapsed < heartbeatInterval) return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        enqueuePoint(point);
        setGpsStatus("offline_buffered");
        return;
      }

      inFlightRef.current = true;
      try {
        const res = await apiRequest<{
          location: {
            recordedAt: string;
            accuracyMeters: number;
            lat: number;
            lng: number;
            h3CellId?: string;
            h3Resolution?: number;
          };
        }>("/api/v1/delivery/partner/location", {
          method: "POST",
          body: JSON.stringify({
            ...point,
            ...(activeOrderId ? { activeOrderId } : {}),
          }),
        });
        lastSentRef.current = { lat: point.lat, lng: point.lng, atMs: Date.now() };
        setLastSyncedAt(res.location.recordedAt);
        if (res.location.h3CellId) setCurrentH3CellId(res.location.h3CellId);
        if (res.location.h3Resolution) setH3Resolution(res.location.h3Resolution);
        setGpsError(null);
        setGpsStatus("active");
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 400) {
          // Reject malformed/impossible GPS jump without re-buffering bad fix
          setGpsError(err.message);
          setGpsStatus("weak_accuracy");
        } else if (
          err instanceof ApiClientError &&
          (err.status === 401 || err.status === 403 || err.status === 409)
        ) {
          setGpsError(err.message);
          setGpsStatus("error");
        } else {
          enqueuePoint(point);
          setGpsStatus("offline_buffered");
        }
      } finally {
        inFlightRef.current = false;
      }
    },
    [activeOrderId, enqueuePoint, hasActiveDelivery]
  );

  const flushBufferedQueue = useCallback(async () => {
    if (inFlightRef.current || bufferedQueueRef.current.length === 0) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const latest = bufferedQueueRef.current.pop();
    bufferedQueueRef.current = [];
    setPendingBufferCount(0);
    if (latest) {
      await syncPointToServer(latest, true);
    }
  }, [syncPointToServer]);

  const requestSingleFix = useCallback(
    (): Promise<TrackedCoords | null> =>
      new Promise((resolve) => {
        if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
          setGpsStatus("unsupported");
          setGpsError("GPS geolocation is not supported on this browser.");
          resolve(null);
          return;
        }
        setGpsStatus("requesting");
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const point: TrackedCoords = {
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
              accuracyMeters: Math.round(pos.coords.accuracy),
              heading:
                typeof pos.coords.heading === "number" && !Number.isNaN(pos.coords.heading)
                  ? Math.round(pos.coords.heading)
                  : undefined,
              speedMps:
                typeof pos.coords.speed === "number" && !Number.isNaN(pos.coords.speed)
                  ? Number(pos.coords.speed.toFixed(2))
                  : undefined,
              recordedAt: new Date(pos.timestamp || Date.now()).toISOString(),
            };
            setCurrentCoords(point);
            if (point.accuracyMeters > MAX_ACCEPTABLE_ACCURACY_METERS) {
              setGpsStatus("weak_accuracy");
              setGpsError(`Weak GPS accuracy (±${point.accuracyMeters}m). Move near an open sky.`);
              resolve(null);
              return;
            }
            setGpsError(null);
            setGpsStatus("active");
            resolve(point);
          },
          (err) => {
            if (err.code === err.PERMISSION_DENIED) {
              setGpsStatus("permission_denied");
              setGpsError("Location permission denied. Enable GPS access to go on duty.");
            } else {
              setGpsStatus("error");
              setGpsError(err.message || "Unable to acquire GPS fix.");
            }
            resolve(null);
          },
          { enableHighAccuracy: true, timeout: 10_000, maximumAge: 5_000 }
        );
      }),
    []
  );

  // Flush buffered locations when connectivity resumes
  useEffect(() => {
    if (!enabled) return;
    const handleOnline = () => {
      void flushBufferedQueue();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [enabled, flushBufferedQueue]);

  // Keep stale check timer lightweight
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [enabled]);

  // Adaptive GPS watch + heartbeat strictly while online or actively delivering
  useEffect(() => {
    if (!enabled) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;

    let watchId: number | null = null;

    const startWatch = () => {
      if (watchId !== null) return;
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const point: TrackedCoords = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: Math.round(pos.coords.accuracy),
            heading:
              typeof pos.coords.heading === "number" && !Number.isNaN(pos.coords.heading)
                ? Math.round(pos.coords.heading)
                : undefined,
            speedMps:
              typeof pos.coords.speed === "number" && !Number.isNaN(pos.coords.speed)
                ? Number(pos.coords.speed.toFixed(2))
                : undefined,
            recordedAt: new Date(pos.timestamp || Date.now()).toISOString(),
          };
          setCurrentCoords(point);
          if (point.accuracyMeters > MAX_ACCEPTABLE_ACCURACY_METERS) {
            setGpsStatus("weak_accuracy");
            setGpsError(
              `Weak GPS accuracy (±${point.accuracyMeters}m). Waiting for clearer signal.`
            );
            return;
          }
          void syncPointToServer(point);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setGpsStatus("permission_denied");
            setGpsError("Location permission denied. Enable GPS in browser settings.");
          } else {
            setGpsStatus("error");
            setGpsError(err.message || "GPS signal interrupted.");
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 15_000,
          maximumAge: hasActiveDelivery ? 5_000 : 20_000,
        }
      );
    };

    const stopWatch = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden && !hasActiveDelivery) {
        stopWatch();
      } else {
        startWatch();
      }
    };

    if (!document.hidden || hasActiveDelivery) {
      startWatch();
    }

    const flushTimer = setInterval(() => {
      void flushBufferedQueue();
    }, hasActiveDelivery ? 8_000 : 30_000);

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      stopWatch();
      clearInterval(flushTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [enabled, flushBufferedQueue, hasActiveDelivery, syncPointToServer]);

  const effectiveGpsStatus: GpsStatus = !enabled
    ? "idle"
    : typeof navigator !== "undefined" && !("geolocation" in navigator)
    ? "unsupported"
    : gpsStatus;

  const effectiveGpsError = !enabled
    ? null
    : typeof navigator !== "undefined" && !("geolocation" in navigator)
    ? "Geolocation is unavailable on this device."
    : gpsError;

  const isGpsStale = Boolean(
    enabled &&
      lastSyncedAt &&
      nowMs - new Date(lastSyncedAt).getTime() > STALE_GPS_THRESHOLD_MS
  );

  return {
    gpsStatus: effectiveGpsStatus,
    gpsError: effectiveGpsError,
    currentCoords,
    currentH3CellId,
    h3Resolution,
    lastSyncedAt,
    pendingBufferCount,
    isGpsStale,
    requestSingleFix,
    syncPointToServer,
  };
}
