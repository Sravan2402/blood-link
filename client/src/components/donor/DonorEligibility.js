import React, { useState, useEffect, useCallback } from 'react';
import { getMyEligibility, submitQuestionnaire } from '../../api/eligibility';
import { showToast } from '../common/Toast';

const STATUS_META = {
  PENDING_SCREENING:      { color: '#6b7280', bg: '#f3f4f6', icon: '📋', label: 'Pending Screening' },
  PRELIMINARILY_ELIGIBLE: { color: '#92400e', bg: '#fef3c7', icon: '⏳', label: 'Preliminary Check Passed' },
  PENDING_MEDICAL_REVIEW: { color: '#1e40af', bg: '#dbeafe', icon: '🩺', label: 'Pending Medical Review' },
  TEMPORARILY_DEFERRED:   { color: '#991b1b', bg: '#fee2e2', icon: '⏸️', label: 'Temporarily Deferred' },
  PERMANENTLY_DEFERRED:   { color: '#7f1d1d', bg: '#fecaca', icon: '⛔', label: 'Permanently Deferred' },
  MEDICALLY_VERIFIED:     { color: '#166534', bg: '#dcfce7', icon: '✅', label: 'Medically Verified' },
};

const QUESTIONS = [
  { key: 'hasFeverOrAcuteIllness',        label: 'Do you currently have a fever or acute illness?' },
  { key: 'hasRecentInfection',            label: 'Have you had an infection in the last 2 weeks?' },
  { key: 'hasRecentSurgery',              label: 'Have you had surgery or a medical procedure in the last 6 months?' },
  { key: 'hasRecentTattooOrPiercing',     label: 'Have you had a tattoo or piercing in the last 6 months?' },
  { key: 'isOnMedication',               label: 'Are you currently taking any medication or undergoing any treatment?' },
  { key: 'hasDiabetes',                  label: 'Do you have diabetes?' },
  { key: 'hasHeartDisease',              label: 'Do you have any heart disease or cardiac condition?' },
  { key: 'hasHypertension',              label: 'Do you have hypertension (high blood pressure)?' },
  { key: 'hasBloodDisorder',             label: 'Do you have any blood disorder or bleeding condition?' },
  { key: 'hasAutoImmuneCondition',       label: 'Do you have any auto-immune condition?' },
  { key: 'hasHIVOrHepatitis',            label: 'Have you ever been diagnosed with HIV, Hepatitis B, or Hepatitis C?' },
  { key: 'isPregnantOrRecentlyDelivered',label: 'Are you pregnant or have you delivered a baby in the last 6 months?' },
  { key: 'isBreastfeeding',              label: 'Are you currently breastfeeding?' },
  { key: 'recentAlcoholUse',             label: 'Have you consumed alcohol in the last 24–48 hours?' },
  { key: 'recentSubstanceUse',           label: 'Have you used any recreational substances recently?' },
  { key: 'recentTravelToMalariaZone',    label: 'Have you travelled to a malaria-endemic region in the last 12 months?' },
];

