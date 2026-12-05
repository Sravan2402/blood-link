import { useAuth } from "../contexts/AuthContext";
import { navigate, useRoute } from "../router/useRoute";
import { MOBILE_NAV } from "../lib/nav";
import LucideIcon from "./LucideIcon";

// Fixed bottom navigation (mobile only) with the five most important
// sections for the authenticated role. Hidden ≥ 900px via CSS.
export default function MobileBottomNav() {
  const { role } = useAuth();
  const route = useRoute();
  const items = MOBILE_NAV[role] || [];

  if (!items.length) return null;

  return (
    <nav className="bottomnav" aria-label="Primary">
      {items.map((item) => {
        const active = route.path === item.path;
        return (
          <button
            key={item.path}
            className={`bottomnav__item ${active ? "bottomnav__item--active" : ""}`}
            onClick={() => navigate(item.path)}
          >
            <LucideIcon name={item.icon} size={20} />
            <span className="bottomnav__label">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
