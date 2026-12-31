import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  Database,
  Download,
  Upload,
  RotateCcw,
  Trash2,
  ShieldCheck,
  Boxes,
  FileText,
  Warehouse,
  BarChart3,
  LayoutDashboard,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useErp } from '../context/ErpContext';
import { ROLES } from '../data/seedData';
import {
  clearAllData,
  exportDbJson,
  importDbJson,
  resetToSeedData,
} from '../services/storage/db';

const NAV_GROUPS = [
  {
    id: 'masters',
    label: 'Masters',
    icon: Boxes,
    items: [
      { label: 'Material Master (All Types)', path: '/masters/materials', desc: 'SPIND 8 Material Types, codes & HSN' },
      { label: 'Raw Material Master', path: '/masters/raw-materials', desc: 'RM Grades, groups & ready-for-purchase' },
      { label: 'Service Master & Assets', path: '/masters/services', desc: 'One-Time, AMC, Calibration & Company Machines' },
      { label: 'Provisional Promotion Queue', path: '/masters/provisional-queue', desc: 'Unlisted materials, services & vendors awaiting Master' },
      { label: 'Material Types, Groups & Units', path: '/masters/classifications', desc: 'Material types (FG/RM/SC/PM), groups, RM groups & units' },
      { label: 'Vendor Master', path: '/masters/vendors', desc: 'Suppliers, GSTIN, state code & payment terms' },
      { label: 'Locations, T&C & Settings', path: '/masters/settings', desc: 'Warehouses, T&C templates & batch year' },
    ],
  },
  {
    id: 'purchase',
    label: 'Purchase',
    icon: FileText,
    items: [
      { label: 'Purchase Requisitions (PR)', path: '/purchase/requisitions', desc: 'Raise PRs (Catalog, Provisional, Non-Stock)' },
      { label: 'PR Approvals', path: '/purchase/pr-approval', desc: 'Approve or reject department requisitions' },
      { label: 'RFQ & Quote Comparison', path: '/purchase/rfq', desc: 'Float RFQs, compare L1 quotes & award' },
      { label: 'Purchase Orders (PO)', path: '/purchase/orders', desc: 'Convert PRs/RFQs to PO or create Direct PO' },
      { label: 'PO Approvals', path: '/purchase/po-approval', desc: 'Approve, reject & track PO revisions' },
      { label: 'Service Log & AMC Visits', path: '/purchase/service-execution', desc: 'Log One-Time jobs, AMC visits & spare parts changed (No GRN)' },
    ],
  },
  {
    id: 'store',
    label: 'Store & QC',
    icon: Warehouse,
    items: [
      { label: 'GRN Master', path: '/store/grn', desc: 'Material purchases only: receive Goods POs & batch numbers' },
      { label: 'Quality Control (QC)', path: '/store/qc', desc: 'Inspect GRN & MA material batches (Approve / Reject / Replace)' },
      { label: 'Material Add (Direct)', path: '/store/material-add', desc: 'Non-PO material additions (Job-work / Opening)' },
      { label: 'Material Remove (Issue/Scrap)', path: '/store/material-remove', desc: 'Issue or deduct from active batches' },
    ],
  },
  {
    id: 'reports',
    label: 'Stock & 3-Way Match',
    icon: BarChart3,
    items: [
      { label: 'Stock Status (Material & Batch)', path: '/stock/status', desc: 'On-hand vs Minimum Balance & batch breakdown' },
      { label: 'Stock Book Ledger', path: '/stock/book', desc: 'Complete IN / OUT running balance ledger' },
      { label: 'Vendor Bills & 3-Way Match', path: '/stock/invoices', desc: 'Goods 3-Way Match (PO↔GRN↔Bill) & Direct Service PO Billing (No GRN)' },
      { label: 'Service Reports (AMC / One-Time)', path: '/stock/service-reports', desc: 'AMC tracker, One-Time turnaround & Asset spare parts history' },
    ],
  },
];

