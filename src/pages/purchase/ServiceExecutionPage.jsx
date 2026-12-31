import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Wrench,
  CalendarClock,
  CheckCircle2,
  Plus,
  Trash2,
  Receipt,
  AlertTriangle,
  Cog,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import { useErp } from '../../context/ErpContext';
import {
  PART_SOURCES,
  SERVICE_LOG_TYPES,
  createServiceLog,
  getAllServiceLogs,
  getExecutableServicePOs,
} from '../../services/repositories/serviceLogRepo';
import { getActiveBatches } from '../../services/repositories/stockRepo';
import { formatCurrency, formatDate } from '../../utils/formatters';

const EMPTY_PART = {
  part_name: '',
  part_source: 'vendor_included',
  extra_cost: '',
  warranty_months: '6',
  old_part_note: '',
  batch_id: '',
  store_qty: '1',
};

export default function ServiceExecutionPage() {
  const [searchParams] = useSearchParams();
  const initialPoId = searchParams.get('poId') || '';
  const navigate = useNavigate();
  const { currentRole } = useErp();

  const servicePos = getExecutableServicePOs();
  const allLogs = getAllServiceLogs();
  const activeBatches = getActiveBatches();

  const [selectedPoId, setSelectedPoId] = useState(
    initialPoId || (servicePos[0]?.id ? String(servicePos[0].id) : '')
  );
  const selectedPo = servicePos.find((p) => p.id === Number(selectedPoId)) || null;
  const isAmcPo = Boolean(selectedPo?.items?.some((it) => it.service_type === 'AMC'));

  const buildDefaultForm = (po) => {
    const firstItem = po?.items?.[0] || {};
    const amc = po?.items?.some((it) => it.service_type === 'AMC');
    const nextSlot = po?.amc_schedule?.find((s) => s.status !== 'Completed');
    return {
      service_date: new Date().toISOString().split('T')[0],
      log_type: amc ? 'Preventive Visit' : firstItem.service_type === 'Installation / Calibration' ? 'Installation / Calibration' : 'One-Time Repair',
      visit_label: nextSlot ? nextSlot.label : (firstItem.service_type || 'One-Time'),
      technician_name: '',
      job_sheet_no: '',
      machine_status: 'Working',
      verified_by: currentRole?.label || '',
      warranty_months: '3',
      work_summary: '',
      parts_changed: false,
    };
  };

  const [form, setForm] = useState(() => buildDefaultForm(selectedPo));
  const [partsReplaced, setPartsReplaced] = useState([]);

  const handleSelectPo = (poId) => {
    setSelectedPoId(poId);
    const po = servicePos.find((p) => p.id === Number(poId)) || null;
    setForm(buildDefaultForm(po));
    setPartsReplaced([]);
  };

  const addPartRow = () => {
    setPartsReplaced((prev) => [...prev, { ...EMPTY_PART, _k: Date.now() + Math.random() }]);
  };

  const updatePartRow = (idx, field, val) => {
    setPartsReplaced((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, [field]: val };
        if (field === 'batch_id' && val) {
          const b = activeBatches.find((x) => x.id === Number(val));
          if (b && !next.part_name) {
            next.part_name = b.material_name;
          }
        }
        return next;
      })
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      const created = createServiceLog({
        po_id: selectedPoId,
        ...form,
        parts_replaced: partsReplaced,
      });
      toast.success(`${created.log_number} recorded for ${created.po_number}`);
      const updatedPo = getExecutableServicePOs().find((p) => p.id === Number(selectedPoId));
      setForm(buildDefaultForm(updatedPo));
      setPartsReplaced([]);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const logColumns = [
    {
      key: 'log_number',
      label: 'Log No.',
      minWidth: '130px',
      render: (r) => <span className="font-mono font-bold text-xs text-[#043464]">{r.log_number}</span>,
    },
    {
      key: 'po_number',
      label: 'Service PO & Asset',
      minWidth: '210px',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-bold text-teal-800">{r.po_number} • {r.service_type}</div>
          <div className="font-semibold text-slate-800 text-xs">{r.service_name}</div>
          {r.asset_name && <div className="text-[11px] text-slate-500">Asset: {r.asset_name}</div>}
        </div>
      ),
    },
    {
      key: 'log_type',
      label: 'Visit / Work Details',
      minWidth: '200px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-800">
            {r.log_type} {r.visit_label ? `(${r.visit_label})` : ''}
          </div>
          <div className="text-slate-500">
            {formatDate(r.service_date)} • Tech: {r.technician_name} {r.job_sheet_no ? `• JS: ${r.job_sheet_no}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'parts_changed',
      label: 'Spare Parts Changed',
      minWidth: '210px',
      render: (r) =>
        r.parts_changed && r.parts_replaced?.length > 0 ? (
          <div className="space-y-1 text-xs">
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
              {r.parts_replaced.length} Part(s) Changed
            </span>
            {r.parts_replaced.map((pt) => (
              <div key={pt.id} className="text-[11px] text-slate-700">
                • {pt.part_name}{' '}
                {pt.part_source === 'vendor_extra' && (
                  <span className="text-rose-700 font-semibold">(+{formatCurrency(pt.extra_cost)})</span>
                )}
                {pt.part_source === 'company_store' && (
                  <span className="text-indigo-700 font-semibold">(Store: {pt.internal_batch_number})</span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <span className="text-xs text-slate-400">No parts changed</span>
        ),
    },
    {
      key: 'machine_status',
      label: 'Sign-Off',
      minWidth: '140px',
      render: (r) => (
        <div className="text-xs">
          <span
            className={`px-2 py-0.5 rounded-full font-semibold ${
              r.machine_status === 'Working' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
            }`}
          >
            {r.machine_status}
          </span>
          {r.verified_by && <div className="text-[11px] text-slate-500 mt-0.5">By: {r.verified_by}</div>}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Billing',
      minWidth: '120px',
      render: (r) => (
        <button
          type="button"
          onClick={() => navigate(`/stock/invoices?poId=${r.po_id}&logId=${r.id}`)}
          className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <Receipt className="w-3 h-3" /> Bill Now
        </button>
      ),
    },
  ];

  return (
    <Layout
      title="Service Execution, AMC Visit Log & Spare Parts Replaced"
      subtitle="Post-PO-Approval execution tracking for One-Time repairs and AMC scheduled/breakdown visits — no GRN or QC required"
    >
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-teal-700 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="font-bold text-sm flex items-center gap-2">
              <Wrench className="w-4 h-4" /> Log Completed Service / AMC Visit ({servicePos.length} Service POs)
            </div>
            {servicePos.length > 0 && (
              <select
                value={selectedPoId}
                onChange={(e) => handleSelectPo(e.target.value)}
                className="bg-white text-slate-900 rounded-lg px-3 py-1.5 text-xs font-semibold min-w-[260px]"
              >
                <option value="">-- Select Approved Service PO --</option>
                {servicePos.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} — {po.name} ({po.items?.[0]?.service_type || 'Service'})
                  </option>
                ))}
              </select>
            )}
          </div>

          {!selectedPo ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              {servicePos.length === 0
                ? 'No Approved Service POs found yet. Create and approve a Service PO first.'
                : 'Select an Approved Service PO above to record a repair or AMC visit.'}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-5 space-y-5">
              {/* PO Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500">Service &amp; Type:</span>
                  <strong className="block text-slate-800">{selectedPo.items?.[0]?.material_name}</strong>
                  <span className="text-teal-700 font-semibold">{selectedPo.items?.[0]?.service_type || 'One-Time'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Asset / Machine:</span>
                  <strong className="block text-slate-800">{selectedPo.items?.[0]?.asset_name || 'General / Facility'}</strong>
                  <span className="text-slate-500">Vendor: {selectedPo.name}</span>
                </div>
                <div>
                  <span className="text-slate-500">Contract Period / Status:</span>
                  <strong className="block text-slate-800">
                    {selectedPo.contract_start_date
                      ? `${formatDate(selectedPo.contract_start_date)} → ${formatDate(selectedPo.contract_end_date)}`
                      : 'One-Time Service'}
                  </strong>
                  <div className="mt-1"><StatusBadge status={selectedPo.effective_status} /></div>
                </div>
                <div>
                  <span className="text-slate-500">PO Fee / Pending Balance:</span>
                  <strong className="block text-[#043464] text-sm tabular-nums">
                    {formatCurrency(selectedPo.items?.reduce((s, it) => s + Number(it.taxable_amount || it.rate || 0), 0))}
                  </strong>
                  <span className="text-slate-500 tabular-nums">
                    Pending to Bill: {formatCurrency(selectedPo.items?.reduce((s, it) => s + Number(it.pending_amount || 0), 0))}
                  </span>
                </div>
              </div>

              {/* AMC Schedule Tracker */}
              {isAmcPo && selectedPo.amc_schedule?.length > 0 && (
                <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-2">
                  <div className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4" /> AMC Preventive Visit Schedule ({selectedPo.items?.[0]?.visit_frequency || 'Quarterly'})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {selectedPo.amc_schedule.map((slot) => (
                      <button
                        key={slot.slot_index}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            log_type: 'Preventive Visit',
                            visit_label: slot.label,
                          }))
                        }
                        className={`p-2.5 rounded-lg border text-left text-xs cursor-pointer transition ${
                          slot.status === 'Completed'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : slot.status === 'Overdue'
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : 'bg-white border-teal-200 hover:bg-teal-100/50 text-slate-800'
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between">
                          <span>{slot.label}</span>
                          <span className="text-[10px] uppercase">{slot.status}</span>
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">
                          {slot.status === 'Completed' ? `Done: ${formatDate(slot.completed_date)}` : `Due: ${formatDate(slot.due_date)}`}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Execution Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Service Date *</label>
                  <input type="date" value={form.service_date} onChange={(e) => setForm({ ...form, service_date: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Execution Type *</label>
                  <select value={form.log_type} onChange={(e) => setForm({ ...form, log_type: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    {SERVICE_LOG_TYPES.map((lt) => <option key={lt} value={lt}>{lt}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Visit / Milestone Label</label>
                  <input value={form.visit_label} onChange={(e) => setForm({ ...form, visit_label: e.target.value })} placeholder="e.g. Visit Q1 / Breakdown #1" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Technician / Engineer *</label>
                  <input value={form.technician_name} onChange={(e) => setForm({ ...form, technician_name: e.target.value })} placeholder="e.g. Deepak Verma" className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Job Sheet / Report No.</label>
                  <input value={form.job_sheet_no} onChange={(e) => setForm({ ...form, job_sheet_no: e.target.value })} placeholder="JS-2026-01" className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Machine / Asset Status</label>
                  <select value={form.machine_status} onChange={(e) => setForm({ ...form, machine_status: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    <option value="Working">Working Normally</option>
                    <option value="Needs Follow-up">Needs Follow-up / Rework</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Service Warranty (Months)</label>
                  <input type="number" min="0" value={form.warranty_months} onChange={(e) => setForm({ ...form, warranty_months: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Verified / Signed Off By</label>
                  <input value={form.verified_by} onChange={(e) => setForm({ ...form, verified_by: e.target.value })} placeholder="Dept Requester / Maint. Head" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Work Performed Summary *</label>
                  <textarea rows={2} value={form.work_summary} onChange={(e) => setForm({ ...form, work_summary: e.target.value })} placeholder="Describe diagnostics, repair actions, spin/load tests performed..." className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
                </div>
              </div>

              {/* Spare Parts Changed Section */}
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-sm font-bold text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.parts_changed}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm({ ...form, parts_changed: checked });
                        if (checked && partsReplaced.length === 0) {
                          setPartsReplaced([{ ...EMPTY_PART, _k: Date.now() }]);
                        }
                      }}
                    />
                    <Cog className="w-4 h-4 text-amber-700" />
                    Any Spare Parts Changed in This Service?
                  </label>
                  {form.parts_changed && (
                    <button
                      type="button"
                      onClick={addPartRow}
                      className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Replaced Part
                    </button>
                  )}
                </div>

                {form.parts_changed && (
                  <div className="space-y-2.5">
                    {partsReplaced.map((pt, idx) => (
                      <div key={pt._k || idx} className="p-3 rounded-lg bg-white border border-amber-200 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs items-end">
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">Spare Part Name *</label>
                          <input
                            value={pt.part_name}
                            onChange={(e) => updatePartRow(idx, 'part_name', e.target.value)}
                            placeholder="e.g. Drain Pump Assembly / Drive Belt"
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">Part Source *</label>
                          <select
                            value={pt.part_source}
                            onChange={(e) => updatePartRow(idx, 'part_source', e.target.value)}
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                          >
                            {PART_SOURCES.map((ps) => <option key={ps.id} value={ps.id}>{ps.label}</option>)}
                          </select>
                        </div>
                        {pt.part_source === 'vendor_extra' && (
                          <div>
                            <label className="block font-semibold text-rose-800 mb-1">Extra Cost (₹)</label>
                            <input
                              type="number"
                              step="0.01"
                              value={pt.extra_cost}
                              onChange={(e) => updatePartRow(idx, 'extra_cost', e.target.value)}
                              placeholder="0.00"
                              className="w-full border border-rose-300 rounded px-2.5 py-1.5 text-right font-semibold"
                            />
                          </div>
                        )}
                        {pt.part_source === 'company_store' && (
                          <>
                            <div className="sm:col-span-2">
                              <label className="block font-semibold text-indigo-800 mb-1">Issue From Store Batch *</label>
                              <select
                                value={pt.batch_id}
                                onChange={(e) => updatePartRow(idx, 'batch_id', e.target.value)}
                                className="w-full border border-indigo-300 rounded px-2.5 py-1.5"
                              >
                                <option value="">-- Select Store Batch --</option>
                                {activeBatches.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.internal_batch_number} — {b.material_name} (Avail: {b.remaining_qty} {b.unit})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold text-indigo-800 mb-1">Issue Qty *</label>
                              <input
                                type="number"
                                step="0.01"
                                value={pt.store_qty}
                                onChange={(e) => updatePartRow(idx, 'store_qty', e.target.value)}
                                className="w-full border border-indigo-300 rounded px-2.5 py-1.5 text-right"
                              />
                            </div>
                          </>
                        )}
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Part Warranty (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={pt.warranty_months}
                            onChange={(e) => updatePartRow(idx, 'warranty_months', e.target.value)}
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                          />
                        </div>
                        <div className={pt.part_source === 'vendor_included' ? 'sm:col-span-1 flex gap-1.5 items-end' : 'sm:col-span-2 flex gap-1.5 items-end'}>
                          <div className="flex-1">
                            <label className="block font-semibold text-slate-700 mb-1">Old Part / Note</label>
                            <input
                              value={pt.old_part_note}
                              onChange={(e) => updatePartRow(idx, 'old_part_note', e.target.value)}
                              placeholder="Old part returned"
                              className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setPartsReplaced((p) => p.filter((_, i) => i !== idx))}
                            className="p-2 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Remove Part"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {partsReplaced.some((p) => p.part_source === 'vendor_extra') && (
                      <div className="flex items-center gap-2 text-xs text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Extra chargeable spares will appear automatically when billing this Service Log in Vendor Bills.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Save Service Execution Log
                </button>
              </div>
            </form>
          )}
        </div>

        <div>
          <h2 className="font-bold text-[#043464] text-base mb-3">Service Execution &amp; Spare Replacement History ({allLogs.length})</h2>
          <DataTable columns={logColumns} data={allLogs} searchPlaceholder="Search log no., PO, asset, technician, or spare part..." />
        </div>
      </div>
    </Layout>
  );
}
