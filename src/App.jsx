import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { ErpProvider } from './context/ErpContext';

import Dashboard from './pages/Dashboard';
import MaterialMasterPage from './pages/masters/MaterialMasterPage';
import RawMaterialMasterPage from './pages/masters/RawMaterialMasterPage';
import ServiceMasterPage from './pages/masters/ServiceMasterPage';
import ProvisionalQueuePage from './pages/masters/ProvisionalQueuePage';
import ClassificationsPage from './pages/masters/ClassificationsPage';
import VendorMasterPage from './pages/masters/VendorMasterPage';
import SettingsPage from './pages/masters/SettingsPage';

import PurchaseRequisitionListPage from './pages/purchase/PurchaseRequisitionListPage';
import CreatePurchaseRequisitionPage from './pages/purchase/CreatePurchaseRequisitionPage';
import PrApprovalPage from './pages/purchase/PrApprovalPage';
import RfqPage from './pages/purchase/RfqPage';
import PurchaseOrderListPage from './pages/purchase/PurchaseOrderListPage';
import CreatePurchaseOrderPage from './pages/purchase/CreatePurchaseOrderPage';
import PoApprovalPage from './pages/purchase/PoApprovalPage';
import ServiceExecutionPage from './pages/purchase/ServiceExecutionPage';

import GrnListPage from './pages/store/GrnListPage';
import CreateGrnPage from './pages/store/CreateGrnPage';
import QcInspectionPage from './pages/store/QcInspectionPage';
import MaterialAddPage from './pages/store/MaterialAddPage';
import MaterialRemovePage from './pages/store/MaterialRemovePage';

import StockStatusPage from './pages/stock/StockStatusPage';
import StockBookPage from './pages/stock/StockBookPage';
import VendorBillsPage from './pages/stock/VendorBillsPage';
import ServiceReportsPage from './pages/stock/ServiceReportsPage';

export default function App() {
  return (
    <ErpProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
        <Routes>
          <Route path="/" element={<Dashboard />} />

          {/* Masters */}
          <Route path="/masters/materials" element={<MaterialMasterPage />} />
          <Route path="/masters/raw-materials" element={<RawMaterialMasterPage />} />
          <Route path="/masters/services" element={<ServiceMasterPage />} />
          <Route path="/masters/provisional-queue" element={<ProvisionalQueuePage />} />
          <Route path="/masters/classifications" element={<ClassificationsPage />} />
          <Route path="/masters/vendors" element={<VendorMasterPage />} />
          <Route path="/masters/settings" element={<SettingsPage />} />

          {/* Purchase */}
          <Route path="/purchase/requisitions" element={<PurchaseRequisitionListPage />} />
          <Route path="/purchase/requisitions/new" element={<CreatePurchaseRequisitionPage />} />
          <Route path="/purchase/requisitions/edit/:id" element={<CreatePurchaseRequisitionPage />} />
          <Route path="/purchase/pr-approval" element={<PrApprovalPage />} />
          <Route path="/purchase/rfq" element={<RfqPage />} />
          <Route path="/purchase/orders" element={<PurchaseOrderListPage />} />
          <Route path="/purchase/orders/new" element={<CreatePurchaseOrderPage />} />
          <Route path="/purchase/orders/edit/:id" element={<CreatePurchaseOrderPage />} />
          <Route path="/purchase/po-approval" element={<PoApprovalPage />} />
          <Route path="/purchase/service-execution" element={<ServiceExecutionPage />} />

          {/* Store & QC */}
          <Route path="/store/grn" element={<GrnListPage />} />
          <Route path="/store/grn/new" element={<CreateGrnPage />} />
          <Route path="/store/qc" element={<QcInspectionPage />} />
          <Route path="/store/material-add" element={<MaterialAddPage />} />
          <Route path="/store/material-remove" element={<MaterialRemovePage />} />

          {/* Stock & 3-Way Match */}
          <Route path="/stock/status" element={<StockStatusPage />} />
          <Route path="/stock/book" element={<StockBookPage />} />
          <Route path="/stock/invoices" element={<VendorBillsPage />} />
          <Route path="/stock/service-reports" element={<ServiceReportsPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErpProvider>
  );
}
