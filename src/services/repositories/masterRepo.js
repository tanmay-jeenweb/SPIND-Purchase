import { loadDb, updateDb, nextId, logActivity } from '../storage/db';

export function getMastersSnapshot() {
  const db = loadDb();
  return {
    settings: db.settings,
    units: db.units || [],
    materialTypes: db.material_types || [],
    materialGroups: db.material_groups || [],
    rmGroups: db.rm_groups || [],
    materials: db.materials || [],
    rawMaterials: db.raw_materials || [],
    services: db.services || [],
    assets: db.assets || [],
    vendors: db.vendors || [],
    locations: db.locations || [],
    jobParties: db.job_parties || [],
    termsAndConditions: db.terms_and_conditions || [],
  };
}

export function setCurrentRole(role) {
  return updateDb((db) => {
    db.settings.current_role = role;
  });
}

export function updateSettings(patch) {
  return updateDb((db) => {
    db.settings = { ...db.settings, ...patch };
    logActivity(db, 'Admin', 'Settings', 'Updated ERP settings');
  });
}

export function createSimpleMaster(collection, fieldName, value, extra = {}) {
  const trimmed = (value || '').trim();
  if (!trimmed) throw new Error('Name is required.');
  return updateDb((db) => {
    const list = db[collection] || [];
    const exists = list.some((x) => (x[fieldName] || '').toLowerCase() === trimmed.toLowerCase());
    if (exists) throw new Error(`"${trimmed}" already exists.`);
    const item = { id: nextId(list), [fieldName]: trimmed, ...extra };
    db[collection] = [...list, item];
    return item;
  });
}

export function deleteSimpleMaster(collection, id) {
  return updateDb((db) => {
    db[collection] = (db[collection] || []).filter((x) => x.id !== Number(id));
  });
}

export function validateAndBuildMaterial(db, payload, editId = null) {
  const mType = (payload.material_type || '').trim();
  if (!mType) throw new Error('Material Type is required.');
  if (!(payload.material_name || '').trim()) throw new Error('Material Name is required.');

  const isFG = mType.toLowerCase().includes('finish');
  const isRM = mType === 'Raw Materials' || mType.toLowerCase().includes('raw');

  let finalCode = (payload.material_code || '').trim();
  if (isFG) {
    const pCode = (payload.product_code || '').trim().toUpperCase();
    const cCode = (payload.color_code || '').trim();
    if (!pCode) throw new Error('Product code is required for Finished Goods (e.g. SI0033).');
    if (!/^\d{2}$/.test(cCode)) throw new Error('Color code must be 2 digits (e.g. 01).');
    finalCode = `${pCode}${cCode}`;
  } else if (isRM) {
    if (!/^\d{3}$/.test(finalCode)) {
      throw new Error('RM Code must be exactly 3 numeric digits (e.g. 001, 042).');
    }
  } else if (!finalCode) {
    throw new Error('Material Code is required.');
  }

  const dup = (db.materials || []).find(
    (m) => m.material_code.toLowerCase() === finalCode.toLowerCase() && m.id !== Number(editId)
  );
  if (dup) throw new Error(`Material code "${finalCode}" already exists (${dup.material_name}).`);

  const typeObj = (db.material_types || []).find((t) => t.material_type_name === mType);
  const unitObj = (db.units || []).find((u) => u.id === Number(payload.unit_id));
  const grpObj = (db.material_groups || []).find((g) => g.id === Number(payload.material_group_id));

  return {
    material_code: finalCode,
    prefix: payload.prefix || typeObj?.prefix || '',
    material_name: payload.material_name.trim(),
    unit_id: unitObj ? unitObj.id : null,
    unit_name: unitObj ? unitObj.unit_name : (payload.unit_name || ''),
    hsn_code: (payload.hsn_code || '').trim(),
    material_group_id: grpObj ? grpObj.id : null,
    material_group_name: grpObj ? grpObj.material_group_name : '',
    material_type: mType,
    product_code: isFG ? (payload.product_code || '').trim().toUpperCase() : '',
    color: (payload.color || '').trim(),
    color_code: isFG ? (payload.color_code || '').trim() : '',
    gst_percent: String(payload.gst_percent ?? '18'),
    self_val: Number(payload.self_val) || 0,
    purchase_val: Number(payload.purchase_val) || 0,
    minimum_quantity: Number(payload.minimum_quantity) || 0,
    details: (payload.details || '').trim(),
    remarks: (payload.remarks || '').trim(),
    active: payload.active !== undefined ? Boolean(payload.active) : true,
  };
}

export function saveMaterial(payload, editId = null) {
  return updateDb((db) => {
    const built = validateAndBuildMaterial(db, payload, editId);
    if (editId) {
      const idx = db.materials.findIndex((m) => m.id === Number(editId));
      if (idx === -1) throw new Error('Material not found.');
      db.materials[idx] = { ...db.materials[idx], ...built };
      logActivity(db, 'Master Admin', 'Material Master', `Updated material ${built.material_code} - ${built.material_name}`);
      return db.materials[idx];
    }
    const created = {
      id: nextId(db.materials),
      ...built,
      created_at: new Date().toISOString(),
    };
    db.materials.unshift(created);
    logActivity(db, 'Master Admin', 'Material Master', `Created material ${created.material_code} - ${created.material_name}`);
    return created;
  });
}

