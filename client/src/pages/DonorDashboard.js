import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Sidebar from '../components/common/Sidebar';
import ToastContainer from '../components/common/Toast';
import DonorHome from '../components/donor/DonorHome';
import NearbyRequests from '../components/donor/NearbyRequests';
import MyDonations from '../components/donor/MyDonations';
import DonorProfile from '../components/donor/DonorProfile';
import DonorPassportPage from '../components/donor/DonorPassportPage';
import DonorEligibility from '../components/donor/DonorEligibility';

const sidebarItems = [
  { path: '/donor', label: 'Home', icon: '🏠', exact: true },
  { path: '/donor/requests', label: 'Nearby Requests', icon: '🩸' },
  { path: '/donor/eligibility', label: 'Eligibility', icon: '🩺' },
  { path: '/donor/donations', label: 'My Donations', icon: '💉' },
  { path: '/donor/passport', label: 'Blood Passport', icon: '🪪' },
  { path: '/donor/profile', label: 'Profile', icon: '👤' },
];

export default function DonorDashboard() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <ToastContainer />
      <div style={{ display: 'flex', flex: 1 }}>
        <Sidebar items={sidebarItems} />
        <main style={{ flex: 1, padding: '24px', overflowX: 'hidden', maxWidth: 'calc(100% - 220px)' }}>
          <Routes>
            <Route index element={<DonorHome />} />
            <Route path="requests" element={<NearbyRequests />} />
            <Route path="eligibility" element={<DonorEligibility />} />
            <Route path="donations" element={<MyDonations />} />
            <Route path="passport" element={<DonorPassportPage />} />
            <Route path="profile" element={<DonorProfile />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
