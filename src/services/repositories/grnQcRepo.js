import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';
import { enrichPoWithReceipts } from './poRepo';

export function getAllGrns() {
  const db = loadDb();
  return [...(db.grns || [])].sort((a, b) => b.id - a.id);
}

export function getGrnById(id) {
  const db = loadDb();
  return (db.grns || []).find((g) => g.id === Number(id)) || null;
}

export function getAllQcs() {
  const db = loadDb();
  return [...(db.qcs || [])].sort((a, b) => b.id - a.id);
}

export function previewInternalBatchNumber(db, materialId, offset = 0) {
  if (!materialId) return '—';
  const mat = (db.materials || []).find((m) => m.id === Number(materialId));
  if (!mat || !mat.material_code) return '—';
  const typeObj = (db.material_types || []).find((t) => t.material_type_name === mat.material_type);
  const prefix = (typeObj?.prefix || mat.prefix || '').trim();
  const year = db.settings?.batch_year || new Date().getFullYear().toString().slice(-2);
  const key = `${mat.material_code}-${year}`;
  const seq = ((db.batch_sequences || {})[key] || 0) + 1 + offset;
  return `${prefix}${mat.material_code}${year}${String(seq).padStart(4, '0')}`;
}

function allocateInternalBatchNumber(db, materialId) {
  if (!materialId) return null;
  const mat = (db.materials || []).find((m) => m.id === Number(materialId));
  if (!mat || !mat.material_code) return null;
  const typeObj = (db.material_types || []).find((t) => t.material_type_name === mat.material_type);
  const prefix = (typeObj?.prefix || mat.prefix || '').trim();
  const year = db.settings?.batch_year || new Date().getFullYear().toString().slice(-2);
  const key = `${mat.material_code}-${year}`;
  db.batch_sequences = db.batch_sequences || {};
  const seq = (db.batch_sequences[key] || 0) + 1;
  db.batch_sequences[key] = seq;
  return `${prefix}${mat.material_code}${year}${String(seq).padStart(4, '0')}`;
}

export function getReceivablePOs() {
  const db = loadDb();
  return (db.purchase_orders || [])
    .map((po) => enrichPoWithReceipts(db, po))
    .filter(
      (po) =>
        po.po_category !== 'service' &&
        !po.has_newer_approved_revision &&
        (po.effective_status === 'approved' || po.effective_status === 'partially_received')
    )
    .sort((a, b) => b.id - a.id);
}