export default function Navbar({ title }) {
  const location = useLocation();
  const { db, currentRole, currentRoleId, switchRole } = useErp();
  const [openMenu, setOpenMenu] = useState(null);
  const [showDataModal, setShowDataModal] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (!e.target.closest('[data-nav-dropdown]')) setOpenMenu(null);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  const pendingPrCount = (db.purchase_requisitions || []).filter((p) => p.status === 'pending').length;
  const pendingPoCount = (db.purchase_orders || []).filter((p) => p.status === 'pending').length;
  const pendingPrMatPromoCount = (db.purchase_requisitions || []).reduce(
    (acc, pr) =>
      acc +
      pr.items.filter(
        (i) =>
          (i.item_mode === 'provisional_stock' || i.item_mode === 'provisional_service') &&
          i.promotion_status === 'pending_promotion'
      ).length,
    0
  );
  const pendingRfqAltPromoCount = (db.rfqs || []).reduce(
    (acc, rfq) =>
      acc +
      (rfq.quotes || []).reduce(
        (qAcc, q) =>
          qAcc + (q.line_quotes || []).filter((lq) => lq.is_alternate && !lq.alt_material_id).length,
        0
      ),
    0
  );
  const pendingMaterialPromoCount = pendingPrMatPromoCount + pendingRfqAltPromoCount;
  const pendingVendorPromoCount = (db.rfqs || []).reduce(
    (acc, rfq) => acc + (rfq.quotes || []).filter((q) => q.vendor_mode === 'unlisted_other' && !q.vendor_id && q.vendor_promotion_status === 'pending_master').length,
    0
  );
  const pendingPromoCount = pendingMaterialPromoCount + pendingVendorPromoCount;

  const handleExport = () => {
    const json = exportDbJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spind-purchase-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported localStorage backup JSON');
  };

  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importDbJson(String(reader.result));
        toast.success('Backup restored to localStorage');
        setShowDataModal(false);
      } catch (err) {
        toast.error(err.message);
      }
    };
    reader.readAsText(file);
  };

  return (
    <>
      <header className="no-print sticky top-0 z-40 bg-[#043464] text-white shadow-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-lg bg-white text-[#043464] font-black text-sm flex items-center justify-center shadow-xs">
                SP
              </div>
              <div className="leading-tight">
                <div className="font-bold text-sm tracking-wide">SPIND ERP</div>
                <div className="text-[11px] text-indigo-200 font-medium">Purchase &amp; Store Replica</div>
              </div>
            </Link>

            <nav className="hidden lg:flex items-center gap-1" data-nav-dropdown>
              <Link
                to="/"
                className={`px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition ${
                  location.pathname === '/' ? 'bg-white/20 text-white' : 'text-indigo-100 hover:bg-white/10'
                }`}
              >
                <LayoutDashboard className="w-4 h-4" />
                Dashboard
              </Link>

              {NAV_GROUPS.map((grp) => {
                const Icon = grp.icon;
                const isOpen = openMenu === grp.id;
                const isActive = grp.items.some((it) => location.pathname.startsWith(it.path));
                return (
                  <div key={grp.id} className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu(isOpen ? null : grp.id)}
                      className={`px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition cursor-pointer ${
                        isActive || isOpen ? 'bg-white/20 text-white' : 'text-indigo-100 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {grp.label}
                      {grp.id === 'purchase' && pendingPrCount + pendingPoCount > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-400 text-slate-900">
                          {pendingPrCount + pendingPoCount}
                        </span>
                      )}
                      {grp.id === 'masters' && pendingPromoCount > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-400 text-slate-900">
                          {pendingPromoCount}
                        </span>
                      )}
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isOpen && (
                      <div className="absolute left-0 mt-2 w-80 bg-white text-slate-800 rounded-xl shadow-xl border border-slate-200 py-2 z-50">
                        {grp.items.map((item) => (
                          <Link
                            key={item.path}
                            to={item.path}
                            onClick={() => setOpenMenu(null)}
                            className={`block px-4 py-2.5 hover:bg-slate-50 transition ${
                              location.pathname === item.path ? 'bg-indigo-50/80 border-l-4 border-[#043464]' : ''
                            }`}
                          >
                            <div className="text-sm font-semibold text-[#043464] flex items-center justify-between">
                              <span>{item.label}</span>
                              {item.path === '/masters/provisional-queue' && pendingPromoCount > 0 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                  {pendingPromoCount} pending
                                </span>
                              )}
                              {item.path === '/masters/vendors' && pendingVendorPromoCount > 0 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                  {pendingVendorPromoCount} new
                                </span>
                              )}
                              {item.path === '/purchase/pr-approval' && pendingPrCount > 0 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                  {pendingPrCount}
                                </span>
                              )}
                              {item.path === '/purchase/po-approval' && pendingPoCount > 0 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                  {pendingPoCount}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-lg px-2.5 py-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <select
                value={currentRoleId}
                onChange={(e) => {
                  switchRole(e.target.value);
                  toast.success(`Switched persona to ${ROLES.find((r) => r.id === e.target.value)?.label}`);
                }}
                title="Switch active ERP role persona"
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                {ROLES.map((r) => (
                  <option key={r.id} value={r.id} className="text-slate-900">
                    Role: {r.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowDataModal(true)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
              title="localStorage Data Tools"
            >
              <Database className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Storage</span>
            </button>
          </div>
        </div>

        {/* Sub-header Page Title & Quick Mobile Nav */}
        <div className="bg-[#03274b] border-t border-white/10">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-semibold text-indigo-100 tracking-wide">
              {title || 'SPIND Purchase Module'}
            </div>
            <div className="flex items-center gap-3 text-indigo-200">
              <span>Active Persona: <strong className="text-white">{currentRole.label}</strong></span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline">Persistence: <strong className="text-emerald-300">localStorage</strong></span>
            </div>
          </div>
        </div>
      </header>

      {showDataModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-[#043464] text-white flex items-center justify-between">
              <div className="font-bold flex items-center gap-2">
                <Database className="w-4 h-4" /> LocalStorage Persistence Tools
              </div>
              <button onClick={() => setShowDataModal(false)} className="p-1 hover:bg-white/15 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <p className="text-slate-600 text-xs">
                All SPIND Masters, PRs, RFQs, POs, GRNs, QC logs, and Stock Batches are persisted in browser{' '}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">localStorage</code>.
              </p>

              <button
                type="button"
                onClick={handleExport}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold text-slate-800 flex items-center gap-2.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#043464]" /> Export Complete Backup (.json)
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold text-slate-800 flex items-center gap-2.5 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-emerald-600" /> Import Backup (.json)
              </button>
              <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImport} className="hidden" />

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Reset all data back to the SPIND demo dataset?')) {
                    resetToSeedData();
                    toast.success('Reset to SPIND demo dataset');
                    setShowDataModal(false);
                  }
                }}
                className="w-full px-4 py-2.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 font-semibold text-amber-900 flex items-center gap-2.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-amber-700" /> Reset to SPIND Demo Data
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Clear all transactional and master data? (Keeps system Material Types)')) {
                    clearAllData();
                    toast.success('Cleared workspace data');
                    setShowDataModal(false);
                  }
                }}
                className="w-full px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 font-semibold text-rose-800 flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-rose-600" /> Clear All Records
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
