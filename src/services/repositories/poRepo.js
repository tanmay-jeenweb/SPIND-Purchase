import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';
import { recomputePrFulfillmentStatus } from './prRepo';

export function getPoLineReceivedMap(db, poId, isServicePo = false) {
  if (isServicePo) {
    // Service POs do NOT go through GRN — fulfillment is tracked by billed taxable amount via Vendor Invoices
    const billedByPoItem = {};
    (db.vendor_invoices || []).forEach((inv) => {
      if (inv.po_id !== Number(poId)) return;
      (inv.lines || []).forEach((ln) => {
        const key = ln.po_item_id || (ln.service_id ? `srv_${ln.service_id}` : null);
        if (key) {
          const lineAmt =
            ln.billed_amount !== undefined
              ? Number(ln.billed_amount || 0)
              : +(Number(ln.billed_qty || 1) * Number(ln.billed_rate || 0)).toFixed(2);
          billedByPoItem[key] = +(Number(billedByPoItem[key] || 0) + lineAmt).toFixed(2);
        }
      });
    });
    return billedByPoItem;
  }

  // Goods POs: Map of po_item_id -> net received qty (GRN received - QC 'replace' qty)
  const replacedByGrnItem = {};
  (db.qcs || []).forEach((qc) => {
    (qc.items || []).forEach((qi) => {
      if (qi.rejection_type === 'replace' && qi.grn_item_id) {
        replacedByGrnItem[qi.grn_item_id] = (replacedByGrnItem[qi.grn_item_id] || 0) + Number(qi.rejected_quantity || 0);
      }
    });
  });

  const receivedByPoItem = {};
  (db.grns || []).forEach((grn) => {
    if (grn.po_id !== Number(poId)) return;
    (grn.items || []).forEach((gi) => {
      const key = gi.po_item_id || `mat_${gi.material_id}`;
      const net = Math.max(0, Number(gi.received_quantity || 0) - (replacedByGrnItem[gi.id] || 0));
      receivedByPoItem[key] = (receivedByPoItem[key] || 0) + net;
    });
  });
  return receivedByPoItem;
}

export function enrichPoWithReceipts(db, po) {
  const isServicePo = po.po_category === 'service';
  const recMap = getPoLineReceivedMap(db, po.id, isServicePo);
  const enrichedItems = (po.items || []).map((it) => {
    if (isServicePo) {
      const alreadyBilledAmount = recMap[it.id] ?? recMap[it.service_id ? `srv_${it.service_id}` : null] ?? 0;
      const taxable = Number(it.taxable_amount ?? it.rate ?? 0);
      const pendingAmount = +Math.max(0, taxable - alreadyBilledAmount).toFixed(2);
      return {
        ...it,
        already_billed_amount: alreadyBilledAmount,
        pending_amount: pendingAmount,
        already_received: alreadyBilledAmount,
        pending_qty: pendingAmount > 0.01 ? 1 : 0,
      };
    }
    const alreadyReceived = recMap[it.id] ?? recMap[`mat_${it.material_id}`] ?? 0;
    const pendingQty = Math.max(0, Number(it.quantity || 0) - alreadyReceived);
    return {
      ...it,
      already_received: alreadyReceived,
      pending_qty: pendingQty,
    };
  });

  let effectiveStatus = po.status;
  if (po.status === 'approved' && enrichedItems.length > 0) {
    if (isServicePo) {
      const allBilled = enrichedItems.every((it) => it.pending_amount <= 0.01);
      const anyBilled = enrichedItems.some((it) => it.already_billed_amount > 0);
      if (allBilled) effectiveStatus = 'closed';
      else if (anyBilled) effectiveStatus = 'partially_billed';
    } else {
      const allDone = enrichedItems.every((it) => it.pending_qty <= 0);
      const anyDone = enrichedItems.some((it) => it.already_received > 0);
      if (allDone) effectiveStatus = 'closed';
      else if (anyDone) effectiveStatus = 'partially_received';
    }
  }

  const basePo = /-\d{3}$/.test(po.po_number)
    ? po.po_number.slice(0, po.po_number.lastIndexOf('-'))
    : po.po_number;
  const hasNewerApprovedRevision = (db.purchase_orders || []).some((other) => {
    const otherBase = /-\d{3}$/.test(other.po_number)
      ? other.po_number.slice(0, other.po_number.lastIndexOf('-'))
      : other.po_number;
    return otherBase === basePo && other.status === 'approved' && (other.revision_no || 0) > (po.revision_no || 0);
  });

  const pendingPromotionCount = enrichedItems.filter(
    (it) =>
      (it.item_mode === 'provisional_stock' || it.item_mode === 'provisional_service') &&
      it.promotion_status === 'pending_promotion'
  ).length;

  return {
    ...po,
    effective_status: effectiveStatus,
    has_newer_approved_revision: hasNewerApprovedRevision,
    pending_promotion_count: pendingPromotionCount,
    items: enrichedItems,
  };
}

