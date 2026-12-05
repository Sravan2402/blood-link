// Reusable UI primitives for the BloodLink frontend.
import { useToast } from "../contexts/ToastContext";
import { downloadCSV, downloadExcel, printReport } from "../lib/export";

function useToastCtx() {
  return useToast();
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}) {
  const classes = [
    "btn",
    `btn--${variant}`,
    `btn--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}

export function Card({ children, className = "", ...props }) {
  return (
    <div className={`card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = "primary" }) {
  return (
    <div className={`stat-card stat-card--${tone}`}>
      {icon && <span className="stat-card__icon">{icon}</span>}
      <div className="stat-card__body">
        <span className="stat-card__label">{label}</span>
        <span className="stat-card__value">{value}</span>
        {hint && <span className="stat-card__hint">{hint}</span>}
      </div>
    </div>
  );
}

const STATUS_TONE = {
  OPEN: "open",
  MATCHED: "matched",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};

export function StatusBadge({ status }) {
  if (!status) return null;
  const tone = STATUS_TONE[status] || "default";
  return <span className={`badge badge--${tone}`}>{status}</span>;
}

const URGENCY_TONE = {
  CRITICAL: "danger",
  HIGH: "warning",
  MEDIUM: "info",
  LOW: "neutral",
};

export function UrgencyBadge({ urgency }) {
  if (!urgency) return null;
  const tone = URGENCY_TONE[urgency] || "neutral";
  return <span className={`badge badge--${tone}`}>{urgency}</span>;
}

export function Badge({ children, tone = "neutral" }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function Field({ label, children, hint, error, htmlFor }) {
  return (
    <label className="field" htmlFor={htmlFor}>
      <span className="field__label">{label}</span>
      {children}
      {hint && !error && <span className="field__hint">{hint}</span>}
      {error && <span className="field__error">{error}</span>}
    </label>
  );
}

export function Spinner({ label }) {
  return (
    <div className="spinner-wrap">
      <span className="spinner" aria-hidden="true" />
      {label && <span className="spinner-label">{label}</span>}
    </div>
  );
}

export function EmptyState({ icon = "📭", title, message, action }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon">{icon}</span>
      <h3 className="empty-state__title">{title}</h3>
      {message && <p className="empty-state__message">{message}</p>}
      {action}
    </div>
  );
}

export function Alert({ children, tone = "error", onClose }) {
  if (!children) return null;
  return (
    <div className={`alert alert--${tone}`}>
      <span>{children}</span>
      {onClose && (
        <button className="alert__close" onClick={onClose} aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
}

export function Modal({ title, children, onClose, footer }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal__header">
          <h3>{title}</h3>
          <button className="modal__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>
  );
}

export function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="section-header">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// Banner for pages whose backend endpoint is not yet implemented.
// Keeps the frontend clearly "integration-ready" instead of silently faking data.
export function DemoNotice({ children, endpoint }) {
  return (
    <div className="demo-notice" role="note">
      <span className="demo-notice__icon">🔌</span>
      <div>
        <strong>Integration-ready:</strong>{" "}
        {children}
        {endpoint && <code className="demo-notice__endpoint">{endpoint}</code>}
      </div>
    </div>
  );
}

// Small labelled step tracker used on tracking pages.
export function StepTracker({ steps, current }) {
  return (
    <div className="step-tracker">
      {steps.map((label, i) => {
        const state = i < current ? "done" : i === current ? "active" : "todo";
        return (
          <div key={label} className={`step-tracker__step step-tracker__step--${state}`}>
            <span className="step-tracker__dot">{i < current ? "✓" : i + 1}</span>
            <span className="step-tracker__label">{label}</span>
          </div>
        );
      })}
    </div>
  );
}

// Toggle switch row used in settings pages.
export function ToggleRow({ label, description, checked, onChange }) {
  return (
    <div className="toggle-row">
      <div className="toggle-row__text">
        <span className="toggle-row__label">{label}</span>
        {description && <span className="toggle-row__desc">{description}</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`toggle-row__switch ${checked ? "toggle-row__switch--on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="toggle-row__knob" />
      </button>
    </div>
  );
}

// Toolbar of export actions (CSV / Excel / PDF) for reports pages.
export function ExportBar({ rows, columns, name = "report", title = "Report", subtitle = "" }) {
  const { notify } = useToastCtx();
  if (!rows || rows.length === 0) return null;
  return (
    <div className="export-bar">
      <span className="export-bar__label">Export:</span>
      <button
        className="btn btn--secondary btn--sm"
        onClick={() => { downloadCSV(`${name}.csv`, rows, columns); notify("CSV downloaded.", "success"); }}
      >
        ⬇ CSV
      </button>
      <button
        className="btn btn--secondary btn--sm"
        onClick={() => { downloadExcel(`${name}.xls`, rows, columns, title); notify("Excel downloaded.", "success"); }}
      >
        ⬇ Excel
      </button>
      <button
        className="btn btn--secondary btn--sm"
        onClick={() => { const ok = printReport(title, rows, columns, subtitle); if (!ok) notify("Allow pop-ups to print the PDF.", "info"); }}
      >
        🖨 PDF
      </button>
    </div>
  );
}
