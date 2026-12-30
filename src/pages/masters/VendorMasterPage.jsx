import { useState } from 'react';
import { Plus, Edit3, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import { useErp } from '../../context/ErpContext';
import { saveVendor, deleteVendor } from '../../services/repositories/masterRepo';

const EMPTY = {
  vendor_code: '',
  vendor_name: '',
  contact_name: '',
  contact_phone: '',
  contact_email: '',
  gst_no: '',
  pan_no: '',
  state: 'Gujarat',
  state_code: '24',
  address: '',
  payment_terms: 'Net 30 Days',
  lead_time_days: '5',
  vendor_status: 'Approved',
  bank_name: '',
  bank_account_number: '',
  bank_ifsc: '',
};

export default function VendorMasterPage() {
  const { db } = useErp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const openCreate = () => {
    setEditId(null);
    const nextCode = `VND-${String((db.vendors?.length || 0) + 1).padStart(3, '0')}`;
    setForm({ ...EMPTY, vendor_code: nextCode });
    setModalOpen(true);
  };

  const openEdit = (v) => {
    setEditId(v.id);
    setForm({ ...EMPTY, ...v, lead_time_days: String(v.lead_time_days ?? 5) });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    try {
      saveVendor(form, editId);
      toast.success(editId ? 'Vendor updated' : 'Vendor created');
      setModalOpen(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'vendor_code',
      label: 'Vendor Code',
      minWidth: '110px',
      render: (r) => <span className="font-mono font-bold text-[#043464]">{r.vendor_code}</span>,
    },
    {
      key: 'vendor_name',
      label: 'Vendor Name',
      minWidth: '210px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.vendor_name}</div>
          <div className="text-xs text-slate-500">{r.contact_name} • {r.contact_phone}</div>
        </div>
      ),
    },
    {
      key: 'gst_no',
      label: 'GSTIN / State',
      minWidth: '170px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-mono font-semibold text-slate-700">{r.gst_no || '—'}</div>
          <div className="text-slate-500">{r.state} ({r.state_code})</div>
        </div>
      ),
    },
    {
      key: 'payment_terms',
      label: 'Terms & Lead Time',
      minWidth: '140px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-medium text-slate-700">{r.payment_terms}</div>
          <div className="text-slate-500">{r.lead_time_days} days lead</div>
        </div>
      ),
    },
    {
      key: 'vendor_status',
      label: 'Status',
      minWidth: '110px',
      render: (r) => (
        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
            r.vendor_status === 'Approved'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-700 border-amber-200'
          }`}
        >
          {r.vendor_status}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '100px',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button onClick={() => openEdit(r)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              if (!window.confirm(`Delete vendor "${r.vendor_name}"?`)) return;
              try {
                deleteVendor(r.id);
                toast.success('Vendor deleted');
              } catch (err) {
                toast.error(err.message);
              }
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
      title="SPIND Vendor Master"
      subtitle="Supplier directory with GSTIN & state codes (powers automatic Intra-State CGST/SGST vs Inter-State IGST)"
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Vendor
        </button>
      }
    >
      <DataTable columns={columns} data={db.vendors || []} searchPlaceholder="Search vendor code, name, GSTIN, state..." />

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 bg-[#043464] text-white flex items-center justify-between rounded-t-2xl">
              <h3 className="font-bold">{editId ? 'Edit Vendor' : 'Add Vendor'}</h3>
              <button onClick={() => setModalOpen(false)} className="p-1 hover:bg-white/15 rounded cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Code *</label>
                  <input value={form.vendor_code} onChange={(e) => setForm({ ...form, vendor_code: e.target.value.toUpperCase() })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Name *</label>
                  <input value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                  <input value={form.gst_no} onChange={(e) => setForm({ ...form, gst_no: e.target.value.toUpperCase() })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PAN No.</label>
                  <input value={form.pan_no} onChange={(e) => setForm({ ...form, pan_no: e.target.value.toUpperCase() })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                  <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State Code (e.g. 24 for Gujarat)</label>
                  <input value={form.state_code} onChange={(e) => setForm({ ...form, state_code: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
                  <input value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
                  <input value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Terms</label>
                  <input value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Approval Status</label>
                  <select value={form.vendor_status} onChange={(e) => setForm({ ...form, vendor_status: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    <option value="Approved">Approved</option>
                    <option value="Not Approved">Not Approved</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                  <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-[#043464] text-white font-semibold cursor-pointer">Save Vendor</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
