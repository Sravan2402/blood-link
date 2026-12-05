import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { navigate } from "../router/useRoute";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Spinner,
  SectionHeader,
} from "../components/ui";
import { Modal } from "../components/kit";
import { formatDate } from "../lib/constants";

// Donation History — also serves as Hospital Donation History (role HOSPITAL).
export default function DonationHistory() {
  const { role } = useAuth();
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);

  const endpoint =
    role === "HOSPITAL"
      ? "/blood-requests/hospitals/my-donations"
      : "/blood-requests/donors/my-donations";

  const isHospital = role === "HOSPITAL";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(endpoint);
      setDonations(res.data.donations || []);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load history.");
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="page">
      <SectionHeader
        title={isHospital ? "Donation Records" : "Donation History"}
        subtitle={
          isHospital
            ? "Every donation recorded against your hospital's requests."
            : "Your complete history of blood donations."
        }
      />

      <Alert tone="error" onClose={() => setError("")}>
        {error}
      </Alert>

      {loading ? (
        <Spinner label="Loading history…" />
      ) : donations.length === 0 ? (
        <EmptyState
          icon={isHospital ? "🩸" : "📋"}
          title="No donations recorded yet"
          message={
            isHospital
              ? "Completed blood requests will be listed here."
              : "Once you complete a donation, it will appear here."
          }
        />
      ) : (
        <Card className="table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Donor</th>
                  <th>Blood group</th>
                  <th>Units</th>
                  {isHospital && <th>Patient</th>}
                  <th>City</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {donations.map((d) => (
                  <tr key={d.donation_id}>
                    <td>
                      {isHospital
                        ? d.donor_name
                        : d.hospital_name || "—"}
                    </td>
                    <td>
                      <span className="blood-pill-sm">🩸 {d.blood_group}</span>
                    </td>
                    <td>{d.units_donated}</td>
                    {isHospital && <td>{d.patient_name || "—"}</td>}
                    <td>{d.city || "—"}</td>
                    <td>{formatDate(d.donated_at)}</td>
                    <td>
                      <button
                        className="link-button"
                        onClick={() => setDetail(d)}
                      >
                        Details
                      </button>
                      {!isHospital && (
                        <button
                          className="link-button"
                          style={{ marginLeft: 10 }}
                          onClick={() => navigate(`/app/certificate?donation=dn-${(d.donation_id || "").slice(-4)}`)}
                        >
                          Certificate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {detail && (
        <Modal
          title="Donation Details"
          onClose={() => setDetail(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDetail(null)}>Close</Button>
              {!isHospital && (
                <Button onClick={() => navigate(`/app/certificate?donation=dn-${(detail.donation_id || "").slice(-4)}`)}>
                  📜 View certificate
                </Button>
              )}
            </>
          }
        >
          <div className="detail-grid">
            <div className="detail-row"><span className="detail-row__label">Donation ID</span><span className="detail-row__value">{detail.donation_id}</span></div>
            <div className="detail-row"><span className="detail-row__label">{isHospital ? "Donor" : "Facility"}</span><span className="detail-row__value">{isHospital ? detail.donor_name : detail.hospital_name || "—"}</span></div>
            <div className="detail-row"><span className="detail-row__label">Blood group</span><span className="detail-row__value">{detail.blood_group}</span></div>
            <div className="detail-row"><span className="detail-row__label">Units</span><span className="detail-row__value">{detail.units_donated}</span></div>
            {isHospital && (
              <div className="detail-row"><span className="detail-row__label">Patient</span><span className="detail-row__value">{detail.patient_name || "—"}</span></div>
            )}
            <div className="detail-row"><span className="detail-row__label">City</span><span className="detail-row__value">{detail.city || "—"}</span></div>
            <div className="detail-row"><span className="detail-row__label">Date</span><span className="detail-row__value">{formatDate(detail.donated_at)}</span></div>
          </div>
          <p className="muted-note">
            Every recorded unit is traceable to the request it fulfilled.
          </p>
        </Modal>
      )}
    </div>
  );
}
