import { useMemo } from "react";
import "./LiveMap.css";

/*
 * LiveMap — a clear, self-contained SVG city map.
 * No external tiles or API keys — renders streets, blocks, park, water,
 * markers, and (optionally) an animated donor→hospital route.
 *
 * Props:
 *  - center:  { lat, lng, label } — "you" / reference point (blue dot)
 *  - markers: [{ id, lat, lng, label, sub, type }] — type: donor|hospital|camp
 *  - route:   { from:{lat,lng}, to:{lat,lng}, progress } — 0..1 donor journey
 *  - height:  px height (default 420)
 *  - eta:     { distanceKm, minutes, live } — info pill top-left
 *  - className
 */

const W = 860;
const H = 500;
const PAD = 0.14;

function project(points) {
  // Fit all points into the viewbox with padding.
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  let minLat = Math.min(...lats);
  let maxLat = Math.max(...lats);
  let minLng = Math.min(...lngs);
  let maxLng = Math.max(...lngs);
  if (maxLat - minLat < 1e-6) { minLat -= 0.01; maxLat += 0.01; }
  if (maxLng - minLng < 1e-6) { minLng -= 0.01; maxLng += 0.01; }
  const padLat = (maxLat - minLat) * PAD;
  const padLng = (maxLng - minLng) * PAD;
  minLat -= padLat; maxLat += padLat;
  minLng -= padLng; maxLng += padLng;
  return (p) => ({
    x: ((p.lng - minLng) / (maxLng - minLng)) * (W - 90) + 45,
    y: H - 40 - ((p.lat - minLat) / (maxLat - minLat)) * (H - 80),
  });
}

function pointAlong(path, t) {
  // path: array of {x,y}; t: 0..1 progress by segment length.
  const segs = [];
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    const dx = path[i].x - path[i - 1].x;
    const dy = path[i].y - path[i - 1].y;
    const len = Math.hypot(dx, dy);
    segs.push(len);
    total += len;
  }
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < segs.length; i += 1) {
    if (target <= segs[i]) {
      const r = segs[i] === 0 ? 0 : target / segs[i];
      return {
        x: path[i].x + (path[i + 1].x - path[i].x) * r,
        y: path[i].y + (path[i + 1].y - path[i].y) * r,
      };
    }
    target -= segs[i];
  }
  return path[path.length - 1];
}

