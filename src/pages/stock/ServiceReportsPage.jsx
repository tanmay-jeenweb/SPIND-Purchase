import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileBarChart2,
  CalendarClock,
  Cpu,
  Timer,
  RefreshCw,
  Cog,
  AlertTriangle,
  Eye,
  X,
  Printer,
  Wrench,
  Receipt,
} from 'lucide-react';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import { useErp } from '../../context/ErpContext';
import { getServicePoFullReport, getServiceReportsData } from '../../services/repositories/serviceLogRepo';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function ServiceReportsPage() {
  useErp();
  const navigate = useNavigate();
  const data = getServiceReportsData();

  const [tab, setTab] = useState('register'); // 'register' | 'amc' | 'assets' | 'onetime'
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [partsOnly, setPartsOnly] = useState(false);
  const [viewPoId, setViewPoId] = useState(null);

  const viewReport = viewPoId ? getServicePoFullReport(viewPoId) : null;

  const filteredRegister = useMemo(() => {
    return data.registerRows.filter((r) => {
      if (typeFilter !== 'ALL' && !r.service_types.includes(typeFilter)) return false;
      if (partsOnly && !r.parts_changed) return false;
      return true;
    });
  }, [data.registerRows, typeFilter, partsOnly]);

  const registerColumns = [
    {
      key: 'po_number',
      label: 'Service PO',
      minWidth: '140px',
      render: (r) => (
        <div>
          <div className="font-mono font-bold text-xs text-[#043464]">{r.po_number}</div>
          <div className="text-[11px] text-slate-500">{formatDate(r.po_date)}</div>
        </div>
      ),
    },
    {
      key: 'service_names',
      label: 'Service, Type & Asset',
      minWidth: '230px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800 text-xs">{r.service_names}</div>
          <div className="text-[11px] text-teal-700 font-medium">
            {r.service_types.join(', ') || 'Service'} • {r.asset_names}
          </div>
          {r.contract_start_date && (
            <div className="text-[10px] text-slate-500">
              {formatDate(r.contract_start_date)} → {formatDate(r.contract_end_date)}
              {r.amc_services_left !== null && (
                <span className="ml-1.5 font-bold text-teal-800">
                  ({r.amc_services_left} of {r.amc_scheduled_count} left)
                </span>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'vendor_name',
      label: 'Vendor',
      minWidth: '160px',
      render: (r) => <span className="text-xs font-medium text-slate-800">{r.vendor_name}</span>,
    },
    {
      key: 'parts_changed',
      label: 'Visits & Parts',
      minWidth: '140px',
      render: (r) => (
        <div className="text-xs space-y-1">
          <div>{r.logs_count} log(s) • {r.invoices_count} bill(s)</div>
          {r.parts_changed ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
              <Cog className="w-3 h-3" /> {r.parts_count} Part(s) Changed
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">No spares</span>
          )}
        </div>
      ),
    },
    {
      key: 'po_taxable',
      label: 'Fee / Extra Spares / Billed',
      minWidth: '180px',
      align: 'right',
      render: (r) => (
        <div className="text-xs tabular-nums">
          <div className="font-bold text-[#043464]">{formatCurrency(r.po_taxable)}</div>
          {r.extra_spares > 0 && <div className="text-rose-700">+{formatCurrency(r.extra_spares)} spares</div>}
          <div className="text-emerald-700">Billed: {formatCurrency(r.billed_amount)}</div>
        </div>
      ),
    },
    {
      key: 'effective_status',
      label: 'Status',
      minWidth: '130px',
      render: (r) => <StatusBadge status={r.effective_status} />,
    },
    {
      key: 'actions',
      label: 'Action',
      minWidth: '95px',
      render: (r) => (
        <button
          type="button"
          onClick={() => setViewPoId(r.po_id)}
          className="px-2.5 py-1 rounded-lg border border-[#043464]/30 text-[#043464] hover:bg-[#043464] hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
        >
          <Eye className="w-3.5 h-3.5" /> View
        </button>
      ),
    },
  ];

  const amcColumns = [
    {
      key: 'po_number',
      label: 'AMC PO & Contract',
      minWidth: '210px',
      render: (r) => (
        <div>
          <div className="font-mono font-bold text-xs text-[#043464]">{r.po_number}</div>
          <div className="font-semibold text-slate-800 text-xs">{r.service_name}</div>
          <div className="text-[11px] text-teal-700">{r.asset_name}</div>
        </div>
      ),
    },
    {
      key: 'vendor_name',
      label: 'Vendor & Coverage',
      minWidth: '170px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-800">{r.vendor_name}</div>
          <div className="text-slate-500">
            {r.visit_frequency} • {r.spares_included ? 'Comprehensive (Spares Incl.)' : 'Labour Only'}
          </div>
        </div>
      ),
    },
    {
      key: 'contract_end_date',
      label: 'Contract Period',
      minWidth: '170px',
      render: (r) => (
        <div className="text-xs">
          <div>{formatDate(r.contract_start_date)} → {formatDate(r.contract_end_date)}</div>
          {r.days_remaining !== null && (
            <span
              className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                r.is_expired
                  ? 'bg-rose-100 text-rose-800'
                  : r.is_expiring_soon
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {r.is_expired ? `Expired (${Math.abs(r.days_remaining)}d ago)` : `${r.days_remaining} days left`}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'completed_preventive',
      label: 'Visit Progress',
      minWidth: '170px',
      render: (r) => (
        <div className="text-xs space-y-0.5">
          <div className="font-bold text-slate-800">
            {r.completed_preventive} / {r.scheduled_count} Preventive Done
          </div>
          {r.breakdown_count > 0 && <div className="text-amber-700">{r.breakdown_count} Breakdown Call(s)</div>}
          {r.overdue_count > 0 && <div className="text-rose-600 font-semibold">{r.overdue_count} Overdue</div>}
          {r.next_due_date && <div className="text-slate-500">Next Due: {formatDate(r.next_due_date)}</div>}
        </div>
      ),
    },
    {
      key: 'services_left',
      label: 'Services Left',
      minWidth: '125px',
      align: 'center',
      render: (r) =>
        r.scheduled_count === 0 ? (
          <span className="text-xs text-slate-500">On-Demand</span>
        ) : (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-extrabold border ${
              r.services_left === 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : r.overdue_count > 0
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-teal-50 text-teal-800 border-teal-200'
            }`}
          >
            {r.services_left === 0 ? '0 left (Done)' : `${r.services_left} left`}
          </span>
        ),
    },
    {
      key: 'billed_amount',
      label: 'Billed / Pending',
      minWidth: '140px',
      align: 'right',
      render: (r) => (
        <div className="text-xs tabular-nums">
          <div className="font-bold text-emerald-700">{formatCurrency(r.billed_amount)}</div>
          <div className="text-slate-500">Bal: {formatCurrency(r.pending_amount)}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '240px',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setViewPoId(r.po_id)}
            className="px-2.5 py-1 rounded-lg border border-[#043464]/30 text-[#043464] hover:bg-[#043464] hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
          >
            <Eye className="w-3.5 h-3.5" /> View
          </button>
          <button
            type="button"
            onClick={() => navigate(`/purchase/service-execution?poId=${r.po_id}`)}
            className="px-2.5 py-1 rounded-lg border border-teal-600 text-teal-700 hover:bg-teal-50 text-xs font-semibold cursor-pointer"
          >
            Log Visit
          </button>
          <button
            type="button"
            onClick={() => navigate('/purchase/requisitions/new?category=service')}
            className="px-2.5 py-1 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" /> Renew
          </button>
        </div>
      ),
    },
  ];

  const oneTimeColumns = [
    {
      key: 'po_number',
      label: 'Service PO / PR',
      minWidth: '140px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-mono font-bold text-[#043464]">{r.po_number}</div>
          <div className="font-mono text-slate-500">PR: {r.pr_number}</div>
        </div>
      ),
    },
    {
      key: 'service_name',
      label: 'Service & Asset',
      minWidth: '220px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-800">{r.service_name}</div>
          <div className="text-teal-700">{r.service_type} • {r.asset_name}</div>
        </div>
      ),
    },
    {
      key: 'vendor_name',
      label: 'Vendor',
      minWidth: '150px',
      render: (r) => <span className="text-xs">{r.vendor_name}</span>,
    },
    {
      key: 'turnaround_days',
      label: 'Turnaround / Warranty',
      minWidth: '160px',
      render: (r) => (
        <div className="text-xs">
          <div>{r.completed_date ? `Done: ${formatDate(r.completed_date)}` : 'Pending Execution'}</div>
          {r.turnaround_days !== null && (
            <div className="text-slate-500">Resolution: <strong>{r.turnaround_days} day(s)</strong></div>
          )}
          {r.warranty_expiry && <div className="text-emerald-700">Warranty till {formatDate(r.warranty_expiry)}</div>}
        </div>
      ),
    },
    {
      key: 'service_fee',
      label: 'Fee & Spares',
      minWidth: '140px',
      align: 'right',
      render: (r) => (
        <div className="text-xs tabular-nums">
          <div className="font-bold text-[#043464]">{formatCurrency(r.service_fee)}</div>
          {r.extra_spares > 0 && <div className="text-rose-700">+{formatCurrency(r.extra_spares)} spares</div>}
          {r.parts_count > 0 && <div className="text-amber-700">{r.parts_count} part(s)</div>}
        </div>
      ),
    },
    {
      key: 'effective_status',
      label: 'Status',
      minWidth: '120px',
      render: (r) => <StatusBadge status={r.effective_status} />,
    },
    {
      key: 'actions',
      label: 'Action',
      minWidth: '95px',
      render: (r) => (
        <button
          type="button"
          onClick={() => setViewPoId(r.po_id)}
          className="px-2.5 py-1 rounded-lg border border-[#043464]/30 text-[#043464] hover:bg-[#043464] hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
        >
          <Eye className="w-3.5 h-3.5" /> View
        </button>
      ),
    },
  ];

  return (
    <Layout
      title="Service Reports — AMC, One-Time & Spare Parts History"
      subtitle="Analyze One-Time repairs, AMC visit schedules & renewals, extra spares spend, and asset-wise replaced part warranties"
    >
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-bold uppercase text-teal-700">Active AMCs</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{data.kpis.activeAmcs}</div>
          <div className="text-[11px] text-teal-800 font-semibold mt-1">
            {data.kpis.totalAmcServicesLeft} scheduled service(s) left
          </div>
          {data.kpis.expiringAmcs > 0 && (
            <div className="text-[11px] text-amber-700 mt-0.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> {data.kpis.expiringAmcs} expiring in 30d
            </div>
          )}
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-bold uppercase text-sky-700">One-Time / Other Jobs</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{data.kpis.oneTimeJobs}</div>
          <div className="text-[11px] text-slate-500 mt-1">Repairs &amp; calibrations</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-bold uppercase text-amber-700">Jobs With Parts Changed</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{data.kpis.logsWithParts}</div>
          <div className="text-[11px] text-slate-500 mt-1">Tracked with warranty</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-bold uppercase text-[#043464]">Total Service Fee (PO)</div>
          <div className="text-xl font-extrabold text-[#043464] mt-1 tabular-nums">{formatCurrency(data.kpis.totalServiceSpend)}</div>
          <div className="text-[11px] text-slate-500 mt-1">Contracted taxable value</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-bold uppercase text-rose-700">Extra Spares Spend</div>
          <div className="text-xl font-extrabold text-rose-700 mt-1 tabular-nums">{formatCurrency(data.kpis.totalExtraSparesSpend)}</div>
          <div className="text-[11px] text-slate-500 mt-1">Vendor extra chargeable</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'register', label: '1. Service Register (All)', icon: FileBarChart2 },
            { id: 'amc', label: `2. AMC Tracker (${data.amcTrackerRows.length})`, icon: CalendarClock },
            { id: 'onetime', label: `3. One-Time & Turnaround (${data.oneTimeSlaRows.length})`, icon: Timer },
            { id: 'assets', label: `4. Asset & Spare Parts History (${data.assetHistoryRows.length})`, icon: Cpu },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                  tab === t.id ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'register' && (
          <div className="flex flex-wrap items-center gap-2">
            {['ALL', 'One-Time', 'AMC', 'Rate Contract', 'Installation / Calibration'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTypeFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  typeFilter === st ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {st === 'ALL' ? 'All Types' : st}
              </button>
            ))}
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg cursor-pointer">
              <input type="checkbox" checked={partsOnly} onChange={(e) => setPartsOnly(e.target.checked)} />
              Parts Changed Only
            </label>
          </div>
        )}
      </div>

      {tab === 'register' && (
        <DataTable columns={registerColumns} data={filteredRegister} searchPlaceholder="Search PO, service, asset, vendor..." />
      )}

      {tab === 'amc' && (
        <DataTable columns={amcColumns} data={data.amcTrackerRows} searchPlaceholder="Search AMC PO, service, asset, vendor..." />
      )}

      {tab === 'onetime' && (
        <DataTable columns={oneTimeColumns} data={data.oneTimeSlaRows} searchPlaceholder="Search One-Time PO, PR, asset, vendor..." />
      )}

      {tab === 'assets' && (
        <div className="space-y-4">
          {data.assetHistoryRows.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
              No asset service records yet. Raise and approve a Service PO tagged with an Asset (e.g. Washing Machine) to view its maintenance &amp; spare parts ledger.
            </div>
          ) : (
            data.assetHistoryRows.map((asset) => (
              <div key={asset.asset_key} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-[#043464] text-sm flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-teal-700" /> {asset.asset_name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {asset.amc_count} AMC(s) • {asset.one_time_count} One-Time Job(s) • {asset.logs_count} Execution Log(s)
                      {asset.last_service_date && ` • Last Serviced: ${formatDate(asset.last_service_date)}`}
                    </div>
                  </div>
                  <div className="text-right text-xs tabular-nums">
                    <div className="font-bold text-[#043464] text-sm">
                      Total Spend: {formatCurrency(asset.service_spend + asset.extra_spares_spend)}
                    </div>
                    <div className="text-slate-500">
                      Service: {formatCurrency(asset.service_spend)} • Extra Spares: {formatCurrency(asset.extra_spares_spend)}
                    </div>
                  </div>
                </div>
                <div className="p-4">
                  {asset.parts_history.length === 0 ? (
                    <div className="text-xs text-slate-400 italic">No spare parts replaced for this asset yet.</div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 text-slate-700 uppercase">
                          <tr>
                            <th className="px-3 py-2">Log / Date</th>
                            <th className="px-3 py-2">Spare Part Replaced</th>
                            <th className="px-3 py-2">Source</th>
                            <th className="px-3 py-2">Part Warranty</th>
                            <th className="px-3 py-2">Old Part / Note</th>
                            <th className="px-3 py-2 text-right">Extra Cost</th>
                            <th className="px-3 py-2 text-right">Report</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {asset.parts_history.map((pt, i) => (
                            <tr key={`${pt.log_number}-${i}`}>
                              <td className="px-3 py-2">
                                <div className="font-mono font-bold text-[#043464]">{pt.log_number}</div>
                                <div className="text-slate-500">{formatDate(pt.service_date)} ({pt.po_number})</div>
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-800">{pt.part_name}</td>
                              <td className="px-3 py-2">
                                {pt.part_source === 'vendor_included' && 'Vendor Included'}
                                {pt.part_source === 'vendor_extra' && <span className="text-rose-700 font-semibold">Vendor Extra</span>}
                                {pt.part_source === 'company_store' && (
                                  <span className="text-indigo-700 font-semibold">
                                    Store ({pt.internal_batch_number} • {pt.store_qty} {pt.store_unit})
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                {pt.warranty_expiry ? (
                                  <span className="text-emerald-700 font-semibold">Till {formatDate(pt.warranty_expiry)}</span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="px-3 py-2 text-slate-500">{pt.old_part_note || '—'}</td>
                              <td className="px-3 py-2 text-right font-bold tabular-nums">
                                {pt.extra_cost > 0 ? formatCurrency(pt.extra_cost) : '₹ 0.00'}
                              </td>
                              <td className="px-3 py-2 text-right">
                                {pt.po_id && (
                                  <button
                                    type="button"
                                    onClick={() => setViewPoId(pt.po_id)}
                                    className="px-2 py-1 rounded border border-[#043464]/30 text-[#043464] hover:bg-[#043464] hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" /> View
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Full Service Report Modal */}
      {viewReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] overflow-y-auto print-sheet">
            <div className="no-print sticky top-0 z-10 px-6 py-4 bg-[#043464] text-white flex flex-wrap items-center justify-between gap-3 rounded-t-2xl">
              <div>
                <div className="text-xs text-indigo-200 uppercase font-semibold">
                  Complete Service Report • {viewReport.isAmc ? 'AMC Contract' : 'One-Time / Standard Service'}
                </div>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  {viewReport.po.po_number} — {viewReport.po.name}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setViewPoId(null)}
                  className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 text-sm">
              {/* 1. Order, Vendor & Contract Header */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Service Order &amp; Traceability</div>
                  <div>PO No.: <strong className="font-mono text-[#043464]">{viewReport.po.po_number}</strong> (Rev #{viewReport.po.revision_no || 0})</div>
                  <div>PO Date: <strong>{formatDate(viewReport.po.po_date)}</strong></div>
                  <div>Status: <span className="inline-block ml-1"><StatusBadge status={viewReport.po.effective_status} /></span></div>
                  <div>Source PR: <strong className="font-mono">{viewReport.linkedPrs.map((p) => p.pr_number).join(', ') || 'Direct Service PO'}</strong></div>
                  {viewReport.linkedRfq && (
                    <div>Source RFQ: <strong className="font-mono">{viewReport.linkedRfq.rfq_number}</strong></div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Service Vendor</div>
                  <div className="font-bold text-slate-900 text-sm">{viewReport.po.name}</div>
                  {viewReport.po.gstin && <div>GSTIN: <strong className="font-mono">{viewReport.po.gstin}</strong></div>}
                  <div>State: <strong>{viewReport.po.state || viewReport.vendor?.state || '—'}</strong></div>
                  <div>Payment Terms: <strong>{viewReport.po.payment_terms || 'Standard'}</strong></div>
                  {viewReport.vendor?.contact_phone && (
                    <div>Contact: {viewReport.vendor.contact_name} ({viewReport.vendor.contact_phone})</div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Contract &amp; Billing Summary</div>
                  <div>Billing Schedule: <strong>{viewReport.po.billing_schedule || 'On Completion'}</strong></div>
                  {viewReport.contractStart && (
                    <div>
                      Period: <strong>{formatDate(viewReport.contractStart)} → {formatDate(viewReport.contractEnd)}</strong>
                    </div>
                  )}
                  {viewReport.daysRemaining !== null && (
                    <div>
                      Remaining Days:{' '}
                      <strong className={viewReport.daysRemaining < 0 ? 'text-rose-700' : 'text-teal-800'}>
                        {viewReport.daysRemaining < 0 ? `Expired (${Math.abs(viewReport.daysRemaining)}d ago)` : `${viewReport.daysRemaining} days`}
                      </strong>
                    </div>
                  )}
                  {viewReport.isAmc && (
                    <div>
                      AMC Services Left: <strong className="text-teal-800">{viewReport.servicesLeft} of {viewReport.amcSchedule.length}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Financial Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-slate-500 font-semibold">PO Service Fee (Taxable)</div>
                  <div className="text-base font-extrabold text-[#043464] mt-0.5 tabular-nums">{formatCurrency(viewReport.summary.poTaxable)}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-slate-500 font-semibold">PO Total (incl. GST)</div>
                  <div className="text-base font-extrabold text-slate-800 mt-0.5 tabular-nums">{formatCurrency(viewReport.summary.poGrandTotal)}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-slate-500 font-semibold">Extra Spares Logged</div>
                  <div className="text-base font-extrabold text-rose-700 mt-0.5 tabular-nums">{formatCurrency(viewReport.summary.extraSparesTotal)}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-slate-500 font-semibold">Billed (Taxable / Incl. GST)</div>
                  <div className="text-base font-extrabold text-emerald-700 mt-0.5 tabular-nums">{formatCurrency(viewReport.summary.billedTaxable)}</div>
                  <div className="text-[10px] text-slate-500">Total Inv: {formatCurrency(viewReport.summary.totalInvoicedInclGst)}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-slate-500 font-semibold">Pending PO Balance</div>
                  <div className="text-base font-extrabold text-teal-800 mt-0.5 tabular-nums">{formatCurrency(viewReport.summary.pendingTaxable)}</div>
                </div>
              </div>

              {/* 3. Services & Assets Scope */}
              <div>
                <h4 className="font-bold text-[#043464] text-xs uppercase tracking-wider mb-2">
                  Services &amp; Assets Covered ({viewReport.po.items.length})
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 uppercase">
                      <tr>
                        <th className="px-3 py-2">Service Name &amp; Asset</th>
                        <th className="px-3 py-2">Type &amp; Coverage</th>
                        <th className="px-3 py-2">SAC</th>
                        <th className="px-3 py-2 text-right">Service Fee</th>
                        <th className="px-3 py-2 text-right">GST</th>
                        <th className="px-3 py-2 text-right">Total</th>
                        <th className="px-3 py-2 text-right">Pending Bal.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewReport.po.items.map((it) => (
                        <tr key={it.id}>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-800">{it.material_name}</div>
                            {it.asset_name && <div className="text-teal-700 font-medium">Asset: {it.asset_name}</div>}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold">{it.service_type || 'Service'}</div>
                            <div className="text-slate-500">
                              {it.visit_frequency || 'One-Time'} • {it.spares_included ? 'Spares Included' : 'Labour Only'}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono">{it.sac_code || it.hsn_code || '—'}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(it.taxable_amount)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {formatCurrency(Number(it.cgst_amount || 0) + Number(it.sgst_amount || 0) + Number(it.igst_amount || 0))}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold tabular-nums">{formatCurrency(it.total_amount)}</td>
                          <td className="px-3 py-2.5 text-right font-bold text-teal-800 tabular-nums">{formatCurrency(it.pending_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 4. AMC Visit Schedule (if AMC) */}
              {viewReport.isAmc && viewReport.amcSchedule.length > 0 && (
                <div>
                  <h4 className="font-bold text-[#043464] text-xs uppercase tracking-wider mb-2">
                    AMC Preventive Visit Schedule ({viewReport.completedPreventive} Done / {viewReport.servicesLeft} Left)
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    {viewReport.amcSchedule.map((slot) => (
                      <div
                        key={slot.slot_index}
                        className={`p-3 rounded-xl border ${
                          slot.status === 'Completed'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : slot.status === 'Overdue'
                              ? 'bg-rose-50 border-rose-200 text-rose-900'
                              : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between">
                          <span>{slot.label}</span>
                          <span className="text-[10px] uppercase">{slot.status}</span>
                        </div>
                        <div className="text-[11px] mt-1">Due: {formatDate(slot.due_date)}</div>
                        {slot.completed_date && (
                          <div className="text-[11px] font-semibold mt-0.5">
                            Done: {formatDate(slot.completed_date)} ({slot.log_number})
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 5. Service Execution Logs & Spare Parts Changed */}
              <div>
                <h4 className="font-bold text-[#043464] text-xs uppercase tracking-wider mb-2">
                  Service Execution Logs &amp; Spare Parts Replaced ({viewReport.logs.length})
                </h4>
                {viewReport.logs.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
                    No service execution logs recorded yet for this Service PO.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {viewReport.logs.map((lg) => (
                      <div key={lg.id} className="border border-slate-200 rounded-xl p-4 bg-white space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#043464]">{lg.log_number}</span>
                            <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-semibold">
                              {lg.log_type} {lg.visit_label ? `(${lg.visit_label})` : ''}
                            </span>
                            <span className="text-slate-600">{formatDate(lg.service_date)}</span>
                            <span className="text-slate-500">• Tech: <strong>{lg.technician_name}</strong></span>
                            {lg.job_sheet_no && <span className="font-mono text-slate-500">• JS: {lg.job_sheet_no}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full font-semibold ${lg.machine_status === 'Working' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                              {lg.machine_status}
                            </span>
                            {lg.verified_by && <span className="text-slate-500">Sign-off: <strong>{lg.verified_by}</strong></span>}
                          </div>
                        </div>

                        <div className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                          <strong>Work Performed:</strong> {lg.work_summary}
                          {lg.warranty_expiry && (
                            <span className="ml-2 text-emerald-700 font-semibold">• Service Warranty till {formatDate(lg.warranty_expiry)}</span>
                          )}
                        </div>

                        {lg.parts_changed && lg.parts_replaced?.length > 0 && (
                          <div className="overflow-x-auto border border-amber-200 rounded-lg">
                            <table className="w-full text-left text-[11px]">
                              <thead className="bg-amber-50 text-amber-950 uppercase">
                                <tr>
                                  <th className="px-2.5 py-1.5">Spare Part Replaced</th>
                                  <th className="px-2.5 py-1.5">Source</th>
                                  <th className="px-2.5 py-1.5">Part Warranty</th>
                                  <th className="px-2.5 py-1.5">Old Part / Note</th>
                                  <th className="px-2.5 py-1.5 text-right">Extra Cost</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-amber-100">
                                {lg.parts_replaced.map((pt) => (
                                  <tr key={pt.id}>
                                    <td className="px-2.5 py-1.5 font-semibold text-slate-800">{pt.part_name}</td>
                                    <td className="px-2.5 py-1.5">
                                      {pt.part_source === 'vendor_included' && 'Vendor Included'}
                                      {pt.part_source === 'vendor_extra' && <span className="text-rose-700 font-semibold">Vendor Extra</span>}
                                      {pt.part_source === 'company_store' && (
                                        <span className="text-indigo-700 font-semibold">
                                          Company Store ({pt.internal_batch_number} • {pt.store_qty} {pt.store_unit})
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-2.5 py-1.5">
                                      {pt.warranty_expiry ? `Till ${formatDate(pt.warranty_expiry)}` : '—'}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-slate-500">{pt.old_part_note || '—'}</td>
                                    <td className="px-2.5 py-1.5 text-right font-bold tabular-nums">
                                      {pt.extra_cost > 0 ? formatCurrency(pt.extra_cost) : '₹ 0.00'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 6. Vendor Bills / Invoices (No GRN) */}
              <div>
                <h4 className="font-bold text-[#043464] text-xs uppercase tracking-wider mb-2">
                  Vendor Bills Posted — No GRN ({viewReport.invoices.length})
                </h4>
                {viewReport.invoices.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
                    No vendor invoices posted yet for this Service PO.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 uppercase">
                        <tr>
                          <th className="px-3 py-2">Bill No.</th>
                          <th className="px-3 py-2">Vendor Invoice</th>
                          <th className="px-3 py-2">Linked Log / Visit</th>
                          <th className="px-3 py-2 text-right">Extra Spares</th>
                          <th className="px-3 py-2 text-right">Total (incl. GST)</th>
                          <th className="px-3 py-2">Match Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewReport.invoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="px-3 py-2 font-mono font-bold text-[#043464]">{inv.bill_number}</td>
                            <td className="px-3 py-2">
                              <div className="font-semibold">{inv.vendor_invoice_no}</div>
                              <div className="text-slate-500">{formatDate(inv.invoice_date)}</div>
                            </td>
                            <td className="px-3 py-2">
                              <div>{inv.service_log_number || 'Direct Bill'} {inv.visit_number ? `• ${inv.visit_number}` : ''}</div>
                              {inv.job_sheet_no && <div className="text-slate-500 font-mono">JS: {inv.job_sheet_no}</div>}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {inv.extra_spares_amount > 0 ? formatCurrency(inv.extra_spares_amount) : '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums">{formatCurrency(inv.total_amount)}</td>
                            <td className="px-3 py-2"><StatusBadge status={inv.match_status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="no-print pt-3 border-t border-slate-200 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = viewReport.po.id;
                    setViewPoId(null);
                    navigate(`/purchase/service-execution?poId=${id}`);
                  }}
                  className="px-4 py-2 rounded-lg border border-teal-600 text-teal-700 hover:bg-teal-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" /> Log Service / Visit
                </button>
                {viewReport.summary.pendingTaxable > 0.01 && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = viewReport.po.id;
                      setViewPoId(null);
                      navigate(`/stock/invoices?poId=${id}`);
                    }}
                    className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" /> Bill Service PO
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewPoId(null)}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
