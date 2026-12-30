import { useMemo, useState } from 'react';
import { Plus, Edit3, Trash2, X, CheckCircle2, Ban } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import { useErp } from '../../context/ErpContext';
import { saveRawMaterial, deleteRawMaterial } from '../../services/repositories/masterRepo';

const EMPTY = {
  material_id: '',
  rm_group_id: '',
  grade: '',
  minimum_balance: '0',
  ready_for_purchase: true,
  remark: '',
};

export default function RawMaterialMasterPage() {
  const { db } = useErp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const rawTypeMaterials = useMemo(
    () => (db.materials || []).filter((m) => m.material_type === 'Raw Materials' && m.active !== false),
    [db.materials]
  );

  const rows = useMemo(() => {
    return (db.raw_materials || []).map((rm) => {
      const mat = (db.materials || []).find((m) => m.id === rm.material_id);
      const grp = (db.rm_groups || []).find((g) => g.id === rm.rm_group_id);
      return {
        ...rm,
        material_name: mat?.material_name || '—',
        material_code: mat?.material_code || '',
        unit_name: mat?.unit_name || 'Kg',
        rm_group_name: grp?.rm_group_name || '—',
      };
    });
  }, [db.raw_materials, db.materials, db.rm_groups]);

  const openCreate = () => {
    setEditId(null);
    setForm({ ...EMPTY, material_id: String(rawTypeMaterials[0]?.id || '') });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditId(row.id);
    setForm({
      material_id: row.material_id ? String(row.material_id) : '',
      rm_group_id: row.rm_group_id ? String(row.rm_group_id) : '',
      grade: row.grade || '',
      minimum_balance: String(row.minimum_balance ?? 0),
      ready_for_purchase: Boolean(row.ready_for_purchase),
      remark: row.remark || '',
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    try {
      saveRawMaterial(form, editId);
      toast.success(editId ? 'Raw Material grade updated' : 'Raw Material grade added');
      setModalOpen(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'material_name',
      label: 'Raw Material Item',
      minWidth: '200px',
      render: (r) => (
        <div>
          <span className="font-mono text-xs font-bold text-[#043464] mr-1.5">[{r.material_code}]</span>
          <span className="font-semibold text-slate-800">{r.material_name}</span>
        </div>
      ),
    },
    {
      key: 'rm_group_name',
      label: 'RM Group',
      minWidth: '160px',
      render: (r) => (
        <span className="px-2.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-xs font-medium">
          {r.rm_group_name}
        </span>
      ),
    },
    {
      key: 'grade',
      label: 'Grade',
      minWidth: '140px',
      render: (r) => <span className="font-mono font-bold text-[#043464]">{r.grade}</span>,
    },
    {
      key: 'minimum_balance',
      label: 'Min Balance',
      minWidth: '110px',
      render: (r) => <span className="tabular-nums font-medium">{r.minimum_balance} {r.unit_name}</span>,
    },
    {
      key: 'ready_for_purchase',
      label: 'Ready For Purchase',
      minWidth: '150px',
      render: (r) =>
        r.ready_for_purchase ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" /> Ready
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <Ban className="w-3.5 h-3.5" /> Blocked (On Hold)
          </span>
        ),
    },
    {
      key: 'remark',
      label: 'Remark',
      minWidth: '180px',
      render: (r) => <span className="text-xs text-slate-600">{r.remark || '—'}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '100px',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(r)}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!window.confirm(`Delete grade "${r.grade}"?`)) return;
              deleteRawMaterial(r.id);
              toast.success('Deleted RM grade');
            }}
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
      title="SPIND Raw Material Master (Grades & Purchase Readiness)"
      subtitle="Links Raw Material items to RM Groups, specific grades, minimum balances, and Ready-for-Purchase procurement locks"
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add RM Grade
        </button>
      }
    >
      <DataTable
        columns={columns}
        data={rows}
        searchPlaceholder="Search by material, RM group, or grade..."
      />

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg">
            <div className="px-6 py-4 bg-[#043464] text-white flex items-center justify-between rounded-t-2xl">
              <h3 className="font-bold">{editId ? 'Edit Raw Material Grade' : 'Add Raw Material Grade'}</h3>
              <button onClick={() => setModalOpen(false)} className="p-1 hover:bg-white/15 rounded cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Raw Material Item *</label>
                <select
                  value={form.material_id}
                  onChange={(e) => setForm({ ...form, material_id: e.target.value })}
                  required
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  <option value="">-- Select Raw Material --</option>
                  {rawTypeMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      [{m.material_code}] {m.material_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">RM Group</label>
                  <select
                    value={form.rm_group_id}
                    onChange={(e) => setForm({ ...form, rm_group_id: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    <option value="">-- Select RM Group --</option>
                    {(db.rm_groups || []).map((g) => (
                      <option key={g.id} value={g.id}>{g.rm_group_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Grade *</label>
                  <input
                    value={form.grade}
                    onChange={(e) => setForm({ ...form, grade: e.target.value })}
                    placeholder="e.g. H110MA"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Minimum Balance</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.minimum_balance}
                    onChange={(e) => setForm({ ...form, minimum_balance: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <label className="flex items-center gap-2 mt-4 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.ready_for_purchase}
                    onChange={(e) => setForm({ ...form, ready_for_purchase: e.target.checked })}
                  />
                  Ready for Purchase
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remark</label>
                <textarea
                  rows={2}
                  value={form.remark}
                  onChange={(e) => setForm({ ...form, remark: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-[#043464] text-white font-semibold cursor-pointer">
                  Save RM Grade
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
