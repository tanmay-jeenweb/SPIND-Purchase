import { useState } from 'react';
import { Scale, CheckCircle2, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import { useErp } from '../../context/ErpContext';
import {
  createVendorInvoice,
  getAllVendorInvoices,
  getGrnMatchPreview,
  getUnbilledGrns,
} from '../../services/repositories/invoiceRepo';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function VendorBillsPage() {
  useErp();
  const unbilledGrns = getUnbilledGrns();
  const invoices = getAllVendorInvoices();

  const initialId = unbilledGrns[0]?.id ? String(unbilledGrns[0].id) : '';
  const initialPreview = initialId ? getGrnMatchPreview(initialId) : null;

  const [selectedGrnId, setSelectedGrnId] = useState(initialId);
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState(initialPreview?.grn?.invoice_number || '');
  const [invoiceDate, setInvoiceDate] = useState(
    initialPreview?.grn?.invoice_date || new Date().toISOString().split('T')[0]
  );
  const [remarks, setRemarks] = useState('');
  const [lines, setLines] = useState(initialPreview?.lines || []);
  const [previewInfo, setPreviewInfo] = useState(initialPreview);

  const selectGrn = (grnId) => {
    setSelectedGrnId(grnId);
    if (!grnId) {
      setLines([]);
      setPreviewInfo(null);
      setVendorInvoiceNo('');
      return;
    }
    const p = getGrnMatchPreview(grnId);
    if (p) {
      setPreviewInfo(p);
      setVendorInvoiceNo(p.grn.invoice_number || '');
      setInvoiceDate(p.grn.invoice_date || new Date().toISOString().split('T')[0]);
      setLines(p.lines);
    }
  };

  const updateLine = (idx, field, val) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [field]: val } : l)));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      const created = createVendorInvoice({
        grnId: selectedGrnId,
        vendorInvoiceNo,
        invoiceDate,
        remarks,
        lines,
      });
      toast.success(`${created.bill_number} verified (${created.match_status})`);
      selectGrn('');
      setRemarks('');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'bill_number',
      label: 'Bill / Match No.',
      minWidth: '130px',
      render: (r) => <span className="font-mono font-bold text-xs text-[#043464]">{r.bill_number}</span>,
    },
    {
      key: 'vendor_invoice_no',
      label: 'Vendor Invoice',
      minWidth: '160px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.vendor_invoice_no}</div>
          <div className="text-xs text-slate-500">{r.vendor_name} • {formatDate(r.invoice_date)}</div>
        </div>
      ),
    },
    {
      key: 'grn_number',
      label: 'Linked PO / GRN',
      minWidth: '150px',
      render: (r) => (
        <div className="text-xs font-mono">
          <div className="text-indigo-700 font-semibold">{r.po_number || 'Direct'}</div>
          <div className="text-slate-500">{r.grn_number}</div>
        </div>
      ),
    },
    {
      key: 'total_amount',
      label: 'Billed Total',
      minWidth: '120px',
      align: 'right',
      render: (r) => <span className="font-bold tabular-nums">{formatCurrency(r.total_amount)}</span>,
    },
    {
      key: 'match_status',
      label: '3-Way Match Status',
      minWidth: '160px',
      render: (r) => <StatusBadge status={r.match_status} />,
    },
  ];

  return (
    <Layout
      title="Vendor Bills & 3-Way Match (PO ↔ GRN QC ↔ Invoice)"
      subtitle="Gold-standard ERP accounts payable verification: compare PO rate & qty against GRN QC-approved quantity and vendor invoice"
    >
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-[#043464] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="font-bold text-sm flex items-center gap-2">
              <Scale className="w-4 h-4" /> Verify Unbilled GRN ({unbilledGrns.length})
            </div>
            {unbilledGrns.length > 0 && (
              <select
                value={selectedGrnId}
                onChange={(e) => selectGrn(e.target.value)}
                className="bg-white text-slate-900 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <option value="">-- Select Unbilled GRN --</option>
                {unbilledGrns.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.grn_number} — {g.name} ({formatCurrency(g.total_amount)})
                  </option>
                ))}
              </select>
            )}
          </div>

          {!previewInfo ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              {unbilledGrns.length === 0
                ? 'All GRNs have been matched and verified.'
                : 'Select an unbilled GRN above to run 3-Way Match.'}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor</label>
                  <input readOnly value={previewInfo.grn.name} className="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 font-semibold" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Invoice No. *</label>
                  <input value={vendorInvoiceNo} onChange={(e) => setVendorInvoiceNo(e.target.value)} placeholder="INV-2026-..." className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Date *</label>
                  <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Accounts Remarks</label>
                  <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Material</th>
                      <th className="px-3 py-2.5 text-right">PO Qty / Rate</th>
                      <th className="px-3 py-2.5 text-right">GRN QC Approved</th>
                      <th className="px-3 py-2.5">Billed Qty</th>
                      <th className="px-3 py-2.5">Billed Rate (₹)</th>
                      <th className="px-3 py-2.5">Match Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lines.map((ln, idx) => {
                      const qtyDiff = +(Number(ln.billed_qty) - Number(ln.qc_approved_qty)).toFixed(4);
                      const rateDiff = +(Number(ln.billed_rate) - Number(ln.po_rate)).toFixed(2);
                      const ok = Math.abs(qtyDiff) <= 0.0001 && Math.abs(rateDiff) <= 0.01;
                      return (
                        <tr key={ln.grn_item_id}>
                          <td className="px-3 py-2.5 font-semibold text-slate-800">{ln.material_name} {ln.grade ? `(${ln.grade})` : ''}</td>
                          <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                            {ln.po_qty} {ln.unit} @ {formatCurrency(ln.po_rate)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
                            {ln.qc_approved_qty} {ln.unit}
                          </td>
                          <td className="px-3 py-2.5">
                            <input type="number" step="0.01" value={ln.billed_qty} onChange={(e) => updateLine(idx, 'billed_qty', e.target.value)} className="w-24 border border-slate-300 rounded px-2 py-1 text-right font-semibold" />
                          </td>
                          <td className="px-3 py-2.5">
                            <input type="number" step="0.01" value={ln.billed_rate} onChange={(e) => updateLine(idx, 'billed_rate', e.target.value)} className="w-24 border border-slate-300 rounded px-2 py-1 text-right font-semibold" />
                          </td>
                          <td className="px-3 py-2.5">
                            {ok ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Exact Match
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {qtyDiff !== 0 ? `Qty Δ ${qtyDiff}` : ''} {rateDiff !== 0 ? `Rate Δ ₹${rateDiff}` : ''}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button type="submit" className="px-6 py-2.5 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold cursor-pointer">
                  Post 3-Way Match Verification
                </button>
              </div>
            </form>
          )}
        </div>

        <div>
          <h2 className="font-bold text-[#043464] text-base mb-3">Verified Vendor Invoices</h2>
          <DataTable columns={columns} data={invoices} searchPlaceholder="Search bill no., vendor invoice, PO, GRN..." />
        </div>
      </div>
    </Layout>
  );
}
