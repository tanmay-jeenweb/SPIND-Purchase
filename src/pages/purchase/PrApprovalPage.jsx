import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import { useErp } from '../../context/ErpContext';
import { approvePR, getAllPRs, rejectPR } from '../../services/repositories/prRepo';
import { formatDate } from '../../utils/formatters';

export default function PrApprovalPage() {
  const { currentRole } = useErp();
  const [filter, setFilter] = useState('pending');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const prs = getAllPRs();
  const list = filter === 'pending' ? prs.filter((p) => p.status === 'pending' || p.status === 'draft') : prs;

  const handleApprove = (pr) => {
    try {
      approvePR(pr.id, currentRole.label);
      toast.success(`${pr.pr_number} approved — ready for PO or RFQ`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleReject = (e) => {
    e.preventDefault();
    try {
      rejectPR(rejectTarget.id, rejectReason, currentRole.label);
      toast.success(`${rejectTarget.pr_number} rejected`);
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout
      title="Purchase Requisition Approvals"
      subtitle="Review department indents, inspect Provisional / Non-Catalog flags, and release approved PRs for PO conversion"
    >
      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
            filter === 'pending' ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          Pending Queue ({prs.filter((p) => p.status === 'pending' || p.status === 'draft').length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
            filter === 'all' ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          All Requisitions ({prs.length})
        </button>
      </div>

      <div className="space-y-4">
        {list.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
            No requisitions in this queue.
          </div>
        ) : (
          list.map((pr) => (
              <div key={pr.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono font-bold text-sm text-[#043464]">{pr.pr_number}</span>
                    {pr.pr_category === 'service' && (
                      <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-xs font-bold">SERVICE</span>
                    )}
                    <StatusBadge status={pr.status} />
                    <span className="text-xs font-semibold text-slate-700">{pr.department}</span>
                    <span className="text-xs text-slate-500">• {pr.requested_by} • Raised {formatDate(pr.pr_date)}</span>
                    {pr.priority !== 'Normal' && (
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-xs font-bold">{pr.priority}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {(pr.status === 'pending' || pr.status === 'draft') && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleApprove(pr)}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve PR
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectTarget(pr)}
                          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="p-4 overflow-x-auto">
                  {pr.remarks && (
                    <div className="mb-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                      <strong>Reason for Requirement:</strong> {pr.remarks}
                    </div>
                  )}
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 uppercase border-b border-slate-100">
                      <tr>
                        <th className="py-2 pr-3">Mode</th>
                        <th className="py-2 pr-3">{pr.pr_category === 'service' ? 'Service / Asset & Scope' : 'Material / Grade & Specs'}</th>
                        <th className="py-2 pr-3">Type / Cost Head</th>
                        <th className="py-2 text-right">{pr.pr_category === 'service' ? 'Service Schedule' : 'Requested Qty'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pr.items.map((it) => (
                        <tr key={it.id}>
                          <td className="py-2 pr-3">
                            <StatusBadge status={it.promotion_status} />
                            {it.provisional_code && <span className="ml-1.5 font-mono font-bold text-amber-800">{it.provisional_code}</span>}
                          </td>
                          <td className="py-2 pr-3">
                            <div className="font-semibold text-slate-800">{it.material_name} {it.grade ? `(${it.grade})` : ''}</div>
                            {it.asset_name && <div className="text-teal-700 font-medium">Asset: {it.asset_name}</div>}
                            {it.contract_start_date && it.contract_end_date && (
                              <div className="text-slate-500">Contract: {it.contract_start_date} → {it.contract_end_date} ({it.visit_frequency})</div>
                            )}
                            {it.specs && <div className="text-slate-500">{it.specs}</div>}
                          </td>
                          <td className="py-2 pr-3 text-slate-600">
                            {it.material_type || <span className="italic text-amber-700">Pending Master Config</span>} {it.expense_head ? `• ${it.expense_head}` : ''}
                          </td>
                          <td className="py-2 text-right font-semibold">
                            {pr.pr_category === 'service'
                              ? `${it.service_type || 'One-Time'}${it.visit_frequency && it.service_type === 'AMC' ? ` (${it.visit_frequency})` : ''}`
                              : `${it.requested_qty} ${it.unit}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
          ))
        )}
      </div>

      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleReject} className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-800">Reject {rejectTarget.pr_number}</h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Enter rejection reason..."
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              required
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold cursor-pointer">
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
}
