import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';

export function getAllPRs() {
  const db = loadDb();
  return [...(db.purchase_requisitions || [])].sort((a, b) => b.id - a.id);
}

export function getPRById(id) {
  const db = loadDb();
  return (db.purchase_requisitions || []).find((p) => p.id === Number(id)) || null;
}

export function recomputePrFulfillmentStatus(pr) {
  if (['draft', 'pending', 'rejected', 'closed'].includes(pr.status)) {
    return pr.status;
  }
  const items = pr.items || [];
  if (items.length === 0) return pr.status;
  const allOrdered = items.every((it) => Number(it.ordered_qty || 0) >= Number(it.requested_qty || 0));
  const anyOrdered = items.some((it) => Number(it.ordered_qty || 0) > 0);
  if (allOrdered) return 'fully_ordered';
  if (anyOrdered) return 'partially_ordered';
  return 'approved';
}

export function savePR(headerData, itemsData, submitForApproval = true, editId = null) {
  if (!headerData.department) throw new Error('Department is required.');
  if (!(headerData.remarks || '').trim()) throw new Error('Reason for Requirement is required.');
  if (!itemsData || itemsData.length === 0) throw new Error('Add at least one line item.');

  return updateDb((db) => {
    const existing = editId ? db.purchase_requisitions.find((p) => p.id === Number(editId)) : null;
    if (existing && !['draft', 'pending', 'rejected'].includes(existing.status)) {
      throw new Error('Only Draft, Pending, or Rejected requisitions can be edited.');
    }

    let maxLineId = 100;
    db.purchase_requisitions.forEach((p) => p.items.forEach((it) => { if (it.id > maxLineId) maxLineId = it.id; }));

    const normalizedItems = itemsData.map((it) => {
      const qty = Number(it.requested_qty);
      if (!qty || qty <= 0) throw new Error(`Quantity must be > 0 for "${it.material_name || 'line item'}".`);

      const mode = it.item_mode || 'catalog';
      if (mode === 'catalog' && !it.material_id) {
        throw new Error('Select a valid Material Master item for catalog lines.');
      }
      if (mode === 'provisional_stock' && !it.material_name?.trim()) {
        throw new Error('Provisional Stockable lines require an Item / Material Name.');
      }
      if (mode === 'non_stock_expense' && !it.material_name?.trim()) {
        throw new Error('Non-Stock Expense lines require a Description.');
      }

      // Check RM ready_for_purchase warning/block
      if (mode === 'catalog' && it.material_type === 'Raw Materials' && it.grade) {
        const rm = (db.raw_materials || []).find(
          (r) => r.material_id === Number(it.material_id) && r.grade === it.grade
        );
        if (rm && !rm.ready_for_purchase) {
          throw new Error(`Raw Material grade "${it.grade}" is NOT marked Ready for Purchase in Raw Material Master.`);
        }
      }

      let provisionalCode = it.provisional_code || '';
      let promoStatus = it.promotion_status;
      if (mode === 'provisional_stock') {
        if (!provisionalCode) {
          provisionalCode = nextDocNumber(db, 'PROV', 'PROV');
        }
        promoStatus = it.promoted_material_id ? (promoStatus || 'promoted') : 'pending_promotion';
      } else if (mode === 'non_stock_expense') {
        promoStatus = 'non_stock';
      } else {
        promoStatus = 'catalog';
      }

      const lineId = it.id || ++maxLineId;
      return {
        id: lineId,
        item_mode: mode,
        material_id: mode === 'catalog' ? Number(it.material_id) : (it.promoted_material_id || null),
        raw_material_id: it.raw_material_id ? Number(it.raw_material_id) : null,
        provisional_code: provisionalCode,
        promotion_status: promoStatus,
        promoted_material_id: it.promoted_material_id || null,
        material_type:
          mode === 'non_stock_expense'
            ? 'Service / Non-Stock'
            : mode === 'catalog'
              ? (it.material_type || '')
              : (it.promoted_material_id ? (it.material_type || '') : ''),
        material_group_id: mode === 'catalog' && it.material_group_id ? Number(it.material_group_id) : null,
        rm_group_id: mode === 'catalog' && it.rm_group_id ? Number(it.rm_group_id) : null,
        material_name: it.material_name.trim(),
        grade: mode === 'catalog' ? (it.grade || '').trim() : '',
        hsn_code: mode === 'catalog' ? (it.hsn_code || '').trim() : '',
        unit: mode === 'catalog' ? (it.unit || 'Nos').trim() : (it.promoted_material_id ? (it.unit || '').trim() : ''),
        gst_percent: mode === 'catalog' ? String(it.gst_percent ?? '18') : '',
        minimum_quantity: mode === 'catalog' ? (Number(it.minimum_quantity) || 0) : 0,
        expense_head: mode === 'non_stock_expense' ? (it.expense_head || '') : '',
        suggested_vendor_id: it.suggested_vendor_id ? Number(it.suggested_vendor_id) : null,
        requested_qty: qty,
        ordered_qty: existing ? Number(it.ordered_qty || 0) : 0,
        estimated_rate: Number(it.estimated_rate) || 0,
        specs: (it.specs || '').trim(),
      };
    });

    const nextStatus = submitForApproval ? 'pending' : 'draft';

    if (existing) {
      Object.assign(existing, {
        pr_date: headerData.pr_date || existing.pr_date,
        required_by_date: headerData.required_by_date || '',
        department: headerData.department,
        cost_center: headerData.cost_center || '',
        priority: headerData.priority || 'Normal',
        requested_by: headerData.requested_by || existing.requested_by,
        remarks: headerData.remarks || '',
        status: nextStatus,
        rejection_reason: '',
        items: normalizedItems,
      });
      logActivity(db, headerData.requested_by || 'Requester', 'Purchase Requisition', `Updated ${existing.pr_number} (${nextStatus})`);
      return existing;
    }

    const prNumber = nextDocNumber(db, 'PR', 'PR');
    const created = {
      id: nextId(db.purchase_requisitions),
      pr_number: prNumber,
      pr_date: headerData.pr_date || new Date().toISOString().split('T')[0],
      required_by_date: headerData.required_by_date || '',
      department: headerData.department,
      cost_center: headerData.cost_center || '',
      priority: headerData.priority || 'Normal',
      requested_by: headerData.requested_by || 'Department User',
      remarks: headerData.remarks || '',
      status: nextStatus,
      approved_by: '',
      approved_at: '',
      rejection_reason: '',
      created_at: new Date().toISOString(),
      items: normalizedItems,
    };

    db.purchase_requisitions.unshift(created);
    logActivity(db, created.requested_by, 'Purchase Requisition', `Raised ${prNumber} (${normalizedItems.length} lines)`);
    return created;
  });
}

