import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Sidebar from '../components/common/Sidebar';
import ToastContainer from '../components/common/Toast';
import AdminHome from '../components/admin/AdminHome';
import AdminUsers from '../components/admin/AdminUsers';
import AdminRequests from '../components/admin/AdminRequests';
import AdminAnalytics from '../components/admin/AdminAnalytics';
import AdminVerification from '../components/admin/AdminVerification';

const sidebarItems = [
  { path: '/admin', label: 'Dashboard', icon: '📊', exact: true },
  { path: '/admin/users', label: 'Users', icon: '👥' },
  { path: '/admin/verification', label: 'Eligibility', icon: '🩺' },
  { path: '/admin/requests', label: 'Blood Requests', icon: '🩸' },
  { path: '/admin/analytics', label: 'Analytics', icon: '📈' },
];

export default function AdminDashboard() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <ToastContainer />
      <div style={{ display: 'flex', flex: 1 }}>
        <Sidebar items={sidebarItems} />
        <main style={{ flex: 1, padding: '24px', overflowX: 'hidden', maxWidth: 'calc(100% - 220px)' }}>
          <Routes>
            <Route index element={<AdminHome />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="verification" element={<AdminVerification />} />
            <Route path="requests" element={<AdminRequests />} />
            <Route path="analytics" element={<AdminAnalytics />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
