import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Button,
  Card,
  DemoNotice,
  EmptyState,
  Field,
  SectionHeader,
  StatCard,
  Badge,
  UrgencyBadge,
} from "../../components/ui";
import { Modal, SearchBar, FilterSelect, usePagination } from "../../components/kit";
import { bloodGroupColor, formatDateTime } from "../../lib/constants";
import { DEMO_INQUIRIES as DEMO_INQUIRIES_SHARED } from "../../lib/bloodbankData";

const DEMO_INQUIRIES = DEMO_INQUIRIES_SHARED;

export default function Inquiries() {
  const { notify } = useToast();
  const [inquiries, setInquiries] = useState(DEMO_INQUIRIES);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [respondTarget, setRespondTarget] = useState(null);
  const [respondForm, setRespondForm] = useState({ available: "", note: "" });

  const filtered = useMemo(
    () =>
      inquiries.filter((q) => {
        const s = search.toLowerCase();
        const match =
          !s ||
          q.hospital.toLowerCase().includes(s) ||
          q.group.toLowerCase().includes(s) ||
          q.message.toLowerCase().includes(s);
        return match && (!status || q.status === status);
      }),
    [inquiries, search, status],
  );

  const { page, setPage, pageSize, total, paged } = usePagination(filtered, 5);

  const pending = inquiries.filter((q) => q.status === "PENDING").length;
  const unitsRequested = inquiries.reduce((sum, q) => sum + q.units, 0);

  const openRespond = (q) => {
    setRespondTarget(q);
    setRespondForm({ available: String(q.units), note: "" });
  };

  const sendResponse = () => {
    const units = Number(respondForm.available);
    if (!units || units < 0) {
      notify("Enter the units you can supply (0 if none).", "error");
      return;
    }
    setInquiries((prev) =>
      prev.map((q) =>
        q.id === respondTarget.id
          ? { ...q, status: "RESPONDED", response: { units, note: respondForm.note } }
          : q,
      ),
    );
    notify(`Response sent to ${respondTarget.hospital}.`, "success");
    setRespondTarget(null);
  };

  return (
    <div className="page">
      <SectionHeader
        title="Blood Inquiries"
        subtitle="Hospitals asking about availability — respond before they look elsewhere."
        action={<Button onClick={() => navigate("/app/inventory")}>Open inventory</Button>}
      />

      <DemoNotice endpoint="GET /api/blood-banks/inquiries">
        Inquiry records are simulated until the blood bank endpoints are implemented.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Pending inquiries" value={pending} icon="📨" tone="warning" />
        <StatCard label="Units requested" value={unitsRequested} icon="🩸" tone="primary" />
        <StatCard label="Responded" value={inquiries.length - pending} icon="✅" tone="success" />
      </div>

      <div className="filter-bar filter-bar--wrap">
        <SearchBar value={search} onChange={setSearch} placeholder="Search hospital, group, or message…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={["PENDING", "RESPONDED"]} />
      </div>

      {paged.length === 0 ? (
        <EmptyState icon="📭" title="No inquiries" message="No hospital inquiries match this view." />
      ) : (
        <div className="request-list">
          {paged.map((q) => (
            <Card key={q.id} className="request-card">
              <div className="request-card__head">
                <span
                  className="blood-pill"
                  style={{ background: `${bloodGroupColor(q.group)}1a`, color: bloodGroupColor(q.group) }}
                >
                  🩸 {q.group} · {q.units} unit(s)
                </span>
                <UrgencyBadge urgency={q.urgency} />
                <Badge tone={q.status === "PENDING" ? "warning" : "success"}>{q.status}</Badge>
              </div>
              <div className="request-card__body">
                <h3 className="request-card__title">{q.hospital}</h3>
                <p className="request-card__address">{q.message}</p>
                <div className="request-card__meta">
                  <span>🕒 {formatDateTime(q.at)}</span>
                  <span>📞 {q.contact}</span>
                </div>
                {q.response && (
                  <p className="muted-note">
                    You responded: <strong>{q.response.units} unit(s)</strong>
                    {q.response.note ? ` — “${q.response.note}”` : ""}
                  </p>
                )}
              </div>
              <div className="request-card__footer">
                {q.status === "PENDING" ? (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => openRespond(q)}>
                      Decline / reply
                    </Button>
                    <Button size="sm" onClick={() => openRespond(q)}>
                      Respond
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => openRespond(q)}>
                    Update response
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="pagination-wrap">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          ← Prev
        </Button>
        <span>
          Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= Math.ceil(total / pageSize)}
          onClick={() => setPage(page + 1)}
        >
          Next →
        </Button>
      </div>

      {respondTarget && (
        <Modal
          title={`Respond — ${respondTarget.hospital}`}
          onClose={() => setRespondTarget(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setRespondTarget(null)}>Cancel</Button>
              <Button onClick={sendResponse}>Send response</Button>
            </>
          }
        >
          <p className="muted-note" style={{ marginBottom: 12 }}>
            {respondTarget.group} · {respondTarget.units} unit(s) · {respondTarget.urgency} —{" "}
            “{respondTarget.message}”
          </p>
          <Field label="Units you can supply" hint="Enter 0 if you cannot fulfil this inquiry.">
            <input
              className="input"
              type="number"
              min="0"
              value={respondForm.available}
              onChange={(e) => setRespondForm({ ...respondForm, available: e.target.value })}
            />
          </Field>
          <Field label="Message (optional)">
            <textarea
              className="input"
              rows={3}
              placeholder="e.g. Ready for pickup after 4 PM today"
              value={respondForm.note}
              onChange={(e) => setRespondForm({ ...respondForm, note: e.target.value })}
            />
          </Field>
        </Modal>
      )}
    </div>
  );
}
