import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FlaskConical, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import { useErp } from '../../context/ErpContext';
import {
  createQcDocument,
  getAllQcs,
  getPendingQcDocuments,
} from '../../services/repositories/grnQcRepo';
import { formatDate } from '../../utils/formatters';

export default function QcInspectionPage() {
  useErp();
  const [searchParams] = useSearchParams();
  const qType = searchParams.get('sourceType');
  const qId = searchParams.get('sourceId');

  const pendingDocs = getPendingQcDocuments();
  const qcs = getAllQcs();

  const [selectedKey, setSelectedKey] = useState(
    qType && qId ? `${qType}:${qId}` : pendingDocs[0] ? `${pendingDocs[0].source_type}:${pendingDocs[0].source_id}` : ''
  );
  const activeDoc = pendingDocs.find((d) => `${d.source_type}:${d.source_id}` === selectedKey) || pendingDocs[0] || null;
  const [qcDate, setQcDate] = useState(new Date().toISOString().split('T')[0]);
  const [remarks, setRemarks] = useState('');

  const buildInspectItems = (doc) =>
    doc
      ? doc.pending_items.map((it) => ({
          ...it,
          approved_now: it.pending_qc_quantity,
          rejected_now: 0,
          rejection_type: 'reject',
          qc_remarks: '',
        }))
      : [];

  const [inspectItems, setInspectItems] = useState(() => buildInspectItems(activeDoc));

  const updateQcItem = (idx, field, val) => {
    setInspectItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it };
        if (field === 'approved_now' || field === 'rejected_now') {
          const pending = Number(it.pending_qc_quantity);
          let num = Math.max(0, Number(val) || 0);
          if (num > pending) num = pending;
          next[field] = num;
          if (field === 'approved_now') next.rejected_now = +(pending - num).toFixed(4);
          else next.approved_now = +(pending - num).toFixed(4);
        } else {
          next[field] = val;
        }
        return next;
      })
    );
  };

  const handleSubmitQc = (e) => {
    e.preventDefault();
    if (!activeDoc) return;
    try {
      const created = createQcDocument({
        sourceType: activeDoc.source_type,
        sourceId: activeDoc.source_id,
        qcDate,
        remarks,
        items: inspectItems,
      });
      toast.success(`${created.qc_number} saved — approved quantities credited to Stock Book!`);
      setRemarks('');
      const remaining = getPendingQcDocuments();
      const nextDoc = remaining[0] || null;
      setSelectedKey(nextDoc ? `${nextDoc.source_type}:${nextDoc.source_id}` : '');
      setInspectItems(buildInspectItems(nextDoc));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const historyColumns = [
    {
      key: 'qc_number',
      label: 'QC Number',
      minWidth: '130px',
      render: (r) => <span className="font-mono font-bold text-xs text-[#043464]">{r.qc_number}</span>,
    },
    {
      key: 'qc_date',
      label: 'Date',
      minWidth: '100px',
      render: (r) => formatDate(r.qc_date),
    },
    {
      key: 'source',
      label: 'Source Doc',
      minWidth: '140px',
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-indigo-700">
          {r.grn_number || r.ma_number}
        </span>
      ),
    },
    {
      key: 'items',
      label: 'Inspection Summary',
      minWidth: '280px',
      render: (r) => (
        <div className="space-y-1 text-xs">
          {r.items.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-800">{it.material_name}</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                +{it.approved_quantity} Approved
              </span>
              {it.rejected_quantity > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold">
                  {it.rejected_quantity} Rejected ({it.rejection_type})
                </span>
              )}
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'remarks',
      label: 'Remarks',
      minWidth: '160px',
      render: (r) => <span className="text-xs text-slate-600">{r.remarks || '—'}</span>,
    },
  ];

  return (
    <Layout
      title="Quality Control (QC) Inspection"
      subtitle="Approve incoming GRN / Material Add lots into Stock Status & Stock Book, or mark Reject / Replace (Replace re-opens PO pending qty)"
    >
      <div className="space-y-6">
        {/* Pending QC Queue */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-[#043464] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="font-bold text-sm flex items-center gap-2">
              <FlaskConical className="w-4 h-4" /> Pending QC Inspection ({pendingDocs.length})
            </div>
            {pendingDocs.length > 0 && (
              <select
                value={activeDoc ? `${activeDoc.source_type}:${activeDoc.source_id}` : ''}
                onChange={(e) => {
                  const key = e.target.value;
                  setSelectedKey(key);
                  const found = pendingDocs.find((d) => `${d.source_type}:${d.source_id}` === key) || null;
                  setInspectItems(buildInspectItems(found));
                }}
                className="bg-white text-slate-900 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                {pendingDocs.map((d) => (
                  <option key={`${d.source_type}:${d.source_id}`} value={`${d.source_type}:${d.source_id}`}>
                    {d.doc_number} — {d.party} ({d.pending_items.length} line)
                  </option>
                ))}
              </select>
            )}
          </div>

          {!activeDoc ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              All GRNs and Material Adds have completed Quality Control inspection.
            </div>
          ) : (
            <form onSubmit={handleSubmitQc} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Source Document</label>
                  <input readOnly value={`${activeDoc.doc_number} (${activeDoc.party})`} className="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 font-semibold" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">QC Date *</label>
                  <input type="date" value={qcDate} onChange={(e) => setQcDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">QC Overall Remarks</label>
                  <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Lab / visual check notes..." className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Material &amp; Batch</th>
                      <th className="px-3 py-2.5 text-right">Pending QC</th>
                      <th className="px-3 py-2.5">Approved Qty</th>
                      <th className="px-3 py-2.5">Rejected Qty</th>
                      <th className="px-3 py-2.5">Rejection Action</th>
                      <th className="px-3 py-2.5">Line Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inspectItems.map((it, idx) => (
                      <tr key={it.grn_item_id || it.ma_item_id || idx}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-800">{it.material_name} {it.grade ? `(${it.grade})` : ''}</div>
                          <div className="font-mono text-[11px] text-[#043464]">Batch: {it.internal_batch_number || '—'}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold">{it.pending_qc_quantity} {it.unit}</td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            step="0.01"
                            value={it.approved_now}
                            onChange={(e) => updateQcItem(idx, 'approved_now', e.target.value)}
                            className="w-24 border border-emerald-300 bg-emerald-50/40 rounded px-2 py-1 font-bold text-emerald-700 text-right"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            step="0.01"
                            value={it.rejected_now}
                            onChange={(e) => updateQcItem(idx, 'rejected_now', e.target.value)}
                            className="w-24 border border-rose-300 bg-rose-50/40 rounded px-2 py-1 font-bold text-rose-700 text-right"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={it.rejection_type}
                            disabled={Number(it.rejected_now) <= 0}
                            onChange={(e) => updateQcItem(idx, 'rejection_type', e.target.value)}
                            className="border border-slate-300 rounded px-2 py-1 disabled:opacity-40"
                          >
                            <option value="reject">Final Reject (Close)</option>
                            <option value="replace">Vendor Replace (Re-open PO Qty)</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            value={it.qc_remarks}
                            onChange={(e) => updateQcItem(idx, 'qc_remarks', e.target.value)}
                            placeholder="Test notes..."
                            className="w-36 border border-slate-300 rounded px-2 py-1"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Post QC &amp; Credit Approved Stock
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Completed QC History */}
        <div>
          <h2 className="font-bold text-[#043464] text-base mb-3">QC Inspection History</h2>
          <DataTable columns={historyColumns} data={qcs} searchPlaceholder="Search QC number, GRN, material..." />
        </div>
      </div>
    </Layout>
  );
}
