import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';

function buildInitialLineQuotes(lines) {
  return (lines || []).map((ln) => ({
    pr_item_id: ln.pr_item_id,
    rate: ln.estimated_rate || 0,
    discount_percent: 0,
    gst_percent: Number(ln.gst_percent) || 18,
    is_alternate: false,
    alt_source_mode: 'unlisted',
    alt_material_id: null,
    alt_material_code: '',
    alt_material_name: '',
    alt_material_type: '',
    alt_grade: '',
    alt_unit: '',
    alt_hsn_code: '',
    alt_provisional_code: '',
    alt_promotion_status: '',
    alt_specs: '',
  }));
}

export function getAllRfqs() {
  const db = loadDb();
  return [...(db.rfqs || [])].sort((a, b) => b.id - a.id);
}

export function getRfqById(id) {
  const db = loadDb();
  return (db.rfqs || []).find((r) => r.id === Number(id)) || null;
}

export function createRfqFromPr({ prId, vendorIds = [], unlistedVendors = [], dueDate, remarks }) {
  const validUnlisted = (unlistedVendors || []).filter(
    (u) => (u.vendor_name || '').trim() && ((u.contact_phone || '').trim() || (u.contact_email || '').trim())
  );
  const totalBidders = (vendorIds?.length || 0) + validUnlisted.length;
  if (totalBidders < 2) {
    throw new Error('Select at least 2 vendors (including any "Others" unlisted vendors) for an RFQ comparison.');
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
        service_id: it.service_id || null,
        service_type: it.service_type || '',
        sac_code: it.sac_code || it.hsn_code || '',
        asset_id: it.asset_id || null,
        asset_name: it.asset_name || '',
        contract_start_date: it.contract_start_date || '',
        contract_end_date: it.contract_end_date || '',
        visit_frequency: it.visit_frequency || '',
        scheduled_visits: it.scheduled_visits || 0,
        spares_included: Boolean(it.spares_included),
        expense_head: it.expense_head || '',
        material_name: it.material_name,
        material_type: it.material_type,
        grade: it.grade || '',
        hsn_code: it.hsn_code || it.sac_code || '',
        unit: it.unit,
        gst_percent: it.gst_percent || '18',
        qty: Number(it.requested_qty) - Number(it.ordered_qty || 0),
        estimated_rate: Number(it.estimated_rate) || 0,
      }));

    if (openLines.length === 0) throw new Error('All lines of this PR are already ordered.');

    const isServiceRfq =
      pr.pr_category === 'service' ||
      openLines.some((l) => l.item_mode === 'service_catalog' || l.item_mode === 'provisional_service');

    const buildLineQuotes = () => buildInitialLineQuotes(openLines);

    const masterQuotes = (vendorIds || []).map((vid) => {
      const v = db.vendors.find((x) => x.id === Number(vid));
      return {
        vendor_id: v.id,
        vendor_mode: 'master',
        provisional_vendor_code: '',
        vendor_promotion_status: 'master',
        vendor_name: v.vendor_name,
        contact_name: v.contact_name || '',
        contact_phone: v.contact_phone || '',
        contact_email: v.contact_email || '',
        state: v.state || '',
        delivery_days: v.lead_time_days || 5,
        payment_terms: v.payment_terms || 'Net 30 Days',
        freight: 0,
        spares_included: openLines.some((l) => l.spares_included),
        response_sla_hours: 24,
        warranty_days: 90,
        billing_schedule: openLines.some((l) => l.service_type === 'AMC') ? 'Quarterly' : 'On Completion',
        remarks: '',
        is_awarded: false,
        line_quotes: buildLineQuotes(),
      };
    });

    const unlistedQuotes = validUnlisted.map((uv) => ({
      vendor_id: null,
      vendor_mode: 'unlisted_other',
      provisional_vendor_code: nextDocNumber(db, 'UVND', 'UVND'),
      vendor_promotion_status: 'pending_master',
      vendor_name: uv.vendor_name.trim(),
      contact_name: (uv.contact_name || '').trim(),
      contact_phone: (uv.contact_phone || '').trim(),
      contact_email: (uv.contact_email || '').trim(),
      state: (uv.state || '').trim(),
      delivery_days: 5,
      payment_terms: 'Net 30 Days',
      freight: 0,
      spares_included: openLines.some((l) => l.spares_included),
      response_sla_hours: 24,
      warranty_days: 90,
      billing_schedule: openLines.some((l) => l.service_type === 'AMC') ? 'Quarterly' : 'On Completion',
      remarks: 'Added via RFQ "Others" (Awaiting Vendor Master)',
      is_awarded: false,
      line_quotes: buildLineQuotes(),
    }));

    const quotes = [...masterQuotes, ...unlistedQuotes].map((q, idx) => ({
      id: idx + 1,
      ...q,
    }));

    const rfqNumber = nextDocNumber(db, 'RFQ', 'RFQ');
    const created = {
      id: nextId(db.rfqs),
      rfq_number: rfqNumber,
      rfq_category: isServiceRfq ? 'service' : 'goods',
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

    const isServiceRfq = rfq.rfq_category === 'service';
    const normalizedQuotes = (quotes || []).map((q) => ({
      ...q,
      line_quotes: (q.line_quotes || []).map((lq) => {
        if (isServiceRfq || !lq.is_alternate) {
          return { ...lq, is_alternate: false };
        }
        const sourceMode = lq.alt_source_mode === 'catalog' ? 'catalog' : 'unlisted';
        if (sourceMode === 'catalog' && !lq.alt_material_id) {
          throw new Error(`Select an existing Material Master item for "${q.vendor_name}" alternate offer, or switch to "Specify New".`);
        }
        if (sourceMode === 'unlisted' && !(lq.alt_material_name || '').trim()) {
          throw new Error(`Enter the alternate Material Name offered by "${q.vendor_name}".`);
        }
        const provCode =
          sourceMode === 'unlisted' && !lq.alt_material_id
            ? (lq.alt_provisional_code || nextDocNumber(db, 'PROV', 'PROV'))
            : (lq.alt_provisional_code || '');
        const promoStatus = lq.alt_material_id
          ? (lq.alt_promotion_status || (sourceMode === 'catalog' ? 'catalog' : 'promoted'))
          : 'pending_promotion';
        return {
          ...lq,
          is_alternate: true,
          alt_source_mode: sourceMode,
          alt_material_name: (lq.alt_material_name || '').trim(),
          alt_grade: (lq.alt_grade || '').trim(),
          alt_unit: (lq.alt_unit || '').trim(),
          alt_specs: (lq.alt_specs || '').trim(),
          alt_provisional_code: provCode,
          alt_promotion_status: promoStatus,
        };
      }),
    }));

    rfq.quotes = normalizedQuotes;
    rfq.status = 'compared';
    logActivity(db, 'Purchase Manager', 'RFQ', `Updated vendor quotes for ${rfq.rfq_number}`);
    return rfq;
  });
}

