import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';

export function getAllRfqs() {
  const db = loadDb();
  return [...(db.rfqs || [])].sort((a, b) => b.id - a.id);
}

export function getRfqById(id) {
  const db = loadDb();
  return (db.rfqs || []).find((r) => r.id === Number(id)) || null;
}

export function createRfqFromPr({ prId, vendorIds, dueDate, remarks }) {
  if (!vendorIds || vendorIds.length < 2) {
    throw new Error('Select at least 2 vendors for an RFQ comparison.');
  }
  return updateDb((db) => {
    const pr = db.purchase_requisitions.find((p) => p.id === Number(prId));
    if (!pr) throw new Error('PR not found.');
    if (!['approved', 'partially_ordered'].includes(pr.status)) {
      throw new Error('RFQ can only be floated for an Approved PR.');
    }

    const openLines = pr.items
      .filter((it) => Number(it.requested_qty) - Number(it.ordered_qty || 0) > 0)
      .map((it) => ({
        pr_item_id: it.id,
        item_mode: it.item_mode,
        provisional_code: it.provisional_code || '',
        promotion_status: it.promotion_status || 'catalog',
        material_id: it.material_id,
        material_name: it.material_name,
        material_type: it.material_type,
        grade: it.grade || '',
        hsn_code: it.hsn_code || '',
        unit: it.unit,
        gst_percent: it.gst_percent || '18',
        qty: Number(it.requested_qty) - Number(it.ordered_qty || 0),
        estimated_rate: Number(it.estimated_rate) || 0,
      }));

    if (openLines.length === 0) throw new Error('All lines of this PR are already ordered.');

    const quotes = vendorIds.map((vid, idx) => {
      const v = db.vendors.find((x) => x.id === Number(vid));
      return {
        id: idx + 1,
        vendor_id: v.id,
        vendor_name: v.vendor_name,
        delivery_days: v.lead_time_days || 5,
        payment_terms: v.payment_terms || 'Net 30 Days',
        freight: 0,
        remarks: '',
        is_awarded: false,
        line_quotes: openLines.map((ln) => ({
          pr_item_id: ln.pr_item_id,
          rate: ln.estimated_rate || 0,
          discount_percent: 0,
          gst_percent: Number(ln.gst_percent) || 18,
        })),
      };
    });

    const rfqNumber = nextDocNumber(db, 'RFQ', 'RFQ');
    const created = {
      id: nextId(db.rfqs),
      rfq_number: rfqNumber,
      rfq_date: new Date().toISOString().split('T')[0],
      due_date: dueDate || '',
      pr_id: pr.id,
      pr_number: pr.pr_number,
      status: 'open',
      remarks: remarks || '',
      lines: openLines,
      quotes,
      created_at: new Date().toISOString(),
    };
    db.rfqs.unshift(created);
    logActivity(db, 'Purchase Manager', 'RFQ', `Floated ${rfqNumber} from ${pr.pr_number} to ${quotes.length} vendors`);
    return created;
  });
}

export function updateRfqQuotes(rfqId, quotes) {
  return updateDb((db) => {
    const rfq = db.rfqs.find((r) => r.id === Number(rfqId));
    if (!rfq) throw new Error('RFQ not found.');
    rfq.quotes = quotes;
    rfq.status = 'compared';
    logActivity(db, 'Purchase Manager', 'RFQ', `Updated vendor quotes for ${rfq.rfq_number}`);
    return rfq;
  });
}

export function awardRfqVendor(rfqId, vendorId) {
  return updateDb((db) => {
    const rfq = db.rfqs.find((r) => r.id === Number(rfqId));
    if (!rfq) throw new Error('RFQ not found.');
    rfq.quotes = rfq.quotes.map((q) => ({
      ...q,
      is_awarded: q.vendor_id === Number(vendorId),
    }));
    rfq.status = 'awarded';
    const winner = rfq.quotes.find((q) => q.is_awarded);
    logActivity(db, 'Purchase Manager', 'RFQ', `Awarded ${rfq.rfq_number} to ${winner?.vendor_name || 'Vendor'}`);
    return rfq;
  });
}
