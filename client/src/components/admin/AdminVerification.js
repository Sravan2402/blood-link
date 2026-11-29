import React, { useState, useEffect, useCallback } from 'react';
import {
  getVerificationQueue, getDonorScreening,
  verifyDonor, deferDonorTemp, deferDonorPerm,
  recordLabValues, getEligibilityConfig, updateEligibilityConfig,
} from '../../api/eligibility';
import { showToast } from '../common/Toast';

const STATUS_META = {
  PENDING_SCREENING:      { color: '#6b7280', bg: '#f3f4f6', icon: '📋' },
  PRELIMINARILY_ELIGIBLE: { color: '#92400e', bg: '#fef3c7', icon: '⏳' },
  PENDING_MEDICAL_REVIEW: { color: '#1e40af', bg: '#dbeafe', icon: '🩺' },
  TEMPORARILY_DEFERRED:   { color: '#991b1b', bg: '#fee2e2', icon: '⏸️' },
  PERMANENTLY_DEFERRED:   { color: '#7f1d1d', bg: '#fecaca', icon: '⛔' },
  MEDICALLY_VERIFIED:     { color: '#166534', bg: '#dcfce7', icon: '✅' },
};

function DonorReviewModal({ donorId, onClose, onAction }) {
  const [screening, setScreening] = useState(null);
  const [donor, setDonor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('questionnaire');
  const [actionLoading, setActionLoading] = useState(false);
  const [verifyNote, setVerifyNote] = useState('');
  const [deferReason, setDeferReason] = useState('');
  const [deferUntil, setDeferUntil] = useState('');
  const [permReason, setPermReason] = useState('');
  const [lab, setLab] = useState({ hemoglobinGdL: '', rbcMillionPerMcL: '', wbcThousandPerMcL: '', plateletThousandPerMcL: '', labNote: '', hemoglobinFlagged: false });

  useEffect(() => {
    getDonorScreening(donorId)
      .then((res) => { setScreening(res.data.screening); setDonor(res.data.screening?.donor || res.data.donor); })
      .catch(() => showToast('Could not load donor screening', 'error'))
      .finally(() => setLoading(false));
  }, [donorId]);

  const act = async (fn, successMsg) => {
    setActionLoading(true);
    try {
      await fn();
      showToast(successMsg, 'success');
      onAction();
      onClose();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
      <div className="spinner" />
    </div>
  );

  const q = screening?.questionnaire;
  const pc = screening?.preliminaryCheck;
  const lv = screening?.labValues;

  const BOOL_QUESTIONS = [
    ['Current fever / acute illness', q?.hasFeverOrAcuteIllness],
    ['Recent infection (2 wks)', q?.hasRecentInfection],
    ['Recent surgery (6 mo)', q?.hasRecentSurgery],
    ['Recent tattoo/piercing (6 mo)', q?.hasRecentTattooOrPiercing],
    ['On medication', q?.isOnMedication],
    ['Diabetes', q?.hasDiabetes],
    ['Heart disease', q?.hasHeartDisease],
    ['Hypertension', q?.hasHypertension],
    ['Blood disorder', q?.hasBloodDisorder],
    ['Auto-immune condition', q?.hasAutoImmuneCondition],
    ['HIV / Hepatitis B or C', q?.hasHIVOrHepatitis],
    ['Pregnant / recently delivered', q?.isPregnantOrRecentlyDelivered],
    ['Breastfeeding', q?.isBreastfeeding],
    ['Recent alcohol (24-48h)', q?.recentAlcoholUse],
    ['Recent substance use', q?.recentSubstanceUse],
    ['Travel to malaria zone (12 mo)', q?.recentTravelToMalariaZone],
  ];

  const tabs = ['questionnaire', 'preliminary', 'lab values', 'actions'];

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16, overflowY: 'auto' }}>
      <div style={{ background: 'white', borderRadius: 14, width: '100%', maxWidth: 700, maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '20px 24px 0', borderBottom: '1px solid var(--gray-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Donor Eligibility Review</h2>
              <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>
                {donor?.name} · {donor?.email} · {donor?.bloodGroup && <span className="blood-badge blood-badge-sm">{donor.bloodGroup}</span>}
              </div>
            </div>
            <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: 'var(--gray-400)', padding: 4 }}>✕</button>
          </div>
          {/* Donor info strip */}
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', paddingBottom: 14, fontSize: 13, color: 'var(--gray-600)' }}>
            <span>📞 {donor?.phone || '—'}</span>
            <span>🎂 Age: {donor?.age || '—'}</span>
            <span>⚖️ Weight: {donor?.weight ? `${donor.weight} kg` : '—'}</span>
            <span>💉 Donations: {donor?.totalDonations || 0}</span>
            <span>📅 Last donation: {donor?.lastDonationDate ? new Date(donor.lastDonationDate).toLocaleDateString() : '—'}</span>
          </div>
          {/* Status */}
          {screening && (() => { const m = STATUS_META[screening.status]; return (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 14px', borderRadius: 20, fontSize: 13, fontWeight: 700, background: m?.bg, color: m?.color, marginBottom: 14 }}>
              {m?.icon} {screening.status.replace(/_/g, ' ')}
            </div>
          ); })()}
          {/* Tabs */}
          <div style={{ display: 'flex', gap: 0, borderBottom: '2px solid var(--gray-100)', marginTop: 4 }}>
            {tabs.map((t) => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding: '10px 18px', border: 'none', background: 'none', cursor: 'pointer',
                fontWeight: tab === t ? 700 : 500, fontSize: 13, textTransform: 'capitalize',
                color: tab === t ? 'var(--red-600)' : 'var(--gray-500)',
                borderBottom: tab === t ? '2px solid var(--red-600)' : '2px solid transparent',
                marginBottom: -2,
              }}>{t}</button>
            ))}
          </div>
        </div>

        {/* Tab content */}
        <div style={{ padding: '20px 24px', flex: 1 }}>

          {/* QUESTIONNAIRE tab */}
          {tab === 'questionnaire' && (
            !q?.submittedAt
              ? <p style={{ color: 'var(--gray-400)' }}>Donor has not submitted a questionnaire yet.</p>
              : <>
                <p style={{ fontSize: 12, color: 'var(--gray-400)', marginBottom: 14 }}>Submitted: {new Date(q.submittedAt).toLocaleString()}</p>
                {BOOL_QUESTIONS.map(([label, val]) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--gray-100)', fontSize: 13 }}>
                    <span style={{ color: 'var(--gray-700)' }}>{label}</span>
                    <span style={{ fontWeight: 700, color: val ? '#dc2626' : '#16a34a', minWidth: 40, textAlign: 'right' }}>{val === null || val === undefined ? '—' : val ? 'Yes ⚠' : 'No'}</span>
                  </div>
                ))}
                {q.medicationDetails && <div style={{ marginTop: 10, fontSize: 13, color: 'var(--gray-600)' }}><strong>Medication details:</strong> {q.medicationDetails}</div>}
                {q.otherConditions && <div style={{ marginTop: 6, fontSize: 13, color: 'var(--gray-600)' }}><strong>Other conditions:</strong> {q.otherConditions}</div>}
              </>
          )}

          {/* PRELIMINARY tab */}
          {tab === 'preliminary' && (
            !pc?.performedAt
              ? <p style={{ color: 'var(--gray-400)' }}>No preliminary check performed yet.</p>
              : <>
                <div style={{ marginBottom: 14, padding: '12px 16px', borderRadius: 10, background: pc.isEligible ? '#dcfce7' : '#fef3c7', color: pc.isEligible ? '#166534' : '#92400e', fontWeight: 700, fontSize: 14 }}>
                  System preliminary result: {pc.isEligible ? '✅ No flags found' : `⚠️ ${pc.deferralReasons.length} flag(s) found`}
                </div>
                <div style={{ marginBottom: 10, fontSize: 13, color: '#1e40af', background: '#dbeafe', borderRadius: 8, padding: '10px 14px' }}>
                  🩺 <strong>Medical review required.</strong> This is a system check only — final eligibility is decided by you as the authorized blood-bank/medical verifier.
                </div>
                {pc.deferralReasons.length > 0 && pc.deferralReasons.map((r, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, padding: '8px 0', borderBottom: '1px solid var(--gray-100)', fontSize: 13 }}>
                    <span style={{ color: '#f59e0b' }}>⚠</span><span style={{ color: 'var(--gray-700)' }}>{r}</span>
                  </div>
                ))}
              </>
          )}

          {/* LAB VALUES tab */}
          {tab === 'lab values' && (
            <div>
              <div style={{ fontSize: 13, color: '#1e40af', background: '#dbeafe', borderRadius: 8, padding: '10px 14px', marginBottom: 16 }}>
                Lab values are for blood-bank review only. They are <strong>not</strong> used for recipient-donor matching and do not automatically determine eligibility.
              </div>
              {lv?.recordedAt && (
                <div style={{ marginBottom: 14, fontSize: 13 }}>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>Recorded values ({new Date(lv.recordedAt).toLocaleString()})</div>
                  {[['Hemoglobin', lv.hemoglobinGdL, 'g/dL', lv.hemoglobinFlagged], ['RBC', lv.rbcMillionPerMcL, 'million/µL', false], ['WBC', lv.wbcThousandPerMcL, '×10³/µL', false], ['Platelets', lv.plateletThousandPerMcL, '×10³/µL', false]].map(([name, val, unit, flagged]) => val != null && (
                    <div key={name} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--gray-100)', fontSize: 13 }}>
                      <span>{name}</span>
                      <span style={{ fontWeight: 700, color: flagged ? '#dc2626' : 'var(--gray-800)' }}>{val} {unit} {flagged ? '⚠ Flagged' : ''}</span>
                    </div>
                  ))}
                  {lv.labNote && <div style={{ marginTop: 8, fontSize: 13, color: 'var(--gray-600)' }}><strong>Note:</strong> {lv.labNote}</div>}
                </div>
              )}
              <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Record / Update Lab Values</h4>
              {[['hemoglobinGdL', 'Hemoglobin (g/dL)'], ['rbcMillionPerMcL', 'RBC (million/µL)'], ['wbcThousandPerMcL', 'WBC (×10³/µL)'], ['plateletThousandPerMcL', 'Platelets (×10³/µL)']].map(([field, label]) => (
                <div className="form-group" key={field}>
                  <label className="form-label">{label}</label>
                  <input type="number" step="0.1" className="form-input" placeholder="Leave blank if not available"
                    value={lab[field]} onChange={(e) => setLab((p) => ({ ...p, [field]: e.target.value }))} />
                </div>
              ))}
              <div className="form-group">
                <label className="form-label">Lab Note</label>
                <textarea className="form-input" rows={2} style={{ resize: 'vertical' }} value={lab.labNote} onChange={(e) => setLab((p) => ({ ...p, labNote: e.target.value }))} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, marginBottom: 14, cursor: 'pointer' }}>
                <input type="checkbox" checked={lab.hemoglobinFlagged} onChange={(e) => setLab((p) => ({ ...p, hemoglobinFlagged: e.target.checked }))} />
                Flag hemoglobin for review
              </label>
              <button onClick={() => act(() => recordLabValues(donorId, lab), 'Lab values recorded.')} className="btn btn-secondary" disabled={actionLoading}>
                💾 Save Lab Values
              </button>
            </div>
          )}

          {/* ACTIONS tab */}
          {tab === 'actions' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: 18 }}>
                <h4 style={{ fontWeight: 700, color: '#166534', marginBottom: 10 }}>✅ Approve Donor</h4>
                <p style={{ fontSize: 13, color: '#166534', marginBottom: 12 }}>
                  Approve this donor as medically eligible. This confirms final eligibility as authorized blood-bank/medical personnel.
                </p>
                <div className="form-group">
                  <label className="form-label">Verification notes (optional)</label>
                  <textarea className="form-input" rows={2} style={{ resize: 'vertical' }} value={verifyNote} onChange={(e) => setVerifyNote(e.target.value)} placeholder="e.g. All checks passed. Hemoglobin 14.2 g/dL." />
                </div>
                <button onClick={() => act(() => verifyDonor(donorId, { verificationNotes: verifyNote }), 'Donor approved and verified.')} className="btn btn-success" disabled={actionLoading}>
                  ✅ Approve as Medically Verified
                </button>
              </div>

              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 10, padding: 18 }}>
                <h4 style={{ fontWeight: 700, color: '#92400e', marginBottom: 10 }}>⏸️ Temporarily Defer</h4>
                <div className="form-group">
                  <label className="form-label">Reason <span style={{ color: 'var(--red-600)' }}>*</span></label>
                  <input className="form-input" value={deferReason} onChange={(e) => setDeferReason(e.target.value)} placeholder="e.g. Recent surgery — defer for 3 months" />
                </div>
                <div className="form-group">
                  <label className="form-label">Defer until <span style={{ color: 'var(--red-600)' }}>*</span></label>
                  <input type="date" className="form-input" value={deferUntil} onChange={(e) => setDeferUntil(e.target.value)} min={new Date().toISOString().split('T')[0]} />
                </div>
                <button onClick={() => { if (!deferReason || !deferUntil) { showToast('Reason and date are required', 'error'); return; } act(() => deferDonorTemp(donorId, { reason: deferReason, deferralUntil: deferUntil }), 'Donor temporarily deferred.'); }} className="btn btn-secondary" disabled={actionLoading}>
                  ⏸️ Temporarily Defer
                </button>
              </div>

              <div style={{ background: '#fff1f2', border: '1px solid #fecaca', borderRadius: 10, padding: 18 }}>
                <h4 style={{ fontWeight: 700, color: '#991b1b', marginBottom: 10 }}>⛔ Permanently Defer</h4>
                <p style={{ fontSize: 13, color: '#991b1b', marginBottom: 10 }}>
                  Use only when permanent deferral is medically indicated. This action is recorded in the audit trail.
                </p>
                <div className="form-group">
                  <label className="form-label">Reason <span style={{ color: 'var(--red-600)' }}>*</span></label>
                  <input className="form-input" value={permReason} onChange={(e) => setPermReason(e.target.value)} placeholder="e.g. HIV positive — permanent deferral per blood-bank policy" />
                </div>
                <button onClick={() => { if (!permReason) { showToast('Reason is required', 'error'); return; } if (!window.confirm('Permanently defer this donor? This cannot be undone without admin action.')) return; act(() => deferDonorPerm(donorId, { reason: permReason }), 'Donor permanently deferred.'); }} className="btn" style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca' }} disabled={actionLoading}>
                  ⛔ Permanently Defer
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminVerification() {
  const [screenings, setScreenings] = useState([]);
  const [pagination, setPagination] = useState({});
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('PENDING_MEDICAL_REVIEW,PRELIMINARILY_ELIGIBLE');
  const [page, setPage] = useState(1);
  const [reviewDonorId, setReviewDonorId] = useState(null);
  const [config, setConfig] = useState(null);
  const [showConfig, setShowConfig] = useState(false);
  const [cfgForm, setCfgForm] = useState({ minDonationIntervalDays: '', initialRadiusKm: '', expansionStepKm: '', maxRadiusKm: '' });
  const [cfgSaving, setCfgSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [queueRes, cfgRes] = await Promise.all([
        getVerificationQueue({ status: filterStatus, page, limit: 15 }),
        getEligibilityConfig(),
      ]);
      setScreenings(queueRes.data.screenings);
      setPagination(queueRes.data.pagination);
      setCounts(queueRes.data.counts || {});
      setConfig(cfgRes.data.config);
      const c = cfgRes.data.config;
      setCfgForm({
        minDonationIntervalDays: c.minDonationIntervalDays,
        initialRadiusKm: c.adaptiveSearch.initialRadiusKm,
        expansionStepKm: c.adaptiveSearch.expansionStepKm,
        maxRadiusKm: c.adaptiveSearch.maxRadiusKm,
      });
    } catch { showToast('Could not load verification queue', 'error'); }
    finally { setLoading(false); }
  }, [filterStatus, page]);

  useEffect(() => { load(); }, [load]);

  const saveConfig = async (e) => {
    e.preventDefault();
    setCfgSaving(true);
    try {
      await updateEligibilityConfig({ minDonationIntervalDays: cfgForm.minDonationIntervalDays, adaptiveSearch: { initialRadiusKm: cfgForm.initialRadiusKm, expansionStepKm: cfgForm.expansionStepKm, maxRadiusKm: cfgForm.maxRadiusKm } });
      showToast('Configuration saved', 'success');
      setShowConfig(false);
      load();
    } catch { showToast('Failed to save config', 'error'); }
    finally { setCfgSaving(false); }
  };

  const statusOptions = [
    { value: 'PENDING_MEDICAL_REVIEW,PRELIMINARILY_ELIGIBLE', label: '🩺 Pending Review' },
    { value: 'MEDICALLY_VERIFIED', label: '✅ Verified' },
    { value: 'TEMPORARILY_DEFERRED', label: '⏸️ Temp. Deferred' },
    { value: 'PERMANENTLY_DEFERRED', label: '⛔ Perm. Deferred' },
    { value: 'PENDING_SCREENING', label: '📋 Pending Screening' },
  ];

  return (
    <div>
      {reviewDonorId && <DonorReviewModal donorId={reviewDonorId} onClose={() => setReviewDonorId(null)} onAction={load} />}

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title">Donor Eligibility Verification</h1>
          <p className="page-subtitle">Blood-bank verification queue — review questionnaires and approve/defer donors</p>
        </div>
        <button onClick={() => setShowConfig((s) => !s)} className="btn btn-secondary btn-sm">⚙️ Eligibility Config</button>
      </div>

      {/* Disclaimer */}
      <div style={{ background: '#dbeafe', border: '1px solid #93c5fd', borderRadius: 10, padding: '12px 16px', marginBottom: 20, fontSize: 13, color: '#1e40af' }}>
        <strong>Blood-Bank/Medical Verifier Role:</strong> You are acting as the authorized medical reviewer. 
        Final eligibility decisions made here are recorded as "medically verified by authorized personnel."
        The system provides pre-screening — your review is the definitive step.
      </div>

      {/* Config panel */}
      {showConfig && config && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h3 style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>⚙️ Eligibility Configuration</h3>
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 16 }}>
            These values must be reviewed and confirmed by authorized blood-bank personnel before deployment.
          </p>
          <form onSubmit={saveConfig}>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Min. Donation Interval (days)</label>
                <input type="number" className="form-input" min={1} value={cfgForm.minDonationIntervalDays}
                  onChange={(e) => setCfgForm((p) => ({ ...p, minDonationIntervalDays: e.target.value }))} />
                <div style={{ fontSize: 11, color: 'var(--gray-400)', marginTop: 4 }}>Current: {config.minDonationIntervalDays} days — confirm with your blood bank</div>
              </div>
              <div className="form-group">
                <label className="form-label">Adaptive Search — Initial Radius (km)</label>
                <input type="number" className="form-input" min={1} value={cfgForm.initialRadiusKm}
                  onChange={(e) => setCfgForm((p) => ({ ...p, initialRadiusKm: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Expansion Step (km)</label>
                <input type="number" className="form-input" min={1} value={cfgForm.expansionStepKm}
                  onChange={(e) => setCfgForm((p) => ({ ...p, expansionStepKm: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Max Search Radius (km)</label>
                <input type="number" className="form-input" min={1} value={cfgForm.maxRadiusKm}
                  onChange={(e) => setCfgForm((p) => ({ ...p, maxRadiusKm: e.target.value }))} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={cfgSaving}>Save Configuration</button>
              <button type="button" onClick={() => setShowConfig(false)} className="btn btn-secondary">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Status counts */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
        {[
          ['PENDING_MEDICAL_REVIEW', '🩺 Pending Review', '#1e40af', '#dbeafe'],
          ['PRELIMINARILY_ELIGIBLE', '⏳ Pre-Eligible', '#92400e', '#fef3c7'],
          ['MEDICALLY_VERIFIED', '✅ Verified', '#166534', '#dcfce7'],
          ['TEMPORARILY_DEFERRED', '⏸️ Temp. Deferred', '#991b1b', '#fee2e2'],
          ['PERMANENTLY_DEFERRED', '⛔ Perm. Deferred', '#7f1d1d', '#fecaca'],
        ].map(([key, label, color, bg]) => (
          <div key={key} style={{ padding: '10px 16px', borderRadius: 10, background: bg, color, fontWeight: 700, fontSize: 13 }}>
            {label}: {counts[key] || 0}
          </div>
        ))}
      </div>

      {/* Filter */}
      <div style={{ marginBottom: 16 }}>
        <select className="form-input form-select" style={{ width: 220 }} value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}>
          {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="loader-container"><div className="spinner" /></div>
      ) : screenings.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--gray-400)' }}>
          <div style={{ fontSize: 48 }}>🩺</div>
          <p style={{ marginTop: 12 }}>No donors in this queue.</p>
        </div>
      ) : (
        <div className="card">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--gray-50)' }}>
                  {['Donor', 'Blood', 'Status', 'Flags', 'Submitted', 'Last Donation', 'Action'].map((h) => (
                    <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600, color: 'var(--gray-600)', borderBottom: '1px solid var(--gray-200)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {screenings.map((s) => {
                  const m = STATUS_META[s.status];
                  return (
                    <tr key={s._id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                      <td style={{ padding: '12px' }}>
                        <div style={{ fontWeight: 600 }}>{s.donor?.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--gray-400)' }}>{s.donor?.email}</div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        {s.donor?.bloodGroup ? <span className="blood-badge blood-badge-sm">{s.donor.bloodGroup}</span> : '—'}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, background: m?.bg, color: m?.color }}>
                          {m?.icon} {s.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        {s.preliminaryCheck?.deferralReasons?.length > 0
                          ? <span style={{ color: '#f59e0b', fontWeight: 700 }}>⚠ {s.preliminaryCheck.deferralReasons.length}</span>
                          : <span style={{ color: '#16a34a', fontWeight: 700 }}>✓ 0</span>}
                      </td>
                      <td style={{ padding: '12px', color: 'var(--gray-500)' }}>
                        {s.questionnaire?.submittedAt ? new Date(s.questionnaire.submittedAt).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ padding: '12px', color: 'var(--gray-500)' }}>
                        {s.donor?.lastDonationDate ? new Date(s.donor.lastDonationDate).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <button onClick={() => setReviewDonorId(s.donor?._id)} className="btn btn-primary btn-sm">Review</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pagination.pages > 1 && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
              {Array.from({ length: pagination.pages }, (_, i) => i + 1).map((p) => (
                <button key={p} onClick={() => setPage(p)} className="btn btn-sm"
                  style={{ background: page === p ? 'var(--red-600)' : 'var(--gray-100)', color: page === p ? 'white' : 'var(--gray-700)' }}>
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
