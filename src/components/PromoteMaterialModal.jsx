import { useState } from 'react';
import { X, Sparkles, Link2, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useErp } from '../context/ErpContext';
import {
  promoteProvisionalLine,
  suggestNextMaterialCode,
  findSimilarMaterials,
} from '../services/repositories/masterRepo';

export default function PromoteMaterialModal({ provisionalItem, onClose, onSuccess }) {
  const { db, currentRole } = useErp();
  const [mode, setMode] = useState('new'); // 'new' | 'map_existing'

  const targetType = provisionalItem?.material_type || 'Store Consumed';
  const isRM = targetType === 'Raw Materials';
  const isFG = targetType === 'Finished Goods';

  const unitMatch = (db.units || []).find(
    (u) => u.unit_name.toLowerCase() === (provisionalItem?.unit || '').toLowerCase()
  );

  const [form, setForm] = useState({
    material_code: suggestNextMaterialCode(targetType),
    product_code: '',
    color: '',
    color_code: '',
    material_name: provisionalItem?.material_name || '',
    material_type: targetType,
    unit_id: unitMatch ? String(unitMatch.id) : String(db.units?.[0]?.id || ''),
    material_group_id: provisionalItem?.material_group_id ? String(provisionalItem.material_group_id) : '',
    hsn_code: provisionalItem?.hsn_code || '',
    gst_percent: String(provisionalItem?.gst_percent || '18'),
    minimum_quantity: String(provisionalItem?.minimum_quantity || 0),
    purchase_val: String(provisionalItem?.estimated_rate || provisionalItem?.rate || 0),
    details: provisionalItem?.specs || '',
    rm_group_id: provisionalItem?.rm_group_id ? String(provisionalItem.rm_group_id) : '',
    grade: provisionalItem?.grade || '',
  });

  const [existingMaterialId, setExistingMaterialId] = useState('');
  const [existingGrade, setExistingGrade] = useState('');
  const [saving, setSaving] = useState(false);

  const similar = findSimilarMaterials(form.material_name);
  const selectedExistingMat = (db.materials || []).find((m) => m.id === Number(existingMaterialId));
  const existingRmGrades = (db.raw_materials || []).filter(
    (r) => r.material_id === Number(existingMaterialId)
  );

  if (!provisionalItem) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = promoteProvisionalLine({
        provisionalCode: provisionalItem.provisional_code,
        mode,
        newMaterialPayload: form,
        rawMaterialGradePayload:
          form.material_type === 'Raw Materials'
            ? {
                rm_group_id: form.rm_group_id,
                grade: form.grade || 'STD',
                minimum_balance: form.minimum_quantity,
              }
            : null,
        existingMaterialId,
        existingGrade,
        actorName: currentRole.label,
      });
      toast.success(
        `${provisionalItem.provisional_code} → ${res.targetMaterial.material_code} (${res.targetMaterial.material_name}) linked across PR & PO!`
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
              Add Unlisted Material to SPIND Master (Pre-PO / Pre-GRN)
            </div>
            <h3 className="text-lg font-bold flex items-center gap-2">
              Promote {provisionalItem.provisional_code} — {provisionalItem.material_name}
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
                <Sparkles className="w-4 h-4" /> Create New Material Master
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Mint an official SKU in SPIND Material Master and backfill PR &amp; PO lines.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('map_existing')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                mode === 'map_existing'
                  ? 'border-[#043464] bg-[#043464]/5 ring-2 ring-[#043464]/20'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm text-teal-700">
                <Link2 className="w-4 h-4" /> Map to Existing SKU
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Link this provisional order to an existing Material Master item to avoid duplicates.
              </p>
            </button>
          </div>

          {similar.length > 0 && mode === 'new' && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <div className="font-bold flex items-center gap-1.5 mb-1">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Possible Similar Materials Already in Masters:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {similar.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMode('map_existing');
                      setExistingMaterialId(String(m.id));
                    }}
                    className="px-2 py-1 rounded bg-white border border-amber-300 hover:bg-amber-100 font-medium cursor-pointer"
                  >
                    {m.material_code} — {m.material_name} (Map?)
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'new' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Material Type *
                </label>
                <select
                  value={form.material_type}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      material_type: e.target.value,
                      material_code: suggestNextMaterialCode(e.target.value),
                    })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  {(db.material_types || []).map((t) => (
                    <option key={t.id} value={t.material_type_name}>
                      {t.material_type_name} ({t.prefix})
                    </option>
                  ))}
                </select>
              </div>

              {isFG ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Product Code *</label>
                    <input
                      value={form.product_code}
                      onChange={(e) => setForm({ ...form, product_code: e.target.value.toUpperCase() })}
                      placeholder="SI0034"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Color Code (2d) *</label>
                    <input
                      value={form.color_code}
                      onChange={(e) => setForm({ ...form, color_code: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                      placeholder="01"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isRM ? 'RM Code (3 Digits) *' : 'Official Material Code *'}
                  </label>
                  <input
                    value={form.material_code}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        material_code: isRM ? e.target.value.replace(/\D/g, '').slice(0, 3) : e.target.value,
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono font-bold text-[#043464]"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Material Name *</label>
                <input
                  value={form.material_name}
                  onChange={(e) => setForm({ ...form, material_name: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
                <select
                  value={form.unit_id}
                  onChange={(e) => setForm({ ...form, unit_id: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  {(db.units || []).map((u) => (
                    <option key={u.id} value={u.id}>{u.unit_name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Material Group</label>
                <select
                  value={form.material_group_id}
                  onChange={(e) => setForm({ ...form, material_group_id: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">-- Select Group --</option>
                  {(db.material_groups || []).map((g) => (
                    <option key={g.id} value={g.id}>{g.material_group_name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">HSN Code</label>
                <input
                  value={form.hsn_code}
                  onChange={(e) => setForm({ ...form, hsn_code: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GST %</label>
                  <input
                    type="number"
                    value={form.gst_percent}
                    onChange={(e) => setForm({ ...form, gst_percent: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Min Qty</label>
                  <input
                    type="number"
                    value={form.minimum_quantity}
                    onChange={(e) => setForm({ ...form, minimum_quantity: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {isRM && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">RM Group</label>
                    <select
                      value={form.rm_group_id}
                      onChange={(e) => setForm({ ...form, rm_group_id: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">-- Select RM Group --</option>
                      {(db.rm_groups || []).map((g) => (
                        <option key={g.id} value={g.id}>{g.rm_group_name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">RM Grade *</label>
                    <input
                      value={form.grade}
                      onChange={(e) => setForm({ ...form, grade: e.target.value })}
                      placeholder="e.g. H110MA"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      required
                    />
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Existing Material Master SKU *
                </label>
                <select
                  value={existingMaterialId}
                  onChange={(e) => {
                    setExistingMaterialId(e.target.value);
                    setExistingGrade('');
                  }}
                  required
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm"
                >
                  <option value="">-- Choose Existing Material --</option>
                  {(db.materials || [])
                    .filter((m) => m.active !== false)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        [{m.material_type}] {m.material_code} — {m.material_name} ({m.unit_name})
                      </option>
                    ))}
                </select>
              </div>

              {selectedExistingMat?.material_type === 'Raw Materials' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select RM Grade</label>
                  <select
                    value={existingGrade}
                    onChange={(e) => setExistingGrade(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm"
                  >
                    <option value="">-- Select Grade --</option>
                    {existingRmGrades.map((r) => (
                      <option key={r.id} value={r.grade}>
                        {r.grade} {r.ready_for_purchase ? '' : '(Not Ready)'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold bg-[#043464] hover:bg-[#03274b] text-white rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
            >
              {mode === 'new' ? 'Create Master & Link PR/PO' : 'Map Existing SKU & Link PR/PO'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
