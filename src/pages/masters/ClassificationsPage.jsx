import { useState } from 'react';
import { Plus, Trash2, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { useErp } from '../../context/ErpContext';
import { createSimpleMaster, deleteSimpleMaster } from '../../services/repositories/masterRepo';

function ClassificationCard({ title, collection, fieldName, items, extraFields = [], renderExtra }) {
  const [val, setVal] = useState('');
  const [extra, setExtra] = useState({});

  const handleAdd = (e) => {
    e.preventDefault();
    try {
      createSimpleMaster(collection, fieldName, val, extra);
      setVal('');
      setExtra({});
      toast.success(`Added to ${title}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
      <div className="px-5 py-3.5 bg-[#043464] text-white font-bold text-sm">{title}</div>
      <form onSubmit={handleAdd} className="p-4 border-b border-slate-100 flex flex-wrap gap-2">
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={`New ${title.replace(/s$/, '')}...`}
          className="flex-1 min-w-[140px] border border-slate-300 rounded-lg px-3 py-2 text-sm"
          required
        />
        {extraFields.map((f) => (
          <input
            key={f.key}
            value={extra[f.key] || ''}
            onChange={(e) => setExtra({ ...extra, [f.key]: e.target.value.toUpperCase() })}
            placeholder={f.placeholder}
            maxLength={f.maxLength}
            className="w-24 border border-slate-300 rounded-lg px-2.5 py-2 text-sm font-mono"
          />
        ))}
        <button
          type="submit"
          className="px-3.5 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </form>
      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
        {items.map((item) => (
          <div key={item.id} className="px-4 py-2.5 flex items-center justify-between text-sm hover:bg-slate-50">
            <div className="flex items-center gap-2">
              {renderExtra?.(item)}
              <span className="font-medium text-slate-800">{item[fieldName]}</span>
            </div>
            {item.is_system ? (
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Lock className="w-3 h-3" /> System
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  deleteSimpleMaster(collection, item.id);
                  toast.success('Removed');
                }}
                className="p-1 rounded text-rose-500 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ClassificationsPage() {
  const { db } = useErp();
  return (
    <Layout
      title="Material Types, Groups, RM Groups & Units"
      subtitle="SPIND's foundational classification masters powering Material Master, Raw Material Master, and batch prefix codes"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <ClassificationCard
          title="Material Types (with Batch Prefix)"
          collection="material_types"
          fieldName="material_type_name"
          items={db.material_types || []}
          extraFields={[{ key: 'prefix', placeholder: 'Prefix', maxLength: 5 }]}
          renderExtra={(it) =>
            it.prefix ? (
              <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-[#043464] border border-indigo-200">
                {it.prefix}
              </span>
            ) : null
          }
        />
        <ClassificationCard
          title="Material Groups"
          collection="material_groups"
          fieldName="material_group_name"
          items={db.material_groups || []}
        />
        <ClassificationCard
          title="RM Groups"
          collection="rm_groups"
          fieldName="rm_group_name"
          items={db.rm_groups || []}
        />
        <ClassificationCard
          title="Units"
          collection="units"
          fieldName="unit_name"
          items={db.units || []}
        />
      </div>
    </Layout>
  );
}
