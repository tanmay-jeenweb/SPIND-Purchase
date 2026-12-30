import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, ClipboardList, AlertCircle, Save, Sparkles, AlertTriangle, Scale } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import PromoteMaterialModal from '../../components/PromoteMaterialModal';
import { useErp } from '../../context/ErpContext';
import { getConvertiblePRs } from '../../services/repositories/prRepo';
import { getAllRfqs, getRfqById } from '../../services/repositories/rfqRepo';
import { getPOById, recalcPoItem, savePO } from '../../services/repositories/poRepo';
import { formatCurrency } from '../../utils/formatters';

function buildPoItemsFromRfq(rfq, winner, intra) {
  return (rfq.lines || []).map((ln, idx) => {
    const lq = (winner.line_quotes || [])[idx] || {};
    const gst = Number(lq.gst_percent || ln.gst_percent || 18);
    const isAlt = Boolean(lq.is_alternate);
    if (isAlt) {
      const hasMaster = Boolean(lq.alt_material_id);
      return recalcPoItem({
        pr_id: rfq.pr_id,
        pr_number: rfq.pr_number,
        pr_item_id: ln.pr_item_id,
        is_alternate_material: true,
        requested_material_name: ln.material_name,
        item_mode: hasMaster ? 'catalog' : 'provisional_stock',
        provisional_code: lq.alt_provisional_code || '',
        promotion_status: hasMaster ? (lq.alt_promotion_status || 'catalog') : 'pending_promotion',
        material_id: lq.alt_material_id || null,
        material_name: lq.alt_material_name || ln.material_name,
        material_type: lq.alt_material_type || '',
        grade: lq.alt_grade || '',
        hsn_code: lq.alt_hsn_code || '',
        unit: lq.alt_unit || ln.unit || '',
        quantity: ln.qty,
        rate: lq.rate || ln.estimated_rate || 0,
        discount_percent: lq.discount_percent || 0,
        cgst_percent: intra ? gst / 2 : 0,
        sgst_percent: intra ? gst / 2 : 0,
        igst_percent: intra ? 0 : gst,
      });
    }
    return recalcPoItem({
      pr_id: rfq.pr_id,
      pr_number: rfq.pr_number,
      pr_item_id: ln.pr_item_id,
      item_mode: ln.item_mode,
      provisional_code: ln.provisional_code || '',
      promotion_status:
        ln.promotion_status ||
        (ln.item_mode === 'provisional_stock'
          ? ln.material_id
            ? 'promoted'
            : 'pending_promotion'
          : ln.item_mode === 'non_stock_expense'
            ? 'non_stock'
            : 'catalog'),
      material_id: ln.material_id,
      material_name: ln.material_name,
      material_type: ln.material_type,
      grade: ln.grade || '',
      hsn_code: ln.hsn_code || '',
      unit: ln.unit || '',
      quantity: ln.qty,
      rate: lq.rate || ln.estimated_rate || 0,
      discount_percent: lq.discount_percent || 0,
      cgst_percent: intra ? gst / 2 : 0,
      sgst_percent: intra ? gst / 2 : 0,
      igst_percent: intra ? 0 : gst,
    });
  });
}