export function addUnlistedVendorToRfq(rfqId, unlistedVendor) {
  const vName = (unlistedVendor?.vendor_name || '').trim();
  const vPhone = (unlistedVendor?.contact_phone || '').trim();
  const vEmail = (unlistedVendor?.contact_email || '').trim();
  if (!vName) throw new Error('Vendor Name is required.');
  if (!vPhone && !vEmail) throw new Error('Contact Phone or Email is required for an unlisted vendor.');

  return updateDb((db) => {
    const rfq = db.rfqs.find((r) => r.id === Number(rfqId));
    if (!rfq) throw new Error('RFQ not found.');
    if (['awarded', 'closed'].includes(rfq.status)) {
      throw new Error('Cannot add a bidder to an already awarded or closed RFQ.');
    }

    const nextQuoteId =
      rfq.quotes.length > 0 ? Math.max(...rfq.quotes.map((q) => Number(q.id) || 0)) + 1 : 1;
    const uvndCode = nextDocNumber(db, 'UVND', 'UVND');

    const newQuote = {
      id: nextQuoteId,
      vendor_id: null,
      vendor_mode: 'unlisted_other',
      provisional_vendor_code: uvndCode,
      vendor_promotion_status: 'pending_master',
      vendor_name: vName,
      contact_name: (unlistedVendor.contact_name || '').trim(),
      contact_phone: vPhone,
      contact_email: vEmail,
      state: (unlistedVendor.state || '').trim(),
      delivery_days: 5,
      payment_terms: 'Net 30 Days',
      freight: 0,
      remarks: 'Added via RFQ "Others" (Awaiting Vendor Master)',
      is_awarded: false,
      line_quotes: buildInitialLineQuotes(rfq.lines),
    };

    rfq.quotes.push(newQuote);
    logActivity(db, 'Purchase Manager', 'RFQ', `Added unlisted bidder ${uvndCode} (${vName}) to ${rfq.rfq_number}`);
    return { rfq, newQuote };
  });
}

export function awardRfqVendor(rfqId, quoteIdOrVendorId) {
  return updateDb((db) => {
    const rfq = db.rfqs.find((r) => r.id === Number(rfqId));
    if (!rfq) throw new Error('RFQ not found.');

    const target =
      rfq.quotes.find((q) => q.id === Number(quoteIdOrVendorId)) ||
      rfq.quotes.find((q) => q.vendor_id && q.vendor_id === Number(quoteIdOrVendorId));
    if (!target) throw new Error('Quote not found on this RFQ.');

    // PRE-AWARD VENDOR MASTER GATE
    if (!target.vendor_id || target.vendor_promotion_status === 'pending_master') {
      throw new Error(
        `Vendor Master Required: "${target.vendor_name}" (${target.provisional_vendor_code || 'Unlisted'}) must be added to Vendor Master before awarding.`
      );
    }
    if (target.vendor_promotion_status === 'disqualified') {
      throw new Error(`Cannot award: "${target.vendor_name}" was disqualified during Vendor KYC.`);
    }

    // PRE-AWARD MATERIAL MASTER GATE (for vendor-offered alternate materials — Goods RFQs only)
    if (rfq.rfq_category !== 'service') {
      const missingMasterAlts = (target.line_quotes || []).filter(
        (lq) => lq.is_alternate && !lq.alt_material_id
      );
      if (missingMasterAlts.length > 0) {
        const names = missingMasterAlts
          .map((lq) => lq.alt_material_name || lq.alt_provisional_code || 'Alternate Material')
          .join(', ');
        throw new Error(
          `Material Master Required Before Award: Alternate material "${names}" offered by "${target.vendor_name}" must be added to Material Master or mapped to an existing SKU before awarding.`
        );
      }
    }

    rfq.quotes = rfq.quotes.map((q) => ({
      ...q,
      is_awarded: q.id === target.id,
    }));
    rfq.status = 'awarded';
    logActivity(db, 'Purchase Manager', 'RFQ', `Awarded ${rfq.rfq_number} to ${target.vendor_name}`);
    return rfq;
  });
}
