import { useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Button,
  Card,
  DemoNotice,
  Field,
  Modal,
  SectionHeader,
  Badge,
} from "../../components/ui";
import { bloodGroupColor } from "../../lib/constants";

const COMPONENTS = [
  { key: "whole", name: "Whole Blood", shelfLife: "35 days", temp: "2–6 °C", usage: "Surgery, trauma" },
  { key: "packed", name: "Packed Cells (RBC)", shelfLife: "35–42 days", temp: "2–6 °C", usage: "Anemia, transfusion" },
  { key: "platelets", name: "Platelets", shelfLife: "5 days", temp: "20–24 °C (agitated)", usage: "Dengue, cancer therapy" },
  { key: "plasma", name: "Fresh Frozen Plasma", shelfLife: "1 year", temp: "−30 °C", usage: "Clotting disorders" },
];

// Blood Component Management — separate stock per blood component.
export default function Components() {
  const { notify } = useToast();
  const [stock, setStock] = useState({ whole: 120, packed: 210, platelets: 25, plasma: 60 });
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ delta: 1, note: "" });

  const openAdjust = (c) => {
    setAdjustTarget(c);
    setAdjustForm({ delta: 1, note: "" });
  };

  const apply = () => {
    const delta = Number(adjustForm.delta);
    if (!delta) {
      notify("Enter a non-zero adjustment.", "error");
      return;
    }
    setStock((prev) => ({ ...prev, [adjustTarget.key]: Math.max(0, prev[adjustTarget.key] + delta) }));
    notify(
      `${adjustTarget.name}: ${delta > 0 ? "+" : ""}${delta} unit(s) recorded.`,
      "success",
    );
    setAdjustTarget(null);
  };

  return (
    <div className="page">
      <SectionHeader
        title="Component Management"
        subtitle="Whole blood is separated into components — each has its own shelf life and storage."
        action={<Button onClick={() => navigate("/app/inventory")}>Whole-blood inventory</Button>}
      />

      <DemoNotice endpoint="GET /api/blood-banks/components">
        Component stock is locally managed until the blood bank endpoints exist.
      </DemoNotice>

      <div className="inventory-grid">
        {COMPONENTS.map((c) => (
          <Card key={c.key} className="inventory-cell inventory-cell--component">
            <div className="inventory-cell__group" style={{ color: bloodGroupColor("O+") }}>
              {c.name}
            </div>
            <span className="inventory-cell__units">{stock[c.key]} units</span>
            <div className="component-meta">
              <Badge tone="info">⏱ {c.shelfLife}</Badge>
              <Badge tone="neutral">🌡 {c.temp}</Badge>
            </div>
            <span className="muted-note">Used for: {c.usage}</span>
            <div className="row-actions">
              <button className="link-button" onClick={() => openAdjust(c)}>Adjust stock</button>
              <button className="link-button" onClick={() => navigate("/app/expiring-stock")}>Expiry</button>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <h3 className="card-title">Separation guide</h3>
        <p className="muted-note">
          One whole-blood donation (≈450 ml) separates into 1 unit of packed cells,
          1 unit of plasma, and a small pool of platelets. Platelets expire fastest
          (5 days) — prioritise their usage or pooling.
        </p>
      </Card>

      {adjustTarget && (
        <Modal
          title={`Adjust ${adjustTarget.name}`}
          onClose={() => setAdjustTarget(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setAdjustTarget(null)}>Cancel</Button>
              <Button onClick={apply}>Apply</Button>
            </>
          }
        >
          <Field label="Change (use negative to reduce)" hint="e.g. 5 to add five units, −3 to issue three.">
            <input
              className="input"
              type="number"
              value={adjustForm.delta}
              onChange={(e) => setAdjustForm({ ...adjustForm, delta: e.target.value })}
            />
          </Field>
          <Field label="Note (optional)">
            <input
              className="input"
              placeholder="e.g. Received from camp c-001"
              value={adjustForm.note}
              onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
            />
          </Field>
        </Modal>
      )}
    </div>
  );
}
