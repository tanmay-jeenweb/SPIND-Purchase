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
  Lock,
  UserPlus,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import PromoteMaterialModal from '../../components/PromoteMaterialModal';
import PromoteServiceModal from '../../components/PromoteServiceModal';
import PromoteVendorModal from '../../components/PromoteVendorModal';
import { BILLING_SCHEDULES } from '../../data/seedData';
import { useErp } from '../../context/ErpContext';
import { getConvertiblePRs } from '../../services/repositories/prRepo';
import { findSimilarVendors } from '../../services/repositories/masterRepo';
import {
  getAllRfqs,
  createRfqFromPr,
  updateRfqQuotes,
  awardRfqVendor,
  addUnlistedVendorToRfq,
} from '../../services/repositories/rfqRepo';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function RfqPage() {
  const [searchParams] = useSearchParams();
  const initialPrId = searchParams.get('prId') || '';
  const navigate = useNavigate();
  const { db, currentRoleId } = useErp();

  const convertiblePrs = getConvertiblePRs();
  const rfqs = getAllRfqs();
  const approvedVendors = (db.vendors || []).filter(
    (v) => v.active !== false && v.vendor_status !== 'Not Approved'
  );

  const [selectedPrId, setSelectedPrId] = useState(
    initialPrId || (convertiblePrs[0]?.id ? String(convertiblePrs[0].id) : '')
  );
  const [selectedVendorIds, setSelectedVendorIds] = useState([]);
  const [othersEnabled, setOthersEnabled] = useState(false);
  const [unlistedVendors, setUnlistedVendors] = useState([]);
  const [othersDraft, setOthersDraft] = useState({
    vendor_name: '',
    contact_name: '',
    contact_phone: '',
    contact_email: '',
    state: 'Gujarat',
  });
  const [dueDate, setDueDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [promoteLine, setPromoteLine] = useState(null);
  const [promoteServiceLine, setPromoteServiceLine] = useState(null);
  const [promoteVendorTarget, setPromoteVendorTarget] = useState(null);
  const [lateBidderOpen, setLateBidderOpen] = useState(false);
  const [lateBidderDraft, setLateBidderDraft] = useState({
    vendor_name: '',
    contact_name: '',
    contact_phone: '',
    contact_email: '',
    state: 'Gujarat',
  });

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

  const similarForOthers = othersEnabled
    ? findSimilarVendors(othersDraft.vendor_name, othersDraft.contact_phone)
    : [];

  const handleAddUnlistedToDraft = () => {
    if (!othersDraft.vendor_name.trim()) {
      toast.error('Enter the unlisted Vendor Name.');
      return;
    }
    if (!othersDraft.contact_phone.trim() && !othersDraft.contact_email.trim()) {
      toast.error('Enter Contact Phone or Email for the unlisted vendor.');
      return;
    }
    setUnlistedVendors((prev) => [...prev, { ...othersDraft, _tmpId: Date.now() + Math.random() }]);
    setOthersDraft({ vendor_name: '', contact_name: '', contact_phone: '', contact_email: '', state: 'Gujarat' });
  };

  const handleFloatRfq = (e) => {
    e.preventDefault();
    try {
      const finalUnlisted = [...unlistedVendors];
      if (
        othersEnabled &&
        othersDraft.vendor_name.trim() &&
        (othersDraft.contact_phone.trim() || othersDraft.contact_email.trim())
      ) {
        finalUnlisted.push({ ...othersDraft });
      }
      const created = createRfqFromPr({
        prId: selectedPrId,
        vendorIds: selectedVendorIds,
        unlistedVendors: finalUnlisted,
        dueDate,
        remarks,
      });
      toast.success(`Floated ${created.rfq_number}`);
      setActiveRfqId(created.id);
      setQuotesDraft(structuredClone(created.quotes || []));
      setSelectedVendorIds([]);
      setUnlistedVendors([]);
      setOthersEnabled(false);
      setOthersDraft({ vendor_name: '', contact_name: '', contact_phone: '', contact_email: '', state: 'Gujarat' });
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

  const patchQuoteLine = (vendorIdx, lineIdx, patch) => {
    setQuotesDraft((prev) => {
      const next = structuredClone(prev);
      next[vendorIdx].line_quotes[lineIdx] = {
        ...next[vendorIdx].line_quotes[lineIdx],
        ...patch,
      };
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

  const l1QuoteId = (() => {
    if (!quotesDraft.length) return null;
    let best = null;
    let bestAmt = Infinity;
    quotesDraft.forEach((q) => {
      const tot = calcQuoteGrandTotal(q);
      if (tot > 0 && tot < bestAmt) {
        bestAmt = tot;
        best = q.id;
      }
    });
    return best;
  })();

  const handleAddLateUnlistedBidder = (e) => {
    e.preventDefault();
    if (!activeRfq) return;
    try {
      const res = addUnlistedVendorToRfq(activeRfq.id, lateBidderDraft);
      setQuotesDraft((prev) => [...prev, structuredClone(res.newQuote)]);
      setLateBidderDraft({ vendor_name: '', contact_name: '', contact_phone: '', contact_email: '', state: 'Gujarat' });
      setLateBidderOpen(false);
      toast.success(`Added ${res.newQuote.provisional_vendor_code} (${res.newQuote.vendor_name}) to ${activeRfq.rfq_number}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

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
                    <span className="font-semibold shrink-0">
                      {selectedPrObj.pr_category === 'service'
                        ? (it.service_type || 'Service')
                        : `${it.remaining_qty} ${it.unit}`}
                    </span>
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
              <div className="space-y-1.5 max-h-44 overflow-y-auto border border-slate-200 rounded-lg p-2.5 bg-slate-50">
                {approvedVendors.map((v) => (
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
                <label className="flex items-center gap-2 text-xs cursor-pointer pt-1.5 mt-1.5 border-t border-slate-200 text-amber-900 font-semibold">
                  <input
                    type="checkbox"
                    checked={othersEnabled}
                    onChange={(e) => setOthersEnabled(e.target.checked)}
                  />
                  <span>Others (Unlisted Interested Vendor)</span>
                </label>
              </div>

              {othersEnabled && (
                <div className="mt-2.5 p-3 rounded-lg bg-amber-50/80 border border-amber-200 space-y-2 text-xs">
                  <div className="font-bold text-amber-900">
                    Add Unlisted Vendor (Minimal Quote Details)
                  </div>
                  <p className="text-[11px] text-amber-800">
                    Only basic contact details are needed to float &amp; compare quotes. Official Vendor Master entry is required before awarding.
                  </p>
                  <input
                    value={othersDraft.vendor_name}
                    onChange={(e) => setOthersDraft({ ...othersDraft, vendor_name: e.target.value })}
                    placeholder="Vendor / Company Name *"
                    className="w-full border border-amber-300 bg-white rounded px-2.5 py-1.5"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={othersDraft.contact_name}
                      onChange={(e) => setOthersDraft({ ...othersDraft, contact_name: e.target.value })}
                      placeholder="Contact Person"
                      className="w-full border border-amber-300 bg-white rounded px-2.5 py-1.5"
                    />
                    <input
                      value={othersDraft.contact_phone}
                      onChange={(e) => setOthersDraft({ ...othersDraft, contact_phone: e.target.value })}
                      placeholder="Phone / Mobile *"
                      className="w-full border border-amber-300 bg-white rounded px-2.5 py-1.5"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={othersDraft.contact_email}
                      onChange={(e) => setOthersDraft({ ...othersDraft, contact_email: e.target.value })}
                      placeholder="Email (optional)"
                      className="w-full border border-amber-300 bg-white rounded px-2.5 py-1.5"
                    />
                    <input
                      value={othersDraft.state}
                      onChange={(e) => setOthersDraft({ ...othersDraft, state: e.target.value })}
                      placeholder="State (e.g. Gujarat)"
                      className="w-full border border-amber-300 bg-white rounded px-2.5 py-1.5"
                    />
                  </div>

                  {similarForOthers.length > 0 && (
                    <div className="p-2 rounded bg-white border border-amber-300 text-[11px] text-amber-950 space-y-1">
                      <div className="font-bold">Already in Vendor Master? Click to select:</div>
                      <div className="flex flex-wrap gap-1">
                        {similarForOthers.map((sv) => (
                          <button
                            key={sv.id}
                            type="button"
                            onClick={() => {
                              if (!selectedVendorIds.includes(sv.id)) {
                                setSelectedVendorIds((p) => [...p, sv.id]);
                              }
                              setOthersDraft({ vendor_name: '', contact_name: '', contact_phone: '', contact_email: '', state: 'Gujarat' });
                              toast.success(`Selected existing vendor ${sv.vendor_code}`);
                            }}
                            className="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 font-semibold cursor-pointer"
                          >
                            {sv.vendor_code} — {sv.vendor_name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAddUnlistedToDraft}
                    className="w-full py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                  >
                    + Queue Unlisted Vendor ({unlistedVendors.length} queued)
                  </button>

                  {unlistedVendors.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {unlistedVendors.map((uv, i) => (
                        <div key={uv._tmpId || i} className="flex items-center justify-between bg-white px-2 py-1 rounded border border-amber-200">
                          <span className="truncate font-medium text-slate-800">
                            {uv.vendor_name} ({uv.contact_phone || uv.contact_email})
                          </span>
                          <button
                            type="button"
                            onClick={() => setUnlistedVendors((p) => p.filter((_, idx) => idx !== i))}
                            className="text-rose-500 hover:text-rose-700 cursor-pointer ml-2"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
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
                          {pr.pr_category === 'service' && (
                            <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">
                              SERVICE
                            </span>
                          )}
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
                          {pr.open_items
                            .map((it) =>
                              pr.pr_category === 'service'
                                ? `${it.material_name} (${it.service_type || 'Service'})`
                                : `${it.material_name} (${it.remaining_qty} ${it.unit || 'qty'})`
                            )
                            .join(' • ')}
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
                  <div className="text-xs text-indigo-200">
                    Quote Comparison Matrix • Source {activeRfq.pr_number} {activeRfq.rfq_category === 'service' ? '• SERVICE RFQ' : ''}
                  </div>
                  <h3 className="font-bold text-base flex items-center gap-2">
                    {activeRfq.rfq_number}
                    {activeRfq.rfq_category === 'service' && (
                      <span className="px-2 py-0.5 rounded bg-teal-400/20 border border-teal-300/40 text-teal-100 text-[11px] font-bold">
                        Service Procurement
                      </span>
                    )}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={activeRfq.status} />
                  {['open', 'compared'].includes(activeRfq.status) && (
                    <button
                      type="button"
                      onClick={() => setLateBidderOpen((v) => !v)}
                      className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> + Add Unlisted Bidder
                    </button>
                  )}
                  {activeRfq.status === 'awarded' && (() => {
                    const winner = activeRfq.quotes.find((q) => q.is_awarded);
                    const hasUnpromoted = activeRfq.lines.some((l, idx) => {
                      const lq = winner?.line_quotes?.[idx];
                      if (lq?.is_alternate) {
                        return !lq.alt_material_id;
                      }
                      if (l.item_mode === 'provisional_service' && !l.service_id) return true;
                      return l.item_mode === 'provisional_stock' && !l.material_id;
                    });
                    return (
                      <button
                        type="button"
                        disabled={hasUnpromoted}
                        onClick={() => navigate(`/purchase/orders/new?rfqId=${activeRfq.id}`)}
                        title={hasUnpromoted ? 'Add unlisted item/service to Master before creating PO' : ''}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        {activeRfq.rfq_category === 'service' ? 'Convert Awarded RFQ → Service PO' : 'Convert Awarded RFQ → PO'}
                      </button>
                    );
                  })()}
                </div>
              </div>

              {lateBidderOpen && (
                <form onSubmit={handleAddLateUnlistedBidder} className="mx-5 mt-4 p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs space-y-2">
                  <div className="flex items-center justify-between font-bold text-[#043464]">
                    <span>Add Late-Interested Unlisted Vendor to {activeRfq.rfq_number}</span>
                    <button type="button" onClick={() => setLateBidderOpen(false)} className="text-slate-500 hover:text-slate-800 cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      value={lateBidderDraft.vendor_name}
                      onChange={(e) => setLateBidderDraft({ ...lateBidderDraft, vendor_name: e.target.value })}
                      placeholder="Vendor Name *"
                      className="border border-slate-300 bg-white rounded px-2.5 py-1.5"
                      required
                    />
                    <input
                      value={lateBidderDraft.contact_name}
                      onChange={(e) => setLateBidderDraft({ ...lateBidderDraft, contact_name: e.target.value })}
                      placeholder="Contact Person"
                      className="border border-slate-300 bg-white rounded px-2.5 py-1.5"
                    />
                    <input
                      value={lateBidderDraft.contact_phone}
                      onChange={(e) => setLateBidderDraft({ ...lateBidderDraft, contact_phone: e.target.value })}
                      placeholder="Phone / Email *"
                      className="border border-slate-300 bg-white rounded px-2.5 py-1.5"
                      required
                    />
                    <button type="submit" className="px-3 py-1.5 rounded bg-[#043464] text-white font-semibold cursor-pointer">
                      Add Bidder Column
                    </button>
                  </div>
                </form>
              )}

              {activeRfq.quotes.some((q) => !q.vendor_id && q.vendor_promotion_status === 'pending_master') && (
                <div className="mx-5 mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Unlisted Vendor Gate (Pre-Award):</strong> This RFQ includes &quot;Others&quot; unlisted vendor(s) awaiting official registration in <strong>Vendor Master</strong>. You can enter &amp; compare all quotes now, but awarding an unlisted vendor is locked until Vendor Master entry is completed.
                  </div>
                </div>
              )}

              {activeRfq.rfq_category !== 'service' &&
                quotesDraft.some((q) =>
                  (q.line_quotes || []).some((lq) => lq.is_alternate && !lq.alt_material_id)
                ) && (
                <div className="mx-5 mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Alternate Material Gate (Pre-Award):</strong> Before awarding a vendor who specified an alternate material, select an existing SKU via <strong>From Master</strong> or click <strong>Add / Map in Master</strong> to register/map it in Material Master.
                  </div>
                </div>
              )}

              {(activeRfq.lines.some((l) => l.item_mode === 'provisional_stock' && !l.material_id) ||
                activeRfq.lines.some((l) => l.item_mode === 'provisional_service' && !l.service_id) ||
                activeRfq.quotes.some(
                  (q) => q.is_awarded && (q.line_quotes || []).some((lq) => lq.is_alternate && !lq.alt_material_id)
                )) && (
                <div className="mx-5 mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Unlisted Master Gate (Pre-PO):</strong> This quotation contains unlisted material/service item(s) not yet in SPIND Masters. Click <strong>Add to Master</strong> below before generating the Purchase / Service Order.
                  </div>
                </div>
              )}

              <div className="p-5 space-y-5 overflow-x-auto">
                <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="p-3 min-w-[200px]">{activeRfq.rfq_category === 'service' ? 'Service & Asset' : 'PR Item'}</th>
                      <th className="p-3 text-right">{activeRfq.rfq_category === 'service' ? 'Service Type' : 'Qty'}</th>
                      {quotesDraft.map((q) => {
                        const liveQ = activeRfq.quotes.find((aq) => aq.id === q.id) || q;
                        const isPendingMaster = !liveQ.vendor_id && liveQ.vendor_promotion_status === 'pending_master';
                        const hasAlternate = (q.line_quotes || []).some((lq) => lq.is_alternate);
                        return (
                          <th key={q.id} className="p-3 min-w-[230px] border-l border-slate-200">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-[#043464]">{liveQ.vendor_name}</span>
                              {l1QuoteId === q.id && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center gap-0.5">
                                  <Trophy className="w-3 h-3" /> L1
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {liveQ.provisional_vendor_code && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                                  {liveQ.provisional_vendor_code}
                                </span>
                              )}
                              {isPendingMaster && (
                                <span className="text-[10px] text-amber-700 font-medium">Pending Master</span>
                              )}
                              {activeRfq.rfq_category !== 'service' &&
                                hasAlternate && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                                  Alt Material
                                </span>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeRfq.lines.map((ln, li) => (
                      <tr key={ln.pr_item_id}>
                        <td className="p-3">
                          <div className="font-semibold text-slate-800">{ln.material_name}</div>
                          <div className="text-slate-500">{ln.material_type || 'Pending Master Config'} {ln.grade ? `• ${ln.grade}` : ''}</div>
                          {ln.asset_name && <div className="text-teal-700 font-medium">Asset: {ln.asset_name}</div>}
                          {ln.contract_start_date && ln.contract_end_date && (
                            <div className="text-[11px] text-slate-500">
                              AMC: {ln.contract_start_date} → {ln.contract_end_date} ({ln.visit_frequency})
                            </div>
                          )}
                          {ln.item_mode === 'provisional_stock' && !ln.material_id && (
                            <button
                              type="button"
                              onClick={() => setPromoteLine(ln)}
                              className="mt-1.5 px-2.5 py-1 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" /> Add to Material Master
                            </button>
                          )}
                          {ln.item_mode === 'provisional_service' && !ln.service_id && (
                            <button
                              type="button"
                              onClick={() => setPromoteServiceLine(ln)}
                              className="mt-1.5 px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" /> Add to Service Master
                            </button>
                          )}
                        </td>
                        <td className="p-3 text-right font-semibold">
                          {activeRfq.rfq_category === 'service'
                            ? `${ln.service_type || 'One-Time'}${ln.visit_frequency && ln.service_type === 'AMC' ? ` • ${ln.visit_frequency}` : ''}`
                            : `${ln.qty} ${ln.unit || 'TBD'}`}
                        </td>
                        {quotesDraft.map((q, vi) => {
                          const lq = q.line_quotes[li] || {};
                          const liveLq = (activeRfq.quotes.find((aq) => aq.id === q.id)?.line_quotes || [])[li] || lq;
                          const altSourceMode = lq.alt_source_mode === 'catalog' ? 'catalog' : 'unlisted';
                          const selectedAltMat = (db.materials || []).find(
                            (m) => m.id === Number(lq.alt_material_id)
                          );
                          const altRmGrades = (db.raw_materials || []).filter(
                            (r) => r.material_id === Number(lq.alt_material_id)
                          );
                          return (
                            <td key={q.id} className="p-3 border-l border-slate-200 space-y-2 align-top">
                              <div className="flex items-center gap-1">
                                <span className="text-slate-500 w-10">{activeRfq.rfq_category === 'service' ? 'Fee ₹' : 'Rate ₹'}</span>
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

                              {activeRfq.rfq_category !== 'service' && (
                                <>
                                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer pt-1 border-t border-slate-100">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(lq.is_alternate)}
                                      onChange={(e) =>
                                        patchQuoteLine(vi, li, {
                                          is_alternate: e.target.checked,
                                          alt_source_mode: lq.alt_source_mode || 'unlisted',
                                        })
                                      }
                                    />
                                    <span>Offering other / alternate material</span>
                                  </label>

                                  {lq.is_alternate && (
                                <div className="p-2 rounded-lg bg-amber-50/90 border border-amber-200 space-y-1.5 text-[11px]">
                                  <div className="flex gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        patchQuoteLine(vi, li, {
                                          alt_source_mode: 'unlisted',
                                          alt_material_id: null,
                                          alt_material_code: '',
                                        })
                                      }
                                      className={`flex-1 py-1 px-1.5 rounded font-semibold border cursor-pointer ${
                                        altSourceMode === 'unlisted'
                                          ? 'bg-amber-600 text-white border-amber-600'
                                          : 'bg-white text-slate-700 border-amber-200'
                                      }`}
                                    >
                                      Specify Other
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        patchQuoteLine(vi, li, {
                                          alt_source_mode: 'catalog',
                                        })
                                      }
                                      className={`flex-1 py-1 px-1.5 rounded font-semibold border cursor-pointer ${
                                        altSourceMode === 'catalog'
                                          ? 'bg-[#043464] text-white border-[#043464]'
                                          : 'bg-white text-slate-700 border-amber-200'
                                      }`}
                                    >
                                      From Master
                                    </button>
                                  </div>

                                  {altSourceMode === 'catalog' ? (
                                    <div className="space-y-1">
                                      <select
                                        value={lq.alt_material_id || ''}
                                        onChange={(e) => {
                                          const m = (db.materials || []).find(
                                            (x) => x.id === Number(e.target.value)
                                          );
                                          patchQuoteLine(
                                            vi,
                                            li,
                                            m
                                              ? {
                                                  alt_material_id: m.id,
                                                  alt_material_code: m.material_code,
                                                  alt_material_name: m.material_name,
                                                  alt_material_type: m.material_type,
                                                  alt_unit: m.unit_name || '',
                                                  alt_hsn_code: m.hsn_code || '',
                                                  alt_grade: '',
                                                  gst_percent: Number(m.gst_percent || lq.gst_percent || 18),
                                                }
                                              : {
                                                  alt_material_id: null,
                                                  alt_material_code: '',
                                                  alt_material_name: '',
                                                  alt_material_type: '',
                                                  alt_unit: '',
                                                  alt_hsn_code: '',
                                                  alt_grade: '',
                                                }
                                          );
                                        }}
                                        className="w-full border border-amber-300 bg-white rounded px-1.5 py-1 text-[11px]"
                                      >
                                        <option value="">-- Select Alternate SKU --</option>
                                        {(db.materials || [])
                                          .filter((m) => m.active !== false)
                                          .map((m) => (
                                            <option key={m.id} value={m.id}>
                                              [{m.material_code}] {m.material_name} ({m.unit_name})
                                            </option>
                                          ))}
                                      </select>
                                      {selectedAltMat?.material_type === 'Raw Materials' &&
                                        altRmGrades.length > 0 && (
                                          <select
                                            value={lq.alt_grade || ''}
                                            onChange={(e) =>
                                              patchQuoteLine(vi, li, { alt_grade: e.target.value })
                                            }
                                            className="w-full border border-amber-300 bg-white rounded px-1.5 py-1 text-[11px]"
                                          >
                                            <option value="">-- Select Grade --</option>
                                            {altRmGrades.map((r) => (
                                              <option key={r.id} value={r.grade}>
                                                {r.grade}
                                              </option>
                                            ))}
                                          </select>
                                        )}
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      <input
                                        value={lq.alt_material_name || ''}
                                        onChange={(e) =>
                                          patchQuoteLine(vi, li, { alt_material_name: e.target.value })
                                        }
                                        placeholder="Offered Material Name *"
                                        className="w-full border border-amber-300 bg-white rounded px-2 py-1"
                                      />
                                      <div className="grid grid-cols-2 gap-1">
                                        <input
                                          value={lq.alt_grade || ''}
                                          onChange={(e) =>
                                            patchQuoteLine(vi, li, { alt_grade: e.target.value })
                                          }
                                          placeholder="Brand / Grade"
                                          className="w-full border border-amber-300 bg-white rounded px-1.5 py-1"
                                        />
                                        <input
                                          value={lq.alt_unit || ''}
                                          onChange={(e) =>
                                            patchQuoteLine(vi, li, { alt_unit: e.target.value })
                                          }
                                          placeholder={`Unit (${ln.unit || 'Nos'})`}
                                          className="w-full border border-amber-300 bg-white rounded px-1.5 py-1"
                                        />
                                      </div>
                                    </div>
                                  )}

                                  <input
                                    value={lq.alt_specs || ''}
                                    onChange={(e) =>
                                      patchQuoteLine(vi, li, { alt_specs: e.target.value })
                                    }
                                    placeholder="Specs / equivalence notes..."
                                    className="w-full border border-amber-300 bg-white rounded px-2 py-1"
                                  />

                                  {altSourceMode === 'unlisted' && !lq.alt_material_id && (
                                    <div className="flex items-center justify-between gap-1 pt-0.5">
                                      {liveLq.alt_provisional_code ? (
                                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 font-bold">
                                          {liveLq.alt_provisional_code}
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-amber-800 italic">
                                          Required before award
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          try {
                                            let targetProv = liveLq.alt_provisional_code;
                                            let latestLq = liveLq;
                                            if (!targetProv) {
                                              const updated = updateRfqQuotes(activeRfq.id, quotesDraft);
                                              setQuotesDraft(structuredClone(updated.quotes || []));
                                              const savedQ = (updated.quotes || []).find((aq) => aq.id === q.id);
                                              latestLq = savedQ?.line_quotes?.[li] || liveLq;
                                              targetProv = latestLq.alt_provisional_code;
                                            }
                                            setPromoteLine({
                                              provisional_code: targetProv,
                                              material_name: latestLq.alt_material_name,
                                              unit: latestLq.alt_unit || ln.unit,
                                              grade: latestLq.alt_grade,
                                              specs: latestLq.alt_specs,
                                              estimated_rate: latestLq.rate,
                                              gst_percent: latestLq.gst_percent,
                                            });
                                          } catch (err) {
                                            toast.error(err.message);
                                          }
                                        }}
                                        className="px-2 py-0.5 rounded bg-[#043464] hover:bg-[#03274b] text-white text-[10px] font-semibold cursor-pointer"
                                      >
                                        Add / Map in Master
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                                </>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {activeRfq.rfq_category === 'service' && (
                      <tr className="bg-teal-50/40">
                        <td colSpan={2} className="p-3 font-semibold text-teal-900 align-top">
                          Service Terms (SLA, Spares &amp; Billing)
                        </td>
                        {quotesDraft.map((q, vi) => (
                          <td key={q.id} className="p-3 border-l border-slate-200 space-y-1.5 text-[11px]">
                            <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(q.spares_included)}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setQuotesDraft((prev) =>
                                    prev.map((item, idx) => (idx === vi ? { ...item, spares_included: checked } : item))
                                  );
                                }}
                              />
                              Spares Included
                            </label>
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-500">SLA (Hrs):</span>
                              <input
                                type="number"
                                value={q.response_sla_hours ?? 24}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  setQuotesDraft((prev) =>
                                    prev.map((item, idx) => (idx === vi ? { ...item, response_sla_hours: val } : item))
                                  );
                                }}
                                className="w-14 border border-slate-300 bg-white rounded px-1.5 py-0.5 text-right"
                              />
                              <span className="text-slate-500">Warranty (d):</span>
                              <input
                                type="number"
                                value={q.warranty_days ?? 90}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  setQuotesDraft((prev) =>
                                    prev.map((item, idx) => (idx === vi ? { ...item, warranty_days: val } : item))
                                  );
                                }}
                                className="w-14 border border-slate-300 bg-white rounded px-1.5 py-0.5 text-right"
                              />
                            </div>
                            <select
                              value={q.billing_schedule || 'On Completion'}
                              onChange={(e) => {
                                const val = e.target.value;
                                setQuotesDraft((prev) =>
                                  prev.map((item, idx) => (idx === vi ? { ...item, billing_schedule: val } : item))
                                );
                              }}
                              className="w-full border border-slate-300 bg-white rounded px-2 py-1"
                            >
                              {BILLING_SCHEDULES.map((bs) => <option key={bs} value={bs}>{bs}</option>)}
                            </select>
                          </td>
                        ))}
                      </tr>
                    )}
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={2} className="p-3 text-right text-slate-700">Total Landed Cost (incl. GST)</td>
                      {quotesDraft.map((q) => {
                        const liveQ = activeRfq.quotes.find((aq) => aq.id === q.id) || q;
                        const isPendingMaster = !liveQ.vendor_id || liveQ.vendor_promotion_status === 'pending_master';
                        const isDisqualified = liveQ.vendor_promotion_status === 'disqualified';
                        const hasUnlistedAlt = (q.line_quotes || []).some(
                          (lq) => lq.is_alternate && !lq.alt_material_id
                        );
                        return (
                          <td key={q.id} className="p-3 border-l border-slate-200 text-sm text-[#043464] tabular-nums">
                            <div>{formatCurrency(calcQuoteGrandTotal(q))}</div>
                            <div className="mt-2 space-y-1.5">
                              {liveQ.is_awarded ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">
                                  <Award className="w-3.5 h-3.5" /> Awarded
                                </span>
                              ) : isDisqualified ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-100 text-rose-800 text-xs font-semibold">
                                  Disqualified (KYC)
                                </span>
                              ) : isPendingMaster ? (
                                <>
                                  <span
                                    title="Complete Vendor Master entry before awarding"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-semibold"
                                  >
                                    <Lock className="w-3 h-3" /> Pending Vendor Master
                                  </span>
                                  {(currentRoleId === 'admin' || currentRoleId === 'master_admin') && (
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => setPromoteVendorTarget(liveQ)}
                                        className="px-2.5 py-1 rounded bg-[#043464] hover:bg-[#03274b] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Sparkles className="w-3 h-3" /> Register in Master
                                      </button>
                                    </div>
                                  )}
                                </>
                              ) : hasUnlistedAlt ? (
                                <span
                                  title="Add alternate material to Material Master or select an existing Material Master SKU before awarding"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-semibold"
                                >
                                  <Lock className="w-3 h-3" /> Alt Material Not in Master
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    try {
                                      const updated = updateRfqQuotes(activeRfq.id, quotesDraft);
                                      awardRfqVendor(activeRfq.id, liveQ.id);
                                      setQuotesDraft(structuredClone(updated.quotes || []));
                                      toast.success(`Awarded ${activeRfq.rfq_number} to ${liveQ.vendor_name}`);
                                    } catch (err) {
                                      toast.error(err.message);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Award Vendor
                                </button>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const updated = updateRfqQuotes(activeRfq.id, quotesDraft);
                        setQuotesDraft(structuredClone(updated.quotes || []));
                        toast.success('Quotes saved');
                      } catch (err) {
                        toast.error(err.message);
                      }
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
          onSuccess={(res) => {
            if (!res?.targetMaterial || !promoteLine?.provisional_code) return;
            const mat = res.targetMaterial;
            setQuotesDraft((prev) =>
              prev.map((q) => ({
                ...q,
                line_quotes: (q.line_quotes || []).map((lq) =>
                  lq.alt_provisional_code === promoteLine.provisional_code
                    ? {
                        ...lq,
                        alt_source_mode: 'catalog',
                        alt_material_id: mat.id,
                        alt_material_code: mat.material_code,
                        alt_material_name: mat.material_name,
                        alt_material_type: mat.material_type,
                        alt_unit: mat.unit_name || lq.alt_unit,
                        alt_hsn_code: mat.hsn_code || lq.alt_hsn_code,
                        alt_promotion_status: res.promoStatus,
                      }
                    : lq
                ),
              }))
            );
          }}
        />
      )}

      {promoteServiceLine && (
        <PromoteServiceModal
          provisionalService={promoteServiceLine}
          onClose={() => setPromoteServiceLine(null)}
        />
      )}

      {promoteVendorTarget && (
        <PromoteVendorModal
          unlistedVendor={promoteVendorTarget}
          onClose={() => setPromoteVendorTarget(null)}
        />
      )}
    </Layout>
  );
}