export function createGrn(headerData, itemsData) {
  if (!itemsData || itemsData.length === 0) {
    throw new Error('Add at least one item to create a GRN.');
  }

  return updateDb((db) => {
    let po = null;
    if (headerData.po_id) {
      const rawPo = db.purchase_orders.find((p) => p.id === Number(headerData.po_id));
      if (!rawPo) throw new Error('Linked Purchase Order not found.');
      if (rawPo.po_category === 'service') {
        throw new Error('Service Purchase Orders do not go through GRN. Only material purchases go to GRN; bill Service POs directly under Vendor Bills.');
      }
      po = enrichPoWithReceipts(db, rawPo);
      if (po.has_newer_approved_revision) {
        throw new Error('A newer approved revision of this PO exists. Receive against the latest revision.');
      }
      if (!['approved', 'partially_received'].includes(po.effective_status)) {
        throw new Error(`PO ${po.po_number} is "${po.effective_status}" and cannot receive goods.`);
      }
    }

    let maxGrnItemId = 5000;
    db.grns.forEach((g) => g.items.forEach((it) => { if (it.id > maxGrnItemId) maxGrnItemId = it.id; }));

    const receivingLines = itemsData.filter((it) => Number(it.received_quantity) > 0);
    if (receivingLines.length === 0) {
      throw new Error('Enter Received Qty > 0 for at least one line.');
    }

    if (receivingLines.some((l) => l.item_mode === 'service_catalog' || l.item_mode === 'provisional_service')) {
      throw new Error('Service lines do not go through GRN. Only material purchases go to GRN.');
    }

    // PRE-GRN MASTER PROMOTION HARD GATE
    for (const line of receivingLines) {
      if (line.item_mode === 'provisional_stock' && !line.material_id) {
        throw new Error(
          `Pre-GRN Promotion Required: "${line.material_name}" (${line.provisional_code}) must be promoted to a Material Master (or mapped to an existing SKU) before posting GRN.`
        );
      }
      if (po && line.po_item_id) {
        const poLine = po.items.find((x) => x.id === Number(line.po_item_id));
        if (poLine && Number(line.received_quantity) > poLine.pending_qty) {
          throw new Error(
            `Received qty (${line.received_quantity}) for "${line.material_name}" exceeds PO pending qty (${poLine.pending_qty}).`
          );
        }
      }
    }

    const builtItems = receivingLines.map((it) => {
      const recQty = Number(it.received_quantity) || 0;
      const rate = Number(it.rate) || 0;
      const amount = +(recQty * rate).toFixed(2);
      const disc = Number(it.discount_percent) || 0;
      const taxable = +(amount - (amount * disc) / 100).toFixed(2);
      const cgst = +(taxable * (Number(it.cgst_percent) || 0) / 100).toFixed(2);
      const sgst = +(taxable * (Number(it.sgst_percent) || 0) / 100).toFixed(2);
      const igst = +(taxable * (Number(it.igst_percent) || 0) / 100).toFixed(2);
      const total = +(taxable + cgst + sgst + igst).toFixed(2);

      const isNonStock = it.item_mode === 'non_stock_expense';
      const batchNo = isNonStock ? 'EXPENSE' : allocateInternalBatchNumber(db, it.material_id);

      return {
        id: ++maxGrnItemId,
        po_item_id: it.po_item_id ? Number(it.po_item_id) : null,
        item_mode: it.item_mode || 'catalog',
        provisional_code: it.provisional_code || '',
        material_id: isNonStock ? null : (Number(it.material_id) || null),
        material_name: it.material_name,
        material_type: it.material_type || '',
        grade: it.grade || '',
        hsn_code: it.hsn_code || '',
        unit: it.unit || '',
        expense_head: it.expense_head || '',
        ordered_quantity: Number(it.ordered_quantity) || 0,
        received_quantity: recQty,
        rate,
        amount,
        discount_percent: disc,
        taxable_amount: taxable,
        cgst_percent: Number(it.cgst_percent) || 0,
        cgst_amount: cgst,
        sgst_percent: Number(it.sgst_percent) || 0,
        sgst_amount: sgst,
        igst_percent: Number(it.igst_percent) || 0,
        igst_amount: igst,
        total_amount: total,
        supplier_batch_number: (it.supplier_batch_number || '').trim(),
        internal_batch_number: batchNo,
        number_of_bags: Number(it.number_of_bags) || 0,
        kgs_per_bag: Number(it.kgs_per_bag) || 0,
        total_kg: Number(it.total_kg) || recQty,
      };
    });

    const hasPartial = builtItems.some((it) => it.ordered_quantity > 0 && it.received_quantity < it.ordered_quantity);
    const grandTotal = +builtItems.reduce((s, x) => s + x.total_amount, 0).toFixed(2);
    const grnNumber = nextDocNumber(db, 'GRN', 'GRN');

    const loc = (db.locations || []).find((l) => l.id === Number(headerData.location_id));

    const created = {
      id: nextId(db.grns),
      grn_number: grnNumber,
      grn_date: headerData.grn_date || new Date().toISOString().split('T')[0],
      po_id: po ? po.id : null,
      po_number: po ? po.po_number : '',
      vendor_id: headerData.vendor_id ? Number(headerData.vendor_id) : (po?.vendor_id || null),
      name: headerData.name || po?.name || '',
      address: headerData.address || po?.address || '',
      gstin: headerData.gstin || po?.gstin || '',
      purchase_type: headerData.purchase_type || po?.purchase_type || '',
      state: headerData.state || po?.state || '',
      state_code: headerData.state_code || po?.state_code || '',
      job_party_id: headerData.job_party_id ? Number(headerData.job_party_id) : null,
      job_party_name: headerData.job_party_name || '',
      transportation_mode: headerData.transportation_mode || '',
      vehicle_number: headerData.vehicle_number || '',
      invoice_number: headerData.invoice_number || '',
      invoice_date: headerData.invoice_date || '',
      challan_number: headerData.challan_number || '',
      challan_date: headerData.challan_date || '',
      location_id: loc ? loc.id : null,
      location_name: loc ? loc.location_name : (headerData.location_name || ''),
      total_amount: grandTotal,
      tc_id: headerData.tc_id ? Number(headerData.tc_id) : null,
      tc_description: headerData.tc_description || '',
      status: hasPartial ? 'partially_received' : 'closed',
      remarks: headerData.remarks || '',
      created_at: new Date().toISOString(),
      items: builtItems,
    };

    db.grns.unshift(created);
    logActivity(
      db,
      'Store Keeper',
      'GRN',
      `Created ${grnNumber}${po ? ` against ${po.po_number}` : ''} (${builtItems.length} lines, pending QC)`
    );
    return created;
  });
}

