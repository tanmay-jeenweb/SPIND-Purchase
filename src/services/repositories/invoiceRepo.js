import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';
import { enrichPoWithReceipts } from './poRepo';

export function getAllVendorInvoices() {
  const db = loadDb();
  return [...(db.vendor_invoices || [])].sort((a, b) => b.id - a.id);
}

export function getUnbilledGrns() {
  const db = loadDb();
  const billedGrnIds = new Set((db.vendor_invoices || []).filter((inv) => inv.grn_id).map((inv) => inv.grn_id));
  return (db.grns || []).filter((g) => !billedGrnIds.has(g.id));
}

export function getUnbilledServicePOs() {
  const db = loadDb();
  return (db.purchase_orders || [])
    .filter((po) => po.po_category === 'service')
    .map((po) => enrichPoWithReceipts(db, po))
    .filter(
      (po) =>
        !po.has_newer_approved_revision &&
        ['approved', 'partially_billed'].includes(po.effective_status)
    )
    .sort((a, b) => b.id - a.id);
}

export function getServicePoMatchPreview(poId) {
  const db = loadDb();
  const rawPo = (db.purchase_orders || []).find((p) => p.id === Number(poId));
  if (!rawPo || rawPo.po_category !== 'service') return null;
  const po = enrichPoWithReceipts(db, rawPo);

  const lines = (po.items || [])
    .filter((it) => (it.pending_amount ?? it.taxable_amount ?? 0) > 0.01)
    .map((it) => {
      const poTaxable = Number(it.taxable_amount ?? it.rate ?? 0);
      const alreadyBilled = Number(it.already_billed_amount || 0);
      const pendingAmt = Number(it.pending_amount ?? poTaxable);
      return {
        po_item_id: it.id,
        service_id: it.service_id || null,
        material_name: it.material_name,
        service_type: it.service_type || '',
        sac_code: it.sac_code || it.hsn_code || '',
        asset_name: it.asset_name || '',
        po_taxable_amount: poTaxable,
        already_billed_amount: alreadyBilled,
        pending_amount: pendingAmt,
        billed_amount: pendingAmt,
        gst_percent: Number(it.igst_percent || (Number(it.cgst_percent || 0) + Number(it.sgst_percent || 0)) || 0),
      };
    });

  const billedLogIds = new Set(
    (db.vendor_invoices || []).map((inv) => inv.service_log_id).filter(Boolean)
  );
  const availableLogs = (db.service_logs || [])
    .filter((l) => l.po_id === po.id && !billedLogIds.has(l.id))
    .sort((a, b) => b.id - a.id);

  return { po, lines, available_logs: availableLogs };
}

export function getGrnMatchPreview(grnId) {
  const db = loadDb();
  const grn = (db.grns || []).find((g) => g.id === Number(grnId));
  if (!grn) return null;
  const po = grn.po_id ? (db.purchase_orders || []).find((p) => p.id === grn.po_id) : null;

  // Sum QC accepted quantities per grn_item_id
  const qcApprovedMap = {};
  (db.qcs || []).forEach((qc) => {
    if (qc.grn_id !== grn.id) return;
    (qc.items || []).forEach((qi) => {
      if (qi.grn_item_id) {
        qcApprovedMap[qi.grn_item_id] = (qcApprovedMap[qi.grn_item_id] || 0) + Number(qi.approved_quantity || 0);
      }
    });
  });

  const lines = (grn.items || []).map((gi) => {
    const poItem = po?.items?.find((p) => p.id === gi.po_item_id);
    const poQty = poItem ? Number(poItem.quantity) : Number(gi.ordered_quantity || 0);
    const poRate = poItem ? Number(poItem.rate) : Number(gi.rate || 0);
    const grnQty = Number(gi.received_quantity || 0);
    const qcApprovedQty = qcApprovedMap[gi.id] ?? grnQty;

    return {
      grn_item_id: gi.id,
      material_name: gi.material_name,
      service_type: gi.service_type || poItem?.service_type || '',
      sac_code: gi.sac_code || poItem?.sac_code || gi.hsn_code || '',
      asset_name: gi.asset_name || poItem?.asset_name || '',
      grade: gi.grade || '',
      unit: gi.unit || '',
      po_qty: poQty,
      po_rate: poRate,
      grn_qty: grnQty,
      qc_approved_qty: qcApprovedQty,
      billed_qty: qcApprovedQty,
      billed_rate: Number(gi.rate || 0),
      gst_percent: Number(gi.igst_percent || (Number(gi.cgst_percent || 0) + Number(gi.sgst_percent || 0)) || 0),
    };
  });

  return { grn, po, lines };
}

