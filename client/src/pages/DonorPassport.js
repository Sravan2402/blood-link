import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getDonorPassport } from '../api/donors';
import Navbar from '../components/common/Navbar';
import ToastContainer from '../components/common/Toast';

export default function DonorPassport() {
  const { donorId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDonorPassport(donorId)
      .then((res) => setData(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [donorId]);

  if (loading) return (
    <>
      <Navbar />
      <div className="loader-container"><div className="spinner" /></div>
    </>
  );

  if (!data) return (
    <>
      <Navbar />
      <div style={{ textAlign: 'center', padding: 48 }}>Passport not found.</div>
    </>
  );

  const { donor, eligible } = data;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--gray-50)' }}>
      <Navbar />
      <ToastContainer />
      <div style={{ maxWidth: 480, margin: '32px auto', padding: '0 16px' }}>
        {/* Passport card */}
        <div style={{
          background: 'linear-gradient(135deg, #7f1d1d, #dc2626)',
          borderRadius: 20, padding: 28, color: 'white', marginBottom: 20,
          boxShadow: '0 20px 40px rgba(220,38,38,0.3)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
            <div>
              <div style={{ fontSize: 11, opacity: 0.7, textTransform: 'uppercase', letterSpacing: 1 }}>Blood Passport</div>
              <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>🩸 BloodLink</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, opacity: 0.7 }}>Donor ID</div>
              <div style={{ fontSize: 14, fontWeight: 700, fontFamily: 'monospace' }}>{donor.donorId}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
            <div style={{
              width: 60, height: 60, borderRadius: '50%', background: 'rgba(255,255,255,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28,
            }}>👤</div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{donor.name}</div>
              <div style={{ fontSize: 13, opacity: 0.8 }}>Blood Group: {donor.bloodGroup}</div>
              <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>
                {donor.isVerified ? '✅ Verified Donor' : 'Unverified'}
              </div>
            </div>
            <div style={{
              marginLeft: 'auto', width: 56, height: 56, borderRadius: '50%',
              background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, fontWeight: 900, color: 'var(--red-700)',
            }}>
              {donor.bloodGroup}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 20 }}>
            <div>
              <div style={{ fontSize: 11, opacity: 0.7 }}>Total Donations</div>
              <div style={{ fontSize: 22, fontWeight: 900 }}>{donor.totalDonations}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, opacity: 0.7 }}>Last Donation</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>
                {donor.lastDonationDate ? new Date(donor.lastDonationDate).toLocaleDateString() : 'Never'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, opacity: 0.7 }}>Eligibility</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: eligible ? '#86efac' : '#fca5a5' }}>
                {eligible ? '✅ Eligible' : '⏳ Not Yet'}
              </div>
            </div>
          </div>
        </div>

        {/* Badges */}
        {donor.badges?.length > 0 && (
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>🏆 Achievements</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {donor.badges.map((badge) => (
                <span key={badge} style={{
                  padding: '6px 14px', borderRadius: 'var(--radius-full)',
                  background: 'var(--red-50)', color: 'var(--red-700)',
                  fontSize: 13, fontWeight: 600, border: '1px solid var(--red-200)',
                }}>
                  🏅 {badge}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Donation history */}
        {donor.donationHistory?.length > 0 && (
          <div className="card">
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>📋 Donation History</h3>
            {donor.donationHistory.slice(0, 10).map((h, i) => (
              <div key={i} style={{
                display: 'flex', justifyContent: 'space-between', padding: '10px 0',
                borderBottom: i < donor.donationHistory.length - 1 ? '1px solid var(--gray-100)' : 'none',
              }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{h.hospitalName || 'Unknown Hospital'}</div>
                  <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>Verified</div>
                </div>
                <div style={{ fontSize: 13, color: 'var(--gray-500)' }}>
                  {h.date ? new Date(h.date).toLocaleDateString() : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