function buildInitialPoState({ id, prIdParam, rfqIdParam, db, orgStateCode, convertiblePrs }) {
  const defaultHeader = {
    vendor_id: '',
    name: '',
    po_date: new Date().toISOString().split('T')[0],
    address: '',
    gstin: '',
    purchase_type: '',
    state: '',
    state_code: '',
    transportation_mode: 'Road Transport',
    vehicle_number: '',
    payment_terms: 'Net 30 Days',
    expected_delivery_date: '',
    tc_id: String(db.terms_and_conditions?.[0]?.id || ''),
    tc_description: db.terms_and_conditions?.[0]?.description || '',
    rfq_id: rfqIdParam || '',
    is_direct_po: false,
    direct_po_reason: '',
  };

  if (id) {
    const po = getPOById(id);
    if (po) {
      return {
        header: {
          vendor_id: po.vendor_id ? String(po.vendor_id) : '',
          name: po.name || '',
          po_date: po.po_date || defaultHeader.po_date,
          address: po.address || '',
          gstin: po.gstin || '',
          purchase_type: po.purchase_type || '',
          state: po.state || '',
          state_code: po.state_code || '',
          transportation_mode: po.transportation_mode || '',
          vehicle_number: po.vehicle_number || '',
          payment_terms: po.payment_terms || '',
          expected_delivery_date: po.expected_delivery_date || '',
          tc_id: po.tc_id ? String(po.tc_id) : '',
          tc_description: po.tc_description || '',
          rfq_id: po.rfq_id || '',
          is_direct_po: Boolean(po.is_direct_po),
          direct_po_reason: po.direct_po_reason || '',
        },
        items: po.items || [],
      };
    }
  }

  if (rfqIdParam) {
    const rfq = getRfqById(rfqIdParam);
    if (rfq) {
      const winner = rfq.quotes.find((q) => q.is_awarded) || rfq.quotes[0];
      if (winner) {
        const v = (db.vendors || []).find((x) => x.id === winner.vendor_id);
        const intra = v?.state_code === orgStateCode;
        const built = buildPoItemsFromRfq(rfq, winner, intra);
        return {
          header: {
            ...defaultHeader,
            vendor_id: String(winner.vendor_id),
            name: winner.vendor_name,
            address: v?.address || '',
            gstin: v?.gst_no || '',
            state: v?.state || '',
            state_code: v?.state_code || '',
            payment_terms: winner.payment_terms || v?.payment_terms || 'Net 30 Days',
            rfq_id: rfq.id,
          },
          items: built,
        };
      }
    }
  }

  if (prIdParam) {
    const pr = convertiblePrs.find((p) => p.id === Number(prIdParam));
    if (pr) {
      const items = pr.open_items.map((oi) => {
        const gst = Number(oi.gst_percent || 18);
        return recalcPoItem({
          pr_id: pr.id,
          pr_number: pr.pr_number,
          pr_item_id: oi.id,
          item_mode: oi.item_mode,
          provisional_code: oi.provisional_code || '',
          promotion_status: oi.promotion_status,
          material_id: oi.material_id,
          material_name: oi.material_name,
          material_type: oi.material_type,
          material_group_id: oi.material_group_id,
          rm_group_id: oi.rm_group_id,
          grade: oi.grade || '',
          hsn_code: oi.hsn_code || '',
          unit: oi.unit || '',
          expense_head: oi.expense_head || '',
          max_pr_remaining: oi.remaining_qty,
          quantity: oi.remaining_qty,
          rate: oi.estimated_rate || 0,
          discount_percent: 0,
          cgst_percent: gst / 2,
          sgst_percent: gst / 2,
          igst_percent: 0,
        });
      });
      return { header: defaultHeader, items };
    }
  }

  return { header: defaultHeader, items: [] };
}

