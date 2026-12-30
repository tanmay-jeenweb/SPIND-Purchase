export function formatDate(d) {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return String(d);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatCurrency(v) {
  if (v === null || v === undefined || v === '') return '—';
  return `₹ ${Number(v).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQty(v, unit = '') {
  const num = Number(v || 0);
  const str = Number.isInteger(num) ? num.toLocaleString('en-IN') : num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return unit ? `${str} ${unit}` : str;
}

export const STATUS_STYLES = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  partially_ordered: 'bg-sky-50 text-sky-700 border-sky-200',
  fully_ordered: 'bg-indigo-50 text-[#043464] border-indigo-200',
  partially_received: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  partially_billed: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-300',
  open: 'bg-blue-50 text-blue-700 border-blue-200',
  compared: 'bg-violet-50 text-violet-700 border-violet-200',
  awarded: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending_promotion: 'bg-amber-100 text-amber-800 border-amber-300',
  pending_master: 'bg-amber-100 text-amber-800 border-amber-300',
  disqualified: 'bg-rose-50 text-rose-700 border-rose-200',
  promoted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  mapped_existing: 'bg-teal-50 text-teal-700 border-teal-200',
  non_stock: 'bg-purple-50 text-purple-700 border-purple-200',
  catalog: 'bg-slate-50 text-slate-600 border-slate-200',
  service_catalog: 'bg-teal-50 text-teal-800 border-teal-200',
  '3-Way Matched': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Service PO Matched': 'bg-teal-50 text-teal-800 border-teal-200',
  'Variance Flagged': 'bg-rose-50 text-rose-700 border-rose-200',
};

export const STATUS_LABELS = {
  draft: 'Draft',
  pending: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  partially_ordered: 'Partially Ordered',
  fully_ordered: 'Fully Ordered',
  partially_received: 'Partially Received',
  partially_billed: 'Partially Billed',
  closed: 'Closed',
  open: 'Open',
  compared: 'Quotes Entered',
  awarded: 'Awarded',
  pending_promotion: 'Pending Master Promotion',
  pending_master: 'Pending Vendor Master',
  disqualified: 'Disqualified (KYC)',
  promoted: 'Promoted to Master',
  mapped_existing: 'Mapped to Existing SKU',
  non_stock: 'Non-Stock Expense',
  catalog: 'Catalog Master',
  service_catalog: 'Service Master',
};
