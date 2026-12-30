import { loadDb, updateDb, nextId, nextDocNumber, logActivity } from '../storage/db';

export function getAllMaterialAdds() {
  const db = loadDb();
  return [...(db.material_adds || [])].sort((a, b) => b.id - a.id);
}

export function getActiveBatches() {
  const db = loadDb();
  return [...(db.stock_batches || [])]
    .filter((b) => Number(b.remaining_qty || 0) > 0)
    .sort((a, b) => b.id - a.id);
}

export function getAllBatches() {
  const db = loadDb();
  return [...(db.stock_batches || [])].sort((a, b) => b.id - a.id);
}

export function getStockBook() {
  const db = loadDb();
  const rows = [...(db.stock_book || [])].sort((a, b) => {
    const d = (a.date || '').localeCompare(b.date || '');
    return d !== 0 ? d : (a.created_at || '').localeCompare(b.created_at || '');
  });

  const runningByMaterial = {};
  const withBalance = rows.map((r) => {
    const key = `${r.material_id || r.material_name}::${r.grade || ''}`;
    const prev = runningByMaterial[key] || 0;
    const next = +(prev + Number(r.in_qty || 0) - Number(r.out_qty || 0)).toFixed(4);
    runningByMaterial[key] = next;
    return { ...r, balance_quantity: next };
  });

  return withBalance.reverse();
}

export function getStockSummaryByMaterial() {
  const db = loadDb();
  const stockByMat = {};
  (db.stock_batches || []).forEach((b) => {
    if (!b.material_id) return;
    stockByMat[b.material_id] = +(
      (stockByMat[b.material_id] || 0) + Number(b.remaining_qty || 0)
    ).toFixed(4);
  });

  return (db.materials || []).map((m) => {
    const onHand = stockByMat[m.id] || 0;
    const minQty = Number(m.minimum_quantity || 0);
    return {
      ...m,
      stock_on_hand: onHand,
      is_low_stock: minQty > 0 && onHand < minQty,
    };
  });
}

function allocateBatchForMa(db, materialId) {
  const mat = (db.materials || []).find((m) => m.id === Number(materialId));
  if (!mat) return `MA-${Date.now()}`;
  const typeObj = (db.material_types || []).find((t) => t.material_type_name === mat.material_type);
  const prefix = (typeObj?.prefix || mat.prefix || '').trim();
  const year = db.settings?.batch_year || new Date().getFullYear().toString().slice(-2);
  const key = `${mat.material_code}-${year}`;
  db.batch_sequences = db.batch_sequences || {};
  const seq = (db.batch_sequences[key] || 0) + 1;
  db.batch_sequences[key] = seq;
  return `${prefix}${mat.material_code}${year}${String(seq).padStart(4, '0')}`;
}

export function createMaterialAdd(headerData, itemsData) {
  if (!itemsData || itemsData.length === 0) throw new Error('Add at least one material line.');

  return updateDb((db) => {
    let maxItemId = 7000;
    db.material_adds.forEach((m) => m.items.forEach((it) => { if (it.id > maxItemId) maxItemId = it.id; }));

    const maNumber = nextDocNumber(db, 'MA', 'MA');
    const loc = (db.locations || []).find((l) => l.id === Number(headerData.location_id));
    const jp = (db.job_parties || []).find((j) => j.id === Number(headerData.job_party_id));

    const builtItems = itemsData.map((it) => {
      const qty = Number(it.quantity);
      if (!qty || qty <= 0) throw new Error(`Quantity must be > 0 for "${it.material_name}".`);
      const mat = db.materials.find((m) => m.id === Number(it.material_id));
      if (!mat) throw new Error('Select a valid Material Master item.');

      return {
        id: ++maxItemId,
        material_id: mat.id,
        material_name: mat.material_name,
        material_type: mat.material_type,
        grade: it.grade || '',
        unit: mat.unit_name || it.unit || '',
        quantity: qty,
        number_of_bags: Number(it.number_of_bags) || 0,
        kgs_per_bag: Number(it.kgs_per_bag) || 0,
        supplier_batch_number: (it.supplier_batch_number || '').trim(),
        internal_batch_number: allocateBatchForMa(db, mat.id),
      };
    });

    const created = {
      id: nextId(db.material_adds),
      ma_number: maNumber,
      ma_date: headerData.ma_date || new Date().toISOString().split('T')[0],
      job_party_id: jp ? jp.id : null,
      job_party_name: jp ? jp.job_party_name : (headerData.job_party_name || 'Direct Store Add'),
      location_id: loc ? loc.id : null,
      location_name: loc ? loc.location_name : (headerData.location_name || 'Main Store'),
      particular: headerData.particular || 'Direct Material Receipt',
      remark: headerData.remark || '',
      status: 'received',
      created_at: new Date().toISOString(),
      items: builtItems,
    };

    db.material_adds.unshift(created);
    logActivity(db, 'Store Keeper', 'Material Add', `Created ${maNumber} (${builtItems.length} items pending QC)`);
    return created;
  });
}

export function removeMaterialStock({ batchId, removalQuantity, removalType, date, department, remarks }) {
  const qty = Number(removalQuantity);
  if (!qty || qty <= 0) throw new Error('Removal quantity must be greater than zero.');

  return updateDb((db) => {
    const batch = (db.stock_batches || []).find((b) => b.id === Number(batchId));
    if (!batch) throw new Error('Selected batch not found.');
    if (qty > Number(batch.remaining_qty)) {
      throw new Error(`Insufficient stock! Available balance is ${batch.remaining_qty} ${batch.unit}.`);
    }

    batch.remaining_qty = +(Number(batch.remaining_qty) - qty).toFixed(4);

    const typeLabels = {
      issue: 'Material Issue (Floor)',
      reject: 'Material Rejected / Scrap',
      return: 'Return to Vendor',
      adjustment: 'Stock Adjustment (-)',
    };

    db.stock_book.unshift({
      id: `sb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: date || new Date().toISOString().split('T')[0],
      particular: typeLabels[removalType] || 'Material Removal',
      material_id: batch.material_id,
      material_name: batch.material_name,
      material_type: batch.material_type,
      grade: batch.grade,
      unit: batch.unit,
      internal_batch_number: batch.internal_batch_number,
      supplier_batch_number: batch.supplier_batch_number,
      party_name: department || batch.party || 'Floor',
      ref_number: `REM-${Date.now().toString().slice(-4)}`,
      in_qty: 0,
      out_qty: qty,
      remarks: remarks || '',
      created_at: new Date().toISOString(),
    });

    logActivity(
      db,
      'Store Keeper',
      'Material Remove',
      `Removed ${qty} ${batch.unit} from batch ${batch.internal_batch_number} (${typeLabels[removalType] || removalType})`
    );
    return batch;
  });
}
