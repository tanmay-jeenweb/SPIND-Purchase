import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import { useErp } from '../../context/ErpContext';
import { approvePO, getAllPOs, rejectPO } from '../../services/repositories/poRepo';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function PoApprovalPage() {
  const { currentRole } = useErp();
  const [filter, setFilter] = useState('pending');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [reason, setReason] = useState('');

  const pos = getAllPOs();
  const list = filter === 'pending' ? pos.filter((p) => p.status === 'pending') : pos;

  const handleReject = (e) => {
    e.preventDefault();
    try {
      rejectPO(rejectTarget.id, reason, currentRole.label);
      toast.success(`${rejectTarget.po_number} rejected`);
      setRejectTarget(null);
      setReason('');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout
      title="Purchase Order Approvals"
      subtitle="Authorize pending Purchase Orders & revisions before Store can receive Goods (GRN)"
    >
      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
            filter === 'pending' ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          Pending Approval ({pos.filter((p) => p.status === 'pending').length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
            filter === 'all' ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          All Orders ({pos.length})
        </button>
      </div>

      <div className="space-y-4">
        {list.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
            No Purchase Orders in this queue.
          </div>
        ) : (
          list.map((po) => (
            <div key={po.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono font-bold text-sm text-[#043464]">{po.po_number}</span>
                  {po.po_category === 'service' && (
                    <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-xs font-bold">SERVICE PO</span>
                  )}
                  <StatusBadge status={po.effective_status} />
                  <span className="font-semibold text-sm text-slate-800">{po.name}</span>
                  <span className="text-xs text-slate-500">• {formatDate(po.po_date)}</span>
                  {po.pr_numbers?.length > 0 && (
                    <span className="text-xs font-mono text-indigo-700">PR: {po.pr_numbers.join(', ')}</span>
                  )}
                  {po.pending_promotion_count > 0 && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                      Provisional PO (Pre-GRN Promo required)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-[#043464] mr-2 tabular-nums">
                    {formatCurrency(po.total_amount)}
                  </span>
                  {po.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          approvePO(po.id, currentRole.label);
                          toast.success(`${po.po_number} approved`);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectTarget(po)}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="p-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 uppercase border-b border-slate-100">
                    <tr>
                      <th className="py-2 pr-3">{po.po_category === 'service' ? 'Service & Asset' : 'Material'}</th>
                      <th className="py-2 pr-3">Mode</th>
                      <th className="py-2 pr-3 text-right">{po.po_category === 'service' ? 'Service Type' : 'Qty'}</th>
                      <th className="py-2 pr-3 text-right">{po.po_category === 'service' ? 'Fee' : 'Rate'}</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {po.items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-2 pr-3 font-semibold text-slate-800">
                          {it.material_name} {it.grade ? `(${it.grade})` : ''}
                          {it.asset_name && (
                            <div className="text-[11px] font-normal text-teal-700">
                              Asset: {it.asset_name} {it.service_type ? `• ${it.service_type}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-2 pr-3"><StatusBadge status={it.promotion_status} /></td>
                        <td className="py-2 pr-3 text-right">
                          {po.po_category === 'service' ? (it.service_type || 'Service') : `${it.quantity} ${it.unit}`}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatCurrency(it.rate)}</td>
                        <td className="py-2 text-right font-bold tabular-nums">{formatCurrency(it.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {po.direct_po_reason && (
                  <div className="mt-2 text-xs text-amber-800 bg-amber-50 px-3 py-1.5 rounded">
                    <strong>Direct PO Justification:</strong> {po.direct_po_reason}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleReject} className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-800">Reject {rejectTarget.po_number}</h3>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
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