export function getAllPOs() {
  const db = loadDb();
  return [...(db.purchase_orders || [])]
    .sort((a, b) => b.id - a.id)
    .map((po) => enrichPoWithReceipts(db, po));
}

export function getPOById(id) {
  const db = loadDb();
  const po = (db.purchase_orders || []).find((p) => p.id === Number(id));
  return po ? enrichPoWithReceipts(db, po) : null;
}

export function recalcPoItem(item) {
  const qty = Number(item.quantity) || 0;
  const rate = Number(item.rate) || 0;
  const amount = +(qty * rate).toFixed(2);
  const disc = Number(item.discount_percent) || 0;
  const taxable = +(amount - (amount * disc) / 100).toFixed(2);
  const cgst = +(taxable * (Number(item.cgst_percent) || 0) / 100).toFixed(2);
  const sgst = +(taxable * (Number(item.sgst_percent) || 0) / 100).toFixed(2);
  const igst = +(taxable * (Number(item.igst_percent) || 0) / 100).toFixed(2);
  const total = +(taxable + cgst + sgst + igst).toFixed(2);
  return {
    ...item,
    amount,
    taxable_amount: taxable,
    cgst_amount: cgst,
    sgst_amount: sgst,
    igst_amount: igst,
    total_amount: total,
  };
}

function adjustPrOrderedQty(db, items, deltaSign) {
  const touchedPrIds = new Set();
  (items || []).forEach((it) => {
    if (!it.pr_id || !it.pr_item_id) return;
    const pr = (db.purchase_requisitions || []).find((p) => p.id === Number(it.pr_id));
    if (!pr) return;
    const prLine = pr.items.find((l) => l.id === Number(it.pr_item_id));
    if (!prLine) return;
    prLine.ordered_qty = Math.max(0, Number(prLine.ordered_qty || 0) + deltaSign * Number(it.quantity || 0));
    touchedPrIds.add(pr.id);
  });

  touchedPrIds.forEach((prId) => {
    const pr = db.purchase_requisitions.find((p) => p.id === prId);
    if (pr) pr.status = recomputePrFulfillmentStatus(pr);
  });
}

