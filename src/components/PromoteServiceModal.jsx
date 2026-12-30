import { useState } from 'react';
import { X, Sparkles, Link2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useErp } from '../context/ErpContext';
import { EXPENSE_HEADS, SERVICE_TYPES, VISIT_FREQUENCIES } from '../data/seedData';
import {
  promoteProvisionalService,
  suggestNextServiceCode,
} from '../services/repositories/masterRepo';

export default function PromoteServiceModal({ provisionalService, onClose, onSuccess }) {
  const { db, currentRole } = useErp();
  const [mode, setMode] = useState('new'); // 'new' | 'map_existing'

  const unitMatch = (db.units || []).find(
    (u) => u.unit_name.toLowerCase() === (provisionalService?.unit || '').toLowerCase()
  );

  const [form, setForm] = useState({
    service_code: suggestNextServiceCode(),
    service_name: provisionalService?.service_name || provisionalService?.material_name || '',
    service_type: provisionalService?.service_type || SERVICE_TYPES[0],
    sac_code: provisionalService?.sac_code || provisionalService?.hsn_code || '998714',
    unit_id: unitMatch ? String(unitMatch.id) : String((db.units || []).find((u) => u.unit_name === 'Job')?.id || db.units?.[0]?.id || ''),
    gst_percent: String(provisionalService?.gst_percent || '18'),
    default_rate: String(provisionalService?.estimated_rate || provisionalService?.rate || 0),
    expense_head: provisionalService?.expense_head || EXPENSE_HEADS[0],
    visit_frequency: provisionalService?.visit_frequency || 'One-Time',
    default_visits: String(provisionalService?.scheduled_visits || 1),
    spares_included: Boolean(provisionalService?.spares_included),
    description: provisionalService?.specs || '',
  });

  const [existingServiceId, setExistingServiceId] = useState('');
  const [saving, setSaving] = useState(false);

  if (!provisionalService) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = promoteProvisionalService({
        provisionalCode: provisionalService.provisional_code,
        mode,
        newServicePayload: form,
        existingServiceId,
        actorName: currentRole.label,
      });
      toast.success(
        `${provisionalService.provisional_code} → ${res.targetService.service_code} (${res.targetService.service_name}) linked across PR, RFQ & PO!`
      );
      onSuccess?.(res);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 bg-[#043464] text-white flex items-center justify-between rounded-t-2xl">
          <div>
            <div className="text-xs uppercase tracking-wider text-indigo-200 font-semibold">
              Add Unlisted Service to SPIND Service Master (Pre-PO / Pre-SRN)
            </div>
            <h3 className="text-lg font-bold flex items-center gap-2">
              Promote {provisionalService.provisional_code} — {provisionalService.service_name || provisionalService.material_name}
            </h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                mode === 'new'
                  ? 'border-[#043464] bg-[#043464]/5 ring-2 ring-[#043464]/20'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm text-[#043464]">
                <Sparkles className="w-4 h-4" /> Create New Service Master
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Mint an official SRV-XXX code with SAC &amp; GST and backfill PR, RFQ &amp; PO lines.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('map_existing')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                mode === 'map_existing'
                  ? 'border-teal-700 bg-teal-50/60 ring-2 ring-teal-500/20'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm text-teal-800">
                <Link2 className="w-4 h-4" /> Map to Existing Service
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Avoid duplicates by linking to a service already registered in Service Master.
              </p>
            </button>
          </div>

          {mode === 'new' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Code *</label>
                <input
                  value={form.service_code}
                  onChange={(e) => setForm({ ...form, service_code: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono uppercase"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Type *</label>
                <select
                  value={form.service_type}
                  onChange={(e) => setForm({ ...form, service_type: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  {SERVICE_TYPES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Official Service Name *</label>
                <input
                  value={form.service_name}
                  onChange={(e) => setForm({ ...form, service_name: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SAC Code *</label>
                <input
                  value={form.sac_code}
                  onChange={(e) => setForm({ ...form, sac_code: e.target.value })}
                  placeholder="998714"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Unit *</label>
                <select
                  value={form.unit_id}
                  onChange={(e) => setForm({ ...form, unit_id: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  {(db.units || []).map((u) => <option key={u.id} value={u.id}>{u.unit_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GST %</label>
                <select
                  value={form.gst_percent}
                  onChange={(e) => setForm({ ...form, gst_percent: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  {['0', '5', '12', '18', '28'].map((g) => <option key={g} value={g}>{g}%</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Rate (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.default_rate}
                  onChange={(e) => setForm({ ...form, default_rate: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Visit Frequency</label>
                <select
                  value={form.visit_frequency}
                  onChange={(e) => setForm({ ...form, visit_frequency: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  {VISIT_FREQUENCIES.map((vf) => <option key={vf} value={vf}>{vf}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Head</label>
                <select
                  value={form.expense_head}
                  onChange={(e) => setForm({ ...form, expense_head: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  {EXPENSE_HEADS.map((eh) => <option key={eh} value={eh}>{eh}</option>)}
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <label className="block text-xs font-semibold text-slate-700">
                Select Existing Official Service *
              </label>
              <select
                value={existingServiceId}
                onChange={(e) => setExistingServiceId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5"
                required
              >
                <option value="">-- Choose Service from Master --</option>
                {(db.services || []).filter((s) => s.active !== false).map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.service_code}] {s.service_name} ({s.service_type} • SAC: {s.sac_code || '—'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Promoting...' : mode === 'new' ? 'Create Service & Unlock PO' : 'Map Service & Unlock PO'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
