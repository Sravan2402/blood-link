import { useMemo } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate, useRoute } from "../../router/useRoute";
import { Button, Card, EmptyState, SectionHeader } from "../../components/ui";
import { formatDate } from "../../lib/constants";

// Donation Certificate — printable (browser "Save as PDF" gives the PDF file).
export default function DonationCertificate() {
  const { user } = useAuth();
  const { notify } = useToast();
  const route = useRoute();
  const donationId = route.query.get("donation");

  const donations = useMemo(
    () => [
      { id: "dn-1", date: "2026-10-14", place: "Red Life Blood Bank", city: "Hyderabad", units: 1, group: user?.blood_group || "O+" },
      { id: "dn-2", date: "2026-08-02", place: "City Care Hospital", city: "Hyderabad", units: 1, group: user?.blood_group || "O+" },
      { id: "dn-3", date: "2026-05-30", place: "Community Camp, KBR Park", city: "Hyderabad", units: 1, group: user?.blood_group || "O+" },
    ],
    [user],
  );

  const donation = donations.find((d) => d.id === donationId) || donations[0];

  if (!donation) {
    return (
      <div className="page">
        <SectionHeader title="Donation Certificate" />
        <EmptyState icon="📜" title="No donations yet" message="Your certificate appears after your first donation." />
      </div>
    );
  }

  const print = () => {
    window.print();
    notify('Use "Save as PDF" in the print dialog to download the certificate.', "info");
  };

  return (
    <div className="page">
      <SectionHeader
        title="Donation Certificate"
        subtitle="Official recognition of your life-saving donation."
        action={
          <div className="section-header__actions">
            <Button variant="secondary" onClick={() => navigate("/app/my-donations")}>← History</Button>
            <Button onClick={print}>🖨 Print / Save PDF</Button>
          </div>
        }
      />

      <Card className="certificate">
        <div className="certificate__inner">
          <div className="certificate__brand">🩸 BloodLink</div>
          <h2 className="certificate__title">Certificate of Blood Donation</h2>
          <p className="certificate__sub">Proudly presented to</p>
          <h3 className="certificate__name">{user?.full_name || "Valued Donor"}</h3>
          <p className="certificate__body">
            In grateful recognition of your voluntary blood donation of{" "}
            <strong>{donation.units} unit(s) of {donation.group}</strong> on{" "}
            <strong>{formatDate(donation.date)}</strong> at{" "}
            <strong>{donation.place}</strong>, {donation.city}.
            Your contribution helps save lives in your community.
          </p>
          <div className="certificate__meta">
            <div>
              <span className="certificate__label">Certificate ID</span>
              <span>BL-CERT-{donation.id.toUpperCase()}</span>
            </div>
            <div>
              <span className="certificate__label">Blood group</span>
              <span>{donation.group}</span>
            </div>
            <div>
              <span className="certificate__label">Issued</span>
              <span>{formatDate(new Date().toISOString())}</span>
            </div>
          </div>
          <div className="certificate__sign">
            <div className="certificate__sig-line" />
            <span>Authorized Signatory, BloodLink</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