export default function DonorEligibility() {
  const [eligibility, setEligibility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const initialAnswers = QUESTIONS.reduce((acc, q) => ({ ...acc, [q.key]: null }), {
    medicationDetails: '',
    otherConditions: '',
    selfReportedLastDonationDate: '',
  });
  const [answers, setAnswers] = useState(initialAnswers);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMyEligibility();
      setEligibility(res.data.eligibility);
    } catch {
      showToast('Could not load eligibility status', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const setAnswer = (key, val) => setAnswers((p) => ({ ...p, [key]: val }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const unanswered = QUESTIONS.filter((q) => answers[q.key] === null).map((q) => q.label);
    if (unanswered.length > 0) {
      showToast('Please answer all screening questions before submitting.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitQuestionnaire(answers);
      showToast(res.data.message, 'success');
      setShowForm(false);
      setAnswers(initialAnswers);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="loader-container"><div className="spinner" /></div>;

  const status = eligibility?.status || 'PENDING_SCREENING';
  const meta = STATUS_META[status] || STATUS_META.PENDING_SCREENING;
  const screening = eligibility?.screening;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Donor Eligibility</h1>
        <p className="page-subtitle">Pre-screening and verification status for blood donation</p>
      </div>

      {/* Disclaimer */}
      <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 10, padding: '12px 16px', marginBottom: 20, fontSize: 13, color: '#92400e' }}>
        <strong>ℹ️ Important:</strong> This module performs preliminary pre-screening only.
        Final medical eligibility must be confirmed by authorized blood-bank or medical personnel.
        BloodLink does not provide medical certification.
      </div>

      {/* Status card */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 40 }}>{meta.icon}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 18 }}>Eligibility Status</div>
            <span style={{ display: 'inline-block', marginTop: 6, padding: '5px 14px', borderRadius: 20, fontSize: 13, fontWeight: 700, background: meta.bg, color: meta.color }}>
              {meta.label}
            </span>
          </div>
          {(status === 'PENDING_SCREENING' || status === 'PRELIMINARILY_ELIGIBLE' || status === 'PENDING_MEDICAL_REVIEW') && (
            <button onClick={() => setShowForm((s) => !s)} className="btn btn-primary">
              {showForm ? 'Cancel' : screening?.questionnaireSubmitted ? '🔄 Resubmit Questionnaire' : '📋 Start Screening'}
            </button>
          )}
        </div>
      </div>

      {/* Info grid */}
      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, color: 'var(--gray-600)' }}>DONATION INTERVAL</h3>
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--gray-400)', marginBottom: 2 }}>Last Donation</div>
            <div style={{ fontWeight: 600 }}>{eligibility?.lastDonationDate ? new Date(eligibility.lastDonationDate).toLocaleDateString() : '—'}</div>
          </div>
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--gray-400)', marginBottom: 2 }}>Next Eligible Date</div>
            <div style={{ fontWeight: 600 }}>
              {eligibility?.nextEligibleDate
                ? new Date(eligibility.nextEligibleDate).toLocaleDateString()
                : eligibility?.lastDonationDate ? '—' : 'No previous donation recorded'}
            </div>
          </div>
          {eligibility?.intervalDaysRemaining > 0 && (
            <div style={{ background: '#fef3c7', borderRadius: 8, padding: '8px 12px', fontSize: 13, color: '#92400e', fontWeight: 600 }}>
              ⏳ {eligibility.intervalDaysRemaining} day(s) remaining before next donation
            </div>
          )}
          {eligibility?.intervalDaysRemaining === 0 && eligibility?.lastDonationDate && (
            <div style={{ background: '#dcfce7', borderRadius: 8, padding: '8px 12px', fontSize: 13, color: '#166534', fontWeight: 600 }}>
              ✅ Donation interval cleared
            </div>
          )}
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--gray-400)' }}>
            Minimum interval: {eligibility?.minDonationIntervalDays || 56} days (configured by blood bank)
          </div>
        </div>

        <div className="card">
          <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, color: 'var(--gray-600)' }}>VERIFICATION DETAILS</h3>
          {screening?.questionnaireSubmitted ? (
            <>
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 12, color: 'var(--gray-400)', marginBottom: 2 }}>Questionnaire Submitted</div>
                <div style={{ fontWeight: 600 }}>{new Date(screening.submittedAt).toLocaleString()}</div>
              </div>
              {screening.verifiedBy && (
                <div style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--gray-400)', marginBottom: 2 }}>Verified By</div>
                  <div style={{ fontWeight: 600 }}>{screening.verifiedBy.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--gray-400)' }}>{new Date(screening.verifiedAt).toLocaleString()}</div>
                </div>
              )}
              {screening.verificationNotes && (
                <div style={{ background: 'var(--gray-50)', borderRadius: 8, padding: '8px 12px', fontSize: 13, color: 'var(--gray-700)' }}>
                  📝 {screening.verificationNotes}
                </div>
              )}
              {(status === 'TEMPORARILY_DEFERRED' || status === 'PERMANENTLY_DEFERRED') && (
                <div style={{ background: '#fee2e2', borderRadius: 8, padding: '10px 14px', marginTop: 8, fontSize: 13, color: '#991b1b' }}>
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>Deferral Reason</div>
                  <div>{screening.deferralReason}</div>
                  {screening.deferralUntil && (
                    <div style={{ marginTop: 4, fontWeight: 600 }}>Until: {new Date(screening.deferralUntil).toLocaleDateString()}</div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div style={{ color: 'var(--gray-400)', fontSize: 14 }}>
              No questionnaire submitted yet. Complete the pre-screening to proceed.
            </div>
          )}
        </div>
      </div>

      {/* Preliminary check results */}
      {screening?.preliminaryCheck?.deferralReasons?.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: '#92400e' }}>⚠️ Preliminary Check Flags</h3>
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 12 }}>
            The following items were flagged during system pre-screening. These require blood-bank/medical review before final eligibility is determined.
          </p>
          {screening.preliminaryCheck.deferralReasons.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 0', borderBottom: i < screening.preliminaryCheck.deferralReasons.length - 1 ? '1px solid var(--gray-100)' : 'none' }}>
              <span style={{ color: '#f59e0b', marginTop: 1 }}>⚠</span>
              <span style={{ fontSize: 13, color: 'var(--gray-700)' }}>{r}</span>
            </div>
          ))}
        </div>
      )}

      {/* Questionnaire form */}
      {showForm && (
        <div className="card">
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>📋 Pre-Screening Questionnaire</h2>
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 6 }}>
            Answer all questions honestly. Your responses are reviewed by blood-bank personnel and are not shared in SMS alerts.
          </p>
          <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 14px', marginBottom: 20, fontSize: 13, color: '#92400e' }}>
            <strong>Disclaimer:</strong> This is a preliminary system check. Final eligibility is determined by authorized blood-bank/medical personnel only.
          </div>
          <form onSubmit={handleSubmit} noValidate>
            {QUESTIONS.map((q) => (
              <div key={q.key} style={{ marginBottom: 18 }}>
                <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8, color: 'var(--gray-800)' }}>{q.label}</div>
                <div style={{ display: 'flex', gap: 10 }}>
                  {[{ val: false, label: 'No' }, { val: true, label: 'Yes' }].map(({ val, label }) => (
                    <label key={String(val)} style={{
                      display: 'flex', alignItems: 'center', gap: 8, padding: '9px 20px',
                      border: `2px solid ${answers[q.key] === val ? (val ? '#dc2626' : '#16a34a') : 'var(--gray-200)'}`,
                      borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 14,
                      background: answers[q.key] === val ? (val ? '#fee2e2' : '#dcfce7') : 'var(--white)',
                      color: answers[q.key] === val ? (val ? '#991b1b' : '#166534') : 'var(--gray-600)',
                      transition: 'all 0.15s',
                    }}>
                      <input type="radio" name={q.key} value={String(val)}
                        checked={answers[q.key] === val}
                        onChange={() => setAnswer(q.key, val)}
                        style={{ display: 'none' }} />
                      {label}
                    </label>
                  ))}
                </div>
                {q.key === 'isOnMedication' && answers.isOnMedication === true && (
                  <div style={{ marginTop: 10 }}>
                    <label className="form-label" htmlFor="medDetails">Please specify medication(s)</label>
                    <input id="medDetails" className="form-input" placeholder="Medication name(s) and dosage"
                      value={answers.medicationDetails}
                      onChange={(e) => setAnswer('medicationDetails', e.target.value)} />
                  </div>
                )}
              </div>
            ))}

            <div className="grid-2" style={{ marginTop: 8 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="otherCond">Other medical conditions (optional)</label>
                <textarea id="otherCond" className="form-input" rows={2} style={{ resize: 'vertical' }}
                  placeholder="Any other condition you'd like to mention..."
                  value={answers.otherConditions}
                  onChange={(e) => setAnswer('otherConditions', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="lastDon">Last donation date (if known)</label>
                <input id="lastDon" type="date" className="form-input"
                  value={answers.selfReportedLastDonationDate}
                  onChange={(e) => setAnswer('selfReportedLastDonationDate', e.target.value)} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting} style={{ flex: 1 }}>
                {submitting ? <><div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.4)', borderTop: '2px solid white', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /> Submitting…</> : '✅ Submit Questionnaire'}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn btn-secondary" disabled={submitting}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
