/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AdminGuard } from './components/AdminGuard';
import { Layout } from './components/Layout';
import { Orders } from './pages/Orders';
import { Inventory } from './pages/Inventory';
import { Admins } from './pages/Admins';
import { Dashboard } from './pages/Dashboard';

export default function App() {
  return (
    <Router>
      <AdminGuard>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/admins" element={<Admins />} />
          </Routes>
        </Layout>
      </AdminGuard>
    </Router>
  );
}