export function getPendingQcItems(db, sourceType, sourceId) {
  const checkedMap = {};
  (db.qcs || []).forEach((qc) => {
    (qc.items || []).forEach((qi) => {
      const key = sourceType === 'ma' ? qi.ma_item_id : qi.grn_item_id;
      if (key) {
        checkedMap[key] = (checkedMap[key] || 0) + Number(qi.approved_quantity || 0) + Number(qi.rejected_quantity || 0);
      }
    });
  });

  if (sourceType === 'ma') {
    const ma = (db.material_adds || []).find((m) => m.id === Number(sourceId));
    if (!ma) return [];
    return (ma.items || [])
      .map((it) => {
        const checked = checkedMap[it.id] || 0;
        const pending = Math.max(0, Number(it.quantity) - checked);
        return { ...it, ma_item_id: it.id, received_quantity: it.quantity, pending_qc_quantity: pending };
      })
      .filter((it) => it.pending_qc_quantity > 0);
  }

  const grn = (db.grns || []).find((g) => g.id === Number(sourceId));
  if (!grn) return [];
  return (grn.items || [])
    .map((it) => {
      const checked = checkedMap[it.id] || 0;
      const pending = Math.max(0, Number(it.received_quantity) - checked);
      return { ...it, grn_item_id: it.id, pending_qc_quantity: pending };
    })
    .filter((it) => it.pending_qc_quantity > 0);
}

export function getPendingQcDocuments() {
  const db = loadDb();
  const pendingGrns = (db.grns || [])
    .map((g) => ({
      source_type: 'grn',
      source_id: g.id,
      doc_number: g.grn_number,
      date: g.grn_date,
      party: g.name,
      po_number: g.po_number,
      pending_items: getPendingQcItems(db, 'grn', g.id),
    }))
    .filter((x) => x.pending_items.length > 0);

  const pendingMas = (db.material_adds || [])
    .map((m) => ({
      source_type: 'ma',
      source_id: m.id,
      doc_number: m.ma_number,
      date: m.ma_date,
      party: m.job_party_name || 'Internal / Opening',
      po_number: 'Direct MA',
      pending_items: getPendingQcItems(db, 'ma', m.id),
    }))
    .filter((x) => x.pending_items.length > 0);

  return [...pendingGrns, ...pendingMas];
}

