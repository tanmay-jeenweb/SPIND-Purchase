import { useMemo, useState } from 'react';
import { Plus, Edit3, Copy, Power, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import { useErp } from '../../context/ErpContext';
import {
  saveMaterial,
  toggleMaterialActive,
  deleteMaterial,
  suggestNextMaterialCode,
} from '../../services/repositories/masterRepo';
import { getStockSummaryByMaterial } from '../../services/repositories/stockRepo';
import { formatCurrency } from '../../utils/formatters';

const EMPTY_FORM = {
  material_type: 'Raw Materials',
  material_code: '',
  product_code: '',
  color: '',
  color_code: '',
  material_name: '',
  unit_id: '',
  hsn_code: '',
  material_group_id: '',
  gst_percent: '18',
  self_val: '',
  purchase_val: '',
  minimum_quantity: '0',
  details: '',
  remarks: '',
};

export default function MaterialMasterPage() {
  const { db } = useErp();
  const [selectedType, setSelectedType] = useState('ALL');
  const [showInactive, setShowInactive] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const stockMaterials = getStockSummaryByMaterial();

  const filteredData = useMemo(() => {
    return stockMaterials.filter((m) => {
      if (!showInactive && m.active === false) return false;
      if (selectedType !== 'ALL' && m.material_type !== selectedType) return false;
      return true;
    });
  }, [stockMaterials, selectedType, showInactive]);

  const openCreate = (presetType = 'Raw Materials') => {
    const typeToUse = selectedType !== 'ALL' ? selectedType : presetType;
    setEditId(null);
    setForm({
      ...EMPTY_FORM,
      material_type: typeToUse,
      material_code: typeToUse === 'Finished Goods' ? '' : suggestNextMaterialCode(typeToUse),
      unit_id: String(db.units?.[0]?.id || ''),
    });
    setModalOpen(true);
  };

  const openEditOrReplica = (mat, isReplica = false) => {
    setEditId(isReplica ? null : mat.id);
    setForm({
      material_type: mat.material_type || 'Store Consumed',
      material_code: isReplica ? suggestNextMaterialCode(mat.material_type) : mat.material_code,
      product_code: mat.product_code || '',
      color: mat.color || '',
      color_code: isReplica ? '' : (mat.color_code || ''),
      material_name: isReplica ? `${mat.material_name} (Copy)` : mat.material_name,
      unit_id: mat.unit_id ? String(mat.unit_id) : '',
      hsn_code: mat.hsn_code || '',
      material_group_id: mat.material_group_id ? String(mat.material_group_id) : '',
      gst_percent: String(mat.gst_percent ?? '18'),
      self_val: mat.self_val ?? '',
      purchase_val: mat.purchase_val ?? '',
      minimum_quantity: String(mat.minimum_quantity ?? 0),
      details: mat.details || '',
      remarks: mat.remarks || '',
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    try {
      saveMaterial(form, editId);
      toast.success(editId ? 'Material updated' : 'Material created in SPIND Master');
      setModalOpen(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const isFG = form.material_type === 'Finished Goods' || form.material_type.toLowerCase().includes('finish');
  const isRM = form.material_type === 'Raw Materials' || form.material_type.toLowerCase().includes('raw');

  const columns = [
    {
      key: 'material_code',
      label: 'Code & Prefix',
      minWidth: '140px',
      render: (row) => (
        <div>
          <div className="font-mono font-bold text-[#043464] flex items-center gap-1.5">
            {row.prefix && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[#043464]">
                {row.prefix}
              </span>
            )}
            <span>{row.material_code}</span>
          </div>
          {row.product_code && (
            <div className="text-[11px] text-slate-500">
              {row.product_code} • {row.color} ({row.color_code})
            </div>
          )}
          {!row.product_code && row.material_type === 'Raw Materials' && (
            <div className="text-[10px] text-amber-700 font-semibold">[RM 3-Digit]</div>
          )}
        </div>
      ),
    },
    {
      key: 'material_name',
      label: 'Material Name',
      minWidth: '210px',
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-800">{row.material_name}</div>
          {row.details && <div className="text-xs text-slate-500 truncate max-w-xs">{row.details}</div>}
        </div>
      ),
    },
    {
      key: 'material_type',
      label: 'Material Type',
      minWidth: '150px',
      render: (row) => (
        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-[#043464] border border-indigo-100">
          {row.material_type}
        </span>
      ),
    },
    {
      key: 'material_group_name',
      label: 'Group / Unit',
      minWidth: '140px',
      render: (row) => (
        <div className="text-xs">
          <div className="font-medium text-slate-700">{row.material_group_name || '—'}</div>
          <div className="text-slate-500">Unit: <strong>{row.unit_name || '—'}</strong> • HSN: {row.hsn_code || '—'}</div>
        </div>
      ),
    },
    {
      key: 'purchase_val',
      label: 'Rate / GST',
      minWidth: '120px',
      render: (row) => (
        <div className="text-xs tabular-nums">
          <div className="font-semibold text-slate-800">{formatCurrency(row.purchase_val)}</div>
          <div className="text-slate-500">GST {row.gst_percent || 0}%</div>
        </div>
      ),
    },
    {
      key: 'stock_on_hand',
      label: 'Stock / Min',
      minWidth: '130px',
      render: (row) => (
        <div className="text-xs tabular-nums">
          <span className={`font-bold ${row.is_low_stock ? 'text-rose-600' : 'text-emerald-700'}`}>
            {row.stock_on_hand} {row.unit_name}
          </span>
          <div className="text-slate-400">Min: {row.minimum_quantity || 0}</div>
        </div>
      ),
    },
    {
      key: 'active',
      label: 'Status',
      minWidth: '90px',
      render: (row) => (
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${
            row.active !== false
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-slate-100 text-slate-500 border-slate-200'
          }`}
        >
          {row.active !== false ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '140px',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEditOrReplica(row, false)}
            title="Edit"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openEditOrReplica(row, true)}
            title="Create Replica"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-indigo-50 text-[#043464] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              toggleMaterialActive(row.id);
              toast.success(`Material ${row.active !== false ? 'deactivated' : 'activated'}`);
            }}
            title={row.active !== false ? 'Deactivate' : 'Activate'}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-amber-50 text-amber-700 cursor-pointer"
          >
            <Power className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!window.confirm(`Delete "${row.material_name}"?`)) return;
              try {
                deleteMaterial(row.id);
                toast.success('Material deleted');
              } catch (err) {
                toast.error(err.message);
              }
            }}
            title="Delete"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout
      title="SPIND Material Master (Multi-Type Registry)"
      subtitle="Mirrors SPIND's 8 Material Types with type-specific code validation, HSN, valuation, and minimum stock thresholds"
      actions={
        <button
          type="button"
          onClick={() => openCreate()}
          className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Material
        </button>
      }
    >
      {/* SPIND Material Type Filter Pills */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedType('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
            selectedType === 'ALL'
              ? 'bg-[#043464] text-white border-[#043464]'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          All Types ({stockMaterials.filter((m) => showInactive || m.active !== false).length})
        </button>
        {(db.material_types || []).map((t) => {
          const count = stockMaterials.filter(
            (m) => m.material_type === t.material_type_name && (showInactive || m.active !== false)
          ).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedType(t.material_type_name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                selectedType === t.material_type_name
                  ? 'bg-[#043464] text-white border-[#043464]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.prefix ? `[${t.prefix}] ` : ''}
              {t.material_type_name} ({count})
            </button>
          );
        })}
      </div>

      <DataTable
        columns={columns}
        data={filteredData}
        searchPlaceholder="Search by code, name, HSN, or group..."
        toolbarExtra={
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show Inactive
          </label>
        }
      />

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 bg-[#043464] text-white flex items-center justify-between rounded-t-2xl">
              <h3 className="font-bold text-base">
                {editId ? 'Edit Material Master' : 'Create Material Master'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 hover:bg-white/15 rounded cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Material Type *</label>
                  <select
                    value={form.material_type}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        material_type: nextType,
                        material_code: editId ? prev.material_code : (nextType === 'Finished Goods' ? '' : suggestNextMaterialCode(nextType)),
                      }));
                    }}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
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
                        placeholder="SI0033"
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Color Code (2d) *</label>
                      <input
                        value={form.color_code}
                        onChange={(e) => setForm({ ...form, color_code: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                        placeholder="01"
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                        required
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isRM ? 'RM Code (Exact 3 Digits) *' : 'Material Code *'}
                    </label>
                    <input
                      value={form.material_code}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          material_code: isRM ? e.target.value.replace(/\D/g, '').slice(0, 3) : e.target.value,
                        })
                      }
                      placeholder={isRM ? '004' : 'SC-001'}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-[#043464]"
                      required
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Material Name *</label>
                  <input
                    value={form.material_name}
                    onChange={(e) => setForm({ ...form, material_name: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
                  <select
                    value={form.unit_id}
                    onChange={(e) => setForm({ ...form, unit_id: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    required
                  >
                    <option value="">-- Select Unit --</option>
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
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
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
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GST %</label>
                  <input
                    type="number"
                    value={form.gst_percent}
                    onChange={(e) => setForm({ ...form, gst_percent: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Val (Ref Rate ₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.purchase_val}
                    onChange={(e) => setForm({ ...form, purchase_val: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Minimum Quantity (Reorder)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.minimum_quantity}
                    onChange={(e) => setForm({ ...form, minimum_quantity: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                {isFG && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Color Name</label>
                    <input
                      value={form.color}
                      onChange={(e) => setForm({ ...form, color: e.target.value })}
                      placeholder="e.g. Royal Blue"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Specification / Details</label>
                  <textarea
                    rows={2}
                    value={form.details}
                    onChange={(e) => setForm({ ...form, details: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white font-semibold cursor-pointer"
                >
                  {editId ? 'Save Changes' : 'Create Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
