/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AdminGuard } from './components/AdminGuard';
import { Layout } from './components/Layout';
import { Orders } from './pages/Orders';
import { Inventory } from './pages/Inventory';

export default function App() {
  return (
    <Router>
      <AdminGuard>
        <Layout>
          <Routes>
            <Route path="/" element={<Orders />} />
            <Route path="/inventory" element={<Inventory />} />
          </Routes>
        </Layout>
      </AdminGuard>
    </Router>
  );
}
