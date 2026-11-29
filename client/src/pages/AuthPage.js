import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { registerUser, loginUser } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import { showToast } from '../components/common/Toast';
import ToastContainer from '../components/common/Toast';
import BloodGroupSelector from '../components/common/BloodGroupSelector';
import useGeolocation from '../hooks/useGeolocation';

// Eye icon SVG components
function EyeIcon() {
  return (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EyeOffIcon() {
  return (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function PasswordInput({ id, name, value, onChange, placeholder, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <input
        id={id} name={name} type={show ? 'text' : 'password'}
        className="form-input" placeholder={placeholder}
        value={value} onChange={onChange} required
        autoComplete={autoComplete}
        style={{ paddingRight: 44 }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        style={{
          position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--gray-400)', display: 'flex', alignItems: 'center',
          padding: 0,
        }}
      >
        {show ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}

export default function AuthPage({ mode: defaultMode }) {
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState(defaultMode || 'login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const { getLocation, locating } = useGeolocation();

  const [form, setForm] = useState({
    name: '', email: '', phone: '', password: '', confirmPassword: '',
    role: searchParams.get('role') || 'donor', bloodGroup: '',
    hospitalName: '', hospitalAddress: '',
    // Location (captured silently on register)
    latitude: '', longitude: '', city: '', locationAddress: '',
  });

  useEffect(() => {
    if (user) navigate('/dashboard', { replace: true });
  }, [user, navigate]);

  // Auto-detect location when switching to register
  useEffect(() => {
    if (mode === 'register') {
      getLocation()
        .then((loc) => {
          setForm((p) => ({
            ...p,
            latitude: loc.latitude,
            longitude: loc.longitude,
            city: loc.city,
            locationAddress: loc.address,
            hospitalAddress: p.role === 'hospital' && !p.hospitalAddress ? loc.address : p.hospitalAddress,
          }));
        })
        .catch(() => {}); // silent — location is optional during register
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (form.password !== form.confirmPassword) {
        setError('Passwords do not match');
        return;
      }
      if (form.role === 'donor' && !form.bloodGroup) {
        setError('Please select your blood group');
        return;
      }
    }

    setLoading(true);
    try {
      let payload;
      if (mode === 'login') {
        payload = { email: form.email, password: form.password };
      } else {
        payload = {
          name: form.name, email: form.email, phone: form.phone,
          password: form.password, role: form.role,
          ...(form.role === 'donor' && { bloodGroup: form.bloodGroup }),
          ...(form.role === 'hospital' && {
            hospitalName: form.hospitalName,
            hospitalAddress: form.hospitalAddress,
          }),
          // Include location if detected
          ...(form.latitude && form.longitude && {
            latitude: form.latitude,
            longitude: form.longitude,
            city: form.city,
            locationAddress: form.locationAddress,
          }),
        };
      }

      const fn = mode === 'login' ? loginUser : registerUser;
      const res = await fn(payload);

      login(res.data.token, res.data.user);
      showToast(res.data.message || 'Welcome to BloodLink!', 'success');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (!err.response) {
        // Network error — server is not reachable
        setError('Cannot connect to server. Make sure the backend is running on port 5000.');
      } else {
        const msg = err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Something went wrong';
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--gray-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <ToastContainer />

      <div style={{ width: '100%', maxWidth: 440 }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <div style={{ fontSize: 48, marginBottom: 8 }} aria-hidden="true">🩸</div>
            <h1 style={{ fontSize: 28, fontWeight: 900, color: 'var(--red-600)', lineHeight: 1 }}>BloodLink</h1>
            <p style={{ fontSize: 13, color: 'var(--gray-400)', marginTop: 4 }}>Connect Blood · Save Lives</p>
          </Link>
        </div>

        <div className="card">
          {/* Tab toggle */}
          <div style={{ display: 'flex', background: 'var(--gray-100)', borderRadius: 10, padding: 4, marginBottom: 24 }}>
            {['login', 'register'].map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(''); }}
                style={{
                  flex: 1, padding: '8px', border: 'none', borderRadius: 8, cursor: 'pointer',
                  fontWeight: 600, fontSize: 14, textTransform: 'capitalize',
                  background: mode === m ? 'var(--white)' : 'transparent',
                  color: mode === m ? 'var(--red-600)' : 'var(--gray-500)',
                  boxShadow: mode === m ? 'var(--shadow-sm)' : 'none',
                  transition: 'all 0.2s',
                }}
              >
                {m}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} noValidate>
            {mode === 'register' && (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="name">Full Name <span style={{ color: 'var(--red-600)' }}>*</span></label>
                  <input id="name" name="name" type="text" className="form-input" placeholder="Your full name"
                    value={form.name} onChange={handleChange} required autoComplete="name" />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="phone">Phone Number <span style={{ color: 'var(--red-600)' }}>*</span></label>
                  <input id="phone" name="phone" type="tel" className="form-input" placeholder="+91 9876543210"
                    value={form.phone} onChange={handleChange} required autoComplete="tel" />
                </div>

                {/* Role selection */}
                <div className="form-group">
                  <label className="form-label">I am a <span style={{ color: 'var(--red-600)' }}>*</span></label>
                  <div style={{ display: 'flex', gap: 12 }}>
                    {['donor', 'hospital'].map((r) => (
                      <label key={r} style={{
                        flex: 1, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
                        border: `2px solid ${form.role === r ? 'var(--red-600)' : 'var(--gray-200)'}`,
                        borderRadius: 'var(--radius)', cursor: 'pointer', transition: 'all 0.15s',
                        background: form.role === r ? 'var(--red-50)' : 'var(--white)',
                      }}>
                        <input type="radio" name="role" value={r} checked={form.role === r} onChange={handleChange} style={{ display: 'none' }} />
                        <span style={{ fontSize: 20 }}>{r === 'donor' ? '💉' : '🏥'}</span>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14, textTransform: 'capitalize', color: form.role === r ? 'var(--red-600)' : 'var(--gray-700)' }}>{r}</div>
                          <div style={{ fontSize: 11, color: 'var(--gray-400)' }}>{r === 'donor' ? 'Donate Blood' : 'Request Blood'}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {form.role === 'donor' && (
                  <BloodGroupSelector
                    value={form.bloodGroup}
                    onChange={(bg) => setForm((p) => ({ ...p, bloodGroup: bg }))}
                    required
                  />
                )}

                {form.role === 'hospital' && (
                  <>
                    <div className="form-group">
                      <label className="form-label" htmlFor="hospitalName">Hospital Name</label>
                      <input id="hospitalName" name="hospitalName" type="text" className="form-input"
                        placeholder="City Hospital" value={form.hospitalName} onChange={handleChange} />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="hospitalAddress">Hospital Address</label>
                      <input id="hospitalAddress" name="hospitalAddress" type="text" className="form-input"
                        placeholder="123 Main St, City" value={form.hospitalAddress} onChange={handleChange} />
                    </div>
                  </>
                )}

                {/* Location detected indicator */}
                {form.locationAddress ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#dcfce7', borderRadius: 8, padding: '10px 12px', marginBottom: 16, fontSize: 13, color: '#166534' }}>
                    <span>📍</span>
                    <span style={{ flex: 1, lineHeight: 1.4 }}>{form.locationAddress}</span>
                  </div>
                ) : locating ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#dbeafe', borderRadius: 8, padding: '10px 12px', marginBottom: 16, fontSize: 13, color: '#1e40af' }}>
                    <div style={{ width: 12, height: 12, border: '2px solid #93c5fd', borderTop: '2px solid #1e40af', borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
                    Detecting your location…
                  </div>
                ) : (
                  <div style={{ marginBottom: 16 }}>
                    <button type="button" onClick={() => getLocation().then((loc) => setForm((p) => ({ ...p, latitude: loc.latitude, longitude: loc.longitude, city: loc.city, locationAddress: loc.address }))).catch(() => {})}
                      className="btn btn-secondary btn-full btn-sm">
                      📍 Detect My Location
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Common fields */}
            <div className="form-group">
              <label className="form-label" htmlFor="email">Email <span style={{ color: 'var(--red-600)' }}>*</span></label>
              <input id="email" name="email" type="email" className="form-input" placeholder="you@example.com"
                value={form.email} onChange={handleChange} required autoComplete="email" />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="password">Password <span style={{ color: 'var(--red-600)' }}>*</span></label>
              <PasswordInput id="password" name="password" value={form.password} onChange={handleChange}
                placeholder="••••••••" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            </div>

            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label" htmlFor="confirmPassword">Confirm Password <span style={{ color: 'var(--red-600)' }}>*</span></label>
                <PasswordInput id="confirmPassword" name="confirmPassword" value={form.confirmPassword}
                  onChange={handleChange} placeholder="••••••••" autoComplete="new-password" />
              </div>
            )}

            {error && (
              <div style={{ background: 'var(--red-50)', border: '1px solid var(--red-200)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: 'var(--red-700)', fontSize: 13 }}
                role="alert">
                ⚠️ {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-full btn-lg" disabled={loading} aria-busy={loading}>
              {loading ? (
                <><div style={{ width: 18, height: 18, border: '2px solid rgba(255,255,255,0.4)', borderTop: '2px solid white', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /> Processing…</>
              ) : (
                mode === 'login' ? 'Sign In' : 'Create Account'
              )}
            </button>
          </form>
        </div>

        <p style={{ textAlign: 'center', marginTop: 20, fontSize: 13, color: 'var(--gray-500)' }}>
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
            style={{ color: 'var(--red-600)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}
          >
            {mode === 'login' ? 'Register' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}
