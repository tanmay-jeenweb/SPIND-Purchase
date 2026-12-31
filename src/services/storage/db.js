import { createSeedData, STORAGE_KEY } from '../../data/seedData';

const listeners = new Set();

export function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.materials) {
      const seed = createSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    // Safe migration for Service Flow collections & units on existing localStorage
    if (!Array.isArray(parsed.services) || !Array.isArray(parsed.assets) || !Array.isArray(parsed.service_logs)) {
      const seed = createSeedData();
      if (!Array.isArray(parsed.services)) parsed.services = seed.services;
      if (!Array.isArray(parsed.assets)) parsed.assets = seed.assets;
      if (!Array.isArray(parsed.service_logs)) parsed.service_logs = [];
      parsed.doc_sequences = {
        SRN: 0,
        SLOG: 0,
        PSRV: 0,
        UVND: 0,
        ...(parsed.doc_sequences || {}),
      };
      const existingUnitNames = new Set((parsed.units || []).map((u) => u.unit_name));
      seed.units.forEach((su) => {
        if (!existingUnitNames.has(su.unit_name)) {
          parsed.units = [...(parsed.units || []), { id: nextId(parsed.units || []), unit_name: su.unit_name }];
        }
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    const seed = createSeedData();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
}

export function saveDb(nextDb) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextDb));
  listeners.forEach((fn) => fn(nextDb));
}

export function updateDb(mutator) {
  const current = loadDb();
  const clone = structuredClone(current);
  const result = mutator(clone);
  saveDb(clone);
  return result !== undefined ? result : clone;
}

export function subscribeDb(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function resetToSeedData() {
  const seed = createSeedData();
  saveDb(seed);
  return seed;
}

export function clearAllData() {
  const seed = createSeedData();
  const empty = {
    ...seed,
    materials: [],
    raw_materials: [],
    services: [],
    assets: [],
    vendors: [],
    purchase_requisitions: [],
    rfqs: [],
    purchase_orders: [],
    grns: [],
    qcs: [],
    material_adds: [],
    stock_batches: [],
    stock_book: [],
    vendor_invoices: [],
    service_logs: [],
    batch_sequences: {},
    doc_sequences: { PR: 0, RFQ: 0, PO: 0, GRN: 0, SRN: 0, SLOG: 0, QC: 0, MA: 0, BILL: 0, PROV: 0, PSRV: 0, UVND: 0 },
    activity_logs: [],
  };
  saveDb(empty);
  return empty;
}

export function exportDbJson() {
  return JSON.stringify(loadDb(), null, 2);
}

export function importDbJson(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.materials)) {
    throw new Error('Invalid SPIND backup JSON format.');
  }
  saveDb(parsed);
  return parsed;
}

export function nextId(arr) {
  if (!arr || arr.length === 0) return 1;
  return Math.max(...arr.map((x) => Number(x.id) || 0)) + 1;
}

export function nextDocNumber(db, key, prefix) {
  const year = new Date().getFullYear();
  db.doc_sequences = db.doc_sequences || {};
  const seq = (db.doc_sequences[key] || 0) + 1;
  db.doc_sequences[key] = seq;
  return key === 'PROV' || key === 'UVND' || key === 'PSRV'
    ? `${key}-${String(seq).padStart(4, '0')}`
    : `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

export function logActivity(db, actor, module, message) {
  db.activity_logs = db.activity_logs || [];
  db.activity_logs.unshift({
    id: nextId(db.activity_logs),
    timestamp: new Date().toISOString(),
    actor,
    module,
    message,
  });
  if (db.activity_logs.length > 100) {
    db.activity_logs = db.activity_logs.slice(0, 100);
  }
}
