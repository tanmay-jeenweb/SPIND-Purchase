import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';
import { enrichPoWithReceipts } from './poRepo';

export const PART_SOURCES = [
  { id: 'vendor_included', label: 'Vendor Supplied (Included in Service / AMC)' },
  { id: 'vendor_extra', label: 'Vendor Supplied (Extra Chargeable)' },
  { id: 'company_store', label: 'Issued from Company Store (Own Stock)' },
];

export const SERVICE_LOG_TYPES = [
  'One-Time Repair',
  'Preventive Visit',
  'Breakdown Call',
  'Installation / Calibration',
];

function addMonths(dateStr, months) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  d.setMonth(d.getMonth() + Number(months || 0));
  return d.toISOString().split('T')[0];
}

function diffDays(fromStr, toStr) {
  if (!fromStr || !toStr) return null;
  const a = new Date(fromStr);
  const b = new Date(toStr);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function computeAmcVisitSchedule(po, logsForPo = []) {
  const amcLine = (po.items || []).find((it) => it.service_type === 'AMC');
  if (!amcLine) return [];
  const start = po.contract_start_date || amcLine.contract_start_date || po.po_date;
  const end = po.contract_end_date || amcLine.contract_end_date || '';
  const freq = amcLine.visit_frequency || 'Quarterly';

  const count =
    freq === 'Monthly'
      ? 12
      : freq === 'Half-Yearly'
        ? 2
        : freq === 'One-Time'
          ? 1
          : freq === 'As Required'
            ? 0
            : 4; // Quarterly default

  if (count === 0 || !start) return [];

  const stepMonths = freq === 'Monthly' ? 1 : freq === 'Half-Yearly' ? 6 : freq === 'One-Time' ? 0 : 3;
  const preventiveLogs = [...logsForPo]
    .filter((l) => l.log_type === 'Preventive Visit')
    .sort((a, b) => (a.service_date || '').localeCompare(b.service_date || ''));

  const today = new Date().toISOString().split('T')[0];
  const slots = [];
  for (let i = 0; i < count; i += 1) {
    const dueDate = addMonths(start, (i + 1) * stepMonths - (stepMonths > 0 ? 1 : 0));
    const clampedDue = end && dueDate > end ? end : dueDate;
    const matchedLog = preventiveLogs[i] || null;
    const label =
      freq === 'Monthly' ? `Visit M${i + 1}` : freq === 'Half-Yearly' ? `Visit H${i + 1}` : `Visit Q${i + 1}`;
    const status = matchedLog
      ? 'Completed'
      : clampedDue && clampedDue < today
        ? 'Overdue'
        : 'Scheduled';
    slots.push({
      slot_index: i + 1,
      label,
      due_date: clampedDue,
      status,
      log_id: matchedLog?.id || null,
      log_number: matchedLog?.log_number || '',
      completed_date: matchedLog?.service_date || '',
    });
  }
  return slots;
}

export function getAllServiceLogs() {
  const db = loadDb();
  return [...(db.service_logs || [])].sort((a, b) => b.id - a.id);
}

export function getServiceLogsByPo(poId) {
  const db = loadDb();
  return (db.service_logs || [])
    .filter((l) => l.po_id === Number(poId))
    .sort((a, b) => b.id - a.id);
}

export function getUnbilledServiceLogsByPo(poId) {
  const db = loadDb();
  const billedLogIds = new Set(
    (db.vendor_invoices || []).map((inv) => inv.service_log_id).filter(Boolean)
  );
  return (db.service_logs || [])
    .filter((l) => l.po_id === Number(poId) && !billedLogIds.has(l.id))
    .sort((a, b) => b.id - a.id);
}

export function getExecutableServicePOs() {
  const db = loadDb();
  const logs = db.service_logs || [];
  return (db.purchase_orders || [])
    .filter((po) => po.po_category === 'service')
    .map((po) => enrichPoWithReceipts(db, po))
    .filter(
      (po) =>
        !po.has_newer_approved_revision &&
        ['approved', 'partially_billed', 'closed'].includes(po.effective_status)
    )
    .map((po) => {
      const poLogs = logs.filter((l) => l.po_id === po.id);
      const amcSchedule = computeAmcVisitSchedule(po, poLogs);
      const extraSparesTotal = +poLogs
        .reduce((s, l) => s + Number(l.extra_spares_amount || 0), 0)
        .toFixed(2);
      return {
        ...po,
        service_logs: poLogs,
        amc_schedule: amcSchedule,
        extra_spares_total: extraSparesTotal,
      };
    })
    .sort((a, b) => b.id - a.id);
}

export function createServiceLog(payload) {
  if (!payload.po_id) throw new Error('Select an Approved Service PO.');
  if (!(payload.technician_name || '').trim()) throw new Error('Technician / Engineer name is required.');
  if (!(payload.work_summary || '').trim()) throw new Error('Work performed summary is required.');

  return updateDb((db) => {
    db.service_logs = db.service_logs || [];
    const rawPo = (db.purchase_orders || []).find((p) => p.id === Number(payload.po_id));
    if (!rawPo || rawPo.po_category !== 'service') {
      throw new Error('Selected PO is not a Service PO.');
    }
    if (rawPo.status !== 'approved' && rawPo.status !== 'closed') {
      throw new Error(`Service PO ${rawPo.po_number} must be Approved before logging service execution.`);
    }

    const serviceDate = payload.service_date || new Date().toISOString().split('T')[0];
    const partsChanged = Boolean(payload.parts_changed);
    const rawParts = partsChanged ? payload.parts_replaced || [] : [];

    if (partsChanged && rawParts.length === 0) {
      throw new Error('Add at least one replaced spare part row, or uncheck "Spare Parts Changed".');
    }

    const logNumber = nextDocNumber(db, 'SLOG', 'SLOG');

    const normalizedParts = rawParts.map((pt, idx) => {
      const source = pt.part_source || 'vendor_included';
      let partName = (pt.part_name || '').trim();
      let storeBatchNo = '';
      let storeQty = Number(pt.store_qty) || 0;
      let storeUnit = pt.store_unit || '';

      if (source === 'company_store' && pt.batch_id) {
        const batch = (db.stock_batches || []).find((b) => b.id === Number(pt.batch_id));
        if (!batch) throw new Error(`Selected store batch for part row #${idx + 1} not found.`);
        if (!storeQty || storeQty <= 0) {
          throw new Error(`Enter Store Issue Qty > 0 for "${batch.material_name}".`);
        }
        if (storeQty > Number(batch.remaining_qty || 0)) {
          throw new Error(`Insufficient store stock in batch ${batch.internal_batch_number} (avail: ${batch.remaining_qty}).`);
        }
        batch.remaining_qty = +(Number(batch.remaining_qty) - storeQty).toFixed(4);
        storeBatchNo = batch.internal_batch_number;
        storeUnit = batch.unit || '';
        if (!partName) partName = batch.material_name;

        db.stock_book = db.stock_book || [];
        db.stock_book.unshift({
          id: `sb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: serviceDate,
          particular: 'Service Spare Issue',
          material_id: batch.material_id,
          material_name: batch.material_name,
          material_type: batch.material_type,
          grade: batch.grade,
          unit: batch.unit,
          internal_batch_number: batch.internal_batch_number,
          supplier_batch_number: batch.supplier_batch_number,
          party_name: rawPo.items?.[0]?.asset_name || rawPo.name,
          ref_number: logNumber,
          in_qty: 0,
          out_qty: storeQty,
          remarks: `Issued for ${rawPo.po_number} (${logNumber})`,
          created_at: new Date().toISOString(),
        });
      }

      if (!partName) {
        throw new Error(`Part Name is required for replaced part row #${idx + 1}.`);
      }

      const warrantyMonths = Number(pt.warranty_months) || 0;
      const extraCost = source === 'vendor_extra' ? Math.max(0, Number(pt.extra_cost) || 0) : 0;

      return {
        id: idx + 1,
        part_name: partName,
        part_source: source,
        extra_cost: +extraCost.toFixed(2),
        warranty_months: warrantyMonths,
        warranty_expiry: warrantyMonths > 0 ? addMonths(serviceDate, warrantyMonths) : '',
        old_part_note: (pt.old_part_note || '').trim(),
        batch_id: pt.batch_id ? Number(pt.batch_id) : null,
        internal_batch_number: storeBatchNo,
        store_qty: storeQty,
        store_unit: storeUnit,
      };
    });

    const extraSparesAmount = +normalizedParts
      .reduce((s, p) => s + Number(p.extra_cost || 0), 0)
      .toFixed(2);
    const warrantyMonths = Number(payload.warranty_months) || 0;

    const firstItem = rawPo.items?.[0] || {};
    const created = {
      id: nextId(db.service_logs),
      log_number: logNumber,
      po_id: rawPo.id,
      po_number: rawPo.po_number,
      vendor_id: rawPo.vendor_id,
      vendor_name: rawPo.name,
      service_id: firstItem.service_id || null,
      service_name: payload.service_name || firstItem.material_name || 'Service',
      service_type: payload.service_type || firstItem.service_type || 'One-Time',
      asset_id: firstItem.asset_id || null,
      asset_name: payload.asset_name || firstItem.asset_name || '',
      log_type: payload.log_type || (firstItem.service_type === 'AMC' ? 'Preventive Visit' : 'One-Time Repair'),
      visit_label: (payload.visit_label || '').trim(),
      service_date: serviceDate,
      technician_name: payload.technician_name.trim(),
      job_sheet_no: (payload.job_sheet_no || '').trim(),
      machine_status: payload.machine_status || 'Working',
      verified_by: (payload.verified_by || '').trim(),
      warranty_months: warrantyMonths,
      warranty_expiry: warrantyMonths > 0 ? addMonths(serviceDate, warrantyMonths) : '',
      work_summary: payload.work_summary.trim(),
      parts_changed: partsChanged,
      parts_replaced: normalizedParts,
      extra_spares_amount: extraSparesAmount,
      created_at: new Date().toISOString(),
    };

    db.service_logs.unshift(created);
    logActivity(
      db,
      created.verified_by || created.technician_name,
      'Service Execution',
      `Logged ${logNumber} (${created.log_type}) for ${rawPo.po_number}${partsChanged ? ` — ${normalizedParts.length} spare(s) changed` : ''}`
    );
    return created;
  });
}

export function getServiceReportsData() {
  const db = loadDb();
  const servicePOs = (db.purchase_orders || [])
    .filter((po) => po.po_category === 'service')
    .map((po) => enrichPoWithReceipts(db, po));
  const logs = db.service_logs || [];
  const invoices = (db.vendor_invoices || []).filter((inv) => inv.receipt_type === 'service');
  const prs = db.purchase_requisitions || [];
  const today = new Date().toISOString().split('T')[0];

  const registerRows = servicePOs.map((po) => {
    const poLogs = logs.filter((l) => l.po_id === po.id);
    const poInvoices = invoices.filter((inv) => inv.po_id === po.id);
    const firstItem = po.items?.[0] || {};
    const serviceTypes = [...new Set((po.items || []).map((it) => it.service_type).filter(Boolean))];
    const assetNames = [...new Set((po.items || []).map((it) => it.asset_name).filter(Boolean))];
    const poTaxable = +((po.items || []).reduce((s, it) => s + Number(it.taxable_amount || it.rate || 0), 0)).toFixed(2);
    const billedTaxable = +((po.items || []).reduce((s, it) => s + Number(it.already_billed_amount || 0), 0)).toFixed(2);
    const pendingTaxable = +((po.items || []).reduce((s, it) => s + Number(it.pending_amount || 0), 0)).toFixed(2);
    const extraSpares = +poLogs.reduce((s, l) => s + Number(l.extra_spares_amount || 0), 0).toFixed(2);
    const partsCount = poLogs.reduce((s, l) => s + (l.parts_replaced?.length || 0), 0);
    const lastLog = [...poLogs].sort((a, b) => (b.service_date || '').localeCompare(a.service_date || ''))[0];
    const amcSchedule = firstItem.service_type === 'AMC' || serviceTypes.includes('AMC')
      ? computeAmcVisitSchedule(po, poLogs)
      : [];
    const amcServicesLeft = amcSchedule.length > 0
      ? Math.max(0, amcSchedule.length - amcSchedule.filter((s) => s.status === 'Completed').length)
      : null;

    return {
      po_id: po.id,
      po_number: po.po_number,
      po_date: po.po_date,
      vendor_name: po.name,
      service_names: (po.items || []).map((it) => it.material_name).join(', '),
      service_types: serviceTypes,
      primary_service_type: firstItem.service_type || 'One-Time',
      asset_names: assetNames.join(', ') || 'General / Facility',
      contract_start_date: po.contract_start_date || firstItem.contract_start_date || '',
      contract_end_date: po.contract_end_date || firstItem.contract_end_date || '',
      billing_schedule: po.billing_schedule || 'On Completion',
      po_taxable: poTaxable,
      billed_amount: billedTaxable,
      pending_amount: pendingTaxable,
      extra_spares: extraSpares,
      total_amount: po.total_amount,
      effective_status: po.effective_status,
      logs_count: poLogs.length,
      amc_scheduled_count: amcSchedule.length,
      amc_services_left: amcServicesLeft,
      invoices_count: poInvoices.length,
      parts_changed: partsCount > 0,
      parts_count: partsCount,
      last_service_date: lastLog?.service_date || '',
    };
  });

  const amcTrackerRows = servicePOs
    .filter((po) => (po.items || []).some((it) => it.service_type === 'AMC'))
    .map((po) => {
      const amcItem = (po.items || []).find((it) => it.service_type === 'AMC') || {};
      const poLogs = logs.filter((l) => l.po_id === po.id);
      const schedule = computeAmcVisitSchedule(po, poLogs);
      const completedPreventive = schedule.filter((s) => s.status === 'Completed').length;
      const servicesLeft = Math.max(0, schedule.length - completedPreventive);
      const overdueCount = schedule.filter((s) => s.status === 'Overdue').length;
      const breakdownCount = poLogs.filter((l) => l.log_type === 'Breakdown Call').length;
      const nextDue = schedule.find((s) => s.status !== 'Completed')?.due_date || '';
      const start = po.contract_start_date || amcItem.contract_start_date || '';
      const end = po.contract_end_date || amcItem.contract_end_date || '';
      const daysRemaining = end ? diffDays(today, end) : null;
      const isExpired = daysRemaining !== null && daysRemaining < 0;
      const isExpiringSoon = daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 30;
      const billedTaxable = +((po.items || []).reduce((s, it) => s + Number(it.already_billed_amount || 0), 0)).toFixed(2);
      const pendingTaxable = +((po.items || []).reduce((s, it) => s + Number(it.pending_amount || 0), 0)).toFixed(2);

      return {
        po_id: po.id,
        po_number: po.po_number,
        service_id: amcItem.service_id || null,
        service_name: amcItem.material_name || 'AMC Contract',
        asset_id: amcItem.asset_id || null,
        asset_name: amcItem.asset_name || 'General / Facility',
        vendor_name: po.name,
        visit_frequency: amcItem.visit_frequency || 'Quarterly',
        spares_included: Boolean(amcItem.spares_included),
        contract_start_date: start,
        contract_end_date: end,
        days_remaining: daysRemaining,
        is_expired: isExpired,
        is_expiring_soon: isExpiringSoon,
        scheduled_count: schedule.length,
        completed_preventive: completedPreventive,
        services_left: servicesLeft,
        overdue_count: overdueCount,
        breakdown_count: breakdownCount,
        next_due_date: nextDue,
        billed_amount: billedTaxable,
        pending_amount: pendingTaxable,
        effective_status: po.effective_status,
        schedule,
      };
    });

  const assetMap = new Map();
  const ensureAsset = (key, label) => {
    if (!assetMap.has(key)) {
      assetMap.set(key, {
        asset_key: key,
        asset_name: label,
        service_pos: 0,
        amc_count: 0,
        one_time_count: 0,
        logs_count: 0,
        service_spend: 0,
        extra_spares_spend: 0,
        parts_history: [],
        last_service_date: '',
      });
    }
    return assetMap.get(key);
  };

  servicePOs.forEach((po) => {
    (po.items || []).forEach((it) => {
      const key = it.asset_id ? `id:${it.asset_id}` : `name:${it.asset_name || 'General / Unassigned'}`;
      const entry = ensureAsset(key, it.asset_name || 'General / Unassigned');
      entry.service_pos += 1;
      if (it.service_type === 'AMC') entry.amc_count += 1;
      else entry.one_time_count += 1;
      entry.service_spend = +(entry.service_spend + Number(it.taxable_amount || it.rate || 0)).toFixed(2);
    });
  });

  logs.forEach((l) => {
    const key = l.asset_id ? `id:${l.asset_id}` : `name:${l.asset_name || 'General / Unassigned'}`;
    const entry = ensureAsset(key, l.asset_name || 'General / Unassigned');
    entry.logs_count += 1;
    entry.extra_spares_spend = +(entry.extra_spares_spend + Number(l.extra_spares_amount || 0)).toFixed(2);
    if (!entry.last_service_date || (l.service_date || '') > entry.last_service_date) {
      entry.last_service_date = l.service_date || '';
    }
    (l.parts_replaced || []).forEach((pt) => {
      entry.parts_history.push({
        po_id: l.po_id,
        log_number: l.log_number,
        po_number: l.po_number,
        service_date: l.service_date,
        vendor_name: l.vendor_name,
        ...pt,
      });
    });
  });

  const oneTimeSlaRows = servicePOs
    .filter((po) => (po.items || []).some((it) => it.service_type !== 'AMC'))
    .map((po) => {
      const item = (po.items || []).find((it) => it.service_type !== 'AMC') || {};
      const poLogs = logs.filter((l) => l.po_id === po.id);
      const latestLog = [...poLogs].sort((a, b) => (b.service_date || '').localeCompare(a.service_date || ''))[0];
      const linkedPr = item.pr_id ? prs.find((p) => p.id === item.pr_id) : null;
      const startRef = linkedPr?.pr_date || po.po_date;
      const turnaroundDays = latestLog?.service_date ? diffDays(startRef, latestLog.service_date) : null;
      const extraSpares = +poLogs.reduce((s, l) => s + Number(l.extra_spares_amount || 0), 0).toFixed(2);

      return {
        po_id: po.id,
        po_number: po.po_number,
        service_name: item.material_name || 'Service',
        service_type: item.service_type || 'One-Time',
        asset_name: item.asset_name || 'General / Facility',
        vendor_name: po.name,
        pr_number: linkedPr?.pr_number || 'Direct',
        start_date: startRef,
        completed_date: latestLog?.service_date || '',
        turnaround_days: turnaroundDays,
        machine_status: latestLog?.machine_status || (poLogs.length ? 'Working' : 'Pending Execution'),
        warranty_expiry: latestLog?.warranty_expiry || '',
        parts_count: poLogs.reduce((s, l) => s + (l.parts_replaced?.length || 0), 0),
        service_fee: Number(item.taxable_amount || item.rate || 0),
        extra_spares: extraSpares,
        effective_status: po.effective_status,
      };
    });

  const kpis = {
    activeAmcs: amcTrackerRows.filter((r) => !r.is_expired && r.effective_status !== 'closed').length,
    expiringAmcs: amcTrackerRows.filter((r) => r.is_expiring_soon).length,
    totalAmcServicesLeft: amcTrackerRows
      .filter((r) => !r.is_expired && r.effective_status !== 'closed')
      .reduce((s, r) => s + Number(r.services_left || 0), 0),
    oneTimeJobs: oneTimeSlaRows.length,
    logsWithParts: logs.filter((l) => l.parts_changed).length,
    totalServiceSpend: +registerRows.reduce((s, r) => s + r.po_taxable, 0).toFixed(2),
    totalExtraSparesSpend: +logs.reduce((s, l) => s + Number(l.extra_spares_amount || 0), 0).toFixed(2),
  };

  return {
    kpis,
    registerRows,
    amcTrackerRows,
    assetHistoryRows: Array.from(assetMap.values()),
    oneTimeSlaRows,
  };
}

export function getServicePoFullReport(poId) {
  const db = loadDb();
  const rawPo = (db.purchase_orders || []).find((p) => p.id === Number(poId));
  if (!rawPo) return null;
  const po = enrichPoWithReceipts(db, rawPo);
  const vendor = po.vendor_id ? (db.vendors || []).find((v) => v.id === po.vendor_id) : null;
  const linkedPrs = (db.purchase_requisitions || []).filter((pr) => (po.pr_ids || []).includes(pr.id));
  const linkedRfq = po.rfq_id ? (db.rfqs || []).find((r) => r.id === po.rfq_id) : null;
  const logs = (db.service_logs || [])
    .filter((l) => l.po_id === po.id)
    .sort((a, b) => (b.service_date || '').localeCompare(a.service_date || ''));
  const invoices = (db.vendor_invoices || [])
    .filter((inv) => inv.po_id === po.id)
    .sort((a, b) => b.id - a.id);

  const isAmc = (po.items || []).some((it) => it.service_type === 'AMC');
  const amcSchedule = isAmc ? computeAmcVisitSchedule(po, logs) : [];
  const completedPreventive = amcSchedule.filter((s) => s.status === 'Completed').length;
  const servicesLeft = isAmc ? Math.max(0, amcSchedule.length - completedPreventive) : null;

  const poTaxable = +((po.items || []).reduce((s, it) => s + Number(it.taxable_amount || it.rate || 0), 0)).toFixed(2);
  const billedTaxable = +((po.items || []).reduce((s, it) => s + Number(it.already_billed_amount || 0), 0)).toFixed(2);
  const pendingTaxable = +((po.items || []).reduce((s, it) => s + Number(it.pending_amount || 0), 0)).toFixed(2);
  const extraSparesTotal = +logs.reduce((s, l) => s + Number(l.extra_spares_amount || 0), 0).toFixed(2);
  const totalInvoicedInclGst = +invoices.reduce((s, inv) => s + Number(inv.total_amount || 0), 0).toFixed(2);

  const today = new Date().toISOString().split('T')[0];
  const amcItem = (po.items || []).find((it) => it.service_type === 'AMC');
  const start = po.contract_start_date || amcItem?.contract_start_date || '';
  const end = po.contract_end_date || amcItem?.contract_end_date || '';
  const daysRemaining = end ? diffDays(today, end) : null;

  const partsReplacedAll = logs.flatMap((l) =>
    (l.parts_replaced || []).map((pt) => ({
      log_number: l.log_number,
      service_date: l.service_date,
      technician_name: l.technician_name,
      ...pt,
    }))
  );

  return {
    po,
    vendor,
    linkedPrs,
    linkedRfq,
    isAmc,
    amcSchedule,
    completedPreventive,
    servicesLeft,
    contractStart: start,
    contractEnd: end,
    daysRemaining,
    logs,
    invoices,
    partsReplacedAll,
    summary: {
      poTaxable,
      poGrandTotal: Number(po.total_amount || 0),
      billedTaxable,
      pendingTaxable,
      extraSparesTotal,
      totalInvoicedInclGst,
    },
  };
}
