export const MAX_AUTO_ACCURACY = 50;

type Result = GeolocationCoordinates | "denied" | "unavailable";

// Give the device time to refine a network estimate into a GPS fix.
export function locateCustomer(
  done: (result: Result) => void,
  preview?: (coords: GeolocationCoordinates) => void
) {
  let refinement: number | undefined;
  let best: GeolocationCoordinates | undefined;
  let stopped = false;
  let watch: number | undefined;
  const timer = window.setTimeout(() => finish(best ?? "unavailable"), 8000);

  function cancel() {
    stopped = true;
    window.clearTimeout(timer);
    window.clearTimeout(refinement);
    if (watch !== undefined) navigator.geolocation.clearWatch(watch);
  }

  function finish(result: Result) {
    if (stopped) return;
    cancel();
    done(result);
  }

  try {
    watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (stopped || !Number.isFinite(coords.accuracy) || coords.accuracy <= 0) return;
        if (best && coords.accuracy >= best.accuracy) return;
        const first = !best;
        best = coords;
        if (coords.accuracy <= 20) return finish(coords);
        if (first) preview?.(coords);
        if (coords.accuracy <= MAX_AUTO_ACCURACY && refinement === undefined) {
          refinement = window.setTimeout(() => finish(best ?? "unavailable"), 1200);
        }
      },
      error => {
        if (error.code === 1) finish("denied");
        else if (error.code === 3) finish(best ?? "unavailable");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 }
    );
  } catch {
    finish("unavailable");
  }
  return cancel;
}
