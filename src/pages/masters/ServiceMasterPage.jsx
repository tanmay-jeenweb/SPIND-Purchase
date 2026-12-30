import { useState } from 'react';
import { Plus, Edit3, Trash2, Wrench, Cpu, Power, X } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import { useErp } from '../../context/ErpContext';
import { DEPARTMENTS, EXPENSE_HEADS, SERVICE_TYPES, VISIT_FREQUENCIES } from '../../data/seedData';
import {
  deleteAsset,
  deleteService,
  saveAsset,
  saveService,
  suggestNextAssetCode,
  suggestNextServiceCode,
  toggleServiceActive,
} from '../../services/repositories/masterRepo';
import { formatCurrency } from '../../utils/formatters';

export default function ServiceMasterPage() {
  const { db } = useErp();
  const [tab, setTab] = useState('services'); // 'services' | 'assets'
  const [typeFilter, setTypeFilter] = useState('ALL');

  const [srvModal, setSrvModal] = useState(false);
  const [editSrvId, setEditSrvId] = useState(null);
  const [srvForm, setSrvForm] = useState({});

  const [assetModal, setAssetModal] = useState(false);
  const [editAssetId, setEditAssetId] = useState(null);
  const [assetForm, setAssetForm] = useState({});

  const services = (db.services || []).filter((s) =>
    typeFilter === 'ALL' ? true : s.service_type === typeFilter
  );
  const assets = db.assets || [];

  const openNewService = () => {
    setEditSrvId(null);
    const jobUnit = (db.units || []).find((u) => u.unit_name === 'Job') || db.units?.[0];
    setSrvForm({
      service_code: suggestNextServiceCode(),
      service_name: '',
      service_type: 'One-Time',
      sac_code: '998714',
      unit_id: jobUnit ? String(jobUnit.id) : '',
      gst_percent: '18',
      default_rate: '0',
      expense_head: EXPENSE_HEADS[0],
      visit_frequency: 'One-Time',
      default_visits: '1',
      spares_included: false,
      description: '',
      active: true,
    });
    setSrvModal(true);
  };

  const openEditService = (s) => {
    setEditSrvId(s.id);
    setSrvForm({
      service_code: s.service_code,
      service_name: s.service_name,
      service_type: s.service_type,
      sac_code: s.sac_code || '',
      unit_id: String(s.unit_id || ''),
      gst_percent: String(s.gst_percent || '18'),
      default_rate: String(s.default_rate || 0),
      expense_head: s.expense_head || EXPENSE_HEADS[0],
      visit_frequency: s.visit_frequency || 'One-Time',
      default_visits: String(s.default_visits || 1),
      spares_included: Boolean(s.spares_included),
      description: s.description || '',
      active: s.active !== false,
    });
    setSrvModal(true);
  };

  const handleSaveService = (e) => {
    e.preventDefault();
    try {
      const saved = saveService(srvForm, editSrvId);
      toast.success(`${saved.service_code} — ${saved.service_name} saved`);
      setSrvModal(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openNewAsset = () => {
    setEditAssetId(null);
    setAssetForm({
      asset_code: suggestNextAssetCode(),
      asset_name: '',
      department: DEPARTMENTS[5] || DEPARTMENTS[0],
      location: '',
      serial_no: '',
      active: true,
    });
    setAssetModal(true);
  };

  const openEditAsset = (a) => {
    setEditAssetId(a.id);
    setAssetForm({ ...a });
    setAssetModal(true);
  };

  const handleSaveAsset = (e) => {
    e.preventDefault();
    try {
      const saved = saveAsset(assetForm, editAssetId);
      toast.success(`${saved.asset_code} — ${saved.asset_name} saved`);
      setAssetModal(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const serviceColumns = [
    {
      key: 'service_code',
      label: 'Service Code',
      minWidth: '120px',
      render: (r) => (
        <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-[#043464]/10 text-[#043464]">
          {r.service_code}
        </span>
      ),
    },
    {
      key: 'service_name',
      label: 'Service Name & Description',
      minWidth: '240px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.service_name}</div>
          {r.description && <div className="text-xs text-slate-500 truncate max-w-sm">{r.description}</div>}
        </div>
      ),
    },
    {
      key: 'service_type',
      label: 'Service Type',
      minWidth: '150px',
      render: (r) => (
        <div>
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
              r.service_type === 'AMC'
                ? 'bg-teal-50 text-teal-800 border-teal-200'
                : r.service_type === 'One-Time'
                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                  : 'bg-indigo-50 text-[#043464] border-indigo-200'
            }`}
          >
            {r.service_type}
          </span>
          <div className="text-[11px] text-slate-500 mt-1">
            {r.visit_frequency} • {r.spares_included ? 'Spares Included' : 'Labour Only'}
          </div>
        </div>
      ),
    },
    {
      key: 'sac_code',
      label: 'SAC / GST / Unit',
      minWidth: '140px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-mono font-semibold text-slate-700">SAC: {r.sac_code || '—'}</div>
          <div className="text-slate-500">GST {r.gst_percent}% • Per {r.unit_name}</div>
        </div>
      ),
    },
    {
      key: 'default_rate',
      label: 'Default Rate',
      minWidth: '120px',
      align: 'right',
      render: (r) => <span className="font-bold tabular-nums">{formatCurrency(r.default_rate)}</span>,
    },
    {
      key: 'active',
      label: 'Status',
      minWidth: '90px',
      render: (r) => (
        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.active !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
          {r.active !== false ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '130px',
      render: (r) => (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => openEditService(r)} title="Edit" className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              toggleServiceActive(r.id);
              toast.success('Updated service status');
            }}
            title="Toggle Active"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <Power className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              try {
                deleteService(r.id);
                toast.success('Service deleted');
              } catch (err) {
                toast.error(err.message);
              }
            }}
            title="Delete"
            className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const assetColumns = [
    {
      key: 'asset_code',
      label: 'Asset Code',
      minWidth: '120px',
      render: (r) => <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">{r.asset_code}</span>,
    },
    {
      key: 'asset_name',
      label: 'Machine / Equipment Name',
      minWidth: '220px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.asset_name}</div>
          <div className="text-xs text-slate-500">Serial: {r.serial_no || '—'}</div>
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Department & Location',
      minWidth: '200px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-700">{r.department}</div>
          <div className="text-slate-500">{r.location || '—'}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '110px',
      render: (r) => (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => openEditAsset(r)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              deleteAsset(r.id);
              toast.success('Asset removed');
            }}
            className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout
      title="Service Master & Company Assets"
      subtitle="Catalog repair, AMC, rate-contract & calibration services (SAC codes, non-inventory) and register company equipment like Washing Machines"
      actions={
        tab === 'services' ? (
          <button type="button" onClick={openNewService} className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Add Service
          </button>
        ) : (
          <button type="button" onClick={openNewAsset} className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Add Asset / Machine
          </button>
        )
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('services')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
              tab === 'services' ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            <Wrench className="w-4 h-4" /> Service Catalog ({(db.services || []).length})
          </button>
          <button
            type="button"
            onClick={() => setTab('assets')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
              tab === 'assets' ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            <Cpu className="w-4 h-4" /> Company Assets / Equipment ({assets.length})
          </button>
        </div>

        {tab === 'services' && (
          <div className="flex flex-wrap gap-1.5">
            {['ALL', ...SERVICE_TYPES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTypeFilter(st)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  typeFilter === st ? 'bg-[#043464]/10 text-[#043464] border-[#043464]/30' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {st === 'ALL' ? 'All Types' : st}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'services' ? (
        <DataTable columns={serviceColumns} data={services} searchPlaceholder="Search service code, name, SAC, or type..." />
      ) : (
        <DataTable columns={assetColumns} data={assets} searchPlaceholder="Search asset code, machine name, or location..." />
      )}

      {/* Service Modal */}
      {srvModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 bg-[#043464] text-white flex items-center justify-between rounded-t-2xl">
              <h3 className="font-bold text-base">{editSrvId ? 'Edit Service' : 'Add New Service'}</h3>
              <button onClick={() => setSrvModal(false)} className="p-1 hover:bg-white/15 rounded cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSaveService} className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Code *</label>
                <input value={srvForm.service_code} onChange={(e) => setSrvForm({ ...srvForm, service_code: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono uppercase" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Type *</label>
                <select
                  value={srvForm.service_type}
                  onChange={(e) => setSrvForm({
                    ...srvForm,
                    service_type: e.target.value,
                    visit_frequency: e.target.value === 'AMC' ? 'Quarterly' : 'One-Time',
                    default_visits: e.target.value === 'AMC' ? '4' : '1',
                  })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  {SERVICE_TYPES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Name *</label>
                <input value={srvForm.service_name} onChange={(e) => setSrvForm({ ...srvForm, service_name: e.target.value })} placeholder="e.g. Washing Machine Motor Repair / Annual AMC" className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SAC Code</label>
                <input value={srvForm.sac_code} onChange={(e) => setSrvForm({ ...srvForm, sac_code: e.target.value })} placeholder="998714" className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
                <select value={srvForm.unit_id} onChange={(e) => setSrvForm({ ...srvForm, unit_id: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                  {(db.units || []).map((u) => <option key={u.id} value={u.id}>{u.unit_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GST %</label>
                <select value={srvForm.gst_percent} onChange={(e) => setSrvForm({ ...srvForm, gst_percent: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                  {['0', '5', '12', '18', '28'].map((g) => <option key={g} value={g}>{g}%</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated / Default Rate (₹)</label>
                <input type="number" step="0.01" value={srvForm.default_rate} onChange={(e) => setSrvForm({ ...srvForm, default_rate: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Visit Frequency</label>
                <select value={srvForm.visit_frequency} onChange={(e) => setSrvForm({ ...srvForm, visit_frequency: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                  {VISIT_FREQUENCIES.map((vf) => <option key={vf} value={vf}>{vf}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Head</label>
                <select value={srvForm.expense_head} onChange={(e) => setSrvForm({ ...srvForm, expense_head: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                  {EXPENSE_HEADS.map((eh) => <option key={eh} value={eh}>{eh}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2 flex items-center gap-2">
                <input id="spares-inc" type="checkbox" checked={Boolean(srvForm.spares_included)} onChange={(e) => setSrvForm({ ...srvForm, spares_included: e.target.checked })} />
                <label htmlFor="spares-inc" className="text-xs font-semibold text-slate-700 cursor-pointer">Spares Included (Comprehensive Coverage)</label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Scope / Description</label>
                <textarea rows={2} value={srvForm.description} onChange={(e) => setSrvForm({ ...srvForm, description: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setSrvModal(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-[#043464] text-white font-semibold cursor-pointer">Save Service</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Asset Modal */}
      {assetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-teal-700 text-white flex items-center justify-between">
              <h3 className="font-bold text-base">{editAssetId ? 'Edit Asset' : 'Register Company Asset / Machine'}</h3>
              <button onClick={() => setAssetModal(false)} className="p-1 hover:bg-white/15 rounded cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSaveAsset} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Asset Code *</label>
                  <input value={assetForm.asset_code} onChange={(e) => setAssetForm({ ...assetForm, asset_code: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono uppercase" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Serial No.</label>
                  <input value={assetForm.serial_no} onChange={(e) => setAssetForm({ ...assetForm, serial_no: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Machine / Asset Name *</label>
                <input value={assetForm.asset_name} onChange={(e) => setAssetForm({ ...assetForm, asset_name: e.target.value })} placeholder="e.g. Industrial Washing Machine (30 Kg)" className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <select value={assetForm.department} onChange={(e) => setAssetForm({ ...assetForm, department: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
                  <input value={assetForm.location} onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })} placeholder="Utility Wing" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setAssetModal(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-teal-700 text-white font-semibold cursor-pointer">Save Asset</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