export function approvePR(prId, approverName = 'Plant Head / Approver') {
  return updateDb((db) => {
    const pr = db.purchase_requisitions.find((p) => p.id === Number(prId));
    if (!pr) throw new Error('PR not found.');
    if (pr.status !== 'pending' && pr.status !== 'draft') {
      throw new Error('Only Draft or Pending PRs can be approved.');
    }
    pr.status = 'approved';
    pr.approved_by = approverName;
    pr.approved_at = new Date().toISOString();
    pr.rejection_reason = '';
    logActivity(db, approverName, 'PR Approval', `Approved ${pr.pr_number}`);
    return pr;
  });
}

export function rejectPR(prId, reason, approverName = 'Plant Head / Approver') {
  if (!(reason || '').trim()) throw new Error('Rejection reason is required.');
  return updateDb((db) => {
    const pr = db.purchase_requisitions.find((p) => p.id === Number(prId));
    if (!pr) throw new Error('PR not found.');
    pr.status = 'rejected';
    pr.rejection_reason = reason.trim();
    logActivity(db, approverName, 'PR Approval', `Rejected ${pr.pr_number}: ${reason.trim()}`);
    return pr;
  });
}

export function deletePR(prId) {
  return updateDb((db) => {
    const pr = db.purchase_requisitions.find((p) => p.id === Number(prId));
    if (!pr) return;
    if (pr.items.some((it) => Number(it.ordered_qty || 0) > 0)) {
      throw new Error('Cannot delete PR that already has Purchase Orders linked.');
    }
    db.purchase_requisitions = db.purchase_requisitions.filter((p) => p.id !== Number(prId));
  });
}

export function getConvertiblePRs() {
  const db = loadDb();
  return (db.purchase_requisitions || [])
    .filter((pr) => pr.status === 'approved' || pr.status === 'partially_ordered')
    .map((pr) => ({
      ...pr,
      open_items: pr.items
        .map((it) => ({
          ...it,
          remaining_qty: Math.max(0, Number(it.requested_qty) - Number(it.ordered_qty || 0)),
        }))
        .filter((it) => it.remaining_qty > 0),
    }))
    .filter((pr) => pr.open_items.length > 0);
}
