import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Scale, CheckCircle2, AlertTriangle, Wrench, PackageCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import { useErp } from '../../context/ErpContext';
import {
  createServicePoInvoice,
  createVendorInvoice,
  getAllVendorInvoices,
  getGrnMatchPreview,
  getServicePoMatchPreview,
  getUnbilledGrns,
  getUnbilledServicePOs,
} from '../../services/repositories/invoiceRepo';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function VendorBillsPage() {
  useErp();
  const [searchParams] = useSearchParams();
  const poIdParam = searchParams.get('poId') || '';
  const logIdParam = searchParams.get('logId') || '';

  const unbilledGrns = getUnbilledGrns();
  const unbilledServicePos = getUnbilledServicePOs();
  const invoices = getAllVendorInvoices();

  const [billMode, setBillMode] = useState(poIdParam ? 'service' : 'goods'); // 'goods' | 'service'

  // Goods 3-Way Match State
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

  const buildSrvFormFromLog = (preview, logIdStr) => {
    const matchedLog = logIdStr
      ? preview?.available_logs?.find((l) => l.id === Number(logIdStr))
      : null;
    return {
      serviceLogId: matchedLog ? String(matchedLog.id) : '',
      vendorInvoiceNo: '',
      invoiceDate: new Date().toISOString().split('T')[0],
      serviceDate: matchedLog?.service_date || new Date().toISOString().split('T')[0],
      technicianName: matchedLog?.technician_name || '',
      jobSheetNo: matchedLog?.job_sheet_no || '',
      visitNumber: matchedLog?.visit_label || '',
      verifiedBy: matchedLog?.verified_by || '',
      extraSparesAmount: matchedLog ? String(matchedLog.extra_spares_amount || 0) : '0',
      partsChanged: Boolean(matchedLog?.parts_changed),
      partsReplaced: matchedLog?.parts_replaced || [],
      remarks: '',
    };
  };

  // Service PO Direct Billing State (No GRN)
  const initialSrvPoId = poIdParam || (unbilledServicePos[0]?.id ? String(unbilledServicePos[0].id) : '');
  const initialSrvPreview = initialSrvPoId ? getServicePoMatchPreview(initialSrvPoId) : null;
  const [selectedSrvPoId, setSelectedSrvPoId] = useState(initialSrvPoId);
  const [srvPreview, setSrvPreview] = useState(initialSrvPreview);
  const [srvLines, setSrvLines] = useState(initialSrvPreview?.lines || []);
  const [srvForm, setSrvForm] = useState(() => buildSrvFormFromLog(initialSrvPreview, logIdParam));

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

  const selectServicePo = (poId) => {
    setSelectedSrvPoId(poId);
    if (!poId) {
      setSrvPreview(null);
      setSrvLines([]);
      return;
    }
    const p = getServicePoMatchPreview(poId);
    if (p) {
      setSrvPreview(p);
      setSrvLines(p.lines);
      setSrvForm(buildSrvFormFromLog(p, ''));
    }
  };

  const applyServiceLog = (logIdStr) => {
    const matched = srvPreview?.available_logs?.find((l) => l.id === Number(logIdStr));
    if (!matched) {
      setSrvForm((prev) => ({
        ...prev,
        serviceLogId: '',
        extraSparesAmount: '0',
        partsChanged: false,
        partsReplaced: [],
      }));
      return;
    }
    setSrvForm((prev) => ({
      ...prev,
      serviceLogId: String(matched.id),
      serviceDate: matched.service_date || prev.serviceDate,
      technicianName: matched.technician_name || prev.technicianName,
      jobSheetNo: matched.job_sheet_no || prev.jobSheetNo,
      visitNumber: matched.visit_label || prev.visitNumber,
      verifiedBy: matched.verified_by || prev.verifiedBy,
      extraSparesAmount: String(matched.extra_spares_amount || 0),
      partsChanged: Boolean(matched.parts_changed),
      partsReplaced: matched.parts_replaced || [],
    }));
  };

  const updateLine = (idx, field, val) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [field]: val } : l)));
  };

  const updateSrvLine = (idx, field, val) => {
    setSrvLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [field]: val } : l)));
  };

  const handleSubmitGoods = (e) => {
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

  const handleSubmitService = (e) => {
    e.preventDefault();
    try {
      const created = createServicePoInvoice({
        poId: selectedSrvPoId,
        serviceLogId: srvForm.serviceLogId || null,
        ...srvForm,
        lines: srvLines,
      });
      toast.success(`${created.bill_number} posted directly against Service PO (${created.match_status})`);
      selectServicePo('');
      setSrvForm(buildSrvFormFromLog(null, ''));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'bill_number',
      label: 'Bill / Match No.',
      minWidth: '140px',
      render: (r) => (
        <div className="flex flex-col items-start gap-1">
          <span className="font-mono font-bold text-xs text-[#043464]">{r.bill_number}</span>
          {r.receipt_type === 'service' && (
            <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">
              SERVICE (NO GRN)
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'vendor_invoice_no',
      label: 'Vendor Invoice',
      minWidth: '170px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.vendor_invoice_no}</div>
          <div className="text-xs text-slate-500">{r.vendor_name} • {formatDate(r.invoice_date)}</div>
          {r.job_sheet_no && (
            <div className="text-[11px] text-teal-700">JS: {r.job_sheet_no} {r.visit_number ? `• ${r.visit_number}` : ''}</div>
          )}
          {r.parts_changed && (
            <div className="text-[10px] font-bold text-amber-800">
              {r.parts_replaced?.length || 1} Spare Part(s) Changed {r.extra_spares_amount > 0 ? `(+${formatCurrency(r.extra_spares_amount)})` : ''}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'grn_number',
      label: 'Linked PO / GRN',
      minWidth: '160px',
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
      label: 'Match Status',
      minWidth: '165px',
      render: (r) => <StatusBadge status={r.match_status} />,
    },
  ];

  return (
    <Layout
      title="Vendor Bills — Goods 3-Way Match & Direct Service PO Billing"
      subtitle="Material purchases match PO ↔ GRN QC ↔ Invoice. Service purchases skip GRN and bill directly against Approved Service POs (One-Time or AMC visits)."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setBillMode('goods')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
              billMode === 'goods' ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            <PackageCheck className="w-4 h-4" /> Goods 3-Way Match via GRN ({unbilledGrns.length})
          </button>
          <button
            type="button"
            onClick={() => setBillMode('service')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
              billMode === 'service' ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            <Wrench className="w-4 h-4" /> Service PO Billing — No GRN ({unbilledServicePos.length})
          </button>
        </div>

        {billMode === 'goods' ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-[#043464] text-white flex flex-wrap items-center justify-between gap-3">
              <div className="font-bold text-sm flex items-center gap-2">
                <Scale className="w-4 h-4" /> Verify Unbilled Material GRN ({unbilledGrns.length})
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
                  ? 'All material GRNs have been matched and verified.'
                  : 'Select an unbilled GRN above to run 3-Way Match.'}
              </div>
            ) : (
              <form onSubmit={handleSubmitGoods} className="p-5 space-y-4">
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
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-teal-700 text-white flex flex-wrap items-center justify-between gap-3">
              <div className="font-bold text-sm flex items-center gap-2">
                <Wrench className="w-4 h-4" /> Direct Service PO Billing — No GRN ({unbilledServicePos.length})
              </div>
              {unbilledServicePos.length > 0 && (
                <select
                  value={selectedSrvPoId}
                  onChange={(e) => selectServicePo(e.target.value)}
                  className="bg-white text-slate-900 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="">-- Select Approved Service PO --</option>
                  {unbilledServicePos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.po_number} — {p.name} ({formatCurrency(p.total_amount)})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!srvPreview ? (
              <div className="p-8 text-center text-slate-500 text-sm">
                {unbilledServicePos.length === 0
                  ? 'No Approved / Partially Billed Service POs pending billing.'
                  : 'Select a Service PO above to record service completion & match the vendor invoice directly (no GRN needed).'}
              </div>
            ) : (
              <form onSubmit={handleSubmitService} className="p-5 space-y-4">
                {srvPreview.available_logs?.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <strong className="text-teal-900">Link Completed Service Log (Optional):</strong>
                      <span className="text-slate-600 ml-1">Auto-fills Technician, Job Sheet, Sign-off &amp; Replaced Spares.</span>
                    </div>
                    <select
                      value={srvForm.serviceLogId}
                      onChange={(e) => applyServiceLog(e.target.value)}
                      className="border border-teal-300 bg-white rounded-lg px-3 py-1.5 font-semibold min-w-[260px]"
                    >
                      <option value="">-- Optional: Select Logged Service Visit --</option>
                      {srvPreview.available_logs.map((lg) => (
                        <option key={lg.id} value={lg.id}>
                          {lg.log_number} ({lg.visit_label || lg.log_type}) — {lg.technician_name}
                          {lg.parts_changed ? ` [${lg.parts_replaced?.length || 0} part(s)]` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Service Vendor</label>
                    <input readOnly value={srvPreview.po.name} className="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 font-semibold" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Invoice No. *</label>
                    <input value={srvForm.vendorInvoiceNo} onChange={(e) => setSrvForm({ ...srvForm, vendorInvoiceNo: e.target.value })} placeholder="INV-SRV-..." className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" required />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Date *</label>
                    <input type="date" value={srvForm.invoiceDate} onChange={(e) => setSrvForm({ ...srvForm, invoiceDate: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" required />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-teal-800 mb-1">Service Completion Date</label>
                    <input type="date" value={srvForm.serviceDate} onChange={(e) => setSrvForm({ ...srvForm, serviceDate: e.target.value })} className="w-full border border-teal-300 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-teal-800 mb-1">Technician / Engineer</label>
                    <input value={srvForm.technicianName} onChange={(e) => setSrvForm({ ...srvForm, technicianName: e.target.value })} placeholder="Name" className="w-full border border-teal-300 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-teal-800 mb-1">Job Sheet / Report No.</label>
                    <input value={srvForm.jobSheetNo} onChange={(e) => setSrvForm({ ...srvForm, jobSheetNo: e.target.value })} placeholder="JS-..." className="w-full border border-teal-300 rounded-lg px-3 py-2 font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-teal-800 mb-1">AMC Visit / Milestone</label>
                    <input value={srvForm.visitNumber} onChange={(e) => setSrvForm({ ...srvForm, visitNumber: e.target.value })} placeholder="e.g. Visit 1 of 4 / Q1" className="w-full border border-teal-300 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-teal-800 mb-1">Verified / Signed Off By</label>
                    <input value={srvForm.verifiedBy} onChange={(e) => setSrvForm({ ...srvForm, verifiedBy: e.target.value })} placeholder="Dept Requester / Maint. Lead" className="w-full border border-teal-300 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-rose-800 mb-1">Extra Chargeable Spares (₹)</label>
                    <input type="number" step="0.01" min="0" value={srvForm.extraSparesAmount} onChange={(e) => setSrvForm({ ...srvForm, extraSparesAmount: e.target.value })} className="w-full border border-rose-300 rounded-lg px-3 py-2 text-right font-semibold" />
                  </div>
                </div>

                {srvForm.partsChanged && srvForm.partsReplaced?.length > 0 && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950">
                    <strong>Replaced Parts Logged:</strong>{' '}
                    {srvForm.partsReplaced.map((pt) => `${pt.part_name}${pt.extra_cost > 0 ? ` (+₹${pt.extra_cost})` : ''}`).join(', ')}
                  </div>
                )}

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">Service &amp; Asset</th>
                        <th className="px-3 py-2.5 text-right">Contract Fee (Taxable)</th>
                        <th className="px-3 py-2.5 text-right">Pending Balance</th>
                        <th className="px-3 py-2.5">Billing Amount (₹)</th>
                        <th className="px-3 py-2.5">Match Check</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {srvLines.map((ln, idx) => {
                        const amtOver = Number(ln.billed_amount) > Number(ln.pending_amount) + 0.01;
                        const ok = !amtOver && Number(ln.billed_amount) > 0;
                        return (
                          <tr key={ln.po_item_id}>
                            <td className="px-3 py-2.5 font-semibold text-slate-800">
                              <div>{ln.material_name}</div>
                              {(ln.service_type || ln.asset_name) && (
                                <div className="text-[11px] font-normal text-teal-700">
                                  {ln.service_type} {ln.asset_name ? `• ${ln.asset_name}` : ''} {ln.sac_code ? `• SAC ${ln.sac_code}` : ''}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                              {formatCurrency(ln.po_taxable_amount)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-teal-700 tabular-nums">
                              {formatCurrency(ln.pending_amount)}
                            </td>
                            <td className="px-3 py-2.5">
                              <input type="number" step="0.01" value={ln.billed_amount} onChange={(e) => updateSrvLine(idx, 'billed_amount', e.target.value)} className="w-28 border border-slate-300 rounded px-2 py-1 text-right font-semibold" />
                            </td>
                            <td className="px-3 py-2.5">
                              {ok ? (
                                <span className="inline-flex items-center gap-1 text-teal-700 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Within PO Balance
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {amtOver ? `Exceeds PO Balance by ₹${(Number(ln.billed_amount) - Number(ln.pending_amount)).toFixed(2)}` : 'Enter Amount > 0'}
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
                  <button type="submit" className="px-6 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer">
                    Post Service Invoice
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        <div>
          <h2 className="font-bold text-[#043464] text-base mb-3">Verified Vendor Invoices</h2>
          <DataTable columns={columns} data={invoices} searchPlaceholder="Search bill no., vendor invoice, PO, GRN..." />
        </div>
      </div>
    </Layout>
  );
}
