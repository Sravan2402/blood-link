import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Button,
  Card,
  Field,
  SectionHeader,
} from "../../components/ui";
import { faqs } from "../../lib/mockData";

// Help & Support — searchable FAQ + support ticket form.
export default function HelpSupport() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [q, setQ] = useState("");
  const [openFaq, setOpenFaq] = useState(null);
  const [ticket, setTicket] = useState({ subject: "", message: "" });
  const [sending, setSending] = useState(false);

  const filtered = faqs.filter(
    (f) =>
      !q ||
      f.q.toLowerCase().includes(q.toLowerCase()) ||
      f.a.toLowerCase().includes(q.toLowerCase()),
  );

  const submit = async (e) => {
    e.preventDefault();
    if (!ticket.subject.trim() || !ticket.message.trim()) {
      notify("Add a subject and describe the issue.", "error");
      return;
    }
    setSending(true);
    try {
      await new Promise((r) => setTimeout(r, 500));
      // Support tickets need a backend endpoint (POST /api/support/tickets).
      notify(
        "Support request recorded — the team will reach out. (Ticket endpoint pending on the backend.)",
        "success",
      );
      setTicket({ subject: "", message: "" });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="page">
      <SectionHeader
        title="Help & Support"
        subtitle="Answers to common questions, and a direct line to the BloodLink team."
        action={<Button variant="secondary" onClick={() => navigate("/faq")}>Public FAQ</Button>}
      />

      <div className="dash-row">
        <Card>
          <h3 className="card-title">Frequently asked</h3>
          <input
            className="input"
            placeholder="Search questions…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ marginBottom: 12 }}
          />
          {filtered.length === 0 ? (
            <p className="muted-note">No matching questions — try another phrase or send us a message.</p>
          ) : (
            filtered.map((f) => (
              <div key={f.q} className="faq-item">
                <button className="faq-q" onClick={() => setOpenFaq(openFaq === f.q ? null : f.q)}>
                  <span>{f.q}</span>
                  <span>{openFaq === f.q ? "−" : "+"}</span>
                </button>
                {openFaq === f.q && <p className="faq-a">{f.a}</p>}
              </div>
            ))
          )}
        </Card>

        <Card>
          <h3 className="card-title">Contact support</h3>
          <form className="form-grid" onSubmit={submit}>
            <Field label="Subject">
              <input
                className="input"
                placeholder="e.g. Donor didn't arrive"
                value={ticket.subject}
                onChange={(e) => setTicket({ ...ticket, subject: e.target.value })}
              />
            </Field>
            <Field label="Describe the issue">
              <textarea
                className="input"
                rows={5}
                placeholder="What happened, and what did you expect?"
                value={ticket.message}
                onChange={(e) => setTicket({ ...ticket, message: e.target.value })}
              />
            </Field>
            <div className="form-actions">
              <Button type="submit" disabled={sending}>
                {sending ? "Sending…" : "Send to support"}
              </Button>
              <span className="muted-note">Signed in as {user?.email || "guest"}</span>
            </div>
          </form>
          <div className="divider"><span>or reach us at</span></div>
          <div className="request-card__meta" style={{ justifyContent: "center" }}>
            <span>✉️ support@bloodlink.app</span>
            <span>📞 1800-BLOOD-LINK</span>
          </div>
        </Card>
      </div>
    </div>
  );
}