export function createQcDocument({ sourceType, sourceId, qcDate, remarks, items }) {
  const validLines = (items || []).filter(
    (it) => Number(it.approved_now || 0) > 0 || Number(it.rejected_now || 0) > 0
  );
  if (validLines.length === 0) {
    throw new Error('Approve or reject at least one item quantity.');
  }

  return updateDb((db) => {
    const isMa = sourceType === 'ma';
    const header = isMa
      ? db.material_adds.find((m) => m.id === Number(sourceId))
      : db.grns.find((g) => g.id === Number(sourceId));
    if (!header) throw new Error('Source document not found.');

    let maxQcItemId = 6000;
    db.qcs.forEach((q) => q.items.forEach((it) => { if (it.id > maxQcItemId) maxQcItemId = it.id; }));

    const qcNumber = nextDocNumber(db, 'QC', 'QC');
    const qcItems = validLines.map((it) => {
      const appQty = Number(it.approved_now) || 0;
      const rejQty = Number(it.rejected_now) || 0;
      if (appQty + rejQty > Number(it.pending_qc_quantity)) {
        throw new Error(`QC qty exceeds pending qty for "${it.material_name}".`);
      }

      // If approved and stockable, credit stock_batches & stock_book
      if (appQty > 0 && it.item_mode !== 'non_stock_expense' && it.material_id) {
        const batchNo = it.internal_batch_number || `BATCH-${qcNumber}`;
        const existingBatch = (db.stock_batches || []).find((b) => b.internal_batch_number === batchNo);
        if (existingBatch) {
          existingBatch.total_qty = +(Number(existingBatch.total_qty) + appQty).toFixed(4);
          existingBatch.remaining_qty = +(Number(existingBatch.remaining_qty) + appQty).toFixed(4);
        } else {
          db.stock_batches.unshift({
            id: nextId(db.stock_batches),
            internal_batch_number: batchNo,
            supplier_batch_number: it.supplier_batch_number || '',
            material_id: Number(it.material_id),
            material_name: it.material_name,
            material_type: it.material_type || '',
            grade: it.grade || '',
            unit: it.unit || '',
            party: isMa ? (header.job_party_name || 'Internal') : header.name,
            location_name: header.location_name || 'Main Store',
            number_of_bags: Number(it.number_of_bags) || 0,
            kgs_per_bag: Number(it.kgs_per_bag) || 0,
            total_qty: appQty,
            remaining_qty: appQty,
            source_type: isMa ? 'MA' : 'GRN',
            source_id: header.id,
            source_number: isMa ? header.ma_number : header.grn_number,
            grn_item_id: isMa ? null : it.grn_item_id,
            ma_item_id: isMa ? it.ma_item_id : null,
            date: qcDate || new Date().toISOString().split('T')[0],
            created_at: new Date().toISOString(),
          });
        }

        db.stock_book.unshift({
          id: `sb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: qcDate || new Date().toISOString().split('T')[0],
          particular: isMa ? 'MA QC Approved' : 'GRN QC Approved',
          material_id: Number(it.material_id),
          material_name: it.material_name,
          material_type: it.material_type || '',
          grade: it.grade || '',
          unit: it.unit || '',
          internal_batch_number: batchNo,
          supplier_batch_number: it.supplier_batch_number || '',
          party_name: isMa ? (header.job_party_name || 'Internal') : header.name,
          ref_number: isMa ? header.ma_number : header.grn_number,
          in_qty: appQty,
          out_qty: 0,
          remarks: `${qcNumber}${it.qc_remarks ? ` — ${it.qc_remarks}` : ''}`,
          created_at: new Date().toISOString(),
        });
      } else if (appQty > 0 && it.item_mode === 'non_stock_expense') {
        logActivity(
          db,
          'QC Inspector',
          'Expense Receipt',
          `${qcNumber} confirmed non-stock expense service/item "${it.material_name}" (${appQty} ${it.unit}) → Cost Center Expense`
        );
      }

      return {
        id: ++maxQcItemId,
        grn_item_id: isMa ? null : it.grn_item_id,
        ma_item_id: isMa ? it.ma_item_id : null,
        item_mode: it.item_mode || 'catalog',
        material_id: it.material_id ? Number(it.material_id) : null,
        material_name: it.material_name,
        material_type: it.material_type || '',
        grade: it.grade || '',
        internal_batch_number: it.internal_batch_number || '',
        received_quantity: Number(it.received_quantity),
        approved_quantity: appQty,
        rejected_quantity: rejQty,
        rejection_type: it.rejection_type || 'reject',
        qc_remarks: it.qc_remarks || '',
      };
    });

    const createdQc = {
      id: nextId(db.qcs),
      qc_number: qcNumber,
      qc_date: qcDate || new Date().toISOString().split('T')[0],
      source_type: sourceType,
      grn_id: isMa ? null : header.id,
      grn_number: isMa ? null : header.grn_number,
      ma_id: isMa ? header.id : null,
      ma_number: isMa ? header.ma_number : null,
      remarks: remarks || '',
      created_at: new Date().toISOString(),
      items: qcItems,
    };

    db.qcs.unshift(createdQc);
    logActivity(
      db,
      'QC Inspector',
      'Quality Control',
      `Completed ${qcNumber} for ${isMa ? header.ma_number : header.grn_number}`
    );
    return createdQc;
  });
}
