import { useState } from 'react';
import { Sparkles, CheckCircle2 } from 'lucide-react';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import PromoteMaterialModal from '../../components/PromoteMaterialModal';
import { useErp } from '../../context/ErpContext';
import { getProvisionalQueue } from '../../services/repositories/masterRepo';

export default function ProvisionalQueuePage() {
  const { db } = useErp();
  const [selected, setSelected] = useState(null);
  const queue = getProvisionalQueue();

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
      title="Unlisted Material — Master Promotion Queue"
      subtitle="Unlisted materials requested on PRs and quoted on RFQs must be added to SPIND Material Master (or mapped to an existing SKU) before creating a Purchase Order"
    >
      <DataTable
        columns={columns}
        data={queue}
        searchPlaceholder="Search provisional code, material name, PR, or PO..."
      />

      {selected && (
        <PromoteMaterialModal
          provisionalItem={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </Layout>
  );
}
