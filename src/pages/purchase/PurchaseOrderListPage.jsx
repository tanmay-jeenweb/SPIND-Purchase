import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Eye, Edit3, Trash2, PackageCheck, GitBranch, Printer, X } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import PromoteMaterialModal from '../../components/PromoteMaterialModal';
import { useErp } from '../../context/ErpContext';
import { getAllPOs, deletePO } from '../../services/repositories/poRepo';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function PurchaseOrderListPage() {
  const { db } = useErp();
  const navigate = useNavigate();
  const [viewPo, setViewPo] = useState(null);
  const [promoteLine, setPromoteLine] = useState(null);

  const pos = getAllPOs();
  const org = db.settings?.organization || {};

  const columns = [
    {
      key: 'po_number',
      label: 'PO Number',
      minWidth: '150px',
      render: (row) => (
        <div>
          <button
            type="button"
            onClick={() => setViewPo(row)}
            className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-[#043464]/10 text-[#043464] hover:bg-[#043464]/20 cursor-pointer"
          >
            {row.po_number}
          </button>
          {row.po_category === 'service' && (
            <div className="mt-1">
              <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">
                SERVICE PO
              </span>
            </div>
          )}
          {row.revision_no > 0 && (
            <div className="text-[11px] text-slate-500 mt-0.5">Rev #{row.revision_no}</div>
          )}
        </div>
      ),
    },
    {
      key: 'name',
      label: 'Vendor & State',
      minWidth: '190px',
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-800">{row.name}</div>
          <div className="text-xs text-slate-500">{row.state || '—'} • {formatDate(row.po_date)}</div>
        </div>
      ),
    },
    {
      key: 'pr_numbers',
      label: 'Source PR / Mode',
      minWidth: '160px',
      render: (row) => (
        <div className="text-xs space-y-0.5">
          {row.pr_numbers?.length ? (
            <span className="font-mono font-semibold text-[#043464]">{row.pr_numbers.join(', ')}</span>
          ) : (
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">Direct PO</span>
          )}
          {row.purchase_type && <div className="text-slate-500">{row.purchase_type}</div>}
        </div>
      ),
    },
    {
      key: 'total_amount',
      label: 'Total Amount',
      minWidth: '130px',
      align: 'right',
      render: (row) => <span className="font-bold text-slate-800 tabular-nums">{formatCurrency(row.total_amount)}</span>,
    },
    {
      key: 'effective_status',
      label: 'Status',
      minWidth: '175px',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={row.effective_status} />
          {row.pending_promotion_count > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
              {row.pending_promotion_count} Pending Master Promo
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      minWidth: '220px',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewPo(row)}
            title="View / Print PO"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          {row.effective_status !== 'closed' && (
            <button
              type="button"
              onClick={() => navigate(`/purchase/orders/edit/${row.id}`)}
              title="Edit PO"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          {row.effective_status === 'approved' && (
            <button
              type="button"
              onClick={() => navigate(`/purchase/orders/edit/${row.id}?mode=revise`)}
              title="Revise PO (-001)"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-indigo-50 text-[#043464] cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5" />
            </button>
          )}
          {['approved', 'partially_received', 'partially_billed'].includes(row.effective_status) && !row.has_newer_approved_revision && (
            row.po_category === 'service' ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate(`/purchase/service-execution?poId=${row.id}`)}
                  className="px-2.5 py-1 rounded-lg border border-teal-600 text-teal-700 hover:bg-teal-50 text-xs font-semibold cursor-pointer"
                >
                  Log Service / Parts
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/stock/invoices?poId=${row.id}`)}
                  className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <PackageCheck className="w-3 h-3" /> Bill Service PO
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigate(`/store/grn/new?poId=${row.id}`)}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <PackageCheck className="w-3 h-3" /> Receive GRN
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => {
              if (!window.confirm(`Delete ${row.po_number}?`)) return;
              try {
                deletePO(row.id);
                toast.success('PO deleted & PR quantities released');
              } catch (err) {
                toast.error(err.message);
              }
            }}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout
      title="Purchase Orders (PO)"
      subtitle="Generated from Approved PRs / RFQs (or Direct PO) with SPIND GST calculations, revision history, and Pre-GRN Master Promotion visibility"
      actions={
        <Link
          to="/purchase/orders/new"
          className="px-4 py-2 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-sm font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Create Purchase Order
        </Link>
      }
    >
      <DataTable columns={columns} data={pos} searchPlaceholder="Search PO number, vendor, PR number..." />

      {viewPo && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] overflow-y-auto print-sheet">
            <div className="no-print px-6 py-4 bg-[#043464] text-white flex items-center justify-between rounded-t-2xl">
              <h3 className="font-bold">{viewPo.po_number} — Purchase Order Preview</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print A4
                </button>
                <button onClick={() => setViewPo(null)} className="p-1.5 hover:bg-white/15 rounded-lg cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <div className="flex flex-wrap justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-lg font-extrabold text-[#043464]">{org.name}</div>
                  <div className="text-xs text-slate-600 max-w-md">{org.address}</div>
                  <div className="text-xs text-slate-600 mt-1">GSTIN: <strong className="font-mono">{org.gstin}</strong> • State Code: {org.state_code}</div>
                </div>
                <div className="text-right text-xs space-y-1">
                  <div className="text-base font-bold font-mono text-[#043464]">{viewPo.po_number}</div>
                  <div>Date: <strong>{formatDate(viewPo.po_date)}</strong></div>
                  <div>Revision: <strong>{viewPo.revision_no || 0}</strong></div>
                  <div><StatusBadge status={viewPo.effective_status} /></div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500 uppercase font-bold mb-1">Supplier</div>
                  <div className="font-bold text-slate-800 text-sm">{viewPo.name}</div>
                  <div className="text-slate-600">{viewPo.address}</div>
                  <div className="mt-1">GSTIN: <strong className="font-mono">{viewPo.gstin || '—'}</strong> ({viewPo.state} - {viewPo.state_code})</div>
                </div>
                <div className="space-y-1">
                  <div>Source PRs: <strong>{viewPo.pr_numbers?.length ? viewPo.pr_numbers.join(', ') : 'Direct PO'}</strong></div>
                  <div>Purchase Type: <strong>{viewPo.purchase_type || 'Mixed'}</strong></div>
                  <div>Payment Terms: <strong>{viewPo.payment_terms || 'Standard'}</strong></div>
                  <div>Transport: <strong>{viewPo.transportation_mode || '—'}</strong> {viewPo.vehicle_number ? `(${viewPo.vehicle_number})` : ''}</div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">{viewPo.po_category === 'service' ? 'Service & Status' : 'Item & Status'}</th>
                      <th className="px-3 py-2.5">{viewPo.po_category === 'service' ? 'SAC' : 'HSN'}</th>
                      {viewPo.po_category === 'service' ? (
                        <>
                          <th className="px-3 py-2.5">Type</th>
                          <th className="px-3 py-2.5 text-right">Billed (Taxable)</th>
                          <th className="px-3 py-2.5 text-right">Service Fee</th>
                        </>
                      ) : (
                        <>
                          <th className="px-3 py-2.5 text-right">Ordered</th>
                          <th className="px-3 py-2.5 text-right">Recd</th>
                          <th className="px-3 py-2.5 text-right">Rate</th>
                        </>
                      )}
                      <th className="px-3 py-2.5 text-right">Taxable</th>
                      <th className="px-3 py-2.5 text-right">GST</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewPo.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-800">
                            {it.material_name} {it.grade ? `(${it.grade})` : ''}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {it.pr_number && <span className="text-[10px] font-mono text-slate-500">PR: {it.pr_number}</span>}
                            <StatusBadge status={it.promotion_status} />
                            {it.promotion_status === 'pending_promotion' && (
                              <button
                                type="button"
                                onClick={() => setPromoteLine(it)}
                                className="no-print px-2 py-0.5 rounded bg-[#043464] text-white text-[10px] font-semibold cursor-pointer"
                              >
                                Promote Now
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono">{it.sac_code || it.hsn_code || '—'}</td>
                        {viewPo.po_category === 'service' ? (
                          <>
                            <td className="px-3 py-2.5 font-semibold text-teal-800">{it.service_type || 'Service'}</td>
                            <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold tabular-nums">
                              {formatCurrency(it.already_billed_amount || 0)}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-3 py-2.5 text-right font-semibold">{it.quantity} {it.unit}</td>
                            <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold">{it.already_received || 0}</td>
                          </>
                        )}
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(it.rate)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(it.taxable_amount)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {formatCurrency(Number(it.cgst_amount || 0) + Number(it.sgst_amount || 0) + Number(it.igst_amount || 0))}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums">{formatCurrency(it.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-between items-start gap-4">
                <div className="text-xs text-slate-600 max-w-lg whitespace-pre-line">
                  {viewPo.tc_description && (
                    <>
                      <strong className="text-slate-800">Terms &amp; Conditions:</strong>
                      <div className="mt-1">{viewPo.tc_description}</div>
                    </>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Grand Total</div>
                  <div className="text-xl font-extrabold text-[#043464] tabular-nums">{formatCurrency(viewPo.total_amount)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {promoteLine && (
        <PromoteMaterialModal
          provisionalItem={promoteLine}
          onClose={() => setPromoteLine(null)}
          onSuccess={() => setViewPo(null)}
        />
      )}
    </Layout>
  );
}
