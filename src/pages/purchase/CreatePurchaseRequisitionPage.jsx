import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, AlertTriangle, PackagePlus, Receipt, Layers, Send, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { useErp } from '../../context/ErpContext';
import { DEPARTMENTS, EXPENSE_HEADS } from '../../data/seedData';
import { findSimilarMaterials } from '../../services/repositories/masterRepo';
import { getPRById, savePR } from '../../services/repositories/prRepo';
import { getStockSummaryByMaterial } from '../../services/repositories/stockRepo';

const EMPTY_LINE = {
  item_mode: 'catalog',
  material_type: 'Raw Materials',
  material_id: '',
  raw_material_id: '',
  material_group_id: '',
  rm_group_id: '',
  material_name: '',
  grade: '',
  hsn_code: '',
  unit: 'Kg',
  gst_percent: '18',
  minimum_quantity: '0',
  expense_head: '',
  requested_qty: '',
  specs: '',
};

export default function CreatePurchaseRequisitionPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const prefillMaterialId = searchParams.get('materialId');
  const navigate = useNavigate();
  const { db, currentRole } = useErp();

  const stockMaterials = getStockSummaryByMaterial();

  const [header, setHeader] = useState(() => {
    if (id) {
      const existing = getPRById(id);
      if (existing) {
        return {
          pr_date: existing.pr_date,
          required_by_date: existing.required_by_date || '',
          department: existing.department,
          cost_center: existing.cost_center || '',
          priority: existing.priority || 'Normal',
          requested_by: existing.requested_by || '',
          remarks: existing.remarks || '',
        };
      }
    }
    return {
      pr_date: new Date().toISOString().split('T')[0],
      required_by_date: '',
      department: DEPARTMENTS[0],
      cost_center: 'CC-SPIND-01',
      priority: 'Normal',
      requested_by: currentRole.label,
      remarks: '',
    };
  });

  const [items, setItems] = useState(() => {
    if (id) {
      const existing = getPRById(id);
      if (existing) return existing.items || [];
    }
    return [];
  });

  const [draftLine, setDraftLine] = useState(() => {
    if (!id && prefillMaterialId) {
      const mat = getStockSummaryByMaterial().find((m) => m.id === Number(prefillMaterialId));
      if (mat) {
        return {
          ...EMPTY_LINE,
          item_mode: 'catalog',
          material_type: mat.material_type,
          material_id: String(mat.id),
          material_name: mat.material_name,
          hsn_code: mat.hsn_code || '',
          unit: mat.unit_name || 'Kg',
          gst_percent: String(mat.gst_percent || '18'),
          estimated_rate: String(mat.purchase_val || ''),
        };
      }
    }
    return { ...EMPTY_LINE };
  });

  const materialsForSelectedType = stockMaterials.filter(
    (m) => m.active !== false && m.material_type === draftLine.material_type
  );

  const selectedCatalogMat = stockMaterials.find((m) => m.id === Number(draftLine.material_id));
  const rmGradesForMat = (db.raw_materials || []).filter(
    (r) => r.material_id === Number(draftLine.material_id)
  );

  const similarExisting = draftLine.item_mode === 'provisional_stock'
    ? findSimilarMaterials(draftLine.material_name)
    : [];

  const handleSelectCatalogMat = (matId) => {
    const mat = stockMaterials.find((m) => m.id === Number(matId));
    if (!mat) {
      setDraftLine((p) => ({ ...p, material_id: '', material_name: '', raw_material_id: '', grade: '' }));
      return;
    }
    setDraftLine((p) => ({
      ...p,
      material_id: String(mat.id),
      material_name: mat.material_name,
      hsn_code: mat.hsn_code || '',
      unit: mat.unit_name || 'Nos',
      gst_percent: String(mat.gst_percent || '18'),
      estimated_rate: String(mat.purchase_val || ''),
      raw_material_id: '',
      grade: '',
    }));
  };

  const handleAddLine = () => {
    const qty = Number(draftLine.requested_qty);
    if (!qty || qty <= 0) {
      toast.error('Enter a valid Requested Qty > 0.');
      return;
    }
    if (draftLine.item_mode === 'catalog') {
      if (!draftLine.material_id) {
        toast.error('Select a Material from SPIND Master.');
        return;
      }
      if (draftLine.material_type === 'Raw Materials' && rmGradesForMat.length > 0 && !draftLine.grade) {
        toast.error('Select a Raw Material Grade.');
        return;
      }
      const chosenRm = rmGradesForMat.find((r) => r.grade === draftLine.grade);
      if (chosenRm && !chosenRm.ready_for_purchase) {
        toast.error(`Grade "${chosenRm.grade}" is marked NOT Ready for Purchase in Raw Material Master.`);
        return;
      }
    } else if (draftLine.item_mode === 'provisional_stock') {
      if (!draftLine.material_name.trim()) {
        toast.error('Enter the unlisted Material / Item Name.');
        return;
      }
    } else if (draftLine.item_mode === 'non_stock_expense') {
      if (!draftLine.material_name.trim()) {
        toast.error('Enter Expense Description.');
        return;
      }
    }

    setItems((prev) => [...prev, { ...draftLine, _tmpKey: Date.now() + Math.random() }]);
    setDraftLine({
      ...EMPTY_LINE,
      item_mode: draftLine.item_mode,
      material_type: draftLine.item_mode === 'catalog' ? draftLine.material_type : '',
      unit: draftLine.item_mode === 'catalog' ? (draftLine.material_type === 'Raw Materials' ? 'Kg' : 'Nos') : '',
      gst_percent: draftLine.item_mode === 'catalog' ? '18' : '',
      expense_head: '',
    });
  };

  const handleSavePr = (submitForApproval) => {
    try {
      const saved = savePR(header, items, submitForApproval, id);
      toast.success(
        submitForApproval
          ? `${saved.pr_number} submitted for PR Approval`
          : `${saved.pr_number} saved as Draft`
      );
      navigate('/purchase/requisitions');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout
      title={id ? 'Edit Purchase Requisition' : 'Raise Purchase Requisition (PR)'}
      subtitle="Specify only the Product (Catalog or Unlisted), Quantity, and Reason for Requirement — Vendor & Pricing are handled later during Quotation (RFQ)"
    >
      <div className="space-y-6">
        {/* PR Header */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <h2 className="font-bold text-[#043464] text-sm uppercase tracking-wider mb-4">
            1. Requisition Header
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">PR Date *</label>
              <input
                type="date"
                value={header.pr_date}
                onChange={(e) => setHeader({ ...header, pr_date: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Required By Date</label>
              <input
                type="date"
                value={header.required_by_date}
                onChange={(e) => setHeader({ ...header, required_by_date: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department *</label>
              <select
                value={header.department}
                onChange={(e) => setHeader({ ...header, department: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              >
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={header.priority}
                onChange={(e) => setHeader({ ...header, priority: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              >
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
                <option value="Critical">Critical (Line Stoppage)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cost Center</label>
              <input
                value={header.cost_center}
                onChange={(e) => setHeader({ ...header, cost_center: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Requested By</label>
              <input
                value={header.requested_by}
                onChange={(e) => setHeader({ ...header, requested_by: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Requirement *</label>
              <input
                value={header.remarks}
                onChange={(e) => setHeader({ ...header, remarks: e.target.value })}
                placeholder="Explain why this material is required (e.g. Ring Frame #4 maintenance, monthly stock)..."
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
                required
              />
            </div>
          </div>
        </div>

        {/* Add Line Item Panel */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-bold text-[#043464] text-sm uppercase tracking-wider">
              2. Add Requisition Line Item
            </h2>

            {/* 3 Item Modes */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDraftLine({ ...EMPTY_LINE, item_mode: 'catalog' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                  draftLine.item_mode === 'catalog'
                    ? 'bg-[#043464] text-white border-[#043464]'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Catalog Material (In Masters)
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraftLine({
                    ...EMPTY_LINE,
                    item_mode: 'provisional_stock',
                    material_type: '',
                    unit: '',
                    hsn_code: '',
                    gst_percent: '',
                    minimum_quantity: '',
                    expense_head: '',
                  })
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                  draftLine.item_mode === 'provisional_stock'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}
              >
                <PackagePlus className="w-3.5 h-3.5" /> Unlisted: Provisional Stockable (Pre-GRN Promo)
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraftLine({
                    ...EMPTY_LINE,
                    item_mode: 'non_stock_expense',
                    material_type: 'Service / Non-Stock',
                    unit: '',
                    hsn_code: '',
                    gst_percent: '',
                    expense_head: '',
                  })
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                  draftLine.item_mode === 'non_stock_expense'
                    ? 'bg-purple-700 text-white border-purple-700'
                    : 'bg-purple-50 text-purple-900 border-purple-200'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" /> Unlisted: One-Time Non-Stock Expense
              </button>
            </div>
          </div>

          {draftLine.item_mode === 'catalog' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Material Type *</label>
                <select
                  value={draftLine.material_type}
                  onChange={(e) =>
                    setDraftLine({ ...draftLine, material_type: e.target.value, material_id: '', material_name: '', grade: '' })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  {(db.material_types || []).map((t) => (
                    <option key={t.id} value={t.material_type_name}>{t.material_type_name}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Material *</label>
                <select
                  value={draftLine.material_id}
                  onChange={(e) => handleSelectCatalogMat(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  <option value="">-- Choose Material --</option>
                  {materialsForSelectedType.map((m) => (
                    <option key={m.id} value={m.id}>
                      [{m.material_code}] {m.material_name} (Stock: {m.stock_on_hand} {m.unit_name})
                    </option>
                  ))}
                </select>
              </div>

              {draftLine.material_type === 'Raw Materials' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">RM Grade *</label>
                  <select
                    value={draftLine.grade}
                    onChange={(e) => {
                      const rm = rmGradesForMat.find((r) => r.grade === e.target.value);
                      setDraftLine({ ...draftLine, grade: e.target.value, raw_material_id: rm?.id || '' });
                    }}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    <option value="">-- Select Grade --</option>
                    {rmGradesForMat.map((r) => (
                      <option key={r.id} value={r.grade}>
                        {r.grade} {r.ready_for_purchase ? '' : '🚫 (Not Ready for Purchase)'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedCatalogMat && (
                <div className="sm:col-span-2 lg:col-span-4 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs flex flex-wrap gap-4 text-slate-700">
                  <span>Stock On Hand: <strong className={selectedCatalogMat.is_low_stock ? 'text-rose-600' : 'text-emerald-700'}>{selectedCatalogMat.stock_on_hand} {selectedCatalogMat.unit_name}</strong></span>
                  <span>Min Level: <strong>{selectedCatalogMat.minimum_quantity} {selectedCatalogMat.unit_name}</strong></span>
                  <span>HSN: <strong>{selectedCatalogMat.hsn_code || '—'}</strong></span>
                  <span>GST: <strong>{selectedCatalogMat.gst_percent}%</strong></span>
                </div>
              )}
            </div>
          )}

          {draftLine.item_mode === 'provisional_stock' && (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <strong>Unlisted Material (Provisional Flow):</strong> Requisitioners do <strong>not</strong> need to enter Unit, Material Type, Material Group, HSN Code, or GST %. Simply describe what you need—this line receives a temporary{' '}
                <code className="bg-white px-1 rounded">PROV-XXXX</code> code for PR/PO, and Store / Master Admin will configure all master attributes manually or when GRN is requested.
              </div>
              <div className="grid grid-cols-1 gap-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Unlisted Material Name / Description *
                  </label>
                  <input
                    value={draftLine.material_name}
                    onChange={(e) => setDraftLine({ ...draftLine, material_name: e.target.value })}
                    placeholder="e.g. Ceramic Yarn Guide Eyelet CG-12 (enter plain name — Master Admin sets Unit, Group & HSN later)"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              {similarExisting.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-100/70 border border-amber-300 text-xs text-amber-950">
                  <div className="font-bold flex items-center gap-1.5 mb-1">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    Duplicate Check: Similar materials already exist in SPIND Masters! Click one to switch to Catalog mode:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {similarExisting.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setDraftLine((p) => ({
                            ...p,
                            item_mode: 'catalog',
                            material_type: m.material_type,
                            material_id: String(m.id),
                            material_name: m.material_name,
                            hsn_code: m.hsn_code || '',
                            unit: m.unit_name || 'Nos',
                            gst_percent: String(m.gst_percent || '18'),
                            estimated_rate: String(m.purchase_val || ''),
                          }))
                        }
                        className="px-2 py-1 rounded bg-white border border-amber-400 hover:bg-amber-50 font-semibold cursor-pointer"
                      >
                        {m.material_code} — {m.material_name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {draftLine.item_mode === 'non_stock_expense' && (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-purple-50 border border-purple-200 text-xs text-purple-900">
                <strong>One-Time Non-Stock Expense:</strong> For repairs, services, or misc charges that will NOT enter inventory stock. Master details (Unit, SAC, GL) are not required at PR stage.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Item / Service Description *</label>
                  <input
                    value={draftLine.material_name}
                    onChange={(e) => setDraftLine({ ...draftLine, material_name: e.target.value })}
                    placeholder="e.g. Emergency Motor Rewinding Service"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Head (Optional)</label>
                  <select
                    value={draftLine.expense_head}
                    onChange={(e) => setDraftLine({ ...draftLine, expense_head: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    <option value="">-- Assign Later / Optional --</option>
                    {EXPENSE_HEADS.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Common Qty & Specs Row (No Vendor or Price on PR) */}
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Requested Qty *</label>
              <input
                type="number"
                step="0.01"
                value={draftLine.requested_qty}
                onChange={(e) => setDraftLine({ ...draftLine, requested_qty: e.target.value })}
                placeholder="0"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Technical Specs / Line Notes</label>
              <input
                value={draftLine.specs}
                onChange={(e) => setDraftLine({ ...draftLine, specs: e.target.value })}
                placeholder="Make, model, dimension, machine compatibility..."
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <button
              type="button"
              onClick={handleAddLine}
              className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Line
            </button>
          </div>
        </div>

        {/* Added Lines Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm">
              Requisition Lines ({items.length})
            </h2>
            <div className="text-xs text-slate-500">
              Vendor selection &amp; pricing happen next in Quotation (RFQ)
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Mode</th>
                  <th className="px-4 py-2.5">Material / Specs</th>
                  <th className="px-4 py-2.5">Type / Expense</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No lines added yet. Add Catalog, Unlisted Material, or Non-Stock Expense items above.
                    </td>
                  </tr>
                ) : (
                  items.map((it, idx) => (
                    <tr key={it.id || it._tmpKey || idx}>
                      <td className="px-4 py-2.5 text-xs">
                        {it.item_mode === 'catalog' && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">Catalog</span>
                        )}
                        {it.item_mode === 'provisional_stock' && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                            {it.provisional_code || 'Unlisted (PROV)'}
                          </span>
                        )}
                        {it.item_mode === 'non_stock_expense' && (
                          <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold">Non-Stock</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-800">{it.material_name}</div>
                        {it.grade && <div className="text-xs text-slate-500">Grade: {it.grade}</div>}
                        {it.specs && <div className="text-xs text-slate-400">{it.specs}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        <div>{it.material_type || <span className="italic text-amber-700">Pending Master Config</span>}</div>
                        {it.expense_head && <div className="text-purple-700">{it.expense_head}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">{it.requested_qty} {it.unit}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded text-rose-500 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate('/purchase/requisitions')}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSavePr(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save Draft
            </button>
            <button
              type="button"
              onClick={() => handleSavePr(true)}
              className="px-5 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-4 h-4" /> Submit for PR Approval
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