export function createVendorInvoice({ grnId, vendorInvoiceNo, invoiceDate, remarks, lines }) {
  if (!vendorInvoiceNo?.trim()) throw new Error('Vendor Invoice No. is required.');

  return updateDb((db) => {
    const grn = db.grns.find((g) => g.id === Number(grnId));
    if (!grn) throw new Error('GRN not found.');

    let hasQtyVariance = false;
    let hasRateVariance = false;

    const evaluatedLines = lines.map((ln) => {
      const bQty = Number(ln.billed_qty) || 0;
      const bRate = Number(ln.billed_rate) || 0;
      const qtyDiff = +(bQty - Number(ln.qc_approved_qty)).toFixed(4);
      const rateDiff = +(bRate - Number(ln.po_rate)).toFixed(2);
      if (Math.abs(qtyDiff) > 0.0001) hasQtyVariance = true;
      if (Math.abs(rateDiff) > 0.01) hasRateVariance = true;
      const taxable = +(bQty * bRate).toFixed(2);
      const tax = +(taxable * (Number(ln.gst_percent) || 0) / 100).toFixed(2);
      return {
        ...ln,
        billed_qty: bQty,
        billed_rate: bRate,
        qty_variance: qtyDiff,
        rate_variance: rateDiff,
        line_total: +(taxable + tax).toFixed(2),
      };
    });

    const matchStatus = hasQtyVariance || hasRateVariance ? 'Variance Flagged' : '3-Way Matched';
    const totalAmount = +evaluatedLines.reduce((s, x) => s + x.line_total, 0).toFixed(2);
    const billNo = nextDocNumber(db, 'BILL', 'BILL');

    const created = {
      id: nextId(db.vendor_invoices),
      bill_number: billNo,
      receipt_type: 'goods',
      grn_id: grn.id,
      grn_number: grn.grn_number,
      po_id: grn.po_id,
      po_number: grn.po_number,
      vendor_name: grn.name,
      vendor_invoice_no: vendorInvoiceNo.trim(),
      invoice_date: invoiceDate || new Date().toISOString().split('T')[0],
      match_status: matchStatus,
      total_amount: totalAmount,
      remarks: remarks || '',
      lines: evaluatedLines,
      created_at: new Date().toISOString(),
    };

    db.vendor_invoices.unshift(created);
    logActivity(db, 'Accounts / Purchase', '3-Way Match', `Verified ${billNo} vs ${grn.grn_number} (${matchStatus})`);
    return created;
  });
}

export function createServicePoInvoice({
  poId,
  serviceLogId,
  vendorInvoiceNo,
  invoiceDate,
  serviceDate,
  technicianName,
  jobSheetNo,
  visitNumber,
  verifiedBy,
  extraSparesAmount = 0,
  partsChanged = false,
  partsReplaced = [],
  remarks,
  lines,
}) {
  if (!vendorInvoiceNo?.trim()) throw new Error('Vendor Invoice No. is required.');

  return updateDb((db) => {
    const rawPo = db.purchase_orders.find((p) => p.id === Number(poId));
    if (!rawPo || rawPo.po_category !== 'service') {
      throw new Error('Service Purchase Order not found.');
    }
    const po = enrichPoWithReceipts(db, rawPo);
    if (!['approved', 'partially_billed'].includes(po.effective_status)) {
      throw new Error(`Service PO ${po.po_number} is "${po.effective_status}" and cannot be billed.`);
    }

    const billingLines = (lines || []).filter((ln) => Number(ln.billed_amount) > 0);
    const extraSpares = +Math.max(0, Number(extraSparesAmount) || 0).toFixed(2);
    if (billingLines.length === 0 && extraSpares <= 0) {
      throw new Error('Enter Billing Amount > 0 for at least one service.');
    }

    let hasAmountVariance = false;

    const evaluatedLines = billingLines.map((ln) => {
      const bAmt = +Number(ln.billed_amount || 0).toFixed(2);
      const pending = Number(ln.pending_amount || 0);
      const amtOver = bAmt > pending + 0.01 ? +(bAmt - pending).toFixed(2) : 0;
      if (amtOver > 0.01) hasAmountVariance = true;
      const tax = +(bAmt * (Number(ln.gst_percent) || 0) / 100).toFixed(2);
      return {
        ...ln,
        billed_amount: bAmt,
        billed_qty: 1,
        billed_rate: bAmt,
        amount_variance: amtOver,
        line_total: +(bAmt + tax).toFixed(2),
      };
    });

    const linkedLog = serviceLogId
      ? (db.service_logs || []).find((l) => l.id === Number(serviceLogId))
      : null;

    const sparesGstPct = Number(billingLines[0]?.gst_percent ?? 18);
    const extraSparesTotal = +(extraSpares + (extraSpares * sparesGstPct) / 100).toFixed(2);

    const matchStatus = hasAmountVariance ? 'Variance Flagged' : 'Service PO Matched';
    const baseTotal = evaluatedLines.reduce((s, x) => s + x.line_total, 0);
    const totalAmount = +(baseTotal + extraSparesTotal).toFixed(2);
    const billNo = nextDocNumber(db, 'BILL', 'BILL');

    const created = {
      id: nextId(db.vendor_invoices),
      bill_number: billNo,
      receipt_type: 'service',
      grn_id: null,
      grn_number: 'No GRN (Service)',
      po_id: po.id,
      po_number: po.po_number,
      service_log_id: linkedLog ? linkedLog.id : null,
      service_log_number: linkedLog ? linkedLog.log_number : '',
      vendor_name: po.name,
      service_date: serviceDate || linkedLog?.service_date || invoiceDate || new Date().toISOString().split('T')[0],
      technician_name: (technicianName || linkedLog?.technician_name || '').trim(),
      job_sheet_no: (jobSheetNo || linkedLog?.job_sheet_no || '').trim(),
      visit_number: (visitNumber || linkedLog?.visit_label || '').trim(),
      verified_by: (verifiedBy || linkedLog?.verified_by || '').trim(),
      parts_changed: Boolean(partsChanged || linkedLog?.parts_changed),
      parts_replaced: partsReplaced.length > 0 ? partsReplaced : (linkedLog?.parts_replaced || []),
      extra_spares_amount: extraSpares,
      vendor_invoice_no: vendorInvoiceNo.trim(),
      invoice_date: invoiceDate || new Date().toISOString().split('T')[0],
      match_status: matchStatus,
      total_amount: totalAmount,
      remarks: remarks || '',
      lines: evaluatedLines,
      created_at: new Date().toISOString(),
    };

    db.vendor_invoices.unshift(created);
    logActivity(
      db,
      'Accounts / Purchase',
      'Service PO Billing (No GRN)',
      `Verified ${billNo} directly against ${po.po_number} (${matchStatus})`
    );
    return created;
  });
}
