import { useState } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { useErp } from '../../context/ErpContext';
import {
  updateSettings,
  createSimpleMaster,
  deleteSimpleMaster,
} from '../../services/repositories/masterRepo';

export default function SettingsPage() {
  const { db } = useErp();
  const [org, setOrg] = useState(db.settings?.organization || {});
  const [batchYear, setBatchYear] = useState(db.settings?.batch_year || '26');
  const [locName, setLocName] = useState('');
  const [tcName, setTcName] = useState('');
  const [tcDesc, setTcDesc] = useState('');

  const saveOrg = (e) => {
    e.preventDefault();
    updateSettings({ organization: org, batch_year: batchYear });
    toast.success('Organization & Batch Year settings saved');
  };

  return (
    <Layout
      title="Locations, Terms & Conditions & System Settings"
      subtitle="Configure SPIND organization GST state code, batch year sequence, warehouse locations, and PO T&C templates"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={saveOrg} className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h2 className="font-bold text-[#043464] text-base border-b border-slate-100 pb-2">
            Organization &amp; Batch Sequence Config
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
              <input value={org.name || ''} onChange={(e) => setOrg({ ...org, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
              <input value={org.gstin || ''} onChange={(e) => setOrg({ ...org, gstin: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State Code (GST)</label>
              <input value={org.state_code || ''} onChange={(e) => setOrg({ ...org, state_code: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
              <input value={org.state || ''} onChange={(e) => setOrg({ ...org, state: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Year (2-digit)</label>
              <input value={batchYear} onChange={(e) => setBatchYear(e.target.value.slice(0, 2))} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Registered Address</label>
              <textarea rows={2} value={org.address || ''} onChange={(e) => setOrg({ ...org, address: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#043464] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer">
            <Save className="w-4 h-4" /> Save Config
          </button>
        </form>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
            <h2 className="font-bold text-[#043464] text-base mb-3">Store / Warehouse Locations</h2>
            <div className="flex gap-2 mb-3">
              <input
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                placeholder="New warehouse / bay..."
                className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  try {
                    createSimpleMaster('locations', 'location_name', locName, { location_type: 'Store' });
                    setLocName('');
                    toast.success('Location added');
                  } catch (err) {
                    toast.error(err.message);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-[#043464] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {(db.locations || []).map((l) => (
                <div key={l.id} className="py-2 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-800">{l.location_name}</span>
                  <button onClick={() => deleteSimpleMaster('locations', l.id)} className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
            <h2 className="font-bold text-[#043464] text-base mb-3">PO Terms &amp; Conditions Templates</h2>
            <div className="space-y-2 mb-3">
              <input
                value={tcName}
                onChange={(e) => setTcName(e.target.value)}
                placeholder="Template name..."
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={tcDesc}
                onChange={(e) => setTcDesc(e.target.value)}
                placeholder="Terms & conditions text..."
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  try {
                    createSimpleMaster('terms_and_conditions', 'name', tcName, { description: tcDesc });
                    setTcName('');
                    setTcDesc('');
                    toast.success('T&C template added');
                  } catch (err) {
                    toast.error(err.message);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-[#043464] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Template
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {(db.terms_and_conditions || []).map((t) => (
                <div key={t.id} className="py-2 flex items-start justify-between gap-2 text-sm">
                  <div>
                    <div className="font-semibold text-slate-800">{t.name}</div>
                    <div className="text-xs text-slate-500 whitespace-pre-line">{t.description}</div>
                  </div>
                  <button onClick={() => deleteSimpleMaster('terms_and_conditions', t.id)} className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