export function toggleMaterialActive(id) {
  return updateDb((db) => {
    const mat = db.materials.find((m) => m.id === Number(id));
    if (!mat) throw new Error('Material not found.');
    mat.active = !mat.active;
    return mat;
  });
}

export function deleteMaterial(id) {
  return updateDb((db) => {
    const numId = Number(id);
    const usedInPr = (db.purchase_requisitions || []).some((pr) =>
      pr.items.some((it) => it.material_id === numId)
    );
    const usedInPo = (db.purchase_orders || []).some((po) =>
      po.items.some((it) => it.material_id === numId)
    );
    const usedInStock = (db.stock_batches || []).some((b) => b.material_id === numId);
    if (usedInPr || usedInPo || usedInStock) {
      throw new Error('Cannot delete: material has linked PR, PO, or Stock history. Deactivate it instead.');
    }
    db.materials = db.materials.filter((m) => m.id !== numId);
    db.raw_materials = db.raw_materials.filter((rm) => rm.material_id !== numId);
  });
}

export function saveRawMaterial(payload, editId = null) {
  return updateDb((db) => {
    const grade = (payload.grade || '').trim();
    if (!grade) throw new Error('Grade is required.');
    const matId = Number(payload.material_id) || null;
    if (!matId) throw new Error('Linked Raw Material item is required.');

    const dup = (db.raw_materials || []).find(
      (r) => r.material_id === matId && r.grade.toLowerCase() === grade.toLowerCase() && r.id !== Number(editId)
    );
    if (dup) throw new Error(`Grade "${grade}" already exists for this material.`);

    const rec = {
      material_id: matId,
      rm_group_id: Number(payload.rm_group_id) || null,
      grade,
      minimum_balance: Number(payload.minimum_balance) || 0,
      ready_for_purchase: Boolean(payload.ready_for_purchase),
      remark: (payload.remark || '').trim(),
    };

    if (editId) {
      const idx = db.raw_materials.findIndex((r) => r.id === Number(editId));
      if (idx === -1) throw new Error('Raw Material record not found.');
      db.raw_materials[idx] = { ...db.raw_materials[idx], ...rec };
      return db.raw_materials[idx];
    }

    const created = {
      id: nextId(db.raw_materials),
      ...rec,
      created_at: new Date().toISOString(),
    };
    db.raw_materials.unshift(created);
    logActivity(db, 'Master Admin', 'Raw Material Master', `Added RM grade ${grade}`);
    return created;
  });
}

export function deleteRawMaterial(id) {
  return updateDb((db) => {
    db.raw_materials = db.raw_materials.filter((r) => r.id !== Number(id));
  });
}

export function saveVendor(payload, editId = null) {
  return updateDb((db) => {
    const vendorName = (payload.vendor_name || '').trim();
    const vendorCode = (payload.vendor_code || '').trim().toUpperCase();
    if (!vendorName || !vendorCode) throw new Error('Vendor Code and Vendor Name are required.');

    const dup = (db.vendors || []).find(
      (v) => v.vendor_code.toLowerCase() === vendorCode.toLowerCase() && v.id !== Number(editId)
    );
    if (dup) throw new Error(`Vendor code "${vendorCode}" already exists.`);

    const rec = {
      vendor_code: vendorCode,
      vendor_name: vendorName,
      contact_name: (payload.contact_name || '').trim(),
      contact_phone: (payload.contact_phone || '').trim(),
      contact_email: (payload.contact_email || '').trim(),
      gst_no: (payload.gst_no || '').trim().toUpperCase(),
      pan_no: (payload.pan_no || '').trim().toUpperCase(),
      state: (payload.state || '').trim(),
      state_code: (payload.state_code || '').trim(),
      address: (payload.address || '').trim(),
      currency: payload.currency || 'INR',
      payment_terms: payload.payment_terms || 'Net 30 Days',
      lead_time_days: Number(payload.lead_time_days) || 5,
      vendor_status: payload.vendor_status || 'Approved',
      bank_name: (payload.bank_name || '').trim(),
      bank_account_number: (payload.bank_account_number || '').trim(),
      bank_ifsc: (payload.bank_ifsc || '').trim().toUpperCase(),
      active: payload.active !== undefined ? Boolean(payload.active) : true,
    };

    if (editId) {
      const idx = db.vendors.findIndex((v) => v.id === Number(editId));
      if (idx === -1) throw new Error('Vendor not found.');
      db.vendors[idx] = { ...db.vendors[idx], ...rec };
      return db.vendors[idx];
    }

    const created = { id: nextId(db.vendors), ...rec };
    db.vendors.unshift(created);
    logActivity(db, 'Master Admin', 'Vendor Master', `Created vendor ${vendorCode} - ${vendorName}`);
    return created;
  });
}

