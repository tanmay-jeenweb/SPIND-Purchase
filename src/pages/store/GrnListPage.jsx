import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Eye, FlaskConical, X } from 'lucide-react';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import { useErp } from '../../context/ErpContext';
import { getAllGrns, getPendingQcItems } from '../../services/repositories/grnQcRepo';
import { loadDb } from '../../services/storage/db';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function GrnListPage() {
  useErp();
  const navigate = useNavigate();
  const [viewGrn, setViewGrn] = useState(null);
  const grns = getAllGrns();
  const db = loadDb();

  const columns = [
    {
      key: 'grn_number',
      label: 'GRN Number',
      minWidth: '140px',
      render: (r) => (
        <button
          type="button"
          onClick={() => setViewGrn(r)}
          className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-[#043464]/10 text-[#043464] hover:bg-[#043464]/20 cursor-pointer"
        >
          {r.grn_number}
        </button>
      ),
    },
    {
      key: 'po_number',
      label: 'Linked PO',
      minWidth: '130px',
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-indigo-700">{r.po_number || 'Direct GRN'}</span>
      ),
    },
    {
      key: 'name',
      label: 'Vendor & Invoice',
      minWidth: '200px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.name}</div>
          <div className="text-xs text-slate-500">
            Inv: {r.invoice_number || '—'} • {formatDate(r.grn_date)}
          </div>
        </div>
      ),
    },
    {
      key: 'location_name',
      label: 'Store Location',
      minWidth: '140px',
      render: (r) => <span className="text-xs font-medium text-slate-700">{r.location_name || '—'}</span>,
    },
    {
      key: 'total_amount',
      label: 'Total Amount',
      minWidth: '120px',
      align: 'right',
      render: (r) => <span className="font-bold text-slate-800 tabular-nums">{formatCurrency(r.total_amount)}</span>,
    },
    {
      key: 'status',
      label: 'GRN & QC Status',
      minWidth: '160px',
      render: (r) => {
        const pendingQc = getPendingQcItems(db, 'grn', r.id).length;
        return (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge status={r.status} />
            {pendingQc > 0 ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                {pendingQc} line(s) Pending QC
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-emerald-700">QC Completed</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '150px',
      render: (r) => {
        const pendingQc = getPendingQcItems(db, 'grn', r.id).length;
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewGrn(r)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
              title="View GRN"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            {pendingQc > 0 && (
              <button
                type="button"
                onClick={() => navigate(`/store/qc?sourceType=grn&sourceId=${r.id}`)}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <FlaskConical className="w-3 h-3" /> Run QC
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <Layout
      title="GRN Master (Goods Receipt Notes)"
      subtitle="Material purchases only: receive goods against Approved POs with automatic SPIND internal batch generation and QC handoff"
      actions={
        <Link
          to="/store/grn/new"
          className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Create GRN
        </Link>
      }
    >
      <DataTable columns={columns} data={grns} searchPlaceholder="Search GRN, PO, vendor, invoice..." />

      {viewGrn && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 bg-[#043464] text-white flex items-center justify-between rounded-t-2xl">
              <div>
                <div className="text-xs text-indigo-200">Goods Receipt Note • PO {viewGrn.po_number || 'Direct'}</div>
                <h3 className="font-bold text-lg">{viewGrn.grn_number} — {viewGrn.name}</h3>
              </div>
              <button onClick={() => setViewGrn(null)} className="p-1.5 hover:bg-white/15 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div><span className="text-slate-500">GRN Date:</span> <strong className="block">{formatDate(viewGrn.grn_date)}</strong></div>
                <div><span className="text-slate-500">Invoice / Challan:</span> <strong className="block">{viewGrn.invoice_number || viewGrn.challan_number || '—'}</strong></div>
                <div><span className="text-slate-500">Location:</span> <strong className="block">{viewGrn.location_name || '—'}</strong></div>
                <div><span className="text-slate-500">Total Amount:</span> <strong className="block text-[#043464]">{formatCurrency(viewGrn.total_amount)}</strong></div>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Material / Grade</th>
                      <th className="px-3 py-2.5">Internal Batch</th>
                      <th className="px-3 py-2.5">Supplier Batch</th>
                      <th className="px-3 py-2.5 text-right">Ordered</th>
                      <th className="px-3 py-2.5 text-right">Received</th>
                      <th className="px-3 py-2.5 text-right">Bags x Kg</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewGrn.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2.5 font-semibold text-slate-800">
                          {it.material_name} {it.grade ? `(${it.grade})` : ''}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-[#043464]">{it.internal_batch_number}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">{it.supplier_batch_number || '—'}</td>
                        <td className="px-3 py-2.5 text-right">{it.ordered_quantity} {it.unit}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-emerald-700">{it.received_quantity} {it.unit}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          {it.number_of_bags ? `${it.number_of_bags} × ${it.kgs_per_bag}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums">{formatCurrency(it.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
