import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Sparkles, AlertTriangle, PackageCheck, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import PromoteMaterialModal from '../../components/PromoteMaterialModal';
import { useErp } from '../../context/ErpContext';
import { getPOById } from '../../services/repositories/poRepo';
import {
  createGrn,
  getReceivablePOs,
  previewInternalBatchNumber,
} from '../../services/repositories/grnQcRepo';
import { formatCurrency } from '../../utils/formatters';

export default function CreateGrnPage() {
  const [searchParams] = useSearchParams();
  const initialPoId = searchParams.get('poId') || '';
  const navigate = useNavigate();
  const { db } = useErp();

  const receivablePos = getReceivablePOs();
  const buildPoState = (poId) => {
    if (!poId) return { headerPatch: null, lines: [] };
    const po = getPOById(poId);
    if (!po) return { headerPatch: null, lines: [] };
    return {
      headerPatch: {
        po_id: po.id,
        po_number: po.po_number,
        vendor_id: po.vendor_id,
        name: po.name,
        address: po.address,
        gstin: po.gstin,
        purchase_type: po.purchase_type,
        state: po.state,
        state_code: po.state_code,
        transportation_mode: po.transportation_mode || 'Road Transport',
        vehicle_number: po.vehicle_number || '',
      },
      lines: po.items
        .filter((it) => it.pending_qty > 0)
        .map((it) => ({
          po_item_id: it.id,
          item_mode: it.item_mode || 'catalog',
          provisional_code: it.provisional_code || '',
          promotion_status: it.promotion_status,
          material_id: it.material_id,
          material_name: it.material_name,
          material_type: it.material_type,
          material_group_id: it.material_group_id,
          rm_group_id: it.rm_group_id,
          grade: it.grade || '',
          hsn_code: it.hsn_code || '',
          unit: it.unit || '',
          expense_head: it.expense_head || '',
          ordered_quantity: it.quantity,
          already_received: it.already_received,
          pending_qty: it.pending_qty,
          received_quantity: it.promotion_status === 'pending_promotion' ? 0 : it.pending_qty,
          rate: it.rate,
          discount_percent: it.discount_percent || 0,
          cgst_percent: it.cgst_percent || 0,
          sgst_percent: it.sgst_percent || 0,
          igst_percent: it.igst_percent || 0,
          supplier_batch_number: '',
          number_of_bags: '',
          kgs_per_bag: '',
          total_kg: '',
        })),
    };
  };

  const [selectedPoId, setSelectedPoId] = useState(initialPoId);
  const [header, setHeader] = useState(() => {
    const base = {
      grn_date: new Date().toISOString().split('T')[0],
      invoice_number: '',
      invoice_date: '',
      challan_number: '',
      challan_date: '',
      transportation_mode: 'Road Transport',
      vehicle_number: '',
      location_id: String(db.locations?.[0]?.id || ''),
      remarks: '',
    };
    const init = buildPoState(initialPoId);
    return init.headerPatch ? { ...base, ...init.headerPatch } : base;
  });
  const [lines, setLines] = useState(() => buildPoState(initialPoId).lines);
  const [promoteTarget, setPromoteTarget] = useState(null);

  const loadPoLines = (poId) => {
    const next = buildPoState(poId);
    if (next.headerPatch) {
      setHeader((prev) => ({ ...prev, ...next.headerPatch }));
    }
    setLines(next.lines);
  };

  const pendingPromoLines = lines.filter(
    (ln) => ln.item_mode === 'provisional_stock' && ln.promotion_status === 'pending_promotion'
  );

  const updateLine = (idx, field, val) => {
    setLines((prev) =>
      prev.map((ln, i) => {
        if (i !== idx) return ln;
        const next = { ...ln, [field]: val };
        if (field === 'number_of_bags' || field === 'kgs_per_bag') {
          const bags = Number(next.number_of_bags) || 0;
          const kgs = Number(next.kgs_per_bag) || 0;
          if (bags > 0 && kgs > 0) {
            const tot = +(bags * kgs).toFixed(4);
            next.total_kg = tot;
            next.received_quantity = Math.min(tot, ln.pending_qty);
          }
        }
        return next;
      })
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      const created = createGrn(header, lines);
      toast.success(`${created.grn_number} created — proceed to QC Inspection to release stock!`);
      navigate(`/store/qc?sourceType=grn&sourceId=${created.id}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Compute batch preview per line
  const batchPreviews = (() => {
    const seenCounts = {};
    return lines.map((ln) => {
      if (ln.item_mode === 'non_stock_expense') return 'EXPENSE';
      if (!ln.material_id) return 'PROMOTE FIRST';
      const offset = seenCounts[ln.material_id] || 0;
      seenCounts[ln.material_id] = offset + 1;
      return previewInternalBatchNumber(db, ln.material_id, offset);
    });
  })();

  return (
    <Layout
      title="Create Goods Receipt Note (GRN)"
      subtitle="Material Purchases only: select an Approved Goods PO, promote any Provisional items into Material Masters, capture bags & supplier batch, and generate SPIND internal batch numbers"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Select PO */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Approved / Partial Purchase Order *
              </label>
              <select
                value={selectedPoId}
                onChange={(e) => {
                  setSelectedPoId(e.target.value);
                  loadPoLines(e.target.value);
                }}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
              >
                <option value="">-- Choose Receivable PO --</option>
                {receivablePos.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} — {po.name} ({formatCurrency(po.total_amount)})
                    {po.pending_promotion_count > 0 ? ' [⚠ Provisional Item]' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GRN Date *</label>
              <input
                type="date"
                value={header.grn_date}
                onChange={(e) => setHeader({ ...header, grn_date: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Store Location *</label>
              <select value={header.location_id} onChange={(e) => setHeader({ ...header, location_id: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" required>
                {(db.locations || []).map((l) => <option key={l.id} value={l.id}>{l.location_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Invoice No.</label>
              <input value={header.invoice_number} onChange={(e) => setHeader({ ...header, invoice_number: e.target.value })} placeholder="INV-..." className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Challan No.</label>
              <input value={header.challan_number} onChange={(e) => setHeader({ ...header, challan_number: e.target.value })} placeholder="DC-..." className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle No.</label>
              <input value={header.vehicle_number} onChange={(e) => setHeader({ ...header, vehicle_number: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
              <input value={header.remarks} onChange={(e) => setHeader({ ...header, remarks: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
          </div>
        </div>

        {/* Pre-GRN Master Promotion Gate Warning */}
        {pendingPromoLines.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-amber-950 text-sm">
                  Pre-GRN Master Promotion Gate Active ({pendingPromoLines.length} item)
                </div>
                <p className="text-xs text-amber-900 mt-0.5">
                  ERP control: Provisional stockable items cannot be received into inventory until promoted to an official SPIND Material Master (or mapped to an existing SKU). Click <strong>Promote / Map to Master</strong> on the highlighted row below.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Receiving Lines */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-800 text-sm">
            Items Pending Receipt ({lines.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#043464] text-white uppercase">
                <tr>
                  <th className="px-3 py-3">Material &amp; Master Status</th>
                  <th className="px-3 py-3 text-right">Ordered</th>
                  <th className="px-3 py-3 text-right">Pending</th>
                  <th className="px-3 py-3">Bags × Kg/Bag</th>
                  <th className="px-3 py-3">Receiving Now *</th>
                  <th className="px-3 py-3">Supplier Batch</th>
                  <th className="px-3 py-3">Internal Batch Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Select an Approved Material Purchase Order above to load pending items. (Service POs skip GRN and go directly to Vendor Bills.)
                    </td>
                  </tr>
                ) : (
                  lines.map((ln, idx) => {
                    const needsPromo = ln.item_mode === 'provisional_stock' && ln.promotion_status === 'pending_promotion';
                    return (
                      <tr key={ln.po_item_id || idx} className={needsPromo ? 'bg-amber-50/60' : ''}>
                        <td className="px-3 py-3 min-w-[240px]">
                          <div className="font-semibold text-slate-800">
                            {ln.material_name} {ln.grade ? `(${ln.grade})` : ''}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <StatusBadge status={ln.promotion_status} />
                            {needsPromo && (
                              <button
                                type="button"
                                onClick={() => setPromoteTarget(ln)}
                                className="px-2.5 py-1 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                              >
                                <Sparkles className="w-3 h-3" /> Promote / Map to Master
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right">{ln.ordered_quantity} {ln.unit}</td>
                        <td className="px-3 py-3 text-right font-bold text-[#043464]">{ln.pending_qty} {ln.unit}</td>
                        <td className="px-3 py-3">
                          {ln.item_mode === 'non_stock_expense' ? (
                            <span className="text-slate-400 italic">Expense</span>
                          ) : (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                placeholder="Bags"
                                disabled={needsPromo}
                                value={ln.number_of_bags}
                                onChange={(e) => updateLine(idx, 'number_of_bags', e.target.value)}
                                className="w-16 border border-slate-300 rounded px-2 py-1 disabled:bg-slate-100"
                              />
                              <span>×</span>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Kg"
                                disabled={needsPromo}
                                value={ln.kgs_per_bag}
                                onChange={(e) => updateLine(idx, 'kgs_per_bag', e.target.value)}
                                className="w-16 border border-slate-300 rounded px-2 py-1 disabled:bg-slate-100"
                              />
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {needsPromo ? (
                            <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                              <Lock className="w-3.5 h-3.5" /> Locked until promoted
                            </span>
                          ) : (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                step="0.01"
                                max={ln.pending_qty}
                                value={ln.received_quantity}
                                onChange={(e) => updateLine(idx, 'received_quantity', e.target.value)}
                                className="w-24 border border-slate-300 rounded px-2 py-1 font-bold text-emerald-700 text-right"
                              />
                              <span className="text-slate-500">{ln.unit}</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <input
                            value={ln.supplier_batch_number}
                            disabled={needsPromo || ln.item_mode === 'non_stock_expense'}
                            onChange={(e) => updateLine(idx, 'supplier_batch_number', e.target.value)}
                            placeholder="Lot / Batch"
                            className="w-28 border border-slate-300 rounded px-2 py-1 font-mono disabled:bg-slate-100"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-mono font-bold text-[#043464]">{batchPreviews[idx]}</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-5 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
            <button type="button" onClick={() => navigate('/store/grn')} className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedPoId || lines.length === 0}
              className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <PackageCheck className="w-4 h-4" /> Confirm GRN &amp; Proceed to QC
            </button>
          </div>
        </div>
      </form>

      {promoteTarget && (
        <PromoteMaterialModal
          provisionalItem={promoteTarget}
          onClose={() => setPromoteTarget(null)}
          onSuccess={() => loadPoLines(selectedPoId)}
        />
      )}
    </Layout>
  );
}
