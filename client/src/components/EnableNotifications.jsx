import { useEffect, useState } from "react";
import { getVapidPublicKey, subscribePush } from "../services/api";

/**
 * EnableNotifications — one-tap Web Push opt-in.
 *
 * Rendered in the portal top bar. Invisible once permission is granted;
 * a tooltip-friendly pill button otherwise. Asks permission only on an
 * explicit user tap (the contextual ask browsers trust), then registers
 * the subscription with the backend so the server can reach this device
 * even when the app is fully closed.
 */
export default function EnableNotifications() {
  const [permission, setPermission] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported",
  );
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (typeof Notification !== "undefined") {
      setPermission(Notification.permission);
    }
  }, []);

  if (typeof Notification === "undefined" || !("serviceWorker" in navigator)) return null;
  if (permission === "granted") return null;

  const enable = async () => {
    if (busy) return;
    setBusy(true);
    setNote("");
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setNote(result === "denied" ? "Blocked — enable in browser settings" : "Not now");
        return;
      }
      const publicKey = await getVapidPublicKey();
      if (!publicKey) {
        // Backend push not configured yet (dev transports active).
        setNote("Push server not configured — alerts logged server-side");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const keyBytes = urlBase64ToUint8Array(publicKey);
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes }));
      await subscribePush(sub);
      setNote("Notifications enabled on this device");
    } catch (err) {
      setNote(err?.response?.data?.message || "Could not enable notifications");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      className="notify-pill"
      onClick={enable}
      disabled={busy}
      title="Get emergency request alerts even when BloodLink is closed"
      style={{
        border: "1px solid rgba(0,0,0,0.12)",
        background: "transparent",
        borderRadius: 999,
        padding: "6px 12px",
        fontSize: 12,
        fontWeight: 600,
        cursor: busy ? "wait" : "pointer",
        whiteSpace: "nowrap",
      }}
    >
      🔔 {permission === "denied" ? "Alerts blocked" : busy ? "Enabling…" : "Enable alerts"}
      {note ? <span style={{ fontWeight: 400, opacity: 0.75 }}> · {note}</span> : null}
    </button>
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}
