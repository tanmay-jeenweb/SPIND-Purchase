import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  FileCheck2,
  ShoppingCart,
  PackageCheck,
  ShieldAlert,
  Sparkles,
  ArrowRight,
  AlertTriangle,
  Plus,
  Layers,
  FlaskConical,
  Scale,
  Wrench,
} from 'lucide-react';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';
import PromoteMaterialModal from '../components/PromoteMaterialModal';
import { useErp } from '../context/ErpContext';
import { getAllPOs } from '../services/repositories/poRepo';
import { getPendingQcDocuments } from '../services/repositories/grnQcRepo';
import { getStockSummaryByMaterial } from '../services/repositories/stockRepo';
import { getProvisionalQueue, getProvisionalServicesQueue } from '../services/repositories/masterRepo';
import { getServiceReportsData } from '../services/repositories/serviceLogRepo';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function Dashboard() {
  const { db } = useErp();
  const [promoteItem, setPromoteItem] = useState(null);

  const prs = db.purchase_requisitions || [];
  const pos = getAllPOs();
  const pendingQcDocs = getPendingQcDocuments();
  const stockSummary = getStockSummaryByMaterial();
  const lowStockItems = stockSummary.filter((m) => m.is_low_stock);
  const provisionalQueue = getProvisionalQueue().filter((p) => p.promotion_status === 'pending_promotion');
  const provisionalServiceQueue = getProvisionalServicesQueue().filter((p) => p.promotion_status === 'pending_promotion');

  const rfqs = db.rfqs || [];
  const serviceReport = getServiceReportsData();
  const pendingPrApproval = prs.filter((p) => p.status === 'pending');
  const openRfqCount = rfqs.filter((r) => r.status !== 'closed').length;
  const openPos = pos.filter(
    (p) => p.po_category !== 'service' && ['approved', 'partially_received'].includes(p.effective_status)
  );
  const pendingPoApproval = pos.filter((p) => p.status === 'pending');

  const pipeline = [
    {
      step: '1. PR Approval',
      count: pendingPrApproval.length,
      sub: 'Requisitions awaiting approval',
      to: '/purchase/pr-approval',
      icon: ClipboardList,
      tone: 'border-amber-200 bg-amber-50/70 text-amber-800',
    },
    {
      step: '2. Quotation (RFQ)',
      count: openRfqCount,
      sub: 'Float / compare / award quotes',
      to: '/purchase/rfq',
      icon: Scale,
      tone: 'border-sky-200 bg-sky-50/70 text-sky-800',
    },
    {
      step: '3. Add Unlisted to Master',
      count: provisionalQueue.length + provisionalServiceQueue.length,
      sub: 'Required before PO creation',
      to: '/masters/provisional-queue',
      icon: Sparkles,
      tone: 'border-orange-200 bg-orange-50/70 text-orange-800',
    },
    {
      step: '4. PO Approval',
      count: pendingPoApproval.length,
      sub: 'POs awaiting authorization',
      to: '/purchase/po-approval',
      icon: FileCheck2,
      tone: 'border-indigo-200 bg-indigo-50/70 text-[#043464]',
    },
    {
      step: '5. Awaiting GRN',
      count: openPos.length,
      sub: 'Open / Partial POs to receive',
      to: '/store/grn/new',
      icon: PackageCheck,
      tone: 'border-teal-200 bg-teal-50/70 text-teal-800',
    },
    {
      step: '6. Pending QC',
      count: pendingQcDocs.length,
      sub: 'GRN / MA lots → Stock Entry',
      to: '/store/qc',
      icon: FlaskConical,
      tone: 'border-emerald-200 bg-emerald-50/70 text-emerald-800',
    },
  ];

  return (
    <Layout
      title="SPIND Procurement & Store Command Center"
      subtitle="PR → PR Approval → Quotation (RFQ) → Add Unlisted to Master → PO → PO Approval → GRN → QC → Stock Entry"
      actions={
        <>
          <Link
            to="/purchase/requisitions/new"
            className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4" /> Raise Purchase Requisition
          </Link>
          <Link
            to="/purchase/requisitions/new?category=service"
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center gap-1.5 shadow-xs"
          >
            <Wrench className="w-4 h-4" /> Raise Service PR (Repair/AMC)
          </Link>
          <Link
            to="/stock/service-reports"
            className="px-4 py-2 rounded-lg bg-white border border-teal-300 hover:bg-teal-50 text-teal-800 text-sm font-semibold flex items-center gap-1.5"
          >
            <Wrench className="w-4 h-4" /> Service Reports ({serviceReport.kpis.activeAmcs} AMC)
          </Link>
          <Link
            to="/purchase/orders/new"
            className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center gap-1.5"
          >
            <ShoppingCart className="w-4 h-4" /> Generate PO
          </Link>
          <Link
            to="/store/grn/new"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <PackageCheck className="w-4 h-4" /> Create GRN
          </Link>
        </>
      }
    >
      {/* Pipeline Tracker */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5 mb-6">
        {pipeline.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.step}
              to={card.to}
              className={`rounded-xl border p-4 transition hover:shadow-md flex flex-col justify-between ${card.tone}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide">{card.step}</span>
                <Icon className="w-4 h-4 opacity-80" />
              </div>
              <div className="text-3xl font-extrabold mt-2 tabular-nums">{card.count}</div>
              <div className="text-xs opacity-80 mt-1 flex items-center justify-between">
                <span>{card.sub}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Actionable Alerts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Pre-GRN Provisional Promotion Alert */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-amber-50/70">
            <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
              <Sparkles className="w-4 h-4 text-amber-600" />
              Unlisted Items Awaiting Master Addition Before PO ({provisionalQueue.length})
            </div>
            <Link to="/masters/provisional-queue" className="text-xs font-semibold text-[#043464] hover:underline">
              View Queue →
            </Link>
          </div>
          <div className="p-4">
            {provisionalQueue.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                No provisional items pending promotion.
              </p>
            ) : (
              <div className="space-y-3">
                {provisionalQueue.map((item) => (
                  <div
                    key={item.provisional_code}
                    className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-200 text-amber-900">
                          {item.provisional_code}
                        </span>
                        <span className="font-semibold text-sm text-slate-800">{item.material_name}</span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        Type: <strong>{item.material_type || 'Pending Master Config'}</strong> • PR: {item.pr_numbers.join(', ')}
                        {item.po_numbers.length > 0 && ` • PO: ${item.po_numbers.join(', ')}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPromoteItem(item)}
                      className="px-3 py-1.5 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold cursor-pointer"
                    >
                      Promote to Master
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Low Stock Alert */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-rose-50/70">
            <div className="flex items-center gap-2 font-bold text-rose-900 text-sm">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              Low Stock Alerts (Below Minimum Qty: {lowStockItems.length})
            </div>
            <Link to="/stock/status" className="text-xs font-semibold text-[#043464] hover:underline">
              Stock Status →
            </Link>
          </div>
          <div className="p-4">
            {lowStockItems.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">All materials are above minimum levels.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {lowStockItems.slice(0, 5).map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <div className="font-semibold text-slate-800">
                        <span className="font-mono text-xs text-[#043464] mr-1.5">{m.material_code}</span>
                        {m.material_name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {m.material_type} • On Hand: <strong className="text-rose-600">{m.stock_on_hand} {m.unit_name}</strong> / Min: {m.minimum_quantity} {m.unit_name}
                      </div>
                    </div>
                    <Link
                      to={`/purchase/requisitions/new?materialId=${m.id}`}
                      className="px-2.5 py-1 rounded-lg border border-[#043464]/30 text-[#043464] hover:bg-[#043464] hover:text-white text-xs font-semibold shrink-0 transition"
                    >
                      Raise PR
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Orders & Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#043464]" /> Recent Purchase Orders
            </h2>
            <Link to="/purchase/orders" className="text-xs font-semibold text-[#043464] hover:underline">
              All POs →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">PO Number</th>
                  <th className="px-4 py-2.5">Vendor</th>
                  <th className="px-4 py-2.5">Source PR</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pos.slice(0, 6).map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-bold text-[#043464] text-xs">{po.po_number}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{po.name}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {po.pr_numbers?.length ? po.pr_numbers.join(', ') : <span className="italic text-slate-400">Direct PO</span>}
                    </td>
                    <td className="px-4 py-2.5 font-semibold tabular-nums">{formatCurrency(po.total_amount)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge status={po.effective_status} />
                        {po.pending_promotion_count > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            Needs Master Promo
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#043464]" /> Audit &amp; Activity Log
            </h2>
            <Link to="/stock/invoices" className="text-xs font-semibold text-[#043464] hover:underline flex items-center gap-1">
              <Scale className="w-3.5 h-3.5" /> 3-Way Match
            </Link>
          </div>
          <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
            {(db.activity_logs || []).slice(0, 12).map((log) => (
              <div key={log.id} className="text-xs border-l-2 border-[#043464]/40 pl-3 py-0.5">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="font-semibold text-[#043464]">{log.module}</span>
                  <span>{formatDate(log.timestamp)}</span>
                </div>
                <div className="text-slate-700 mt-0.5">{log.message}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {promoteItem && (
        <PromoteMaterialModal
          provisionalItem={promoteItem}
          onClose={() => setPromoteItem(null)}
        />
      )}
    </Layout>
  );
}