function pathTo(poly) {
  return poly.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

export default function LiveMap({
  center,
  markers = [],
  route,
  height = 420,
  eta,
  className = "",
}) {
  const pts = [...markers.map((m) => ({ lat: m.lat, lng: m.lng }))];
  if (center) pts.push(center);
  if (route) pts.push(route.from, route.to);
  if (pts.length === 0) pts.push({ lat: 17.41, lng: 78.45 });

  const proj = useMemo(() => project(pts), [pts]); // eslint-disable-line react-hooks/exhaustive-deps

  const toXY = (p) => proj(p);

  // Manhattan-style street route with one jog (looks like turn-by-turn).
  const routePath = useMemo(() => {
    if (!route) return null;
    const s = toXY(route.from);
    const e = toXY(route.to);
    const mx = s.x + (e.x - s.x) * 0.55;
    return [s, { x: mx, y: s.y }, { x: mx, y: e.y }, e];
  }, [route]); // eslint-disable-line react-hooks/exhaustive-deps

  const traveled = routePath ? pointAlong(routePath, route.progress || 0) : null;
  const traveledPoly = routePath
    ? routePath.slice(0, 1).concat(
        routePath.slice(1).filter((_, i) => {
          // include points up to current progress (approximation for overlay)
          const t = (i + 1) / (routePath.length - 1);
          return t <= (route.progress || 0) + 0.13;
        }),
      )
    : null;

  const donorPos = traveled || (route ? toXY(route.from) : null);

  return (
    <div className={`live-map ${className}`} style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" role="img" aria-label="Live map">
        {/* base */}
        <rect width={W} height={H} fill="#EDF2EC" rx="14" />

        {/* city blocks */}
        {Array.from({ length: 11 }).map((_, r) =>
          Array.from({ length: 15 }).map((_, c) => {
            if ((r + c) % 3 === 0 || (r % 4 === 1 && c % 5 === 2)) return null;
            const x = 26 + c * 55 + ((r * 7 + c * 13) % 9);
            const y = 22 + r * 42 + ((r * 5 + c * 3) % 8);
            return (
              <rect
                key={`b${r}-${c}`}
                x={x}
                y={y}
                width={34 + ((r + c) % 12)}
                height={22 + ((r * c) % 10)}
                rx="3"
                fill={((r * 31 + c * 17) % 11) === 0 ? "#E3DDE6" : "#E2E6DA"}
              />
            );
          }),
        )}

        {/* park + water */}
        <rect x="52" y="52" width="150" height="96" rx="16" fill="#CFE6C2" />
        <circle cx="127" cy="100" r="17" fill="#BFDCB0" />
        <path
          d={`M ${W - 60} ${H - 130} q -90 18 -150 6 q -46 -10 -86 22 L ${W - 60} ${H} Z`}
          fill="#C9DFEA"
          opacity="0.9"
        />

        {/* minor streets */}
        {Array.from({ length: 9 }).map((_, i) => (
          <line key={`h${i}`} x1="0" x2={W} y1={44 + i * 52} y2={44 + i * 52} stroke="#FFFFFF" strokeWidth="5" opacity="0.85" />
        ))}
        {Array.from({ length: 13 }).map((_, i) => (
          <line key={`v${i}`} x1={30 + i * 64} x2={30 + i * 64} y1="0" y2={H} stroke="#FFFFFF" strokeWidth="4.5" opacity="0.8" />
        ))}
        {/* major avenues */}
        <line x1="0" x2={W} y1={H * 0.34} y2={H * 0.34} stroke="#FFFDF9" strokeWidth="11" />
        <line x1="0" x2={W} y1={H * 0.68} y2={H * 0.68} stroke="#FFFDF9" strokeWidth="9" />
        <line x1={W * 0.27} x2={W * 0.27} y1="0" y2={H} stroke="#FFFDF9" strokeWidth="10" />
        <line x1={W * 0.72} x2={W * 0.72} y1="0" y2={H} stroke="#FFFDF9" strokeWidth="9" />
        <line x1={W * 0.5} x2={W * 0.5} y1="0" y2={H} stroke="#FFFDF9" strokeWidth="7" opacity="0.95" />

        {/* street labels */}
        <text x="170" y={H * 0.34 - 8} fontSize="11" fill="#8A8284" fontWeight="600">Park Avenue</text>
        <text x={W * 0.29 + 8} y="46" fontSize="11" fill="#8A8284" fontWeight="600" transform={`rotate(90 ${W * 0.29 + 8} 46)`}>MG Road</text>
        <text x={W - 168} y={H * 0.68 - 8} fontSize="11" fill="#8A8284" fontWeight="600">Jubilee Road</text>
        <text x="64" y="112" fontSize="10.5" fill="#5E8A52" fontWeight="700">CITY PARK</text>

        {/* route */}
        {routePath && (
          <>
            <path d={pathTo(routePath)} fill="none" stroke="#E3A9A5" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 11" opacity="0.9" />
            {traveledPoly && traveledPoly.length > 1 && (
              <path d={pathTo(traveledPoly)} fill="none" stroke="#B3261E" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            )}
            <path d={pathTo(routePath)} fill="none" stroke="#B3261E" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="9 8" className="lm-march" opacity="0.55" />
          </>
        )}

        {/* destination (hospital) marker */}
        {route && (() => {
          const e = toXY(route.to);
          return (
            <g transform={`translate(${e.x},${e.y})`}>
              <circle r="15" fill="#FFFFFF" stroke="#B3261E" strokeWidth="3" />
              <rect x="-6" y="-2" width="12" height="4" rx="1.5" fill="#B3261E" />
              <rect x="-2" y="-6" width="4" height="12" rx="1.5" fill="#B3261E" />
              <text y="30" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#242424">{route.to.label || "Hospital"}</text>
            </g>
          );
        })()}

        {/* donor marker (animated) */}
        {donorPos && (
          <g transform={`translate(${donorPos.x},${donorPos.y})`}>
            <circle r="12" fill="#B3261E" opacity="0.28" className="lm-pulse" />
            <circle r="11" fill="#B3261E" stroke="#FFFFFF" strokeWidth="3" />
            <path d="M0,-4.5 C3,-1 3.6,1.4 2.2,3.1 A4.6,4.6 0 0 1 -2.2,3.1 C-3.6,1.4 -3,-1 0,-4.5 Z" fill="#FFFFFF" />
            <text y="27" textAnchor="middle" fontSize="11" fontWeight="700" fill="#242424">{route?.from?.label || "Donor"}</text>
          </g>
        )}

        {/* other markers */}
        {markers.map((m) => {
          const p = toXY(m);
          const isCamp = m.type === "camp";
          return (
            <g key={m.id} transform={`translate(${p.x},${p.y})`}>
              {isCamp ? (
                <>
                  <rect x="-10" y="-10" width="20" height="20" rx="5" fill="#0F766E" stroke="#FFFFFF" strokeWidth="2.5" />
                  <path d="M-5,5 L0,-5 L5,5 Z" fill="#FFFFFF" />
                </>
              ) : (
                <>
                  <circle r="8" fill="#0F766E" stroke="#FFFFFF" strokeWidth="2.5" />
                  <circle r="3" fill="#FFFFFF" />
                </>
              )}
              <text y="24" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#3F3B3C">
                {m.label}
              </text>
            </g>
          );
        })}

        {/* center (you) */}
        {center && (() => {
          const p = toXY(center);
          return (
            <g transform={`translate(${p.x},${p.y})`}>
              <circle r="14" fill="#1D6FB8" opacity="0.22" className="lm-pulse" />
              <circle r="8.5" fill="#1D6FB8" stroke="#FFFFFF" strokeWidth="3" />
              <text y="24" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#242424">{center.label || "You"}</text>
            </g>
          );
        })()}

        {/* compass */}
        <g transform={`translate(${W - 46},52)`}>
          <circle r="20" fill="#FFFFFF" opacity="0.92" stroke="#E5E0DE" />
          <path d="M0,-12 L5,7 L0,3 L-5,7 Z" fill="#B3261E" />
          <text y="-24" textAnchor="middle" fontSize="11" fontWeight="800" fill="#242424">N</text>
        </g>

        {/* scale bar */}
        <g transform={`translate(30,${H - 26})`}>
          <rect x="-8" y="-14" width="118" height="24" rx="7" fill="#FFFFFF" opacity="0.9" />
          <line x1="4" x2="86" y1="-3" y2="-3" stroke="#3F3B3C" strokeWidth="2.5" />
          <line x1="4" x2="4" y1="-8" y2="2" stroke="#3F3B3C" strokeWidth="2" />
          <line x1="86" x2="86" y1="-8" y2="2" stroke="#3F3B3C" strokeWidth="2" />
          <text x="95" y="1" fontSize="10.5" fill="#3F3B3C" fontWeight="700">2 km</text>
        </g>
      </svg>

      {/* ETA / status pill */}
      {eta && (
        <div className="lm-eta">
          {eta.live && <span className="lm-live-dot" />}
          <strong>{eta.distanceKm !== undefined ? `${Number(eta.distanceKm).toFixed(1)} km` : ""}</strong>
          {eta.minutes !== undefined && <span>· {formatEtaText(eta.minutes)}</span>}
          {eta.text && <span>{eta.text}</span>}
        </div>
      )}

      {/* legend */}
      <div className="lm-legend">
        {route && (
          <span className="lm-legend-item"><i className="lm-dot lm-dot--donor" /> Donor</span>
        )}
        {(route || markers.some((m) => m.type === "hospital")) && (
          <span className="lm-legend-item"><i className="lm-dot lm-dot--hospital" /> Hospital</span>
        )}
        {markers.some((m) => m.type === "camp") && (
          <span className="lm-legend-item"><i className="lm-dot lm-dot--camp" /> Camp</span>
        )}
        {center && <span className="lm-legend-item"><i className="lm-dot lm-dot--you" /> You</span>}
      </div>
    </div>
  );
}

function formatEtaText(min) {
  if (min <= 1) return "arriving now";
  return `~${min} min`;
}
