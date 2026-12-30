import { useState } from 'react';
import { X, Sparkles, Link2, AlertTriangle, Ban } from 'lucide-react';
import toast from 'react-hot-toast';
import { useErp } from '../context/ErpContext';
import {
  promoteUnlistedVendor,
  suggestNextVendorCode,
  findSimilarVendors,
} from '../services/repositories/masterRepo';

export default function PromoteVendorModal({ unlistedVendor, onClose, onSuccess }) {
  const { db, currentRole } = useErp();
  const [mode, setMode] = useState('new'); // 'new' | 'map_existing'

  const [form, setForm] = useState({
    vendor_code: suggestNextVendorCode(),
    vendor_name: unlistedVendor?.vendor_name || '',
    contact_name: unlistedVendor?.contact_name || '',
    contact_phone: unlistedVendor?.contact_phone || '',
    contact_email: unlistedVendor?.contact_email || '',
    gst_no: '',
    pan_no: '',
    state: unlistedVendor?.state || 'Gujarat',
    state_code: '24',
    address: '',
    payment_terms: 'Net 30 Days',
    lead_time_days: '5',
    vendor_status: 'Approved',
    bank_name: '',
    bank_account_number: '',
    bank_ifsc: '',
  });

  const [existingVendorId, setExistingVendorId] = useState('');
  const [saving, setSaving] = useState(false);

  if (!unlistedVendor) return null;

  const similar = findSimilarVendors(form.vendor_name, form.contact_phone);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = promoteUnlistedVendor({
        provisionalVendorCode: unlistedVendor.provisional_vendor_code,
        mode,
        newVendorPayload: form,
        existingVendorId,
        actorName: currentRole.label,
      });
      toast.success(
        `${unlistedVendor.provisional_vendor_code} → ${res.targetVendor.vendor_code} (${res.targetVendor.vendor_name}) linked to RFQ!`
      );
      onSuccess?.(res);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDisqualify = () => {
    if (!window.confirm(`Disqualify ${unlistedVendor.vendor_name} (${unlistedVendor.provisional_vendor_code}) due to KYC/verification failure?`)) {
      return;
    }
    setSaving(true);
    try {
      const res = promoteUnlistedVendor({
        provisionalVendorCode: unlistedVendor.provisional_vendor_code,
        mode: 'disqualify',
        actorName: currentRole.label,
      });
      toast.success(`${unlistedVendor.provisional_vendor_code} marked Disqualified`);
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
              Add Unlisted RFQ Vendor to Vendor Master (Pre-Award Gate)
            </div>
            <h3 className="text-lg font-bold">
              Register {unlistedVendor.provisional_vendor_code} — {unlistedVendor.vendor_name}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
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
                <Sparkles className="w-4 h-4" /> Create New Vendor Master
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Assign official VND code, GSTIN, state code &amp; KYC, and unlock RFQ award.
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
                <Link2 className="w-4 h-4" /> Map to Existing Vendor
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Link this quote to an already registered supplier to prevent duplicates.
              </p>
            </button>
          </div>

          {similar.length > 0 && mode === 'new' && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <div className="font-bold flex items-center gap-1.5 mb-1">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Possible Similar Vendors Already in Master:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {similar.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setMode('map_existing');
                      setExistingVendorId(String(v.id));
                    }}
                    className="px-2 py-1 rounded bg-white border border-amber-300 hover:bg-amber-100 font-medium cursor-pointer"
                  >
                    {v.vendor_code} — {v.vendor_name} (Map?)
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'new' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Code *</label>
                <input
                  value={form.vendor_code}
                  onChange={(e) => setForm({ ...form, vendor_code: e.target.value.toUpperCase() })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-[#043464]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Name *</label>
                <input
                  value={form.vendor_name}
                  onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                <input
                  value={form.gst_no}
                  onChange={(e) => setForm({ ...form, gst_no: e.target.value.toUpperCase() })}
                  placeholder="24AAACR5055K1Z1"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">PAN No.</label>
                <input
                  value={form.pan_no}
                  onChange={(e) => setForm({ ...form, pan_no: e.target.value.toUpperCase() })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
                <input
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">State Code (GST) *</label>
                <input
                  value={form.state_code}
                  onChange={(e) => setForm({ ...form, state_code: e.target.value })}
                  placeholder="24"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
                <input
                  value={form.contact_name}
                  onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
                <input
                  value={form.contact_phone}
                  onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Email</label>
                <input
                  value={form.contact_email}
                  onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Terms</label>
                <input
                  value={form.payment_terms}
                  onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Existing Vendor Master Record *
              </label>
              <select
                value={existingVendorId}
                onChange={(e) => setExistingVendorId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm"
              >
                <option value="">-- Choose Registered Vendor --</option>
                {(db.vendors || [])
                  .filter((v) => v.active !== false)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      [{v.vendor_code}] {v.vendor_name} ({v.state} • {v.gst_no || 'No GSTIN'})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={handleDisqualify}
              className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" /> Disqualify (KYC Failed)
            </button>
            <div className="flex gap-2">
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
                {mode === 'new' ? 'Save in Vendor Master & Unlock Award' : 'Map Existing Vendor & Unlock Award'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