export function savePO(headerData, itemsData, editId = null, mode = 'normal') {
  if (!headerData.vendor_id && !headerData.name?.trim()) {
    throw new Error('Vendor is required.');
  }
  if (!itemsData || itemsData.length === 0) {
    throw new Error('Add at least one line item to the Purchase Order.');
  }
  if (headerData.is_direct_po && !(headerData.direct_po_reason || '').trim()) {
    throw new Error('Direct PO requires a business justification reason.');
  }

  return updateDb((db) => {
    let maxItemId = 1000;
    db.purchase_orders.forEach((p) => p.items.forEach((it) => { if (it.id > maxItemId) maxItemId = it.id; }));

    const existing = editId ? db.purchase_orders.find((p) => p.id === Number(editId)) : null;
    if (existing && mode !== 'revise') {
      const enriched = enrichPoWithReceipts(db, existing);
      if (enriched.effective_status === 'closed') {
        throw new Error('Closed PO cannot be edited.');
      }
      // Rollback old PR allocations before applying updated lines
      adjustPrOrderedQty(db, existing.items, -1);
    }

    const normalizedItems = itemsData.map((raw) => {
      const isServiceLine =
        headerData.po_category === 'service' ||
        raw.item_mode === 'service_catalog' ||
        raw.item_mode === 'provisional_service';
      const qty = isServiceLine ? (Number(raw.quantity) || 1) : Number(raw.quantity);
      if (!isServiceLine && (!qty || qty <= 0)) throw new Error(`Quantity must be > 0 for "${raw.material_name}".`);
      const normalizedRaw = isServiceLine ? { ...raw, quantity: qty } : raw;

      // PRE-PO MATERIAL / SERVICE MASTER GATE
      if (raw.item_mode === 'provisional_stock' && !raw.material_id) {
        throw new Error(
          `Material Master Required: "${raw.material_name}" (${raw.provisional_code || 'Unlisted'}) must be added to SPIND Material Master (or mapped to an existing SKU) before creating a Purchase Order.`
        );
      }
      if (raw.item_mode === 'provisional_service' && !raw.service_id) {
        throw new Error(
          `Service Master Required: "${raw.material_name}" (${raw.provisional_code || 'Unlisted'}) must be added to SPIND Service Master (or mapped to an existing service) before creating a Service PO.`
        );
      }

      // Check RM ready_for_purchase
      if (raw.material_id && raw.grade && (raw.material_type || '').toLowerCase().includes('raw')) {
        const rm = (db.raw_materials || []).find(
          (r) => r.material_id === Number(raw.material_id) && r.grade === raw.grade
        );
        if (rm && !rm.ready_for_purchase) {
          throw new Error(`Raw Material grade "${raw.grade}" is not marked Ready for Purchase.`);
        }
      }

      // Validate PR remaining qty if linked
      if (raw.pr_id && raw.pr_item_id && mode !== 'revise') {
        const pr = db.purchase_requisitions.find((p) => p.id === Number(raw.pr_id));
        const prLine = pr?.items.find((l) => l.id === Number(raw.pr_item_id));
        if (prLine) {
          const remaining = Math.max(0, Number(prLine.requested_qty) - Number(prLine.ordered_qty || 0));
          if (qty > remaining && !raw.over_order_override) {
            throw new Error(`PO qty (${qty}) exceeds PR remaining qty (${remaining}) for "${raw.material_name}".`);
          }
        }
      }

      const calc = recalcPoItem(normalizedRaw);
      return {
        id: mode === 'revise' ? ++maxItemId : (raw.id || ++maxItemId),
        pr_id: raw.pr_id ? Number(raw.pr_id) : null,
        pr_number: raw.pr_number || '',
        pr_item_id: raw.pr_item_id ? Number(raw.pr_item_id) : null,
        item_mode: raw.item_mode || 'catalog',
        is_alternate_material: Boolean(raw.is_alternate_material),
        requested_material_name: raw.requested_material_name || '',
        provisional_code: raw.provisional_code || '',
        promotion_status:
          raw.promotion_status ||
          (raw.item_mode === 'provisional_stock' || raw.item_mode === 'provisional_service'
            ? 'pending_promotion'
            : raw.item_mode === 'service_catalog'
              ? 'service_catalog'
              : raw.item_mode === 'non_stock_expense'
                ? 'non_stock'
                : 'catalog'),
        material_id: raw.material_id ? Number(raw.material_id) : null,
        service_id: raw.service_id ? Number(raw.service_id) : null,
        service_type: raw.service_type || '',
        sac_code: raw.sac_code || '',
        asset_id: raw.asset_id ? Number(raw.asset_id) : null,
        asset_name: raw.asset_name || '',
        contract_start_date: raw.contract_start_date || '',
        contract_end_date: raw.contract_end_date || '',
        visit_frequency: raw.visit_frequency || '',
        scheduled_visits: Number(raw.scheduled_visits) || 0,
        spares_included: Boolean(raw.spares_included),
        material_name: raw.material_name || '',
        material_type: raw.material_type || '',
        material_group_id: raw.material_group_id ? Number(raw.material_group_id) : null,
        rm_group_id: raw.rm_group_id ? Number(raw.rm_group_id) : null,
        grade: raw.grade || '',
        hsn_code: raw.hsn_code || '',
        unit: raw.unit || '',
        expense_head: raw.expense_head || '',
        quantity: qty,
        rate: Number(calc.rate) || 0,
        amount: calc.amount,
        discount_percent: Number(calc.discount_percent) || 0,
        taxable_amount: calc.taxable_amount,
        cgst_percent: Number(calc.cgst_percent) || 0,
        cgst_amount: calc.cgst_amount,
        sgst_percent: Number(calc.sgst_percent) || 0,
        sgst_amount: calc.sgst_amount,
        igst_percent: Number(calc.igst_percent) || 0,
        igst_amount: calc.igst_amount,
        total_amount: calc.total_amount,
      };
    });

    const grandTotal = +normalizedItems.reduce((s, x) => s + Number(x.total_amount || 0), 0).toFixed(2);
    const poCategory =
      headerData.po_category ||
      (normalizedItems.some((it) => it.item_mode === 'service_catalog' || it.item_mode === 'provisional_service')
        ? 'service'
        : 'goods');
    const linkedPrIds = [...new Set(normalizedItems.map((i) => i.pr_id).filter(Boolean))];
    const linkedPrNumbers = [...new Set(normalizedItems.map((i) => i.pr_number).filter(Boolean))];

    if (existing && mode === 'revise') {
      existing.status = 'closed';
      const basePo = /-\d{3}$/.test(existing.po_number)
        ? existing.po_number.slice(0, existing.po_number.lastIndexOf('-'))
        : existing.po_number;
      const revCount = db.purchase_orders.filter((p) => p.po_number.startsWith(`${basePo}-`)).length;
      const newPoNumber = `${basePo}-${String(revCount + 1).padStart(3, '0')}`;
      const revised = {
        ...existing,
        id: nextId(db.purchase_orders),
        po_number: newPoNumber,
        po_date: headerData.po_date || existing.po_date,
        vendor_id: headerData.vendor_id ? Number(headerData.vendor_id) : null,
        name: headerData.name,
        address: headerData.address || '',
        gstin: headerData.gstin || '',
        purchase_type: headerData.purchase_type || '',
        state: headerData.state || '',
        state_code: headerData.state_code || '',
        transportation_mode: headerData.transportation_mode || '',
        vehicle_number: headerData.vehicle_number || '',
        payment_terms: headerData.payment_terms || '',
        expected_delivery_date: headerData.expected_delivery_date || '',
        revision_no: (existing.revision_no || 0) + 1,
        total_amount: grandTotal,
        tc_id: headerData.tc_id ? Number(headerData.tc_id) : null,
        tc_description: headerData.tc_description || '',
        status: 'pending',
        rejection_reason: '',
        pr_ids: linkedPrIds,
        pr_numbers: linkedPrNumbers,
        items: normalizedItems,
        approval_logs: [],
        created_at: new Date().toISOString(),
      };
      db.purchase_orders.unshift(revised);
      logActivity(db, 'Purchase Manager', 'Purchase Order', `Revised ${existing.po_number} → ${newPoNumber}`);
      return revised;
    }

    if (existing) {
      let nextRev = existing.revision_no || 0;
      if (existing.status === 'approved' || existing.status === 'rejected') nextRev += 1;
      Object.assign(existing, {
        po_category: poCategory,
        contract_start_date: headerData.contract_start_date || '',
        contract_end_date: headerData.contract_end_date || '',
        billing_schedule: headerData.billing_schedule || '',
        po_date: headerData.po_date || existing.po_date,
        vendor_id: headerData.vendor_id ? Number(headerData.vendor_id) : null,
        name: headerData.name,
        address: headerData.address || '',
        gstin: headerData.gstin || '',
        purchase_type: headerData.purchase_type || '',
        state: headerData.state || '',
        state_code: headerData.state_code || '',
        transportation_mode: headerData.transportation_mode || '',
        vehicle_number: headerData.vehicle_number || '',
        payment_terms: headerData.payment_terms || '',
        expected_delivery_date: headerData.expected_delivery_date || '',
        revision_no: nextRev,
        total_amount: grandTotal,
        tc_id: headerData.tc_id ? Number(headerData.tc_id) : null,
        tc_description: headerData.tc_description || '',
        status: 'pending',
        rejection_reason: '',
        pr_ids: linkedPrIds,
        pr_numbers: linkedPrNumbers,
        items: normalizedItems,
      });
      adjustPrOrderedQty(db, normalizedItems, 1);
      logActivity(db, 'Purchase Manager', 'Purchase Order', `Updated ${existing.po_number}`);
      return existing;
    }

    const poNumber = nextDocNumber(db, 'PO', 'PO');
    const created = {
      id: nextId(db.purchase_orders),
      po_number: poNumber,
      po_category: poCategory,
      contract_start_date: headerData.contract_start_date || '',
      contract_end_date: headerData.contract_end_date || '',
      billing_schedule: headerData.billing_schedule || (poCategory === 'service' ? 'On Completion' : ''),
      po_date: headerData.po_date || new Date().toISOString().split('T')[0],
      vendor_id: headerData.vendor_id ? Number(headerData.vendor_id) : null,
      name: headerData.name,
      address: headerData.address || '',
      gstin: headerData.gstin || '',
      purchase_type: headerData.purchase_type || '',
      state: headerData.state || '',
      state_code: headerData.state_code || '',
      transportation_mode: headerData.transportation_mode || '',
      vehicle_number: headerData.vehicle_number || '',
      payment_terms: headerData.payment_terms || '',
      expected_delivery_date: headerData.expected_delivery_date || '',
      revision_no: 0,
      total_amount: grandTotal,
      tc_id: headerData.tc_id ? Number(headerData.tc_id) : null,
      tc_description: headerData.tc_description || '',
      status: 'pending',
      rejection_reason: '',
      pr_ids: linkedPrIds,
      pr_numbers: linkedPrNumbers,
      rfq_id: headerData.rfq_id ? Number(headerData.rfq_id) : null,
      is_direct_po: Boolean(headerData.is_direct_po),
      direct_po_reason: headerData.direct_po_reason || '',
      added_by_name: headerData.added_by_name || 'Purchase Manager',
      created_at: new Date().toISOString(),
      approval_logs: [],
      items: normalizedItems,
    };

    db.purchase_orders.unshift(created);
    adjustPrOrderedQty(db, normalizedItems, 1);
    if (created.rfq_id) {
      const rfq = db.rfqs.find((r) => r.id === created.rfq_id);
      if (rfq) rfq.status = 'closed';
    }
    logActivity(
      db,
      'Purchase Manager',
      'Purchase Order',
      `Created ${poNumber}${linkedPrNumbers.length ? ` from ${linkedPrNumbers.join(', ')}` : ' (Direct PO)'}`
    );
    return created;
  });
}

