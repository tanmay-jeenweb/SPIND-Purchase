import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Award,
  ShoppingCart,
  Save,
  Trophy,
  Sparkles,
  AlertTriangle,
  ClipboardList,
  ArrowRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import PromoteMaterialModal from '../../components/PromoteMaterialModal';
import { useErp } from '../../context/ErpContext';
import { getConvertiblePRs } from '../../services/repositories/prRepo';
import {
  getAllRfqs,
  createRfqFromPr,
  updateRfqQuotes,
  awardRfqVendor,
} from '../../services/repositories/rfqRepo';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function RfqPage() {
  const [searchParams] = useSearchParams();
  const initialPrId = searchParams.get('prId') || '';
  const navigate = useNavigate();
  const { db } = useErp();

  const convertiblePrs = getConvertiblePRs();
  const rfqs = getAllRfqs();

  const [selectedPrId, setSelectedPrId] = useState(
    initialPrId || (convertiblePrs[0]?.id ? String(convertiblePrs[0].id) : '')
  );
  const [selectedVendorIds, setSelectedVendorIds] = useState([]);
  const [dueDate, setDueDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [promoteLine, setPromoteLine] = useState(null);

  const [activeRfqId, setActiveRfqId] = useState(rfqs[0]?.id || null);
  const activeRfq = rfqs.find((r) => r.id === activeRfqId) || rfqs[0] || null;
  const [quotesDraft, setQuotesDraft] = useState(() =>
    rfqs[0] ? structuredClone(rfqs[0].quotes || []) : []
  );

  const selectedPrObj = convertiblePrs.find((p) => p.id === Number(selectedPrId)) || null;

  const selectRfq = (rfq) => {
    setActiveRfqId(rfq?.id || null);
    setQuotesDraft(rfq ? structuredClone(rfq.quotes || []) : []);
  };

  const toggleVendor = (vid) => {
    setSelectedVendorIds((prev) =>
      prev.includes(vid) ? prev.filter((x) => x !== vid) : [...prev, vid]
    );
  };

  const handleFloatRfq = (e) => {
    e.preventDefault();
    try {
      const created = createRfqFromPr({
        prId: selectedPrId,
        vendorIds: selectedVendorIds,
        dueDate,
        remarks,
      });
      toast.success(`Floated ${created.rfq_number}`);
      setActiveRfqId(created.id);
      setQuotesDraft(structuredClone(created.quotes || []));
      setSelectedVendorIds([]);
      setRemarks('');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const updateQuoteCell = (vendorIdx, lineIdx, field, val) => {
    setQuotesDraft((prev) => {
      const next = structuredClone(prev);
      next[vendorIdx].line_quotes[lineIdx][field] = Number(val) || 0;
      return next;
    });
  };

  const calcQuoteGrandTotal = (quote) => {
    if (!activeRfq) return 0;
    const linesSum = activeRfq.lines.reduce((sum, ln, li) => {
      const lq = quote.line_quotes[li] || {};
      const base = Number(ln.qty) * Number(lq.rate || 0);
      const taxable = base - (base * Number(lq.discount_percent || 0)) / 100;
      const tax = (taxable * Number(lq.gst_percent || 0)) / 100;
      return sum + taxable + tax;
    }, 0);
    return +(linesSum + Number(quote.freight || 0)).toFixed(2);
  };

  const l1VendorId = (() => {
    if (!quotesDraft.length) return null;
    let best = null;
    let bestAmt = Infinity;
    quotesDraft.forEach((q) => {
      const tot = calcQuoteGrandTotal(q);
      if (tot > 0 && tot < bestAmt) {
        bestAmt = tot;
        best = q.vendor_id;
      }
    });
    return best;
  })();

  return (
    <Layout
      title="RFQ & Vendor Quotation Comparison"
      subtitle="Select an Approved PR, float RFQ to 2+ vendors, enter vendor quotes, add any unlisted material to SPIND Master, and convert Awarded Quotation → PO"
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Float New RFQ + Existing RFQs */}
        <div className="space-y-6">
          <form onSubmit={handleFloatRfq} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4 text-sm">
            <h2 className="font-bold text-[#043464] flex items-center gap-2">
              <Plus className="w-4 h-4" /> Float RFQ from Approved PR
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Approved PR ({convertiblePrs.length} available) *
              </label>
              <select
                value={selectedPrId}
                onChange={(e) => setSelectedPrId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              >
                <option value="">-- Select Approved PR --</option>
                {convertiblePrs.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.pr_number} — {pr.department} ({pr.open_items.length} item{pr.open_items.length > 1 ? 's' : ''})
                  </option>
                ))}
              </select>
            </div>

            {selectedPrObj && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <div className="font-bold text-[#043464]">
                  {selectedPrObj.pr_number} Items ({selectedPrObj.open_items.length}):
                </div>
                {selectedPrObj.open_items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between gap-2 text-slate-700">
                    <span className="truncate">
                      • {it.material_name}
                      {it.provisional_code && (
                        <span className="ml-1 font-mono text-[10px] px-1 rounded bg-amber-100 text-amber-900">
                          {it.provisional_code}
                        </span>
                      )}
                    </span>
                    <span className="font-semibold shrink-0">{it.remaining_qty} {it.unit}</span>
                  </div>
                ))}
                {selectedPrObj.remarks && (
                  <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                    Reason: {selectedPrObj.remarks}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Vendors (min 2) *
              </label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto border border-slate-200 rounded-lg p-2.5 bg-slate-50">
                {(db.vendors || []).map((v) => (
                  <label key={v.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedVendorIds.includes(v.id)}
                      onChange={() => toggleVendor(v.id)}
                    />
                    <span className="font-medium text-slate-800">{v.vendor_name}</span>
                    <span className="text-slate-400">({v.state})</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quote Due Date</label>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs" />
              </div>
            </div>

            <button
              type="submit"
              disabled={convertiblePrs.length === 0}
              className="w-full py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white font-semibold cursor-pointer disabled:opacity-40"
            >
              Float RFQ
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-xs uppercase text-slate-600">
              Existing RFQs ({rfqs.length})
            </div>
            <div className="divide-y divide-slate-100">
              {rfqs.length === 0 ? (
                <p className="p-4 text-xs text-slate-500 text-center">No RFQs floated yet.</p>
              ) : (
                rfqs.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selectRfq(r)}
                    className={`w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                      activeRfq?.id === r.id ? 'bg-indigo-50/70 border-l-4 border-[#043464]' : ''
                    }`}
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-[#043464]">{r.rfq_number}</div>
                      <div className="text-xs text-slate-500">PR: {r.pr_number} • {formatDate(r.rfq_date)}</div>
                    </div>
                    <StatusBadge status={r.status} />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Approved PRs List + Active RFQ Matrix */}
        <div className="lg:col-span-2 space-y-6">
          {/* Visible Approved PRs Ready for Quotation */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-[#043464] text-sm flex items-center gap-2">
                <ClipboardList className="w-4 h-4" /> Approved PRs Ready for Quotation ({convertiblePrs.length})
              </h2>
              <span className="text-xs text-slate-500">Click Select to float an RFQ</span>
            </div>
            {convertiblePrs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No Approved PRs pending quotation/order. Approve a PR in Purchase → PR Approvals first.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {convertiblePrs.map((pr) => {
                  const linkedRfqs = rfqs.filter((r) => r.pr_id === pr.id);
                  const isSelected = Number(selectedPrId) === pr.id;
                  return (
                    <div
                      key={pr.id}
                      className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                        isSelected ? 'bg-indigo-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="space-y-1 flex-1 min-w-[240px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#043464]">{pr.pr_number}</span>
                          <StatusBadge status={pr.status} />
                          <span className="text-xs font-semibold text-slate-700">{pr.department}</span>
                          {linkedRfqs.map((lr) => (
                            <button
                              key={lr.id}
                              type="button"
                              onClick={() => selectRfq(lr)}
                              className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-100 text-[#043464] hover:bg-indigo-200 font-semibold cursor-pointer"
                            >
                              {lr.rfq_number} ({lr.status})
                            </button>
                          ))}
                        </div>
                        <div className="text-xs text-slate-600">
                          {pr.open_items.map((it) => `${it.material_name} (${it.remaining_qty} ${it.unit || 'qty'})`).join(' • ')}
                        </div>
                        {pr.remarks && (
                          <div className="text-[11px] text-slate-500">Reason: {pr.remarks}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPrId(String(pr.id))}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0 ${
                          isSelected
                            ? 'bg-[#043464] text-white'
                            : 'border border-[#043464]/30 text-[#043464] hover:bg-[#043464] hover:text-white'
                        }`}
                      >
                        {isSelected ? 'Selected for RFQ' : 'Select for RFQ'} <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!activeRfq ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
              Select an Approved PR on the left, check at least 2 vendors, and click <strong>Float RFQ</strong> to compare vendor quotations.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 bg-[#043464] text-white flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-indigo-200">Quote Comparison Matrix • Source {activeRfq.pr_number}</div>
                  <h3 className="font-bold text-base">{activeRfq.rfq_number}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={activeRfq.status} />
                  {activeRfq.status === 'awarded' && (() => {
                    const hasUnpromoted = activeRfq.lines.some(
                      (l) => l.item_mode === 'provisional_stock' && !l.material_id
                    );
                    return (
                      <button
                        type="button"
                        disabled={hasUnpromoted}
                        onClick={() => navigate(`/purchase/orders/new?rfqId=${activeRfq.id}`)}
                        title={hasUnpromoted ? 'Add unlisted material to Master before creating PO' : ''}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" /> Convert Awarded RFQ → PO
                      </button>
                    );
                  })()}
                </div>
              </div>

              {activeRfq.lines.some((l) => l.item_mode === 'provisional_stock' && !l.material_id) && (
                <div className="mx-5 mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Unlisted Material Gate (Pre-PO):</strong> This quotation contains unlisted material(s) not yet in SPIND Material Master. Click <strong>Add to Material Master</strong> on the item row below before generating the Purchase Order.
                  </div>
                </div>
              )}

              <div className="p-5 space-y-5 overflow-x-auto">
                <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="p-3 min-w-[200px]">PR Item</th>
                      <th className="p-3 text-right">Qty</th>
                      {quotesDraft.map((q) => (
                        <th key={q.vendor_id} className="p-3 min-w-[190px] border-l border-slate-200">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-[#043464]">{q.vendor_name}</span>
                            {l1VendorId === q.vendor_id && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center gap-0.5">
                                <Trophy className="w-3 h-3" /> L1
                              </span>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeRfq.lines.map((ln, li) => (
                      <tr key={ln.pr_item_id}>
                        <td className="p-3">
                          <div className="font-semibold text-slate-800">{ln.material_name}</div>
                          <div className="text-slate-500">{ln.material_type || 'Pending Master Config'} {ln.grade ? `• ${ln.grade}` : ''}</div>
                          {ln.item_mode === 'provisional_stock' && !ln.material_id && (
                            <button
                              type="button"
                              onClick={() => setPromoteLine(ln)}
                              className="mt-1.5 px-2.5 py-1 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" /> Add to Material Master
                            </button>
                          )}
                        </td>
                        <td className="p-3 text-right font-semibold">{ln.qty} {ln.unit || 'TBD'}</td>
                        {quotesDraft.map((q, vi) => {
                          const lq = q.line_quotes[li] || {};
                          return (
                            <td key={q.vendor_id} className="p-3 border-l border-slate-200 space-y-1.5">
                              <div className="flex items-center gap-1">
                                <span className="text-slate-500 w-10">Rate ₹</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={lq.rate ?? 0}
                                  onChange={(e) => updateQuoteCell(vi, li, 'rate', e.target.value)}
                                  className="w-24 border border-slate-300 rounded px-2 py-1 font-semibold text-right"
                                />
                              </div>
                              <div className="flex items-center gap-2 text-[11px]">
                                <label className="flex items-center gap-1">
                                  Disc%
                                  <input
                                    type="number"
                                    value={lq.discount_percent ?? 0}
                                    onChange={(e) => updateQuoteCell(vi, li, 'discount_percent', e.target.value)}
                                    className="w-12 border border-slate-300 rounded px-1 py-0.5 text-right"
                                  />
                                </label>
                                <label className="flex items-center gap-1">
                                  GST%
                                  <input
                                    type="number"
                                    value={lq.gst_percent ?? 18}
                                    onChange={(e) => updateQuoteCell(vi, li, 'gst_percent', e.target.value)}
                                    className="w-12 border border-slate-300 rounded px-1 py-0.5 text-right"
                                  />
                                </label>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={2} className="p-3 text-right text-slate-700">Total Landed Cost (incl. GST)</td>
                      {quotesDraft.map((q) => (
                        <td key={q.vendor_id} className="p-3 border-l border-slate-200 text-sm text-[#043464] tabular-nums">
                          <div>{formatCurrency(calcQuoteGrandTotal(q))}</div>
                          <div className="mt-2">
                            {q.is_awarded ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">
                                <Award className="w-3.5 h-3.5" /> Awarded
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  updateRfqQuotes(activeRfq.id, quotesDraft);
                                  awardRfqVendor(activeRfq.id, q.vendor_id);
                                  toast.success(`Awarded ${activeRfq.rfq_number} to ${q.vendor_name}`);
                                }}
                                className="px-2.5 py-1 rounded bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold cursor-pointer"
                              >
                                Award Vendor
                              </button>
                            )}
                          </div>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      updateRfqQuotes(activeRfq.id, quotesDraft);
                      toast.success('Quotes saved');
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Quotes
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {promoteLine && (
        <PromoteMaterialModal
          provisionalItem={promoteLine}
          onClose={() => setPromoteLine(null)}
        />
      )}
    </Layout>
  );
}
