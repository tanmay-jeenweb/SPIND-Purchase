import { useState } from 'react';
import { Sparkles, CheckCircle2, Trophy } from 'lucide-react';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import PromoteMaterialModal from '../../components/PromoteMaterialModal';
import PromoteServiceModal from '../../components/PromoteServiceModal';
import PromoteVendorModal from '../../components/PromoteVendorModal';
import { useErp } from '../../context/ErpContext';
import { getProvisionalQueue, getProvisionalServicesQueue, getPendingUnlistedVendorsQueue } from '../../services/repositories/masterRepo';

export default function ProvisionalQueuePage() {
  const { db } = useErp();
  const [selected, setSelected] = useState(null);
  const [selectedService, setSelectedService] = useState(null);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const queue = getProvisionalQueue();
  const serviceQueue = getProvisionalServicesQueue();
  const vendorQueue = getPendingUnlistedVendorsQueue();

  const vendorColumns = [
    {
      key: 'provisional_vendor_code',
      label: 'Temp Code',
      minWidth: '120px',
      render: (r) => (
        <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-200">
          {r.provisional_vendor_code}
        </span>
      ),
    },
    {
      key: 'vendor_name',
      label: 'Unlisted Vendor & Contact',
      minWidth: '220px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800 flex items-center gap-1.5">
            <span>{r.vendor_name}</span>
            {r.is_l1_anywhere && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center gap-0.5">
                <Trophy className="w-3 h-3" /> L1
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">
            {r.contact_name || '—'} • {r.contact_phone || r.contact_email || '—'} ({r.state || '—'})
          </div>
        </div>
      ),
    },
    {
      key: 'rfq_numbers',
      label: 'Linked RFQs',
      minWidth: '150px',
      render: (r) => (
        <span className="font-mono text-xs font-bold text-[#043464]">
          {r.rfq_numbers.join(', ') || '—'}
        </span>
      ),
    },
    {
      key: 'vendor_promotion_status',
      label: 'Master Status',
      minWidth: '160px',
      render: (r) => <StatusBadge status={r.vendor_promotion_status} />,
    },
    {
      key: 'promoted_vendor_id',
      label: 'Official Vendor Master',
      minWidth: '180px',
      render: (r) => {
        if (!r.promoted_vendor_id) return <span className="text-xs text-amber-700 italic">Award locked until registered</span>;
        const v = (db.vendors || []).find((x) => x.id === r.promoted_vendor_id);
        return v ? (
          <span className="text-xs font-semibold text-emerald-700">
            <span className="font-mono">{v.vendor_code}</span> — {v.vendor_name}
          </span>
        ) : '—';
      },
    },
    {
      key: 'actions',
      label: 'Action',
      minWidth: '150px',
      render: (r) =>
        r.vendor_promotion_status === 'pending_master' ? (
          <button
            type="button"
            onClick={() => setSelectedVendor(r)}
            className="px-3 py-1.5 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Register / Map
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-4 h-4" /> Processed
          </span>
        ),
    },
  ];

  const columns = [
    {
      key: 'provisional_code',
      label: 'Provisional Code',
      minWidth: '130px',
      render: (r) => (
        <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-200">
          {r.provisional_code}
        </span>
      ),
    },
    {
      key: 'material_name',
      label: 'Proposed Material Name',
      minWidth: '220px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.material_name}</div>
          <div className="text-xs text-slate-500">
            Type: <strong>{r.material_type || 'Pending Master Config'}</strong> • Unit: {r.unit || 'TBD'} • HSN: {r.hsn_code || 'TBD'}
          </div>
        </div>
      ),
    },
    {
      key: 'pr_numbers',
      label: 'Linked PR / PO',
      minWidth: '180px',
      render: (r) => (
        <div className="text-xs space-y-0.5">
          <div>PR: <strong className="font-mono text-[#043464]">{r.pr_numbers.join(', ') || '—'}</strong></div>
          <div>PO: <strong className="font-mono text-indigo-700">{r.po_numbers.join(', ') || 'Not yet ordered'}</strong></div>
        </div>
      ),
    },
    {
      key: 'promotion_status',
      label: 'Promotion Status',
      minWidth: '170px',
      render: (r) => <StatusBadge status={r.promotion_status} />,
    },
    {
      key: 'promoted_material_id',
      label: 'Official Master SKU',
      minWidth: '180px',
      render: (r) => {
        if (!r.promoted_material_id) return <span className="text-xs text-amber-700 italic">Blocked at GRN until promoted</span>;
        const mat = (db.materials || []).find((m) => m.id === r.promoted_material_id);
        return mat ? (
          <span className="text-xs font-semibold text-emerald-700">
            <span className="font-mono">{mat.material_code}</span> — {mat.material_name}
          </span>
        ) : '—';
      },
    },
    {
      key: 'actions',
      label: 'Action',
      minWidth: '150px',
      render: (r) =>
        r.promotion_status === 'pending_promotion' ? (
          <button
            type="button"
            onClick={() => setSelected(r)}
            className="px-3 py-1.5 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Promote / Map
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-4 h-4" /> Ready for GRN
          </span>
        ),
    },
  ];

  return (
    <Layout
      title="Unlisted Material & Vendor — Master Promotion Queue"
      subtitle="Unlisted materials (PR) and unlisted &quot;Others&quot; bidders (RFQ) awaiting official Master Data registration"
    >
      <div className="space-y-8">
        <div>
          <h2 className="text-sm font-bold text-[#043464] uppercase tracking-wider mb-3">
            1. Unlisted Materials Pending Material Master ({queue.filter((q) => q.promotion_status === 'pending_promotion').length} pending)
          </h2>
          <DataTable
            columns={columns}
            data={queue}
            searchPlaceholder="Search provisional code, material name, PR, or PO..."
          />
        </div>

        <div>
          <h2 className="text-sm font-bold text-[#043464] uppercase tracking-wider mb-3">
            2. Unlisted Services (PSRV) Pending Service Master ({serviceQueue.filter((s) => s.promotion_status === 'pending_promotion').length} pending)
          </h2>
          <DataTable
            columns={[
              {
                key: 'provisional_code',
                label: 'Temp Code',
                minWidth: '120px',
                render: (r) => (
                  <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-teal-100 text-teal-900 border border-teal-200">
                    {r.provisional_code}
                  </span>
                ),
              },
              {
                key: 'service_name',
                label: 'Service Name & Type',
                minWidth: '230px',
                render: (r) => (
                  <div>
                    <div className="font-semibold text-slate-800">{r.service_name}</div>
                    <div className="text-xs text-slate-500">
                      Type: <strong>{r.service_type}</strong> {r.asset_name ? `• Asset: ${r.asset_name}` : ''}
                    </div>
                  </div>
                ),
              },
              {
                key: 'pr_numbers',
                label: 'Linked PR / PO',
                minWidth: '170px',
                render: (r) => (
                  <div className="text-xs space-y-0.5">
                    <div>PR: <strong className="font-mono text-[#043464]">{r.pr_numbers.join(', ') || '—'}</strong></div>
                    <div>PO: <strong className="font-mono text-indigo-700">{r.po_numbers.join(', ') || 'Not yet ordered'}</strong></div>
                  </div>
                ),
              },
              {
                key: 'promotion_status',
                label: 'Promotion Status',
                minWidth: '160px',
                render: (r) => <StatusBadge status={r.promotion_status} />,
              },
              {
                key: 'actions',
                label: 'Action',
                minWidth: '150px',
                render: (r) =>
                  r.promotion_status === 'pending_promotion' ? (
                    <button
                      type="button"
                      onClick={() => setSelectedService(r)}
                      className="px-3 py-1.5 rounded-lg bg-[#043464] hover:bg-[#03274b] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Promote / Map
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" /> Ready for Service PO
                    </span>
                  ),
              },
            ]}
            data={serviceQueue}
            searchPlaceholder="Search PSRV code, service name, or PR..."
          />
        </div>

        <div>
          <h2 className="text-sm font-bold text-[#043464] uppercase tracking-wider mb-3">
            3. Unlisted RFQ Vendors (&quot;Others&quot;) Pending Vendor Master ({vendorQueue.filter((v) => v.vendor_promotion_status === 'pending_master').length} pending)
          </h2>
          <DataTable
            columns={vendorColumns}
            data={vendorQueue}
            searchPlaceholder="Search UVND code, vendor name, or RFQ number..."
          />
        </div>
      </div>

      {selected && (
        <PromoteMaterialModal
          provisionalItem={selected}
          onClose={() => setSelected(null)}
        />
      )}

      {selectedService && (
        <PromoteServiceModal
          provisionalService={selectedService}
          onClose={() => setSelectedService(null)}
        />
      )}

      {selectedVendor && (
        <PromoteVendorModal
          unlistedVendor={selectedVendor}
          onClose={() => setSelectedVendor(null)}
        />
      )}
    </Layout>
  );
}
