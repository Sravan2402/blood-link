// Geo + journey helpers for live donor tracking.
// No external map provider — positions are plain {lat, lng} pairs rendered
// by the self-contained LiveMap component (SVG city map).

export const AVG_CITY_SPEED_KMH = 22;

// Demo endpoints of the standard journey used across live views.
export const DEFAULT_HOSPITAL = { lat: 17.4235, lng: 78.4450, label: "City Care Hospital" };
export const DEFAULT_DONOR_START = { lat: 17.3955, lng: 78.4860, label: "Donor location" };
export const ROUTE_DISTANCE_KM = 6.4;

export function etaMinutes(distanceKm) {
  return Math.max(1, Math.round((distanceKm / AVG_CITY_SPEED_KMH) * 60));
}

export function formatEta(min) {
  if (min <= 1) return "Arriving now";
  return `~${min} min`;
}

export function formatDistance(km) {
  if (km === null || km === undefined) return "—";
  return `${Number(km).toFixed(1)} km`;
}

// Great-circle distance between two {lat, lng} points, in km.
export function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
