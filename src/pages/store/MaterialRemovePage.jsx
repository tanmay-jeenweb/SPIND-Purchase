import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MinusCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { useErp } from '../../context/ErpContext';
import { DEPARTMENTS } from '../../data/seedData';
import { getActiveBatches, removeMaterialStock } from '../../services/repositories/stockRepo';

export default function MaterialRemovePage() {
  useErp();
  const navigate = useNavigate();
  const batches = getActiveBatches();

  const [batchId, setBatchId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [removalType, setRemovalType] = useState('issue');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [removalQuantity, setRemovalQuantity] = useState('');
  const [remarks, setRemarks] = useState('');

  const selectedBatch = batches.find((b) => b.id === Number(batchId));

  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      removeMaterialStock({
        batchId,
        removalQuantity,
        removalType,
        date,
        department,
        remarks,
      });
      toast.success('Material removed and Stock Book updated');
      navigate('/stock/book');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout
      title="Material Removal / Floor Issue"
      subtitle="SPIND batch-wise stock deduction for Production Floor Issues, Scrap/Rejects, or Vendor Returns (updates Stock Book & Batch Status)"
    >
      <div className="max-w-3xl bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <form onSubmit={handleSubmit} className="space-y-5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Active Internal Batch (Stock &gt; 0) *
            </label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              required
              className="w-full border border-slate-300 rounded-lg px-3 py-2.5 font-medium"
            >
              <option value="">-- Choose Batch --</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.internal_batch_number} — {b.material_name} {b.grade ? `(${b.grade})` : ''} | Avail: {b.remaining_qty} {b.unit}
                </option>
              ))}
            </select>
          </div>

          {selectedBatch && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
              <div><span className="text-slate-500">Material Type:</span> <strong className="block text-slate-800">{selectedBatch.material_type}</strong></div>
              <div><span className="text-slate-500">Grade:</span> <strong className="block text-slate-800">{selectedBatch.grade || '—'}</strong></div>
              <div><span className="text-slate-500">Party / Source:</span> <strong className="block text-slate-800">{selectedBatch.party}</strong></div>
              <div><span className="text-slate-500">Available Balance:</span> <strong className="block text-emerald-700 text-sm">{selectedBatch.remaining_qty} {selectedBatch.unit}</strong></div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Removal Date *</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Removal Type *</label>
              <select value={removalType} onChange={(e) => setRemovalType(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                <option value="issue">Floor / Department Issue</option>
                <option value="reject">Reject / Scrap</option>
                <option value="return">Return to Vendor</option>
                <option value="adjustment">Stock Adjustment (-)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department / Cost Center</label>
              <select value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quantity to Remove {selectedBatch ? `(${selectedBatch.unit})` : ''} *
              </label>
              <input
                type="number"
                step="0.01"
                value={removalQuantity}
                onChange={(e) => setRemovalQuantity(e.target.value)}
                max={selectedBatch?.remaining_qty}
                placeholder="0.00"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold text-rose-700"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks / Slip No.</label>
            <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Issued to Ring Frame #4..." className="w-full border border-slate-300 rounded-lg px-3 py-2" />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="submit" className="px-6 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-2 cursor-pointer">
              <MinusCircle className="w-4 h-4" /> Deduct Stock &amp; Log to Stock Book
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
