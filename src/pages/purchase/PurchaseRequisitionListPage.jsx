import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Eye, Edit3, Trash2, ShoppingCart, Scale, X } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import { useErp } from '../../context/ErpContext';
import { getAllPRs, deletePR } from '../../services/repositories/prRepo';
import { formatDate } from '../../utils/formatters';

export default function PurchaseRequisitionListPage() {
  const { db } = useErp();
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [viewPr, setViewPr] = useState(null);

  const prs = getAllPRs();
  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return prs;
    if (statusFilter === 'OPEN_PO') return prs.filter((p) => p.status === 'approved' || p.status === 'partially_ordered');
    return prs.filter((p) => p.status === statusFilter);
  }, [prs, statusFilter]);

  const columns = [
    {
      key: 'pr_number',
      label: 'PR Number',
      minWidth: '140px',
      render: (r) => (
        <div className="flex flex-col items-start gap-1">
          <button
            type="button"
            onClick={() => setViewPr(r)}
            className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-[#043464]/10 text-[#043464] hover:bg-[#043464]/20 cursor-pointer"
          >
            {r.pr_number}
          </button>
          {r.pr_category === 'service' && (
            <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">
              SERVICE PR
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Department & Priority',
      minWidth: '180px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.department}</div>
          <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
            <span>{r.requested_by}</span>
            <span>•</span>
            <span className={`font-bold ${r.priority === 'Critical' ? 'text-rose-600' : r.priority === 'Urgent' ? 'text-amber-600' : 'text-slate-500'}`}>
              {r.priority}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'pr_date',
      label: 'Dates',
      minWidth: '130px',
      render: (r) => (
        <div className="text-xs">
          <div>Raised: <strong>{formatDate(r.pr_date)}</strong></div>
          <div className="text-slate-500">Req By: {formatDate(r.required_by_date)}</div>
        </div>
      ),
    },
    {
      key: 'items',
      label: 'Products & Reason',
      minWidth: '230px',
      render: (r) => {
        const provCount = r.items.filter(
          (i) => i.item_mode === 'provisional_stock' || i.item_mode === 'provisional_service'
        ).length;
        const expCount = r.items.filter((i) => i.item_mode === 'non_stock_expense').length;
        const srvTypes = [...new Set(r.items.map((i) => i.service_type).filter(Boolean))];
        return (
          <div className="text-xs space-y-1">
            <div className="font-semibold text-slate-700">
              {r.items.length} item(s): {r.items.map((i) => i.material_name).slice(0, 2).join(', ')}
            </div>
            {r.remarks && <div className="text-slate-500 truncate max-w-xs">{r.remarks}</div>}
            <div className="flex flex-wrap gap-1">
              {srvTypes.map((st) => (
                <span key={st} className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-semibold text-[10px]">
                  {st}
                </span>
              ))}
              {provCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold text-[10px]">
                  {provCount} Unlisted (Add to Master)
                </span>
              )}
              {expCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold text-[10px]">
                  {expCount} Non-Stock
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      minWidth: '140px',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '210px',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewPr(r)}
            title="View PR"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          {['draft', 'pending', 'rejected'].includes(r.status) && (
            <button
              type="button"
              onClick={() => navigate(`/purchase/requisitions/edit/${r.id}`)}
              title="Edit PR"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          {(r.status === 'approved' || r.status === 'partially_ordered') && (
            <>
              <button
                type="button"
                onClick={() => navigate(`/purchase/rfq?prId=${r.id}`)}
                className="px-2.5 py-1 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Scale className="w-3 h-3" /> Get Quotes
              </button>
              <button
                type="button"
                onClick={() => navigate(`/purchase/orders/new?prId=${r.id}`)}
                className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ShoppingCart className="w-3 h-3" /> PO
              </button>
            </>
          )}
          {!r.items.some((it) => Number(it.ordered_qty || 0) > 0) && (
            <button
              type="button"
              onClick={() => {
                if (!window.confirm(`Delete ${r.pr_number}?`)) return;
                try {
                  deletePR(r.id);
                  toast.success('PR deleted');
                } catch (err) {
                  toast.error(err.message);
                }
              }}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <Layout
      title="Purchase Requisitions (PR)"
      subtitle="Internal demand management supporting Catalog items, Unlisted Provisional Stockable items, and One-Time Non-Stock Expenses"
      actions={
        <Link
          to="/purchase/requisitions/new"
          className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Raise Purchase Requisition
        </Link>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {[
          { key: 'ALL', label: `All (${prs.length})` },
          { key: 'pending', label: `Pending Approval (${prs.filter((p) => p.status === 'pending').length})` },
          { key: 'OPEN_PO', label: `Ready for PO (${prs.filter((p) => p.status === 'approved' || p.status === 'partially_ordered').length})` },
          { key: 'fully_ordered', label: `Fully Ordered (${prs.filter((p) => p.status === 'fully_ordered').length})` },
          { key: 'rejected', label: `Rejected (${prs.filter((p) => p.status === 'rejected').length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              statusFilter === tab.key
                ? 'bg-[#043464] text-white border-[#043464]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <DataTable columns={columns} data={filtered} searchPlaceholder="Search PR number, department, requester, or material..." />

      {viewPr && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 bg-[#043464] text-white flex items-center justify-between rounded-t-2xl">
              <div>
                <div className="text-xs text-indigo-200 uppercase font-semibold">Purchase Requisition Detail</div>
                <h3 className="text-lg font-bold">{viewPr.pr_number} — {viewPr.department}</h3>
              </div>
              <button onClick={() => setViewPr(null)} className="p-1.5 hover:bg-white/15 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div><span className="text-slate-500">PR Date:</span> <strong className="block text-slate-800">{formatDate(viewPr.pr_date)}</strong></div>
                <div><span className="text-slate-500">Required By:</span> <strong className="block text-slate-800">{formatDate(viewPr.required_by_date)}</strong></div>
                <div><span className="text-slate-500">Requested By:</span> <strong className="block text-slate-800">{viewPr.requested_by}</strong></div>
                <div><span className="text-slate-500">Status:</span> <div className="mt-0.5"><StatusBadge status={viewPr.status} /></div></div>
              </div>
              {viewPr.rejection_reason && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  <strong>Rejection Reason:</strong> {viewPr.rejection_reason}
                </div>
              )}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Mode / Code</th>
                      <th className="px-3 py-2.5">{viewPr.pr_category === 'service' ? 'Service / Asset' : 'Material / Grade'}</th>
                      <th className="px-3 py-2.5">Type / Expense Head</th>
                      <th className="px-3 py-2.5 text-right">{viewPr.pr_category === 'service' ? 'Service Type' : 'Req Qty'}</th>
                      <th className="px-3 py-2.5 text-right">{viewPr.pr_category === 'service' ? 'PO Status' : 'Ordered'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewPr.items.map((it) => {
                      const linkedMat = it.material_id ? (db.materials || []).find((m) => m.id === it.material_id) : null;
                      return (
                        <tr key={it.id}>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={it.promotion_status} />
                            {it.provisional_code && <div className="font-mono text-[11px] font-bold text-amber-800 mt-1">{it.provisional_code}</div>}
                            {linkedMat && <div className="font-mono text-[11px] font-bold text-[#043464] mt-0.5">{linkedMat.material_code}</div>}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-800">{it.material_name}</div>
                            {it.grade && <div className="text-slate-500">Grade: {it.grade}</div>}
                            {it.specs && <div className="text-slate-400 italic">{it.specs}</div>}
                          </td>
                          <td className="px-3 py-2.5">
                            <div>{it.material_type || <span className="italic text-amber-700">Pending Master Config</span>}</div>
                            {it.expense_head && <div className="text-purple-700 font-medium">{it.expense_head}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold">
                            {viewPr.pr_category === 'service'
                              ? (it.service_type || 'Service')
                              : `${it.requested_qty} ${it.unit}`}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-600">
                            {viewPr.pr_category === 'service'
                              ? (Number(it.ordered_qty || 0) > 0 ? 'Ordered' : 'Open')
                              : `${it.ordered_qty || 0} ${it.unit}`}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-[#043464]">{it.ordered_qty || 0} {it.unit}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {viewPr.remarks && <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200"><strong>Reason for Requirement:</strong> {viewPr.remarks}</div>}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
