import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';

export function getAllVendorInvoices() {
  const db = loadDb();
  return [...(db.vendor_invoices || [])].sort((a, b) => b.id - a.id);
}

export function getUnbilledGrns() {
  const db = loadDb();
  const billedGrnIds = new Set((db.vendor_invoices || []).map((inv) => inv.grn_id));
  return (db.grns || []).filter((g) => !billedGrnIds.has(g.id));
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
