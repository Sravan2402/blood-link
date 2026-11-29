import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Sidebar from '../components/common/Sidebar';
import ToastContainer from '../components/common/Toast';
import HospitalHome from '../components/hospital/HospitalHome';
import CreateRequest from '../components/hospital/CreateRequest';
import MyRequests from '../components/hospital/MyRequests';
import FindDonors from '../components/hospital/FindDonors';
import HospitalProfile from '../components/hospital/HospitalProfile';

const sidebarItems = [
  { path: '/hospital', label: 'Dashboard', icon: '🏠', exact: true },
  { path: '/hospital/create', label: 'Create Request', icon: '🆘' },
  { path: '/hospital/requests', label: 'My Requests', icon: '📋' },
  { path: '/hospital/donors', label: 'Find Donors', icon: '🔍' },
  { path: '/hospital/profile', label: 'Profile', icon: '🏥' },
];

export default function HospitalDashboard() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <ToastContainer />
      <div style={{ display: 'flex', flex: 1 }}>
        <Sidebar items={sidebarItems} />
        <main style={{ flex: 1, padding: '24px', overflowX: 'hidden', maxWidth: 'calc(100% - 220px)' }}>
          <Routes>
            <Route index element={<HospitalHome />} />
            <Route path="create" element={<CreateRequest />} />
            <Route path="requests" element={<MyRequests />} />
            <Route path="donors" element={<FindDonors />} />
            <Route path="profile" element={<HospitalProfile />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
