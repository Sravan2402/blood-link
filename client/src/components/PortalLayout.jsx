import { useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { navigate, useRoute } from "../router/useRoute";
import { PORTAL_NAV } from "../lib/nav";
import { Avatar } from "./kit";
import LucideIcon from "./LucideIcon";
import MobileBottomNav from "./MobileBottomNav";
import NotificationBell from "./NotificationBell";
import EnableNotifications from "./EnableNotifications";

export default function PortalLayout({ children }) {
  const { user, role, roleLabel, logout } = useAuth();
  const route = useRoute();
  // `open` = mobile drawer; `collapsed` = desktop mini-sidebar (icons only).
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const items = PORTAL_NAV[role] || [];

  // Close the mobile drawer and the user menu whenever the route changes.
  useEffect(() => {
    setOpen(false);
    setMenuOpen(false);
  }, [route.path]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const groups = [...new Set(items.map((i) => i.group))];

  return (
    <div className={`portal-shell ${collapsed ? "portal-shell--collapsed" : ""}`}>
      <aside
        className={`sidebar ${open ? "sidebar--open" : ""} ${collapsed ? "sidebar--mini" : ""}`}
      >
        <a
          className="sidebar__brand"
          href="#/app/dashboard"
          onClick={(e) => { e.preventDefault(); navigate("/app/dashboard"); }}
        >
          <span className="sidebar__mark">🩸</span>
          {!collapsed && <span>BloodLink</span>}
        </a>
        {!collapsed && <span className="sidebar__role">{roleLabel} Portal</span>}

        <nav className="sidebar__nav">
          {groups.map((group) => (
            <div key={group} className="sidebar__group">
              {!collapsed && <span className="sidebar__group-label">{group}</span>}
              {items
                .filter((i) => i.group === group)
                .map((item) => {
                  const active = route.path === item.path;
                  return (
                    <a
                      key={item.path}
                      href={`#${item.path}`}
                      title={item.label}
                      className={`sidebar__link ${active ? "sidebar__link--active" : ""}`}
                      onClick={(e) => { e.preventDefault(); navigate(item.path); }}
                    >
                      <span className="sidebar__icon">
                        <LucideIcon name={item.icon} size={18} />
                      </span>
                      {!collapsed && <span className="sidebar__label">{item.label}</span>}
                    </a>
                  );
                })}
            </div>
          ))}
        </nav>

        {!collapsed && (
          <button
            className="sidebar__collapse"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
          >
            ‹
          </button>
        )}
      </aside>

      {collapsed && (
        <button
          className="sidebar__expand"
          onClick={() => setCollapsed(false)}
          aria-label="Expand sidebar"
        >
          ›
        </button>
      )}

      <div className="portal-body">
        <header className="topnav">
          <button
            className="topnav__toggle"
            onClick={() => (window.innerWidth <= 900 ? setOpen((o) => !o) : setCollapsed((c) => !c))}
            aria-label="Toggle sidebar"
          >
            ☰
          </button>
          <div className="topnav__search">
            <span>🔍</span>
            <input
              placeholder="Search BloodLink…"
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.target.value.trim()) {
                  navigate("/app/find-blood");
                }
              }}
            />
          </div>
          <div className="topnav__actions">
            <EnableNotifications />
            <NotificationBell />
            <div className="topnav__user" onClick={() => setMenuOpen((o) => !o)} role="button" tabIndex={0}>
              <Avatar name={user?.full_name} size={34} />
              {!collapsed && (
                <div className="topnav__user-info">
                  <span className="topnav__user-name">{user?.full_name}</span>
                  <span className="topnav__user-role">{roleLabel}</span>
                </div>
              )}
              {!collapsed && <span className="topnav__caret">▾</span>}
              {menuOpen && (
                <div className="user-menu" onClick={(e) => e.stopPropagation()}>
                  <button className="user-menu__item" onClick={() => { setMenuOpen(false); navigate("/app/profile"); }}>
                    👤 My profile
                  </button>
                  <button className="user-menu__item" onClick={() => { setMenuOpen(false); navigate("/app/settings"); }}>
                    ⚙️ Settings
                  </button>
                  <button className="user-menu__item" onClick={() => { setMenuOpen(false); navigate("/app/change-password"); }}>
                    🔑 Change password
                  </button>
                  <button className="user-menu__item" onClick={() => { setMenuOpen(false); navigate("/app/help"); }}>
                    ❓ Help & support
                  </button>
                  <hr className="user-menu__sep" />
                  <button className="user-menu__item user-menu__item--danger" onClick={() => { setMenuOpen(false); handleLogout(); }}>
                    ⏻ Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="portal-main">{children}</main>
      </div>

      {/* Fixed bottom navigation on mobile — the 5 key sections per role. */}
      <MobileBottomNav />
    </div>
  );
}
