import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate, useRoute } from "../../router/useRoute";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  SectionHeader,
  Spinner,
  Badge,
} from "../../components/ui";
import { Avatar } from "../../components/kit";
import { bloodGroupColor, formatDate, formatDistance } from "../../lib/constants";

const NOW = Date.now();

const DEMO_RESPONSES = [
  { response_id: "r-1", donor_name: "Ravi Kumar", donor_group: "O+", distanceKm: 1.2, lastDonation: "2026-09-14", alcohol: false, available: true, eligibility: true, respondedAt: new Date(NOW - 1 * 3600e3).toISOString(), message: "I can be there within 30 minutes." },
  { response_id: "r-2", donor_name: "Sneha Reddy", donor_group: "O+", distanceKm: 6.1, lastDonation: "2026-06-11", alcohol: false, available: true, eligibility: true, respondedAt: new Date(NOW - 3 * 3600e3).toISOString(), message: "Available all day tomorrow." },
  { response_id: "r-3", donor_name: "David George", donor_group: "AB+", distanceKm: 8.9, lastDonation: "2026-11-01", alcohol: false, available: true, eligibility: false, respondedAt: new Date(NOW - 4 * 3600e3).toISOString(), message: "Willing to help if compatible." },
];

// Donor Comparison Interface — side-by-side ranking of donors who responded
// to a request, to support the selection decision.
export default function DonorCompare() {
  const route = useRoute();
  const requestId = route.segments[2];
  const { isDemo } = useAuth();
  const { notify } = useToast();

  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selecting, setSelecting] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isDemo) {
        setResponses(DEMO_RESPONSES);
      } else {
        const res = await api.get(`/blood-requests/${requestId}/responses`);
        setResponses(res.data.responses || []);
      }
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load donor responses.");
    } finally {
      setLoading(false);
    }
  }, [requestId, isDemo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  const score = (r) => {
    // Same priority logic as the backend service: distance, recency, eligibility.
    let s = 100;
    s -= (r.distanceKm || 10) * 3;
    const days = (NOW - new Date(r.lastDonation || 0)) / 86400e3;
    s += Math.min(20, days / 5);
    if (r.eligibility) s += 25;
    if (r.available) s += 15;
    if (r.alcohol) s -= 40;
    return Math.max(0, Math.round(s));
  };

  const ranked = useMemo(
    () => [...responses].sort((a, b) => score(b) - score(a)),
    [responses], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const select = async (r) => {
    setSelecting(r.response_id);
    try {
      if (!isDemo) {
        await api.patch(`/blood-requests/responses/${r.response_id}/select`);
      }
      notify(`${r.donor_name} selected as the donor.`, "success");
      navigate(`/app/requests/${requestId}`);
    } catch (err) {
      notify(err.response?.data?.message || "Could not select the donor.", "error");
    } finally {
      setSelecting(null);
    }
  };

  if (loading) return <Spinner label="Comparing donors…" />;

  return (
    <div className="page">
      <SectionHeader
        title="Compare Donors"
        subtitle={`Side-by-side ranking for request #${requestId}, using distance, recency, and eligibility.`}
        action={<Button variant="secondary" onClick={() => navigate(`/app/requests/${requestId}`)}>← Request</Button>}
      />

      <Alert tone="error" onClose={() => setError("")}>{error}</Alert>

      {ranked.length < 2 ? (
        <EmptyState
          icon="⚖️"
          title="Not enough donors to compare"
          message="Comparisons need at least two donor responses."
          action={<Button onClick={() => navigate(`/app/requests/${requestId}`)}>View request</Button>}
        />
      ) : (
        <div className="compare-grid">
          {ranked.map((r, i) => (
            <Card key={r.response_id} className={`compare-card ${i === 0 ? "compare-card--best" : ""}`}>
              <div className="compare-card__rank">
                {i === 0 ? <Badge tone="success">BEST MATCH</Badge> : <Badge tone="neutral">#{i + 1}</Badge>}
                <Badge tone={score(r) >= 80 ? "success" : score(r) >= 55 ? "warning" : "danger"}>
                  Score {score(r)}
                </Badge>
              </div>
              <div className="profile-summary">
                <Avatar name={r.donor_name} size={48} />
                <div>
                  <h3>{r.donor_name}</h3>
                  <span
                    className="blood-pill-sm"
                    style={{ color: bloodGroupColor(r.donor_group) }}
                  >
                    🩸 {r.donor_group}
                  </span>
                </div>
              </div>
              <div className="detail-grid">
                <div className="detail-row">
                  <span className="detail-row__label">Distance</span>
                  <span className="detail-row__value">{formatDistance(r.distanceKm)}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-row__label">Last donation</span>
                  <span className="detail-row__value">{formatDate(r.lastDonation)}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-row__label">Eligible</span>
                  <span className="detail-row__value">{r.eligibility ? "Yes ✅" : "No ⚠️"}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-row__label">Available</span>
                  <span className="detail-row__value">{r.available ? "Yes" : "No"}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-row__label">Recent alcohol</span>
                  <span className="detail-row__value">{r.alcohol ? "Yes ⚠️" : "No"}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-row__label">Responded</span>
                  <span className="detail-row__value">{formatDate(r.respondedAt)}</span>
                </div>
              </div>
              {r.message && <p className="muted-note">“{r.message}”</p>}
              <Button
                className="btn--block"
                onClick={() => select(r)}
                disabled={selecting !== null}
              >
                {selecting === r.response_id ? "Selecting…" : "Select this donor"}
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