export function approvePO(poId, actorName = 'Approver') {
  return updateDb((db) => {
    const po = db.purchase_orders.find((p) => p.id === Number(poId));
    if (!po) throw new Error('PO not found.');
    po.status = 'approved';
    po.rejection_reason = '';
    po.approval_logs = po.approval_logs || [];
    po.approval_logs.unshift({
      action: 'approved',
      action_by_name: actorName,
      reason: '',
      created_at: new Date().toISOString(),
    });
    logActivity(db, actorName, 'PO Approval', `Approved ${po.po_number}`);
    return po;
  });
}

export function rejectPO(poId, reason, actorName = 'Approver') {
  if (!(reason || '').trim()) throw new Error('Rejection reason is required.');
  return updateDb((db) => {
    const po = db.purchase_orders.find((p) => p.id === Number(poId));
    if (!po) throw new Error('PO not found.');
    po.status = 'rejected';
    po.rejection_reason = reason.trim();
    po.approval_logs = po.approval_logs || [];
    po.approval_logs.unshift({
      action: 'rejected',
      action_by_name: actorName,
      reason: reason.trim(),
      created_at: new Date().toISOString(),
    });
    logActivity(db, actorName, 'PO Approval', `Rejected ${po.po_number}: ${reason.trim()}`);
    return po;
  });
}

export function deletePO(poId) {
  return updateDb((db) => {
    const numId = Number(poId);
    const hasGrn = (db.grns || []).some((g) => g.po_id === numId);
    if (hasGrn) throw new Error('Cannot delete PO that already has GRNs recorded.');
    const hasBill = (db.vendor_invoices || []).some((b) => b.po_id === numId);
    if (hasBill) throw new Error('Cannot delete PO that already has Vendor Bills recorded.');
    const po = db.purchase_orders.find((p) => p.id === numId);
    if (po) {
      adjustPrOrderedQty(db, po.items, -1);
      db.purchase_orders = db.purchase_orders.filter((p) => p.id !== numId);
      logActivity(db, 'Purchase Manager', 'Purchase Order', `Deleted ${po.po_number} and released PR quantities`);
    }
  });
}
