import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import Layout from '../../components/Layout';
import DataTable from '../../components/DataTable';
import { useErp } from '../../context/ErpContext';
import { getAllBatches, getStockSummaryByMaterial } from '../../services/repositories/stockRepo';
import { formatDate } from '../../utils/formatters';

export default function StockStatusPage() {
  useErp();
  const [tab, setTab] = useState('material'); // 'material' | 'batch'
  const summary = getStockSummaryByMaterial();
  const batches = getAllBatches();

  const materialCols = [
    {
      key: 'material_code',
      label: 'Code',
      minWidth: '110px',
      render: (r) => <span className="font-mono font-bold text-xs text-[#043464]">{r.material_code}</span>,
    },
    {
      key: 'material_name',
      label: 'Material Name',
      minWidth: '220px',
      render: (r) => <span className="font-semibold text-slate-800">{r.material_name}</span>,
    },
    {
      key: 'material_type',
      label: 'Material Type',
      minWidth: '150px',
      render: (r) => <span className="px-2 py-0.5 rounded bg-indigo-50 text-[#043464] text-xs font-semibold">{r.material_type}</span>,
    },
    {
      key: 'stock_on_hand',
      label: 'Stock On Hand',
      minWidth: '130px',
      align: 'right',
      render: (r) => (
        <span className={`font-bold tabular-nums ${r.is_low_stock ? 'text-rose-600' : 'text-emerald-700'}`}>
          {r.stock_on_hand} {r.unit_name}
        </span>
      ),
    },
    {
      key: 'minimum_quantity',
      label: 'Minimum Qty',
      minWidth: '110px',
      align: 'right',
      render: (r) => <span className="text-slate-600 tabular-nums">{r.minimum_quantity || 0} {r.unit_name}</span>,
    },
    {
      key: 'is_low_stock',
      label: 'Health',
      minWidth: '140px',
      render: (r) =>
        r.is_low_stock ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" /> Low Stock
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" /> Healthy
          </span>
        ),
    },
    {
      key: 'action',
      label: 'Action',
      minWidth: '110px',
      render: (r) => (
        <Link
          to={`/purchase/requisitions/new?materialId=${r.id}`}
          className="px-2.5 py-1 rounded-lg border border-[#043464]/30 text-[#043464] hover:bg-[#043464] hover:text-white text-xs font-semibold"
        >
          Raise PR
        </Link>
      ),
    },
  ];

  const batchCols = [
    {
      key: 'internal_batch_number',
      label: 'Internal Batch',
      minWidth: '150px',
      render: (r) => <span className="font-mono font-bold text-xs text-[#043464]">{r.internal_batch_number}</span>,
    },
    {
      key: 'material_name',
      label: 'Material & Grade',
      minWidth: '210px',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-800">{r.material_name}</div>
          <div className="text-xs text-slate-500">{r.material_type} {r.grade ? `• Grade: ${r.grade}` : ''}</div>
        </div>
      ),
    },
    {
      key: 'source_number',
      label: 'Source & Party',
      minWidth: '170px',
      render: (r) => (
        <div className="text-xs">
          <div className="font-mono font-semibold text-indigo-700">{r.source_number}</div>
          <div className="text-slate-500">{r.party} • {formatDate(r.date)}</div>
        </div>
      ),
    },
    {
      key: 'location_name',
      label: 'Location',
      minWidth: '140px',
      render: (r) => <span className="text-xs text-slate-700">{r.location_name}</span>,
    },
    {
      key: 'total_qty',
      label: 'Received',
      minWidth: '100px',
      align: 'right',
      render: (r) => <span className="tabular-nums">{r.total_qty} {r.unit}</span>,
    },
    {
      key: 'remaining_qty',
      label: 'Remaining',
      minWidth: '110px',
      align: 'right',
      render: (r) => (
        <span className={`font-bold tabular-nums ${r.remaining_qty > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
          {r.remaining_qty} {r.unit}
        </span>
      ),
    },
  ];

  return (
    <Layout
      title="Stock Status (Material & Batchwise)"
      subtitle="Live stock balances aggregated from QC-approved GRNs, Material Adds, and Material Removals"
    >
      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setTab('material')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
            tab === 'material' ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          Material-Wise Stock ({summary.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('batch')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
            tab === 'batch' ? 'bg-[#043464] text-white border-[#043464]' : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          Batchwise Stock ({batches.length})
        </button>
      </div>

      {tab === 'material' ? (
        <DataTable columns={materialCols} data={summary} searchPlaceholder="Search code, material, type..." />
      ) : (
        <DataTable columns={batchCols} data={batches} searchPlaceholder="Search batch number, material, vendor..." />
      )}
    </Layout>
  );
}
