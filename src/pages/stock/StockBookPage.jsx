import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import { useErp } from '../../context/ErpContext';
import { getStockBook } from '../../services/repositories/stockRepo';
import { formatDate } from '../../utils/formatters';

export default function StockBookPage() {
  useErp();
  const entries = getStockBook();

  const columns = [
    {
      key: 'date',
      label: 'Date',
      minWidth: '100px',
      render: (r) => <span className="text-xs font-medium text-slate-700">{formatDate(r.date)}</span>,
    },
    {
      key: 'particular',
      label: 'Particular & Ref',
      minWidth: '170px',
      render: (r) => (
        <div>
          <div className="font-semibold text-xs text-slate-800">{r.particular}</div>
          <div className="font-mono text-[11px] text-indigo-700">{r.ref_number}</div>
        </div>
      ),
    },
    {
      key: 'material_name',
      label: 'Material & Grade',
      minWidth: '200px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.material_name}</div>
          <div className="text-xs text-slate-500">{r.material_type} {r.grade ? `• ${r.grade}` : ''}</div>
        </div>
      ),
    },
    {
      key: 'internal_batch_number',
      label: 'Batch No.',
      minWidth: '140px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-mono font-bold text-[#043464]">{r.internal_batch_number}</div>
          {r.supplier_batch_number && <div className="font-mono text-slate-400">Sup: {r.supplier_batch_number}</div>}
        </div>
      ),
    },
    {
      key: 'party_name',
      label: 'Party / Dept',
      minWidth: '160px',
      render: (r) => <span className="text-xs text-slate-700">{r.party_name || '—'}</span>,
    },
    {
      key: 'in_qty',
      label: 'IN (+)',
      minWidth: '90px',
      align: 'right',
      render: (r) =>
        r.in_qty > 0 ? (
          <span className="font-bold text-emerald-700 tabular-nums">+{r.in_qty} {r.unit}</span>
        ) : '—',
    },
    {
      key: 'out_qty',
      label: 'OUT (-)',
      minWidth: '90px',
      align: 'right',
      render: (r) =>
        r.out_qty > 0 ? (
          <span className="font-bold text-rose-600 tabular-nums">-{r.out_qty} {r.unit}</span>
        ) : '—',
    },
    {
      key: 'balance_quantity',
      label: 'Running Bal',
      minWidth: '110px',
      align: 'right',
      render: (r) => (
        <span className="font-extrabold text-[#043464] tabular-nums">
          {r.balance_quantity} {r.unit}
        </span>
      ),
    },
  ];

  return (
    <Layout
      title="Stock Book Ledger"
      subtitle="Chronological IN / OUT inventory movement ledger across GRN QC approvals, Material Adds, and Material Removals"
    >
      <DataTable columns={columns} data={entries} searchPlaceholder="Search material, batch, particular, party..." />
    </Layout>
  );
}
