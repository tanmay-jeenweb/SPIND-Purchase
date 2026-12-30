import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, AlertTriangle, PackagePlus, Receipt, Layers, Send, Save, Wrench } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { useErp } from '../../context/ErpContext';
import { DEPARTMENTS, EXPENSE_HEADS, SERVICE_TYPES, VISIT_FREQUENCIES } from '../../data/seedData';
import { findSimilarMaterials, findSimilarServices } from '../../services/repositories/masterRepo';
import { getPRById, savePR } from '../../services/repositories/prRepo';
import { getStockSummaryByMaterial } from '../../services/repositories/stockRepo';

const EMPTY_LINE = {
  item_mode: 'catalog',
  material_type: 'Raw Materials',
  material_id: '',
  raw_material_id: '',
  material_group_id: '',
  rm_group_id: '',
  service_id: '',
  service_type: 'One-Time',
  sac_code: '',
  asset_id: '',
  asset_name: '',
  contract_start_date: '',
  contract_end_date: '',
  visit_frequency: 'One-Time',
  scheduled_visits: '1',
  spares_included: false,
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
  const categoryParam = searchParams.get('category') === 'service' ? 'service' : 'goods';
  const navigate = useNavigate();
  const { db, currentRole } = useErp();

  const stockMaterials = getStockSummaryByMaterial();
  const activeServices = (db.services || []).filter((s) => s.active !== false);
  const activeAssets = (db.assets || []).filter((a) => a.active !== false);

  const [header, setHeader] = useState(() => {
    if (id) {
      const existing = getPRById(id);
      if (existing) {
        return {
          pr_category: existing.pr_category || 'goods',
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
      pr_category: categoryParam,
      pr_date: new Date().toISOString().split('T')[0],
      required_by_date: '',
      department: categoryParam === 'service' ? (DEPARTMENTS[5] || DEPARTMENTS[0]) : DEPARTMENTS[0],
      cost_center: categoryParam === 'service' ? 'CC-FAC-01' : 'CC-SPIND-01',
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
    if (!id && categoryParam === 'service') {
      return {
        ...EMPTY_LINE,
        item_mode: 'service_catalog',
        material_type: 'Service (One-Time)',
        unit: 'Job',
        service_type: 'One-Time',
      };
    }
    if (id) {
      const existing = getPRById(id);
      if (existing?.pr_category === 'service') {
        return {
          ...EMPTY_LINE,
          item_mode: 'service_catalog',
          material_type: 'Service (One-Time)',
          unit: 'Job',
          service_type: 'One-Time',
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

  const similarServices = draftLine.item_mode === 'provisional_service'
    ? findSimilarServices(draftLine.material_name)
    : [];

  const handleSelectCatalogService = (srvId) => {
    const srv = activeServices.find((s) => s.id === Number(srvId));
    if (!srv) {
      setDraftLine((p) => ({ ...p, service_id: '', material_name: '', sac_code: '' }));
      return;
    }
    setDraftLine((p) => ({
      ...p,
      service_id: String(srv.id),
      service_type: srv.service_type || 'One-Time',
      material_name: srv.service_name,
      sac_code: srv.sac_code || '',
      hsn_code: srv.sac_code || '',
      unit: srv.unit_name || 'Job',
      gst_percent: String(srv.gst_percent || '18'),
      estimated_rate: String(srv.default_rate || ''),
      expense_head: srv.expense_head || '',
      visit_frequency: srv.visit_frequency || (srv.service_type === 'AMC' ? 'Quarterly' : 'One-Time'),
      scheduled_visits: String(srv.default_visits || (srv.service_type === 'AMC' ? 4 : 1)),
      spares_included: Boolean(srv.spares_included),
      requested_qty: p.requested_qty || String(srv.default_visits || 1),
      specs: p.specs || srv.description || '',
    }));
  };

  const handleSelectAsset = (assetId) => {
    const asset = activeAssets.find((a) => a.id === Number(assetId));
    setDraftLine((p) => ({
      ...p,
      asset_id: asset ? String(asset.id) : '',
      asset_name: asset ? `${asset.asset_name} [${asset.asset_code}]` : '',
    }));
  };

  const switchPrCategory = (nextCat) => {
    if (items.length > 0 && header.pr_category !== nextCat) {
      toast.error('Clear current requisition lines before switching between Goods and Service mode.');
      return;
    }
    setHeader((p) => ({ ...p, pr_category: nextCat }));
    setDraftLine(
      nextCat === 'service'
        ? { ...EMPTY_LINE, item_mode: 'service_catalog', material_type: 'Service (One-Time)', unit: 'Job' }
        : { ...EMPTY_LINE, item_mode: 'catalog' }
    );
  };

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
    const isServicePr = header.pr_category === 'service' || draftLine.item_mode === 'service_catalog' || draftLine.item_mode === 'provisional_service';
    const qty = isServicePr ? 1 : Number(draftLine.requested_qty);
    if (!isServicePr && (!qty || qty <= 0)) {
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
    } else if (draftLine.item_mode === 'service_catalog') {
      if (!draftLine.service_id) {
        toast.error('Select a Service from SPIND Service Master.');
        return;
      }
    } else if (draftLine.item_mode === 'provisional_stock') {
      if (!draftLine.material_name.trim()) {
        toast.error('Enter the unlisted Material / Item Name.');
        return;
      }
    } else if (draftLine.item_mode === 'provisional_service') {
      if (!draftLine.material_name.trim()) {
        toast.error('Enter the unlisted Service Name / Scope.');
        return;
      }
    } else if (draftLine.item_mode === 'non_stock_expense') {
      if (!draftLine.material_name.trim()) {
        toast.error('Enter Expense Description.');
        return;
      }
    }

    if ((draftLine.item_mode === 'service_catalog' || draftLine.item_mode === 'provisional_service') && draftLine.service_type === 'AMC') {
      if (!draftLine.contract_start_date || !draftLine.contract_end_date) {
        toast.error('AMC services require Contract Start Date and End Date.');
        return;
      }
      if (draftLine.contract_end_date <= draftLine.contract_start_date) {
        toast.error('AMC Contract End Date must be after Start Date.');
        return;
      }
    }

    setItems((prev) => [
      ...prev,
      {
        ...draftLine,
        requested_qty: isServicePr ? 1 : draftLine.requested_qty,
        _tmpKey: Date.now() + Math.random(),
      },
    ]);
    setDraftLine({
      ...EMPTY_LINE,
      item_mode: draftLine.item_mode,
      material_type: draftLine.item_mode === 'catalog' ? draftLine.material_type : '',
      unit:
        draftLine.item_mode === 'catalog'
          ? (draftLine.material_type === 'Raw Materials' ? 'Kg' : 'Nos')
          : draftLine.item_mode === 'service_catalog'
            ? 'Job'
            : '',
      gst_percent: draftLine.item_mode === 'catalog' || draftLine.item_mode === 'service_catalog' ? '18' : '',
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
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-bold text-[#043464] text-sm uppercase tracking-wider">
              1. Requisition Header
            </h2>
            <div className="inline-flex rounded-lg border border-slate-200 p-1 bg-slate-50">
              <button
                type="button"
                onClick={() => switchPrCategory('goods')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  header.pr_category !== 'service'
                    ? 'bg-[#043464] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Goods / Material PR
              </button>
              <button
                type="button"
                onClick={() => switchPrCategory('service')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  header.pr_category === 'service'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" /> Service PR (Repair / AMC)
              </button>
            </div>
          </div>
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

            {/* Item Modes (Goods vs Service) */}
            {header.pr_category === 'service' ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDraftLine({ ...EMPTY_LINE, item_mode: 'service_catalog', unit: 'Job' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                    draftLine.item_mode === 'service_catalog'
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" /> Catalog Service (Service Master)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraftLine({
                      ...EMPTY_LINE,
                      item_mode: 'provisional_service',
                      unit: 'Job',
                      gst_percent: '18',
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                    draftLine.item_mode === 'provisional_service'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-amber-50 text-amber-900 border-amber-200'
                  }`}
                >
                  <PackagePlus className="w-3.5 h-3.5" /> Unlisted Service (PSRV Promo)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraftLine({
                      ...EMPTY_LINE,
                      item_mode: 'non_stock_expense',
                      material_type: 'Service / Non-Stock',
                      unit: 'Job',
                      hsn_code: '',
                      gst_percent: '18',
                      expense_head: '',
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                    draftLine.item_mode === 'non_stock_expense'
                      ? 'bg-purple-700 text-white border-purple-700'
                      : 'bg-purple-50 text-purple-900 border-purple-200'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" /> One-Time Ad-hoc Expense
                </button>
              </div>
            ) : (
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
            )}
          </div>

          {(draftLine.item_mode === 'service_catalog' || draftLine.item_mode === 'provisional_service') && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {draftLine.item_mode === 'service_catalog' ? (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Select Service from Master *</label>
                    <select
                      value={draftLine.service_id}
                      onChange={(e) => handleSelectCatalogService(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    >
                      <option value="">-- Choose Service (One-Time / AMC / Calibration) --</option>
                      {activeServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.service_code}] {s.service_name} ({s.service_type} • Per {s.unit_name})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Unlisted Service Name / Scope *</label>
                    <input
                      value={draftLine.material_name}
                      onChange={(e) => setDraftLine({ ...draftLine, material_name: e.target.value })}
                      placeholder="e.g. Washing Machine PCB Board Repair or 1-Year AMC"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Service Type *</label>
                  <select
                    value={draftLine.service_type}
                    onChange={(e) => setDraftLine({
                      ...draftLine,
                      service_type: e.target.value,
                      visit_frequency: e.target.value === 'AMC' ? 'Quarterly' : 'One-Time',
                      scheduled_visits: e.target.value === 'AMC' ? '4' : '1',
                      unit: e.target.value === 'AMC' ? 'Visit' : (draftLine.unit || 'Job'),
                    })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    {SERVICE_TYPES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Company Asset / Machine</label>
                  <select
                    value={draftLine.asset_id}
                    onChange={(e) => handleSelectAsset(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    <option value="">-- Optional: Tag Asset / Machine --</option>
                    {activeAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        [{a.asset_code}] {a.asset_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {similarServices.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-100/70 border border-amber-300 text-xs text-amber-950">
                  <div className="font-bold flex items-center gap-1.5 mb-1">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    Similar services exist in Service Master! Click to switch:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {similarServices.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setDraftLine((p) => ({ ...p, item_mode: 'service_catalog' }));
                          handleSelectCatalogService(s.id);
                        }}
                        className="px-2 py-1 rounded bg-white border border-amber-400 hover:bg-amber-50 font-semibold cursor-pointer"
                      >
                        {s.service_code} — {s.service_name} ({s.service_type})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(draftLine.service_type === 'AMC' || draftLine.service_type === 'Rate Contract') && (
                <div className="p-3 rounded-lg bg-teal-50/80 border border-teal-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-teal-900 mb-1">Contract Start Date *</label>
                    <input
                      type="date"
                      value={draftLine.contract_start_date}
                      onChange={(e) => setDraftLine({ ...draftLine, contract_start_date: e.target.value })}
                      className="w-full border border-teal-300 bg-white rounded-lg px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-teal-900 mb-1">Contract End Date *</label>
                    <input
                      type="date"
                      value={draftLine.contract_end_date}
                      onChange={(e) => setDraftLine({ ...draftLine, contract_end_date: e.target.value })}
                      className="w-full border border-teal-300 bg-white rounded-lg px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-teal-900 mb-1">Visit Frequency</label>
                    <select
                      value={draftLine.visit_frequency}
                      onChange={(e) => setDraftLine({ ...draftLine, visit_frequency: e.target.value })}
                      className="w-full border border-teal-300 bg-white rounded-lg px-3 py-1.5 text-xs"
                    >
                      {VISIT_FREQUENCIES.map((vf) => <option key={vf} value={vf}>{vf}</option>)}
                    </select>
                  </div>
                  <div className="flex items-end pb-1.5">
                    <label className="flex items-center gap-2 text-xs font-semibold text-teal-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(draftLine.spares_included)}
                        onChange={(e) => setDraftLine({ ...draftLine, spares_included: e.target.checked })}
                      />
                      Comprehensive (Spares Included)
                    </label>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Asset / Location Note</label>
                  <input
                    value={draftLine.asset_name}
                    onChange={(e) => setDraftLine({ ...draftLine, asset_name: e.target.value })}
                    placeholder="e.g. Utility Wing Washing Machine"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Head</label>
                  <select
                    value={draftLine.expense_head}
                    onChange={(e) => setDraftLine({ ...draftLine, expense_head: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
                  >
                    <option value="">-- Optional --</option>
                    {EXPENSE_HEADS.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}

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

          {/* Common Qty & Specs Row (Qty hidden for Service PR) */}
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm items-end">
            {header.pr_category !== 'service' && (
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
            )}
            <div className={header.pr_category === 'service' ? 'sm:col-span-3' : 'sm:col-span-2'}>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {header.pr_category === 'service' ? 'Scope of Work / Service Notes' : 'Technical Specs / Line Notes'}
              </label>
              <input
                value={draftLine.specs}
                onChange={(e) => setDraftLine({ ...draftLine, specs: e.target.value })}
                placeholder={header.pr_category === 'service' ? 'Describe issue, SLA expectations, or AMC coverage...' : 'Make, model, dimension, machine compatibility...'}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <button
              type="button"
              onClick={handleAddLine}
              className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {header.pr_category === 'service' ? 'Add Service' : 'Add Line'}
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
                  <th className="px-4 py-2.5">{header.pr_category === 'service' ? 'Service / Asset & Scope' : 'Material / Specs'}</th>
                  <th className="px-4 py-2.5">Type / Expense</th>
                  <th className="px-4 py-2.5 text-right">{header.pr_category === 'service' ? 'Schedule' : 'Qty'}</th>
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
                        {it.item_mode === 'service_catalog' && (
                          <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold">
                            Service • {it.service_type || 'One-Time'}
                          </span>
                        )}
                        {it.item_mode === 'provisional_stock' && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                            {it.provisional_code || 'Unlisted (PROV)'}
                          </span>
                        )}
                        {it.item_mode === 'provisional_service' && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                            {it.provisional_code || 'Unlisted (PSRV)'} • {it.service_type || 'Service'}
                          </span>
                        )}
                        {it.item_mode === 'non_stock_expense' && (
                          <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold">Non-Stock</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-800">{it.material_name}</div>
                        {it.asset_name && <div className="text-xs text-teal-700 font-medium">Asset: {it.asset_name}</div>}
                        {it.contract_start_date && it.contract_end_date && (
                          <div className="text-xs text-slate-500">
                            Contract: {it.contract_start_date} → {it.contract_end_date} ({it.visit_frequency})
                          </div>
                        )}
                        {it.grade && <div className="text-xs text-slate-500">Grade: {it.grade}</div>}
                        {it.specs && <div className="text-xs text-slate-400">{it.specs}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        <div>{it.material_type || <span className="italic text-amber-700">Pending Master Config</span>}</div>
                        {it.expense_head && <div className="text-purple-700">{it.expense_head}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {header.pr_category === 'service'
                          ? `${it.service_type || 'One-Time'}${it.visit_frequency && it.service_type === 'AMC' ? ` (${it.visit_frequency})` : ''}`
                          : `${it.requested_qty} ${it.unit}`}
                      </td>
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