export function deleteVendor(id) {
  return updateDb((db) => {
    const numId = Number(id);
    const hasPo = (db.purchase_orders || []).some((po) => po.vendor_id === numId);
    if (hasPo) throw new Error('Cannot delete vendor with existing Purchase Orders.');
    const hasRfq = (db.rfqs || []).some((r) => (r.quotes || []).some((q) => q.vendor_id === numId));
    if (hasRfq) throw new Error('Cannot delete vendor linked to existing RFQs.');
    db.vendors = db.vendors.filter((v) => v.id !== numId);
  });
}

export function suggestNextVendorCode() {
  const db = loadDb();
  const nums = (db.vendors || [])
    .map((v) => {
      const m = String(v.vendor_code || '').match(/(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => n > 0);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : (db.vendors?.length || 0) + 1;
  return `VND-${String(next).padStart(3, '0')}`;
}

export function findSimilarVendors(nameQuery, phoneQuery = '') {
  const q = (nameQuery || '').trim().toLowerCase();
  const ph = (phoneQuery || '').trim().replace(/\s+/g, '');
  if (q.length < 3 && ph.length < 5) return [];
  const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
  const db = loadDb();
  return (db.vendors || [])
    .filter((v) => {
      const hay = `${v.vendor_code} ${v.vendor_name} ${v.gst_no || ''}`.toLowerCase();
      const vPhone = String(v.contact_phone || '').replace(/\s+/g, '');
      const nameMatch = tokens.length > 0 && tokens.some((t) => hay.includes(t));
      const phoneMatch = ph.length >= 5 && vPhone.includes(ph);
      return nameMatch || phoneMatch;
    })
    .slice(0, 5);
}

export function findSimilarMaterials(nameQuery) {
  const q = (nameQuery || '').trim().toLowerCase();
  if (q.length < 3) return [];
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const db = loadDb();
  return (db.materials || [])
    .filter((m) => {
      const hay = `${m.material_code} ${m.material_name} ${m.material_type}`.toLowerCase();
      return tokens.some((t) => hay.includes(t));
    })
    .slice(0, 5);
}

export function suggestNextRmCode() {
  const db = loadDb();
  const rmCodes = (db.materials || [])
    .filter((m) => m.material_type === 'Raw Materials' && /^\d{3}$/.test(m.material_code))
    .map((m) => parseInt(m.material_code, 10));
  const next = rmCodes.length > 0 ? Math.max(...rmCodes) + 1 : 1;
  return String(next).padStart(3, '0');
}

export function suggestNextMaterialCode(materialType) {
  const db = loadDb();
  if (materialType === 'Raw Materials') return suggestNextRmCode();
  const typeObj = (db.material_types || []).find((t) => t.material_type_name === materialType);
  const prefix = typeObj?.prefix || 'MAT';
  const count = (db.materials || []).filter((m) => m.material_type === materialType).length + 1;
  return `${prefix}-${String(count).padStart(4, '0')}`;
}

/**
 * Promotes a Provisional Stockable line (PROV-XXXX) into an official Material Master
 * (plus Raw Material Master grade if Raw Materials), or maps it to an existing Material Master,
 * and retroactively updates all linked PR and PO lines so GRN & Stock Book have full traceability.
 */
export function promoteProvisionalLine({
  provisionalCode,
  mode, // 'new' | 'map_existing'
  newMaterialPayload,
  rawMaterialGradePayload,
  existingMaterialId,
  existingGrade,
  actorName = 'Master Admin',
}) {
  if (!provisionalCode) throw new Error('Provisional code is required.');

  return updateDb((db) => {
    let targetMaterial = null;
    let targetRawMaterial = null;
    let finalGrade = existingGrade || '';

    if (mode === 'new') {
      const built = validateAndBuildMaterial(db, newMaterialPayload);
      targetMaterial = {
        id: nextId(db.materials),
        ...built,
        created_at: new Date().toISOString(),
      };
      db.materials.unshift(targetMaterial);

      if (targetMaterial.material_type === 'Raw Materials' && rawMaterialGradePayload?.grade?.trim()) {
        const grade = rawMaterialGradePayload.grade.trim();
        targetRawMaterial = {
          id: nextId(db.raw_materials),
          material_id: targetMaterial.id,
          rm_group_id: Number(rawMaterialGradePayload.rm_group_id) || null,
          grade,
          minimum_balance: Number(rawMaterialGradePayload.minimum_balance) || 0,
          ready_for_purchase: true,
          remark: rawMaterialGradePayload.remark || `Promoted from ${provisionalCode}`,
          created_at: new Date().toISOString(),
        };
        db.raw_materials.unshift(targetRawMaterial);
        finalGrade = grade;
      }
    } else if (mode === 'map_existing') {
      targetMaterial = (db.materials || []).find((m) => m.id === Number(existingMaterialId));
      if (!targetMaterial) throw new Error('Selected existing material not found.');
      if (targetMaterial.material_type === 'Raw Materials' && finalGrade) {
        targetRawMaterial = (db.raw_materials || []).find(
          (r) => r.material_id === targetMaterial.id && r.grade === finalGrade
        );
      }
    } else {
      throw new Error('Invalid promotion mode.');
    }

    const promoStatus = mode === 'new' ? 'promoted' : 'mapped_existing';
    const now = new Date().toISOString();

    // Retroactively backfill all PR lines sharing this provisional_code
    (db.purchase_requisitions || []).forEach((pr) => {
      pr.items.forEach((it) => {
        if (it.provisional_code === provisionalCode) {
          it.material_id = targetMaterial.id;
          it.raw_material_id = targetRawMaterial ? targetRawMaterial.id : it.raw_material_id;
          it.material_name = targetMaterial.material_name;
          it.material_type = targetMaterial.material_type;
          it.material_group_id = targetMaterial.material_group_id || it.material_group_id;
          it.rm_group_id = targetRawMaterial?.rm_group_id || it.rm_group_id;
          it.hsn_code = targetMaterial.hsn_code || it.hsn_code;
          it.unit = targetMaterial.unit_name || it.unit;
          it.gst_percent = targetMaterial.gst_percent || it.gst_percent;
          it.minimum_quantity = targetMaterial.minimum_quantity ?? it.minimum_quantity;
          it.grade = finalGrade || it.grade;
          it.promotion_status = promoStatus;
          it.promoted_material_id = targetMaterial.id;
          it.promoted_at = now;
          it.promoted_by = actorName;
        }
      });
    });

    // Retroactively backfill all RFQ lines & vendor alternate quote lines sharing this provisional_code
    (db.rfqs || []).forEach((rfq) => {
      (rfq.lines || []).forEach((ln) => {
        if (ln.provisional_code === provisionalCode) {
          ln.material_id = targetMaterial.id;
          ln.material_name = targetMaterial.material_name;
          ln.material_type = targetMaterial.material_type;
          ln.hsn_code = targetMaterial.hsn_code || ln.hsn_code;
          ln.unit = targetMaterial.unit_name || ln.unit;
          ln.gst_percent = targetMaterial.gst_percent || ln.gst_percent;
          ln.grade = finalGrade || ln.grade;
          ln.promotion_status = promoStatus;
        }
      });
      (rfq.quotes || []).forEach((q) => {
        (q.line_quotes || []).forEach((lq) => {
          if (lq.alt_provisional_code === provisionalCode) {
            lq.alt_source_mode = 'catalog';
            lq.alt_material_id = targetMaterial.id;
            lq.alt_material_code = targetMaterial.material_code;
            lq.alt_material_name = targetMaterial.material_name;
            lq.alt_material_type = targetMaterial.material_type;
            lq.alt_hsn_code = targetMaterial.hsn_code || lq.alt_hsn_code;
            lq.alt_unit = targetMaterial.unit_name || lq.alt_unit;
            lq.alt_grade = finalGrade || lq.alt_grade;
            lq.alt_promotion_status = promoStatus;
          }
        });
      });
    });

    // Retroactively backfill all PO lines sharing this provisional_code
    (db.purchase_orders || []).forEach((po) => {
      po.items.forEach((it) => {
        if (it.provisional_code === provisionalCode) {
          it.material_id = targetMaterial.id;
          it.material_name = targetMaterial.material_name;
          it.material_type = targetMaterial.material_type;
          it.material_group_id = targetMaterial.material_group_id || it.material_group_id;
          it.rm_group_id = targetRawMaterial?.rm_group_id || it.rm_group_id;
          it.hsn_code = targetMaterial.hsn_code || it.hsn_code;
          it.unit = targetMaterial.unit_name || it.unit;
          it.grade = finalGrade || it.grade;
          it.promotion_status = promoStatus;
          it.promoted_material_id = targetMaterial.id;
          it.promoted_at = now;
          it.promoted_by = actorName;
        }
      });
    });

    logActivity(
      db,
      actorName,
      'Pre-GRN Master Promotion',
      `${provisionalCode} ${mode === 'new' ? 'promoted to new SKU' : 'mapped to'} ${targetMaterial.material_code} (${targetMaterial.material_name})`
    );

    return { targetMaterial, targetRawMaterial, promoStatus };
  });
}

export function getProvisionalQueue() {
  const db = loadDb();
  const map = new Map();

  (db.purchase_requisitions || []).forEach((pr) => {
    pr.items.forEach((it) => {
      if (it.item_mode === 'provisional_stock' && it.provisional_code) {
        if (!map.has(it.provisional_code)) {
          map.set(it.provisional_code, {
            provisional_code: it.provisional_code,
            material_name: it.material_name,
            material_type: it.material_type,
            material_group_id: it.material_group_id,
            rm_group_id: it.rm_group_id,
            grade: it.grade,
            hsn_code: it.hsn_code,
            unit: it.unit,
            gst_percent: it.gst_percent,
            minimum_quantity: it.minimum_quantity,
            specs: it.specs,
            promotion_status: it.promotion_status,
            promoted_material_id: it.promoted_material_id || it.material_id || null,
            pr_numbers: [],
            po_numbers: [],
          });
        }
        const entry = map.get(it.provisional_code);
        if (!entry.pr_numbers.includes(pr.pr_number)) entry.pr_numbers.push(pr.pr_number);
      }
    });
  });

  (db.rfqs || []).forEach((rfq) => {
    (rfq.quotes || []).forEach((q) => {
      (q.line_quotes || []).forEach((lq) => {
        if (lq.is_alternate && lq.alt_provisional_code) {
          if (!map.has(lq.alt_provisional_code)) {
            map.set(lq.alt_provisional_code, {
              provisional_code: lq.alt_provisional_code,
              material_name: lq.alt_material_name,
              material_type: lq.alt_material_type || '',
              material_group_id: null,
              rm_group_id: null,
              grade: lq.alt_grade || '',
              hsn_code: lq.alt_hsn_code || '',
              unit: lq.alt_unit || '',
              gst_percent: String(lq.gst_percent || '18'),
              minimum_quantity: 0,
              specs: lq.alt_specs || `RFQ ${rfq.rfq_number} alternate by ${q.vendor_name}`,
              promotion_status: lq.alt_promotion_status || (lq.alt_material_id ? 'promoted' : 'pending_promotion'),
              promoted_material_id: lq.alt_material_id || null,
              pr_numbers: [],
              po_numbers: [],
            });
          }
          const entry = map.get(lq.alt_provisional_code);
          const ref = `${rfq.rfq_number} (${rfq.pr_number})`;
          if (!entry.pr_numbers.includes(ref)) entry.pr_numbers.push(ref);
        }
      });
    });
  });

  (db.purchase_orders || []).forEach((po) => {
    po.items.forEach((it) => {
      if (it.provisional_code && map.has(it.provisional_code)) {
        const entry = map.get(it.provisional_code);
        if (!entry.po_numbers.includes(po.po_number)) entry.po_numbers.push(po.po_number);
      }
    });
  });

  return Array.from(map.values());
}

/**
 * Collects unlisted "Others" vendors added in RFQ & Quotation Comparison
 * that are awaiting official Vendor Master entry (or have been promoted/mapped).
 */
export function getPendingUnlistedVendorsQueue() {
  const db = loadDb();
  const map = new Map();

  (db.rfqs || []).forEach((rfq) => {
    // Determine current L1 quote on this RFQ
    let bestQuoteId = null;
    let bestAmt = Infinity;
    (rfq.quotes || []).forEach((q) => {
      const linesSum = (rfq.lines || []).reduce((sum, ln, li) => {
        const lq = (q.line_quotes || [])[li] || {};
        const base = Number(ln.qty || 0) * Number(lq.rate || 0);
        const taxable = base - (base * Number(lq.discount_percent || 0)) / 100;
        const tax = (taxable * Number(lq.gst_percent || 0)) / 100;
        return sum + taxable + tax;
      }, 0);
      const tot = +(linesSum + Number(q.freight || 0)).toFixed(2);
      if (tot > 0 && tot < bestAmt) {
        bestAmt = tot;
        bestQuoteId = q.id;
      }
    });

    (rfq.quotes || []).forEach((q) => {
      if (q.vendor_mode === 'unlisted_other' && q.provisional_vendor_code) {
        if (!map.has(q.provisional_vendor_code)) {
          map.set(q.provisional_vendor_code, {
            provisional_vendor_code: q.provisional_vendor_code,
            vendor_name: q.vendor_name,
            contact_name: q.contact_name || '',
            contact_phone: q.contact_phone || '',
            contact_email: q.contact_email || '',
            state: q.state || 'Gujarat',
            vendor_promotion_status: q.vendor_promotion_status || 'pending_master',
            promoted_vendor_id: q.promoted_vendor_id || q.vendor_id || null,
            rfq_numbers: [],
            is_l1_anywhere: false,
          });
        }
        const entry = map.get(q.provisional_vendor_code);
        if (!entry.rfq_numbers.includes(rfq.rfq_number)) {
          entry.rfq_numbers.push(rfq.rfq_number);
        }
        if (bestQuoteId === q.id) {
          entry.is_l1_anywhere = true;
        }
      }
    });
  });

  return Array.from(map.values());
}

/**
 * Promotes an unlisted RFQ vendor (UVND-XXXX) into an official Vendor Master record
 * (or maps to an existing Vendor Master, or disqualifies on KYC failure),
 * and retroactively backfills all linked RFQs so "Award Vendor" unlocks.
 */
export function promoteUnlistedVendor({
  provisionalVendorCode,
  mode, // 'new' | 'map_existing' | 'disqualify'
  newVendorPayload,
  existingVendorId,
  actorName = 'Master Data Admin',
}) {
  if (!provisionalVendorCode) throw new Error('Provisional vendor code is required.');

  return updateDb((db) => {
    const now = new Date().toISOString();

    if (mode === 'disqualify') {
      (db.rfqs || []).forEach((rfq) => {
        (rfq.quotes || []).forEach((q) => {
          if (q.provisional_vendor_code === provisionalVendorCode) {
            q.vendor_promotion_status = 'disqualified';
            q.is_awarded = false;
            q.promoted_at = now;
            q.promoted_by = actorName;
          }
        });
      });
      logActivity(db, actorName, 'Vendor KYC', `Disqualified unlisted vendor ${provisionalVendorCode}`);
      return { targetVendor: null, promoStatus: 'disqualified' };
    }

    let targetVendor = null;
    if (mode === 'new') {
      const vendorName = (newVendorPayload?.vendor_name || '').trim();
      const vendorCode = (newVendorPayload?.vendor_code || '').trim().toUpperCase();
      if (!vendorName || !vendorCode) throw new Error('Vendor Code and Vendor Name are required.');

      const dup = (db.vendors || []).find(
        (v) => v.vendor_code.toLowerCase() === vendorCode.toLowerCase()
      );
      if (dup) throw new Error(`Vendor code "${vendorCode}" already exists.`);

      targetVendor = {
        id: nextId(db.vendors),
        vendor_code: vendorCode,
        vendor_name: vendorName,
        contact_name: (newVendorPayload.contact_name || '').trim(),
        contact_phone: (newVendorPayload.contact_phone || '').trim(),
        contact_email: (newVendorPayload.contact_email || '').trim(),
        gst_no: (newVendorPayload.gst_no || '').trim().toUpperCase(),
        pan_no: (newVendorPayload.pan_no || '').trim().toUpperCase(),
        state: (newVendorPayload.state || '').trim(),
        state_code: (newVendorPayload.state_code || '').trim(),
        address: (newVendorPayload.address || '').trim(),
        currency: newVendorPayload.currency || 'INR',
        payment_terms: newVendorPayload.payment_terms || 'Net 30 Days',
        lead_time_days: Number(newVendorPayload.lead_time_days) || 5,
        vendor_status: newVendorPayload.vendor_status || 'Approved',
        bank_name: (newVendorPayload.bank_name || '').trim(),
        bank_account_number: (newVendorPayload.bank_account_number || '').trim(),
        bank_ifsc: (newVendorPayload.bank_ifsc || '').trim().toUpperCase(),
        active: true,
      };
      db.vendors.unshift(targetVendor);
    } else if (mode === 'map_existing') {
      targetVendor = (db.vendors || []).find((v) => v.id === Number(existingVendorId));
      if (!targetVendor) throw new Error('Selected existing vendor not found.');
    } else {
      throw new Error('Invalid vendor promotion mode.');
    }

    const promoStatus = mode === 'new' ? 'promoted' : 'mapped_existing';

    (db.rfqs || []).forEach((rfq) => {
      (rfq.quotes || []).forEach((q) => {
        if (q.provisional_vendor_code === provisionalVendorCode) {
          q.vendor_id = targetVendor.id;
          q.vendor_name = targetVendor.vendor_name;
          q.delivery_days = targetVendor.lead_time_days || q.delivery_days;
          q.payment_terms = targetVendor.payment_terms || q.payment_terms;
          q.vendor_promotion_status = promoStatus;
          q.promoted_vendor_id = targetVendor.id;
          q.promoted_at = now;
          q.promoted_by = actorName;
        }
      });
    });

    logActivity(
      db,
      actorName,
      'Vendor Master Promotion',
      `${provisionalVendorCode} ${mode === 'new' ? 'registered as' : 'mapped to'} ${targetVendor.vendor_code} (${targetVendor.vendor_name})`
    );

    return { targetVendor, promoStatus };
  });
}

// ================================
// SERVICE MASTER & ASSET REGISTRY
// ================================

export function suggestNextServiceCode() {
  const db = loadDb();
  const nums = (db.services || [])
    .map((s) => {
      const m = String(s.service_code || '').match(/(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => n > 0);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : (db.services?.length || 0) + 1;
  return `SRV-${String(next).padStart(3, '0')}`;
}

export function findSimilarServices(nameQuery) {
  const q = (nameQuery || '').trim().toLowerCase();
  if (q.length < 3) return [];
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const db = loadDb();
  return (db.services || [])
    .filter((s) => {
      const hay = `${s.service_code} ${s.service_name} ${s.service_type} ${s.sac_code || ''}`.toLowerCase();
      return tokens.some((t) => hay.includes(t));
    })
    .slice(0, 5);
}

export function validateAndBuildService(db, payload, editId = null) {
  const serviceName = (payload.service_name || '').trim();
  const serviceCode = (payload.service_code || '').trim().toUpperCase();
  const serviceType = (payload.service_type || 'One-Time').trim();
  if (!serviceName) throw new Error('Service Name is required.');
  if (!serviceCode) throw new Error('Service Code is required (e.g., SRV-001).');

  const dup = (db.services || []).find(
    (s) => s.service_code.toLowerCase() === serviceCode.toLowerCase() && s.id !== Number(editId)
  );
  if (dup) throw new Error(`Service code "${serviceCode}" already exists (${dup.service_name}).`);

  const unitObj = (db.units || []).find((u) => u.id === Number(payload.unit_id)) ||
    (db.units || []).find((u) => u.unit_name === payload.unit_name);

  return {
    service_code: serviceCode,
    service_name: serviceName,
    service_type: serviceType,
    sac_code: (payload.sac_code || '').trim(),
    unit_id: unitObj ? unitObj.id : null,
    unit_name: unitObj ? unitObj.unit_name : (payload.unit_name || 'Job'),
    gst_percent: String(payload.gst_percent ?? '18'),
    default_rate: Number(payload.default_rate) || 0,
    expense_head: (payload.expense_head || '').trim(),
    visit_frequency: (payload.visit_frequency || (serviceType === 'AMC' ? 'Quarterly' : 'One-Time')).trim(),
    default_visits: Number(payload.default_visits) || (serviceType === 'AMC' ? 4 : 1),
    spares_included: Boolean(payload.spares_included),
    description: (payload.description || '').trim(),
    active: payload.active !== undefined ? Boolean(payload.active) : true,
  };
}

export function saveService(payload, editId = null) {
  return updateDb((db) => {
    db.services = db.services || [];
    const built = validateAndBuildService(db, payload, editId);
    if (editId) {
      const idx = db.services.findIndex((s) => s.id === Number(editId));
      if (idx === -1) throw new Error('Service not found.');
      db.services[idx] = { ...db.services[idx], ...built };
      logActivity(db, 'Master Admin', 'Service Master', `Updated service ${built.service_code} - ${built.service_name}`);
      return db.services[idx];
    }
    const created = {
      id: nextId(db.services),
      ...built,
      created_at: new Date().toISOString(),
    };
    db.services.unshift(created);
    logActivity(db, 'Master Admin', 'Service Master', `Created service ${created.service_code} - ${created.service_name}`);
    return created;
  });
}

export function toggleServiceActive(id) {
  return updateDb((db) => {
    const srv = (db.services || []).find((s) => s.id === Number(id));
    if (!srv) throw new Error('Service not found.');
    srv.active = !srv.active;
    return srv;
  });
}

export function deleteService(id) {
  return updateDb((db) => {
    const numId = Number(id);
    const usedInPr = (db.purchase_requisitions || []).some((pr) =>
      pr.items.some((it) => it.service_id === numId)
    );
    const usedInPo = (db.purchase_orders || []).some((po) =>
      po.items.some((it) => it.service_id === numId)
    );
    if (usedInPr || usedInPo) {
      throw new Error('Cannot delete: service has linked PR or Service PO history. Deactivate it instead.');
    }
    db.services = (db.services || []).filter((s) => s.id !== numId);
  });
}

export function suggestNextAssetCode() {
  const db = loadDb();
  const nums = (db.assets || [])
    .map((a) => {
      const m = String(a.asset_code || '').match(/(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => n > 0);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : (db.assets?.length || 0) + 1;
  return `AST-${String(next).padStart(3, '0')}`;
}

export function saveAsset(payload, editId = null) {
  const assetCode = (payload.asset_code || '').trim().toUpperCase();
  const assetName = (payload.asset_name || '').trim();
  if (!assetCode || !assetName) throw new Error('Asset Code and Asset Name are required.');
  return updateDb((db) => {
    db.assets = db.assets || [];
    const dup = db.assets.find(
      (a) => a.asset_code.toLowerCase() === assetCode.toLowerCase() && a.id !== Number(editId)
    );
    if (dup) throw new Error(`Asset code "${assetCode}" already exists.`);
    const rec = {
      asset_code: assetCode,
      asset_name: assetName,
      department: (payload.department || '').trim(),
      location: (payload.location || '').trim(),
      serial_no: (payload.serial_no || '').trim(),
      active: payload.active !== undefined ? Boolean(payload.active) : true,
    };
    if (editId) {
      const idx = db.assets.findIndex((a) => a.id === Number(editId));
      if (idx === -1) throw new Error('Asset not found.');
      db.assets[idx] = { ...db.assets[idx], ...rec };
      return db.assets[idx];
    }
    const created = { id: nextId(db.assets), ...rec };
    db.assets.unshift(created);
    logActivity(db, 'Master Admin', 'Asset Registry', `Added asset ${assetCode} - ${assetName}`);
    return created;
  });
}

export function deleteAsset(id) {
  return updateDb((db) => {
    db.assets = (db.assets || []).filter((a) => a.id !== Number(id));
  });
}

export function getProvisionalServicesQueue() {
  const db = loadDb();
  const map = new Map();

  (db.purchase_requisitions || []).forEach((pr) => {
    (pr.items || []).forEach((it) => {
      if (it.item_mode === 'provisional_service' && it.provisional_code) {
        if (!map.has(it.provisional_code)) {
          map.set(it.provisional_code, {
            provisional_code: it.provisional_code,
            service_name: it.material_name,
            service_type: it.service_type || 'One-Time',
            sac_code: it.sac_code || it.hsn_code || '',
            unit: it.unit || 'Job',
            gst_percent: it.gst_percent || '18',
            expense_head: it.expense_head || '',
            asset_name: it.asset_name || '',
            specs: it.specs || '',
            promotion_status: it.promotion_status,
            promoted_service_id: it.promoted_service_id || it.service_id || null,
            pr_numbers: [],
            po_numbers: [],
          });
        }
        const entry = map.get(it.provisional_code);
        if (!entry.pr_numbers.includes(pr.pr_number)) entry.pr_numbers.push(pr.pr_number);
      }
    });
  });

  (db.purchase_orders || []).forEach((po) => {
    (po.items || []).forEach((it) => {
      if (it.provisional_code && map.has(it.provisional_code)) {
        const entry = map.get(it.provisional_code);
        if (!entry.po_numbers.includes(po.po_number)) entry.po_numbers.push(po.po_number);
      }
    });
  });

  return Array.from(map.values());
}

export function promoteProvisionalService({
  provisionalCode,
  mode, // 'new' | 'map_existing'
  newServicePayload,
  existingServiceId,
  actorName = 'Master Data Admin',
}) {
  if (!provisionalCode) throw new Error('Provisional service code is required.');

  return updateDb((db) => {
    db.services = db.services || [];
    let targetService = null;

    if (mode === 'new') {
      const built = validateAndBuildService(db, newServicePayload);
      targetService = {
        id: nextId(db.services),
        ...built,
        created_at: new Date().toISOString(),
      };
      db.services.unshift(targetService);
    } else if (mode === 'map_existing') {
      targetService = db.services.find((s) => s.id === Number(existingServiceId));
      if (!targetService) throw new Error('Selected existing service not found.');
    } else {
      throw new Error('Invalid service promotion mode.');
    }

    const promoStatus = mode === 'new' ? 'promoted' : 'mapped_existing';
    const now = new Date().toISOString();

    (db.purchase_requisitions || []).forEach((pr) => {
      (pr.items || []).forEach((it) => {
        if (it.provisional_code === provisionalCode) {
          it.service_id = targetService.id;
          it.material_name = targetService.service_name;
          it.service_type = targetService.service_type;
          it.material_type = `Service (${targetService.service_type})`;
          it.sac_code = targetService.sac_code || it.sac_code;
          it.hsn_code = targetService.sac_code || it.hsn_code;
          it.unit = targetService.unit_name || it.unit;
          it.gst_percent = targetService.gst_percent || it.gst_percent;
          it.expense_head = targetService.expense_head || it.expense_head;
          it.promotion_status = promoStatus;
          it.promoted_service_id = targetService.id;
          it.promoted_at = now;
          it.promoted_by = actorName;
        }
      });
    });

    (db.rfqs || []).forEach((rfq) => {
      (rfq.lines || []).forEach((ln) => {
        if (ln.provisional_code === provisionalCode) {
          ln.service_id = targetService.id;
          ln.material_name = targetService.service_name;
          ln.service_type = targetService.service_type;
          ln.material_type = `Service (${targetService.service_type})`;
          ln.sac_code = targetService.sac_code || ln.sac_code;
          ln.hsn_code = targetService.sac_code || ln.hsn_code;
          ln.unit = targetService.unit_name || ln.unit;
          ln.gst_percent = targetService.gst_percent || ln.gst_percent;
          ln.promotion_status = promoStatus;
        }
      });
    });

    (db.purchase_orders || []).forEach((po) => {
      (po.items || []).forEach((it) => {
        if (it.provisional_code === provisionalCode) {
          it.service_id = targetService.id;
          it.material_name = targetService.service_name;
          it.service_type = targetService.service_type;
          it.material_type = `Service (${targetService.service_type})`;
          it.sac_code = targetService.sac_code || it.sac_code;
          it.hsn_code = targetService.sac_code || it.hsn_code;
          it.unit = targetService.unit_name || it.unit;
          it.expense_head = targetService.expense_head || it.expense_head;
          it.promotion_status = promoStatus;
          it.promoted_service_id = targetService.id;
          it.promoted_at = now;
          it.promoted_by = actorName;
        }
      });
    });

    logActivity(
      db,
      actorName,
      'Service Master Promotion',
      `${provisionalCode} ${mode === 'new' ? 'promoted to' : 'mapped to'} ${targetService.service_code} (${targetService.service_name})`
    );

    return { targetService, promoStatus };
  });
}