export default function CreatePurchaseOrderPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const prIdParam = searchParams.get('prId');
  const rfqIdParam = searchParams.get('rfqId');
  const mode = searchParams.get('mode') === 'revise' ? 'revise' : 'normal';
  const navigate = useNavigate();
  const { db } = useErp();

  const orgStateCode = db.settings?.organization?.state_code || '24';
  const convertiblePrs = getConvertiblePRs();
  const awardedRfqs = getAllRfqs().filter((r) => r.status === 'awarded');

  const [initialState] = useState(() =>
    buildInitialPoState({ id, prIdParam, rfqIdParam, db, orgStateCode, convertiblePrs })
  );
  const [header, setHeader] = useState(initialState.header);
  const [items, setItems] = useState(initialState.items);
  const [selectedPrPicker, setSelectedPrPicker] = useState(prIdParam || '');
  const [selectedRfqPicker, setSelectedRfqPicker] = useState(rfqIdParam || '');
  const [promoteTarget, setPromoteTarget] = useState(null);

  // Direct manual item adder (for Direct PO mode)
  const [directDraft, setDirectDraft] = useState({
    material_type: 'Raw Materials',
    material_id: '',
    grade: '',
    quantity: '',
    rate: '',
    discount_percent: '0',
  });

  const isIntraState =
    header.state_code &&
    orgStateCode &&
    header.state_code.trim().toLowerCase() === orgStateCode.trim().toLowerCase();

  const applyVendor = (vendorId) => {
    const v = (db.vendors || []).find((x) => x.id === Number(vendorId));
    if (!v) return;
    const intra = v.state_code && v.state_code.trim() === orgStateCode.trim();
    setHeader((prev) => ({
      ...prev,
      vendor_id: String(v.id),
      name: v.vendor_name,
      address: v.address || '',
      gstin: v.gst_no || '',
      state: v.state || '',
      state_code: v.state_code || '',
      payment_terms: v.payment_terms || prev.payment_terms,
    }));
    // Re-split GST percentages across existing items when vendor state changes
    setItems((prev) =>
      prev.map((it) => {
        const totalGst =
          Number(it.igst_percent || 0) ||
          Number(it.cgst_percent || 0) + Number(it.sgst_percent || 0) ||
          18;
        return recalcPoItem({
          ...it,
          cgst_percent: intra ? totalGst / 2 : 0,
          sgst_percent: intra ? totalGst / 2 : 0,
          igst_percent: intra ? 0 : totalGst,
        });
      })
    );
  };

  function pullRfqLines(rfqId) {
    const rfq = getRfqById(rfqId);
    if (!rfq) return;
    const winner = rfq.quotes.find((q) => q.is_awarded) || rfq.quotes[0];
    if (!winner) return;
    const v = (db.vendors || []).find((x) => x.id === winner.vendor_id);
    const intra = v?.state_code === orgStateCode;
    setHeader((prev) => ({
      ...prev,
      vendor_id: String(winner.vendor_id),
      name: winner.vendor_name,
      address: v?.address || '',
      gstin: v?.gst_no || '',
      state: v?.state || '',
      state_code: v?.state_code || '',
      payment_terms: winner.payment_terms || v?.payment_terms || 'Net 30 Days',
      rfq_id: rfq.id,
    }));
    const built = buildPoItemsFromRfq(rfq, winner, intra);
    setItems(built);
    toast.success(`Loaded awarded quotation ${rfq.rfq_number} (${winner.vendor_name})`);
  }

  function pullPrLines(prId) {
    const pr = convertiblePrs.find((p) => p.id === Number(prId));
    if (!pr) return;

    const targetIntra = isIntraState;
    const newLines = pr.open_items
      .filter((oi) => !items.some((existing) => existing.pr_item_id === oi.id))
      .map((oi) => {
        const gst = Number(oi.gst_percent || 18);
        return recalcPoItem({
          pr_id: pr.id,
          pr_number: pr.pr_number,
          pr_item_id: oi.id,
          item_mode: oi.item_mode,
          provisional_code: oi.provisional_code || '',
          promotion_status: oi.promotion_status,
          material_id: oi.material_id,
          material_name: oi.material_name,
          material_type: oi.material_type,
          material_group_id: oi.material_group_id,
          rm_group_id: oi.rm_group_id,
          grade: oi.grade || '',
          hsn_code: oi.hsn_code || '',
          unit: oi.unit || '',
          expense_head: oi.expense_head || '',
          max_pr_remaining: oi.remaining_qty,
          quantity: oi.remaining_qty,
          rate: oi.estimated_rate || 0,
          discount_percent: 0,
          cgst_percent: targetIntra ? gst / 2 : 0,
          sgst_percent: targetIntra ? gst / 2 : 0,
          igst_percent: targetIntra ? 0 : gst,
        });
      });

    if (newLines.length === 0) {
      toast('All open lines from this PR are already in the PO.');
      return;
    }
    setItems((prev) => [...prev, ...newLines]);
    toast.success(`Pulled ${newLines.length} open line(s) from ${pr.pr_number}`);
  }

  const updateItemField = (idx, field, val) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? recalcPoItem({ ...it, [field]: val }) : it))
    );
  };

  const handleAddDirectLine = () => {
    const mat = (db.materials || []).find((m) => m.id === Number(directDraft.material_id));
    if (!mat) return toast.error('Select a material.');
    if (!Number(directDraft.quantity) || Number(directDraft.quantity) <= 0) return toast.error('Enter valid qty.');
    const gst = Number(mat.gst_percent || 18);
    const newLine = recalcPoItem({
      item_mode: 'catalog',
      promotion_status: 'catalog',
      material_id: mat.id,
      material_name: mat.material_name,
      material_type: mat.material_type,
      grade: directDraft.grade || '',
      hsn_code: mat.hsn_code || '',
      unit: mat.unit_name || '',
      quantity: Number(directDraft.quantity),
      rate: Number(directDraft.rate || mat.purchase_val || 0),
      discount_percent: Number(directDraft.discount_percent || 0),
      cgst_percent: isIntraState ? gst / 2 : 0,
      sgst_percent: isIntraState ? gst / 2 : 0,
      igst_percent: isIntraState ? 0 : gst,
    });
    setItems((prev) => [...prev, newLine]);
    setDirectDraft((p) => ({ ...p, material_id: '', grade: '', quantity: '', rate: '' }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    try {
      const saved = savePO(header, items, id, mode);
      toast.success(
        mode === 'revise'
          ? `Created PO Revision ${saved.po_number}`
          : id
            ? `Updated ${saved.po_number}`
            : `Created ${saved.po_number} (Sent for PO Approval)`
      );
      navigate('/purchase/orders');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const grandTotal = items.reduce((s, it) => s + Number(it.total_amount || 0), 0);
  const directMaterials = useMemo(
    () => (db.materials || []).filter((m) => m.active !== false && m.material_type === directDraft.material_type),
    [db.materials, directDraft.material_type]
  );
  const directRmGrades = (db.raw_materials || []).filter(
    (r) => r.material_id === Number(directDraft.material_id)
  );

  return (
    <Layout
      title={mode === 'revise' ? 'Revise Purchase Order' : id ? 'Edit Purchase Order' : 'Generate Purchase Order (PO)'}
      subtitle="Pull lines from one or multiple Approved PRs (supports partial conversion & multi-vendor splitting) or create an emergency Direct PO"
    >
      <form onSubmit={handleSave} className="space-y-6">
        {/* Quotation & PR Puller Banner */}
        {!id && (
          <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Scale className="w-5 h-5 text-[#043464] shrink-0" />
                <div>
                  <div className="text-sm font-bold text-[#043464]">1. Load from Awarded Quotation (RFQ)</div>
                  <div className="text-xs text-slate-600">Standard ERP flow: pull awarded vendor &amp; quoted rates directly from Quotation.</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedRfqPicker}
                  onChange={(e) => setSelectedRfqPicker(e.target.value)}
                  className="border border-slate-300 bg-white rounded-lg px-3 py-2 text-sm min-w-[260px]"
                >
                  <option value="">-- Select Awarded Quotation --</option>
                  {awardedRfqs.map((rfq) => (
                    <option key={rfq.id} value={rfq.id}>
                      {rfq.rfq_number} (PR: {rfq.pr_number})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => selectedRfqPicker && pullRfqLines(selectedRfqPicker)}
                  className="px-4 py-2 rounded-lg bg-[#043464] text-white text-sm font-semibold cursor-pointer"
                >
                  Load Quotation
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-indigo-200/70 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ClipboardList className="w-5 h-5 text-slate-600 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-700">Or Pull Directly from Approved PR(s)</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedPrPicker}
                  onChange={(e) => setSelectedPrPicker(e.target.value)}
                  className="border border-slate-300 bg-white rounded-lg px-3 py-1.5 text-xs min-w-[240px]"
                >
                  <option value="">-- Select Approved PR --</option>
                  {convertiblePrs.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.pr_number} — {pr.department} ({pr.open_items.length} open lines)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => selectedPrPicker && pullPrLines(selectedPrPicker)}
                  className="px-3 py-1.5 rounded-lg border border-[#043464] text-[#043464] hover:bg-[#043464] hover:text-white text-xs font-semibold cursor-pointer"
                >
                  Pull PR Lines
                </button>
                <label className="ml-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={header.is_direct_po}
                    onChange={(e) => setHeader({ ...header, is_direct_po: e.target.checked })}
                  />
                  Direct PO (No PR)
                </label>
              </div>
            </div>
          </div>
        )}

        {items.some((it) => it.item_mode === 'provisional_stock' && !it.material_id) && (
          <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-sm">Pre-PO Material Master Gate:</strong> Unlisted material(s) must be added to SPIND Material Master before saving this Purchase Order. Click <strong>Add to Material Master</strong> on the highlighted row below to configure Material Type, Unit, Group, HSN, and GST %.
            </div>
          </div>
        )}

        {header.is_direct_po && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center gap-3 text-sm">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-semibold text-amber-900">Direct PO Reason (Mandatory):</span>
            <input
              value={header.direct_po_reason}
              onChange={(e) => setHeader({ ...header, direct_po_reason: e.target.value })}
              placeholder="e.g. Emergency breakdown replacement approved verbally by Plant Head"
              className="flex-1 min-w-[260px] border border-amber-300 bg-white rounded-lg px-3 py-1.5 text-sm"
              required
            />
          </div>
        )}

        {/* Vendor & PO Header */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-[#043464] text-sm uppercase tracking-wider">Vendor &amp; Order Details</h2>
            {header.state_code && (
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${isIntraState ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}`}>
                {isIntraState ? `Intra-State (CGST + SGST • Code ${header.state_code})` : `Inter-State (IGST • Code ${header.state_code})`}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Vendor *</label>
              <select
                value={header.vendor_id}
                onChange={(e) => applyVendor(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              >
                <option value="">-- Choose Vendor --</option>
                {(db.vendors || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    [{v.vendor_code}] {v.vendor_name} ({v.state})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">PO Date *</label>
              <input type="date" value={header.po_date} onChange={(e) => setHeader({ ...header, po_date: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Delivery</label>
              <input type="date" value={header.expected_delivery_date} onChange={(e) => setHeader({ ...header, expected_delivery_date: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
              <input value={header.gstin} readOnly className="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 font-mono text-slate-600" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Type</label>
              <select value={header.purchase_type} onChange={(e) => setHeader({ ...header, purchase_type: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                <option value="">Mixed / Auto</option>
                {(db.material_types || []).map((t) => <option key={t.id} value={t.material_type_name}>{t.material_type_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Terms</label>
              <input value={header.payment_terms} onChange={(e) => setHeader({ ...header, payment_terms: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Transport Mode</label>
              <input value={header.transportation_mode} onChange={(e) => setHeader({ ...header, transportation_mode: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
          </div>
        </div>

        {/* Direct PO manual line adder */}
        {header.is_direct_po && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
            <h3 className="font-bold text-slate-800 text-xs uppercase mb-3">Add Material Directly to PO</h3>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-sm items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
                <select
                  value={directDraft.material_type}
                  onChange={(e) => setDirectDraft({ ...directDraft, material_type: e.target.value, material_id: '', grade: '' })}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                >
                  {(db.material_types || []).map((t) => <option key={t.id} value={t.material_type_name}>{t.material_type_name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
                <select
                  value={directDraft.material_id}
                  onChange={(e) => {
                    const m = directMaterials.find((x) => x.id === Number(e.target.value));
                    setDirectDraft({ ...directDraft, material_id: e.target.value, grade: '', rate: m?.purchase_val || '' });
                  }}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                >
                  <option value="">-- Choose Material --</option>
                  {directMaterials.map((m) => <option key={m.id} value={m.id}>[{m.material_code}] {m.material_name}</option>)}
                </select>
              </div>
              {directDraft.material_type === 'Raw Materials' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Grade</label>
                  <select value={directDraft.grade} onChange={(e) => setDirectDraft({ ...directDraft, grade: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2">
                    <option value="">-- Grade --</option>
                    {directRmGrades.map((r) => <option key={r.id} value={r.grade}>{r.grade} {r.ready_for_purchase ? '' : '(Hold)'}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Qty</label>
                <input type="number" step="0.01" value={directDraft.quantity} onChange={(e) => setDirectDraft({ ...directDraft, quantity: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rate (₹)</label>
                <div className="flex gap-2">
                  <input type="number" step="0.01" value={directDraft.rate} onChange={(e) => setDirectDraft({ ...directDraft, rate: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
                  <button type="button" onClick={handleAddDirectLine} className="px-3 py-2 rounded-lg bg-[#043464] text-white font-semibold cursor-pointer shrink-0">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PO Lines Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm">Purchase Order Line Items ({items.length})</h2>
            <div className="text-base font-extrabold text-[#043464] tabular-nums">
              Grand Total: {formatCurrency(grandTotal)}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Material &amp; Source</th>
                  <th className="px-3 py-2.5">Qty</th>
                  <th className="px-3 py-2.5">Rate (₹)</th>
                  <th className="px-3 py-2.5">Disc %</th>
                  <th className="px-3 py-2.5 text-right">Taxable</th>
                  {isIntraState ? (
                    <>
                      <th className="px-3 py-2.5">CGST %</th>
                      <th className="px-3 py-2.5">SGST %</th>
                    </>
                  ) : (
                    <th className="px-3 py-2.5">IGST %</th>
                  )}
                  <th className="px-3 py-2.5 text-right">Line Total</th>
                  <th className="px-3 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Pull open lines from an Approved PR above, or enable Direct PO mode to add items manually.
                    </td>
                  </tr>
                ) : (
                  items.map((it, idx) => (
                    <tr key={it.id || it.pr_item_id || idx}>
                      <td className="px-3 py-2.5 min-w-[220px]">
                        <div className="font-semibold text-slate-800">
                          {it.material_name} {it.grade ? `(${it.grade})` : ''}
                        </div>
                        {it.is_alternate_material && it.requested_material_name && (
                          <div className="text-[10px] text-amber-800 font-medium">
                            Alternate offered for PR item: {it.requested_material_name}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {it.pr_number && <span className="font-mono text-[10px] text-slate-500">PR: {it.pr_number}</span>}
                          <StatusBadge status={it.promotion_status} />
                          {it.provisional_code && <span className="font-mono text-[10px] font-bold text-amber-800">{it.provisional_code}</span>}
                          {it.item_mode === 'provisional_stock' && !it.material_id && (
                            <button
                              type="button"
                              onClick={() => setPromoteTarget(it)}
                              className="px-2 py-0.5 rounded bg-[#043464] hover:bg-[#03274b] text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" /> Add to Material Master
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.01"
                            value={it.quantity}
                            onChange={(e) => updateItemField(idx, 'quantity', e.target.value)}
                            className="w-20 border border-slate-300 rounded px-2 py-1 font-semibold text-right"
                          />
                          <span className="text-slate-500">{it.unit}</span>
                        </div>
                        {it.max_pr_remaining && (
                          <div className="text-[10px] text-slate-400 mt-0.5">PR Rem: {it.max_pr_remaining}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          step="0.01"
                          value={it.rate}
                          onChange={(e) => updateItemField(idx, 'rate', e.target.value)}
                          className="w-24 border border-slate-300 rounded px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          step="0.1"
                          value={it.discount_percent}
                          onChange={(e) => updateItemField(idx, 'discount_percent', e.target.value)}
                          className="w-16 border border-slate-300 rounded px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium">{formatCurrency(it.taxable_amount)}</td>
                      {isIntraState ? (
                        <>
                          <td className="px-3 py-2.5">
                            <input type="number" value={it.cgst_percent} onChange={(e) => updateItemField(idx, 'cgst_percent', e.target.value)} className="w-14 border border-slate-300 rounded px-1.5 py-1 text-right" />
                          </td>
                          <td className="px-3 py-2.5">
                            <input type="number" value={it.sgst_percent} onChange={(e) => updateItemField(idx, 'sgst_percent', e.target.value)} className="w-14 border border-slate-300 rounded px-1.5 py-1 text-right" />
                          </td>
                        </>
                      ) : (
                        <td className="px-3 py-2.5">
                          <input type="number" value={it.igst_percent} onChange={(e) => updateItemField(idx, 'igst_percent', e.target.value)} className="w-14 border border-slate-300 rounded px-1.5 py-1 text-right" />
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right font-bold text-[#043464] tabular-nums">{formatCurrency(it.total_amount)}</td>
                      <td className="px-3 py-2.5 text-right">
                        <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="p-5 bg-slate-50 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Terms &amp; Conditions Template</label>
              <select
                value={header.tc_id}
                onChange={(e) => {
                  const tc = (db.terms_and_conditions || []).find((t) => t.id === Number(e.target.value));
                  setHeader({ ...header, tc_id: e.target.value, tc_description: tc?.description || '' });
                }}
                className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs mb-2"
              >
                <option value="">-- Custom T&amp;C --</option>
                {(db.terms_and_conditions || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <textarea
                rows={2}
                value={header.tc_description}
                onChange={(e) => setHeader({ ...header, tc_description: e.target.value })}
                className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => navigate('/purchase/orders')} className="px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-6 py-2.5 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer">
                <Save className="w-4 h-4" />
                {mode === 'revise' ? 'Create Revision & Submit' : id ? 'Update PO' : 'Save & Submit PO for Approval'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {promoteTarget && (
        <PromoteMaterialModal
          provisionalItem={promoteTarget}
          onClose={() => setPromoteTarget(null)}
          onSuccess={(res) => {
            const mat = res.targetMaterial;
            setItems((prev) =>
              prev.map((it) =>
                it.provisional_code === promoteTarget.provisional_code
                  ? recalcPoItem({
                      ...it,
                      material_id: mat.id,
                      material_name: mat.material_name,
                      material_type: mat.material_type,
                      hsn_code: mat.hsn_code || '',
                      unit: mat.unit_name || '',
                      promotion_status: res.promoStatus,
                      cgst_percent: isIntraState ? Number(mat.gst_percent || 18) / 2 : 0,
                      sgst_percent: isIntraState ? Number(mat.gst_percent || 18) / 2 : 0,
                      igst_percent: isIntraState ? 0 : Number(mat.gst_percent || 18),
                    })
                  : it
              )
            );
          }}
        />
      )}
    </Layout>
  );
}
