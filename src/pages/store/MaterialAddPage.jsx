import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, FlaskConical } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import { useErp } from '../../context/ErpContext';
import { createMaterialAdd, getAllMaterialAdds } from '../../services/repositories/stockRepo';
import { getPendingQcItems } from '../../services/repositories/grnQcRepo';
import { loadDb } from '../../services/storage/db';
import { formatDate } from '../../utils/formatters';

export default function MaterialAddPage() {
  const { db } = useErp();
  const navigate = useNavigate();
  const materialAdds = getAllMaterialAdds();
  const rawDb = loadDb();

  const [showForm, setShowForm] = useState(false);
  const [header, setHeader] = useState({
    ma_date: new Date().toISOString().split('T')[0],
    job_party_name: 'Internal / Opening Stock',
    location_id: String(db.locations?.[0]?.id || ''),
    particular: 'Direct Material Receipt',
    remark: '',
  });
  const [items, setItems] = useState([]);
  const [draft, setDraft] = useState({
    material_id: '',
    grade: '',
    quantity: '',
    number_of_bags: '',
    kgs_per_bag: '',
    supplier_batch_number: '',
  });

  const activeMaterials = (db.materials || []).filter((m) => m.active !== false);
  const selectedMat = activeMaterials.find((m) => m.id === Number(draft.material_id));
  const rmGrades = (db.raw_materials || []).filter((r) => r.material_id === Number(draft.material_id));

  const addLine = () => {
    if (!selectedMat) return toast.error('Select a material.');
    const qty = Number(draft.quantity);
    if (!qty || qty <= 0) return toast.error('Enter valid quantity.');
    setItems((prev) => [
      ...prev,
      {
        ...draft,
        material_name: selectedMat.material_name,
        material_type: selectedMat.material_type,
        unit: selectedMat.unit_name,
      },
    ]);
    setDraft({ material_id: '', grade: '', quantity: '', number_of_bags: '', kgs_per_bag: '', supplier_batch_number: '' });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      const created = createMaterialAdd(header, items);
      toast.success(`${created.ma_number} created — send to QC Inspection to add to Stock Book`);
      setItems([]);
      setShowForm(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'ma_number',
      label: 'MA Number',
      minWidth: '130px',
      render: (r) => <span className="font-mono font-bold text-xs text-[#043464]">{r.ma_number}</span>,
    },
    {
      key: 'ma_date',
      label: 'Date',
      minWidth: '100px',
      render: (r) => formatDate(r.ma_date),
    },
    {
      key: 'job_party_name',
      label: 'Party / Source',
      minWidth: '180px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.job_party_name}</div>
          <div className="text-xs text-slate-500">{r.location_name}</div>
        </div>
      ),
    },
    {
      key: 'items',
      label: 'Items & Batches',
      minWidth: '240px',
      render: (r) => (
        <div className="text-xs space-y-1">
          {r.items.map((it) => (
            <div key={it.id}>
              <strong>{it.material_name}</strong> ({it.quantity} {it.unit}) •{' '}
              <span className="font-mono text-[#043464]">{it.internal_batch_number}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'QC Status',
      minWidth: '140px',
      render: (r) => {
        const pending = getPendingQcItems(rawDb, 'ma', r.id).length;
        return pending > 0 ? (
          <button
            type="button"
            onClick={() => navigate(`/store/qc?sourceType=ma&sourceId=${r.id}`)}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <FlaskConical className="w-3 h-3" /> Run QC
          </button>
        ) : (
          <span className="text-xs font-semibold text-emerald-700">QC Approved</span>
        );
      },
    },
  ];

  return (
    <Layout
      title="Material Add (Direct Non-PO Receipt)"
      subtitle="SPIND's non-PO receipt flow (opening stock, job-party returns, internal transfers) with internal batch generation & QC handoff"
      actions={
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> {showForm ? 'Hide Form' : 'New Material Add'}
        </button>
      }
    >
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 mb-6 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
              <input type="date" value={header.ma_date} onChange={(e) => setHeader({ ...header, ma_date: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Job Party / Source</label>
              <input value={header.job_party_name} onChange={(e) => setHeader({ ...header, job_party_name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Store Location</label>
              <select value={header.location_id} onChange={(e) => setHeader({ ...header, location_id: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                {(db.locations || []).map((l) => <option key={l.id} value={l.id}>{l.location_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Remark</label>
              <input value={header.remark} onChange={(e) => setHeader({ ...header, remark: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Material *</label>
              <select value={draft.material_id} onChange={(e) => setDraft({ ...draft, material_id: e.target.value, grade: '' })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2">
                <option value="">-- Select Material --</option>
                {activeMaterials.map((m) => (
                  <option key={m.id} value={m.id}>[{m.material_code}] {m.material_name}</option>
                ))}
              </select>
            </div>
            {selectedMat?.material_type === 'Raw Materials' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">RM Grade</label>
                <select value={draft.grade} onChange={(e) => setDraft({ ...draft, grade: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2">
                  <option value="">-- Grade --</option>
                  {rmGrades.map((r) => <option key={r.id} value={r.grade}>{r.grade}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
              <input type="number" step="0.01" value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Batch</label>
              <input value={draft.supplier_batch_number} onChange={(e) => setDraft({ ...draft, supplier_batch_number: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
            </div>
            <button type="button" onClick={addLine} className="px-4 py-2 rounded-lg bg-[#043464] text-white font-semibold cursor-pointer">
              + Add Line
            </button>
          </div>

          {items.length > 0 && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-3 py-2">Grade</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-semibold">{it.material_name}</td>
                      <td className="px-3 py-2">{it.grade || '—'}</td>
                      <td className="px-3 py-2 text-right font-bold">{it.quantity} {it.unit}</td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" onClick={() => setItems((p) => p.filter((_, idx) => idx !== i))} className="text-rose-500 cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">
              Save Material Add
            </button>
          </div>
        </form>
      )}

      <DataTable columns={columns} data={materialAdds} searchPlaceholder="Search MA number, job party, material..." />
    </Layout>
  );
}
