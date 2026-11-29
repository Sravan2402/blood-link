import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  getRequest, respondToRequest, markOnTheWay, updateDonorLocation,
  confirmArrival, markDonated, cancelRequest, flagRequest,
} from '../api/requests';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { showToast } from '../components/common/Toast';
import ToastContainer from '../components/common/Toast';
import Navbar from '../components/common/Navbar';

// Fix leaflet default marker icons (broken with webpack)
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const hospitalIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34],
});
const donorIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34],
});

// Helper — auto-fit map bounds when positions change
function FitBounds({ positions }) {
  const map = useMap();
  useEffect(() => {
    if (positions && positions.length > 0) {
      const validPos = positions.filter(Boolean);
      if (validPos.length === 1) {
        map.setView(validPos[0], 14);
      } else if (validPos.length > 1) {
        map.fitBounds(validPos, { padding: [40, 40] });
      }
    }
  }, [positions, map]);
  return null;
}

// Confirm Arrival modal — used by hospital to record units donated per donor
function ConfirmArrivalModal({ donor, requestId, onClose, onConfirmed }) {
  const [units, setUnits] = useState(1);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await confirmArrival(requestId, { donorId: donor._id || donor.donor?._id, unitsDonated: units });
      showToast(res.data.message, 'success');
      onConfirmed(res.data);
      onClose();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error confirming arrival', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16,
    }}>
      <div className="card" style={{ maxWidth: 400, width: '100%' }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>✅ Confirm Donor Arrival</h3>
        <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 20 }}>
          Confirming that <strong>{donor.name || donor.donor?.name}</strong> has arrived and donated.
        </p>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="units-donated">Units Donated</label>
            <input
              id="units-donated" type="number" className="form-input"
              value={units} onChange={(e) => setUnits(Math.max(1, parseInt(e.target.value) || 1))}
              min="1" max="10"
            />
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button type="submit" className="btn btn-success" disabled={loading} style={{ flex: 1 }}>
              {loading ? 'Saving…' : '✅ Confirm'}
            </button>
            <button type="button" onClick={onClose} className="btn btn-secondary" style={{ flex: 1 }}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function RequestDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [etaInput, setEtaInput] = useState('');
  const [confirmModal, setConfirmModal] = useState(null); // donor object to confirm
  // Live donor locations: { [donorId]: [lng, lat] }
  const [liveDonorCoords, setLiveDonorCoords] = useState({});
  // Donor's own tracking state
  const [isTracking, setIsTracking] = useState(false);
  const trackingIntervalRef = useRef(null);
  const watchIdRef = useRef(null);

  const loadRequest = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getRequest(id);
      setRequest(res.data.request);
    } catch {
      showToast('Request not found', 'error');
      navigate(-1);
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => { loadRequest(); }, [loadRequest]);

  // Socket.IO — hospital receives live donor location updates
  useEffect(() => {
    if (!socket) return;

    const handleLocationUpdate = (data) => {
      if (data.requestId !== id && data.requestId?.toString() !== id) return;
      setLiveDonorCoords((prev) => ({
        ...prev,
        [data.donorId]: data.coordinates,
      }));
      showToast(`📍 ${data.donorName} location updated${data.eta ? ` · ETA: ${data.eta}` : ''}`, 'info');
    };

    const handleStatusUpdate = (data) => {
      if (data.requestId !== id && data.requestId?.toString() !== id) return;
      showToast(`🚗 ${data.donorName} is on the way!`, 'success');
      loadRequest();
      if (data.coordinates) {
        setLiveDonorCoords((prev) => ({ ...prev, [data.donorId]: data.coordinates }));
      }
    };

    const handleArrivalConfirmed = (data) => {
      showToast(`🏆 Arrival confirmed at ${data.hospitalName}! +${data.points} points`, 'success');
      loadRequest();
    };

    socket.on('donorLocationUpdated', handleLocationUpdate);
    socket.on('donorStatusUpdate', handleStatusUpdate);
    socket.on('arrivalConfirmed', handleArrivalConfirmed);

    return () => {
      socket.off('donorLocationUpdated', handleLocationUpdate);
      socket.off('donorStatusUpdate', handleStatusUpdate);
      socket.off('arrivalConfirmed', handleArrivalConfirmed);
    };
  }, [socket, id, loadRequest]);

  // Stop tracking on unmount
  useEffect(() => {
    return () => {
      stopTracking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const myResponse = request?.donorResponses?.find(
    (r) => r.donor?._id === user?._id || r.donor?._id?.toString() === user?._id || r.donor === user?._id
  );

  // ── Donor actions ────────────────────────────────────────────────
  const handleRespond = async (status) => {
    setActionLoading(true);
    try {
      await respondToRequest(id, { status });
      showToast(status === 'accepted' ? '✅ Accepted! The hospital has been notified.' : 'Response recorded.', status === 'accepted' ? 'success' : 'info');
      loadRequest();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOnTheWay = async () => {
    setActionLoading(true);
    try {
      // Get current position
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 })
      );
      const { longitude, latitude } = pos.coords;

      await markOnTheWay(id, {
        donorLongitude: longitude,
        donorLatitude: latitude,
        eta: etaInput || '',
      });

      showToast('🚗 Hospital notified you are on the way!', 'success');
      startLiveTracking();
      loadRequest();
    } catch (err) {
      if (err.code) {
        // GeolocationPositionError — proceed without coords
        await markOnTheWay(id, { eta: etaInput || '' });
        showToast('🚗 Hospital notified. Enable location for live tracking.', 'info');
        loadRequest();
      } else {
        showToast(err.response?.data?.message || 'Error', 'error');
      }
    } finally {
      setActionLoading(false);
    }
  };

  const startLiveTracking = () => {
    if (!navigator.geolocation || isTracking) return;
    setIsTracking(true);

    // Watch position and push update every movement
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { longitude, latitude } = pos.coords;
        try {
          await updateDonorLocation(id, { donorLongitude: longitude, donorLatitude: latitude });
        } catch { /* silent — best effort */ }
      },
      () => { /* ignore errors */ },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    // Also push via interval as fallback (every 15s)
    trackingIntervalRef.current = setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            await updateDonorLocation(id, { donorLongitude: pos.coords.longitude, donorLatitude: pos.coords.latitude });
          } catch { /* silent */ }
        },
        () => {}
      );
    }, 15000);
  };

  const stopTracking = () => {
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (trackingIntervalRef.current) {
      clearInterval(trackingIntervalRef.current);
      trackingIntervalRef.current = null;
    }
    setIsTracking(false);
  };

  const handleMarkDonated = async () => {
    setActionLoading(true);
    try {
      await markDonated(id);
      stopTracking();
      showToast('💉 Donation marked — waiting for hospital confirmation.', 'success');
      loadRequest();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Hospital actions ─────────────────────────────────────────────
  const handleConfirmArrival = (donorResponse) => {
    setConfirmModal(donorResponse);
  };

  const handleArrivalConfirmed = (data) => {
    loadRequest();
  };

  const handleCancel = async () => {
    if (!window.confirm('Cancel this request?')) return;
    try {
      await cancelRequest(id);
      showToast('Request cancelled', 'info');
      navigate(-1);
    } catch (err) {
      showToast(err.response?.data?.message || 'Error', 'error');
    }
  };

  const handleFlag = async () => {
    const reason = window.prompt('Reason for flagging this request as fake:');
    if (!reason) return;
    try {
      await flagRequest(id, { reason });
      showToast('Request flagged for review', 'info');
    } catch (err) {
      showToast(err.response?.data?.message || 'Error', 'error');
    }
  };

  if (loading) return (
    <>
      <Navbar />
      <div className="loader-container"><div className="spinner" /></div>
    </>
  );
  if (!request) return null;

  const urgencyColors = { normal: 'var(--gray-500)', high: '#92400e', emergency: '#991b1b' };
  const urgencyBg = { normal: 'var(--gray-100)', high: '#fef3c7', emergency: '#fee2e2' };

  // Hospital coordinates [lat, lng] for map (Leaflet expects [lat, lng])
  const hospitalCoords = request.location?.coordinates
    ? [request.location.coordinates[1], request.location.coordinates[0]]
    : null;

  // Collect all responding donors with a known location
  const donorsWithLocation = request.donorResponses
    ?.filter((r) => r.status === 'accepted' || r.status === 'on_the_way' || r.status === 'donated')
    .map((r) => {
      const donorId = r.donor?._id?.toString() || r.donor?.toString();
      const liveCoord = liveDonorCoords[donorId];
      const storedCoord = r.donorLocation?.coordinates?.[0] !== 0
        ? r.donorLocation?.coordinates
        : null;
      const coords = liveCoord || storedCoord;
      return coords
        ? { ...r, leafletCoords: [coords[1], coords[0]], liveCoord: !!liveCoord }
        : null;
    })
    .filter(Boolean) || [];

  // Map positions array for FitBounds
  const mapPositions = [
    hospitalCoords,
    ...donorsWithLocation.map((d) => d.leafletCoords),
  ].filter(Boolean);

  const isRequester = request.requester?._id === user?._id || request.requester?._id?.toString() === user?._id;
  const isHospitalView = user?.role === 'hospital' || user?.role === 'admin';

  return (
    <div style={{ minHeight: '100vh', background: 'var(--gray-50)' }}>
      <Navbar />
      <ToastContainer />
      {confirmModal && (
        <ConfirmArrivalModal
          donor={confirmModal}
          requestId={id}
          onClose={() => setConfirmModal(null)}
          onConfirmed={handleArrivalConfirmed}
        />
      )}

      <div style={{ maxWidth: 860, margin: '0 auto', padding: '24px 16px' }}>
        <button onClick={() => navigate(-1)} className="btn btn-secondary btn-sm" style={{ marginBottom: 20 }}>
          ← Back
        </button>

        {/* ── Request info card ── */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="blood-badge blood-badge-lg">{request.bloodGroup}</div>
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--gray-900)' }}>Blood Request</h1>
                <span className="urgency-tag" style={{ background: urgencyBg[request.urgencyLevel], color: urgencyColors[request.urgencyLevel] }}>
                  {request.urgencyLevel === 'emergency' ? '🚨 ' : request.urgencyLevel === 'high' ? '⚠️ ' : ''}
                  {request.urgencyLevel}
                </span>
              </div>
            </div>
            <span style={{
              padding: '6px 14px', borderRadius: 'var(--radius-full)', fontSize: 13, fontWeight: 600,
              background: request.status === 'active' ? '#dcfce7' : request.status === 'fulfilled' ? '#dbeafe' : '#f3f4f6',
              color: request.status === 'active' ? '#166534' : request.status === 'fulfilled' ? '#1e40af' : 'var(--gray-600)',
            }}>
              {request.status}
            </span>
          </div>

          <div className="grid-2" style={{ marginBottom: 20 }}>
            {[
              { label: 'Hospital', value: request.hospitalName, icon: '🏥' },
              { label: 'Address', value: request.hospitalAddress, icon: '📍' },
              { label: 'Units Required', value: `${request.unitsRequired} unit(s)`, icon: '🩸' },
              { label: 'Units Fulfilled', value: `${request.unitsFulfilled} / ${request.unitsRequired}`, icon: '✅' },
              { label: 'Contact', value: request.contactPhone, icon: '📞' },
              { label: 'Posted', value: new Date(request.createdAt).toLocaleString(), icon: '🕐' },
              ...(request.patientName ? [{ label: 'Patient', value: request.patientName, icon: '🤒' }] : []),
              ...(request.patientCondition ? [{ label: 'Condition', value: request.patientCondition, icon: '📋' }] : []),
            ].map((d) => (
              <div key={d.label} style={{ background: 'var(--gray-50)', borderRadius: 8, padding: '12px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--gray-400)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 4 }}>
                  {d.icon} {d.label}
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--gray-800)' }}>{d.value}</div>
              </div>
            ))}
          </div>

          {/* Units progress bar */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-600)' }}>Units Progress</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: request.unitsFulfilled >= request.unitsRequired ? 'var(--green-600)' : 'var(--red-600)' }}>
                {request.unitsFulfilled}/{request.unitsRequired}
              </span>
            </div>
            <div style={{ height: 10, background: 'var(--gray-200)', borderRadius: 999, overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${Math.min((request.unitsFulfilled / request.unitsRequired) * 100, 100)}%`,
                background: request.unitsFulfilled >= request.unitsRequired ? 'var(--green-500)' : 'var(--red-600)',
                borderRadius: 999, transition: 'width 0.4s ease',
              }} />
            </div>
          </div>

          {/* ── DONOR ACTIONS ── */}
          {user?.role === 'donor' && request.status === 'active' && (
            <div style={{ borderTop: '1px solid var(--gray-100)', paddingTop: 20 }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, color: 'var(--gray-700)' }}>Your Response</h3>

              {!myResponse && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button onClick={() => handleRespond('accepted')} className="btn btn-success" disabled={actionLoading}>
                    ✅ Accept & Help
                  </button>
                  <button onClick={() => handleRespond('declined')} className="btn btn-secondary" disabled={actionLoading}>
                    Decline
                  </button>
                </div>
              )}

              {myResponse?.status === 'accepted' && (
                <div>
                  <div style={{ background: '#dcfce7', borderRadius: 10, padding: '12px 16px', marginBottom: 14, fontSize: 14, color: '#166534', fontWeight: 600 }}>
                    ✅ You accepted this request. Please head to the hospital.
                  </div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
                    <input
                      type="text" placeholder="ETA (e.g. 20 mins)"
                      value={etaInput} onChange={(e) => setEtaInput(e.target.value)}
                      className="form-input" style={{ width: 180 }}
                    />
                    <button onClick={handleOnTheWay} className="btn btn-primary" disabled={actionLoading}>
                      🚗 I'm On My Way
                    </button>
                    <button onClick={handleMarkDonated} className="btn btn-secondary" disabled={actionLoading}>
                      💉 I've Donated
                    </button>
                  </div>
                  {isTracking && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#dbeafe', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#1e40af', marginBottom: 12 }}>
                      <div style={{ width: 10, height: 10, background: '#3b82f6', borderRadius: '50%', animation: 'pulse 1.5s infinite' }} />
                      Live location sharing active — hospital can see your location
                      <button onClick={stopTracking} className="btn btn-sm btn-secondary" style={{ marginLeft: 'auto' }}>Stop Sharing</button>
                    </div>
                  )}
                </div>
              )}

              {myResponse?.status === 'on_the_way' && (
                <div>
                  <div style={{ background: '#dbeafe', borderRadius: 10, padding: '12px 16px', marginBottom: 14, fontSize: 14, color: '#1e40af', fontWeight: 600 }}>
                    🚗 You are on the way! {myResponse.eta && `ETA: ${myResponse.eta}`}
                  </div>
                  {isTracking && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#dbeafe', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#1e40af', marginBottom: 12 }}>
                      <div style={{ width: 10, height: 10, background: '#3b82f6', borderRadius: '50%', animation: 'pulse 1.5s infinite' }} />
                      Live location sharing active
                      <button onClick={stopTracking} className="btn btn-sm btn-secondary" style={{ marginLeft: 'auto' }}>Stop</button>
                    </div>
                  )}
                  {!isTracking && (
                    <button onClick={startLiveTracking} className="btn btn-secondary btn-sm" style={{ marginBottom: 12 }}>
                      📍 Resume Location Sharing
                    </button>
                  )}
                  <button onClick={handleMarkDonated} className="btn btn-primary" disabled={actionLoading}>
                    💉 I've Donated at the Hospital
                  </button>
                </div>
              )}

              {myResponse?.status === 'donated' && (
                <div style={{ background: '#dcfce7', borderRadius: 10, padding: '12px 16px', fontSize: 14, color: '#166534', fontWeight: 600 }}>
                  🏆 Donation complete! Waiting for hospital confirmation.
                </div>
              )}

              {myResponse?.status === 'declined' && (
                <div style={{ color: 'var(--gray-500)', fontSize: 14 }}>You declined this request.</div>
              )}

              <button onClick={handleFlag} className="btn btn-secondary btn-sm" style={{ marginTop: 14 }}>
                🚩 Flag as Fake
              </button>
            </div>
          )}

          {/* ── HOSPITAL / CANCEL ACTIONS ── */}
          {isRequester && request.status === 'active' && (
            <div style={{ borderTop: '1px solid var(--gray-100)', paddingTop: 20 }}>
              <button onClick={handleCancel} className="btn btn-secondary" disabled={actionLoading}>
                Cancel Request
              </button>
            </div>
          )}
        </div>

        {/* ── MAP SECTION ── */}
        {hospitalCoords && (
          <div className="card" style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>
              {user?.role === 'donor' ? '🗺️ Navigate to Hospital' : '🗺️ Live Donor Tracking'}
            </h2>
            <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 14 }}>
              {user?.role === 'donor'
                ? 'Red marker = hospital. Blue marker = your last shared location.'
                : 'Red = hospital. Blue = donor live location. Updates in real time.'}
            </p>

            <div style={{ borderRadius: 12, overflow: 'hidden', height: 340, border: '1px solid var(--gray-200)' }}>
              <MapContainer
                center={hospitalCoords}
                zoom={13}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom={false}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <FitBounds positions={mapPositions} />

                {/* Hospital marker */}
                <Marker position={hospitalCoords} icon={hospitalIcon}>
                  <Popup>
                    <strong>🏥 {request.hospitalName}</strong><br />
                    {request.hospitalAddress}
                  </Popup>
                </Marker>

                {/* Donor markers + polylines */}
                {donorsWithLocation.map((d, i) => {
                  const donorName = d.donor?.name || 'Donor';
                  return (
                    <React.Fragment key={i}>
                      <Marker position={d.leafletCoords} icon={donorIcon}>
                        <Popup>
                          <strong>🚗 {donorName}</strong><br />
                          Status: {d.status}<br />
                          {d.eta && <>ETA: {d.eta}<br /></>}
                          {d.liveCoord && <span style={{ color: 'green' }}>● Live</span>}
                        </Popup>
                      </Marker>
                      {/* Line from donor to hospital */}
                      <Polyline
                        positions={[d.leafletCoords, hospitalCoords]}
                        pathOptions={{ color: '#3b82f6', weight: 2, dashArray: '6 4', opacity: 0.7 }}
                      />
                    </React.Fragment>
                  );
                })}
              </MapContainer>
            </div>

            {/* Open in Google Maps link for donor */}
            {user?.role === 'donor' && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${hospitalCoords[0]},${hospitalCoords[1]}`}
                target="_blank" rel="noopener noreferrer"
                className="btn btn-secondary btn-full"
                style={{ marginTop: 12, display: 'block', textAlign: 'center', textDecoration: 'none' }}
              >
                📱 Open in Google Maps for Navigation
              </a>
            )}
          </div>
        )}

        {/* ── DONOR RESPONSES (hospital view with confirm arrival) ── */}
        {request.donorResponses?.length > 0 && (
          <div className="card">
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>
              Donor Responses ({request.donorResponses.length})
            </h2>
            {request.donorResponses.map((r, i) => {
              const donorId = r.donor?._id?.toString() || r.donor?.toString();
              const liveCoord = liveDonorCoords[donorId];
              const canConfirm = isHospitalView && isRequester &&
                (r.status === 'on_the_way' || r.status === 'accepted' || r.status === 'donated') &&
                r.status !== 'donated';

              return (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0',
                  borderBottom: i < request.donorResponses.length - 1 ? '1px solid var(--gray-100)' : 'none',
                  flexWrap: 'wrap',
                }}>
                  <div className="blood-badge blood-badge-sm">{r.donor?.bloodGroup || '?'}</div>
                  <div style={{ flex: 1, minWidth: 140 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{r.donor?.name || 'Donor'}</div>
                    <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>
                      {r.eta && <span>ETA: {r.eta} · </span>}
                      {r.unitsDonated > 0 && <span>💉 {r.unitsDonated} unit(s) donated · </span>}
                      {liveCoord && <span style={{ color: '#3b82f6' }}>● Live location </span>}
                    </div>
                  </div>

                  <span style={{
                    padding: '4px 12px', borderRadius: 'var(--radius-full)', fontSize: 12, fontWeight: 600,
                    background:
                      r.status === 'donated' ? '#dcfce7' :
                      r.status === 'on_the_way' ? '#dbeafe' :
                      r.status === 'accepted' ? '#fef9c3' :
                      r.status === 'declined' ? '#fee2e2' : 'var(--gray-100)',
                    color:
                      r.status === 'donated' ? '#166534' :
                      r.status === 'on_the_way' ? '#1e40af' :
                      r.status === 'accepted' ? '#713f12' :
                      r.status === 'declined' ? '#991b1b' : 'var(--gray-500)',
                  }}>
                    {r.status === 'on_the_way' ? '🚗 On the way' :
                     r.status === 'donated' ? '✅ Donated' :
                     r.status === 'accepted' ? '✅ Accepted' :
                     r.status === 'declined' ? '❌ Declined' : r.status}
                  </span>

                  {/* Hospital confirm arrival button */}
                  {canConfirm && (
                    <button
                      onClick={() => handleConfirmArrival(r)}
                      className="btn btn-success btn-sm"
                    >
                      ✅ Confirm Arrival
                    </button>
                  )}
                  {r.status === 'donated' && isHospitalView && (
                    <span style={{ fontSize: 12, color: '#166534', fontWeight: 600 }}>
                      {r.unitsDonated > 0 ? `${r.unitsDonated} unit(s)` : 'Confirmed'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
