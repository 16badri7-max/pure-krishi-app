import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Warehouse,
  Plus,
  ThermometerSnowflake,
  MapPin,
  Phone,
  Boxes,
  ArrowLeftRight,
  Edit2,
  Search,
  AlertTriangle,
  PackageCheck,
  ArrowUpRight,
} from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';
import { useAdminAuth } from '../lib/auth';
import { canPerformAdminAction } from '../lib/rbac';
import {
  AdminModal,
  DataCard,
  EmptyState,
  FeedbackBanner,
  KpiCard,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';
import type {
  CustomerOrder,
  InventoryMovement,
  StockSubmission,
  WarehouseInventoryItem,
  WarehouseRecord,
} from '../types/admin';

type WarehouseHubTab = 'all_hubs' | 'cold_storage' | 'ambient' | 'inventory' | 'movements';
const VALID_WAREHOUSE_TABS: readonly WarehouseHubTab[] = [
  'all_hubs',
  'cold_storage',
  'ambient',
  'inventory',
  'movements',
];

function isExpiringSoon(expiryDate?: string): boolean {
  if (!expiryDate) return false;
  const ts = new Date(expiryDate).getTime();
  if (Number.isNaN(ts)) return false;
  return ts - Date.now() <= 14 * 86400 * 1000;
}

export const WarehousesPage: React.FC = () => {
  const { user } = useAdminAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canCreate = user?.role === 'super_admin' || user?.role === 'operations_admin';
  const canAdjust = canPerformAdminAction(user?.role, 'adjust_inventory');
  const canView = canPerformAdminAction(user?.role, 'manage_warehouses') || user?.role === 'delivery_partner';

  const rawTab = searchParams.get('tab') as WarehouseHubTab | null;
  const tab: WarehouseHubTab = rawTab && VALID_WAREHOUSE_TABS.includes(rawTab) ? rawTab : 'all_hubs';
  const setTab = (next: WarehouseHubTab) => setSearchParams({ tab: next }, { replace: true });

  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [inventory, setInventory] = useState<WarehouseInventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [stockSubs, setStockSubs] = useState<StockSubmission[]>([]);
  const [fulfilmentOrders, setFulfilmentOrders] = useState<CustomerOrder[]>([]);
  const [search, setSearch] = useState('');
  const [invFilter, setInvFilter] = useState<'all' | 'cold' | 'ambient' | 'low_stock' | 'expiring'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    location: '',
    city: '',
    state: 'Maharashtra',
    capacityTonnes: 500,
    occupiedTonnes: 0,
    coldStorageAvailable: true,
    contactPerson: '',
    phone: '',
  });
  const [adjustItem, setAdjustItem] = useState<WarehouseInventoryItem | null>(null);
  const [newQty, setNewQty] = useState(0);
  const [adjustReason, setAdjustReason] = useState('');
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementForm, setMovementForm] = useState<{
    warehouseId: string;
    movementType: InventoryMovement['movementType'];
    quantityKg: number;
    batchId: string;
    referenceOrderId: string;
  }>({
    warehouseId: '',
    movementType: 'Inbound Harvest',
    quantityKg: 50,
    batchId: '',
    referenceOrderId: '',
  });
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.fetchWarehouseAndInventory();
      setWarehouses(res.warehouses);
      setInventory(res.inventory);
      setMovements(res.movements);
      setStockSubs(res.stockSubmissions);
      setFulfilmentOrders(res.fulfilmentOrders || []);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load warehouses' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canView) void load();
  }, [canView]);

  useAdminRealtime(
    ['warehouses', 'inventory', 'inventory_movements', 'stock_submissions', 'customer_orders'],
    () => {
      if (canView) void load();
    },
  );

  const coldStorageHubs = useMemo(
    () => warehouses.filter(w => w.coldStorageAvailable),
    [warehouses],
  );
  const ambientHubs = useMemo(
    () => warehouses.filter(w => !w.coldStorageAvailable),
    [warehouses],
  );
  const coldHubIds = useMemo(() => new Set(coldStorageHubs.map(w => w.id)), [coldStorageHubs]);
  const coldInventory = useMemo(
    () => inventory.filter(i => coldHubIds.has(i.warehouseId)),
    [inventory, coldHubIds],
  );
  const coldCap = coldStorageHubs.reduce((s, w) => s + w.capacityTonnes, 0);
  const coldOcc = coldStorageHubs.reduce((s, w) => s + w.occupiedTonnes, 0);
  const expiringSoonCount = inventory.filter(i => isExpiringSoon(i.expiryDate)).length;

  const filteredInventory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter(i => {
      const matchQ =
        !q ||
        i.productName.toLowerCase().includes(q) ||
        i.batchId.toLowerCase().includes(q) ||
        i.farmerName.toLowerCase().includes(q);
      if (!matchQ) return false;
      if (invFilter === 'cold') return coldHubIds.has(i.warehouseId);
      if (invFilter === 'ambient') return !coldHubIds.has(i.warehouseId);
      if (invFilter === 'low_stock') return i.availableQuantityKg <= 25;
      if (invFilter === 'expiring') return isExpiringSoon(i.expiryDate);
      return true;
    });
  }, [inventory, search, invFilter, coldHubIds]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createWarehouse({
        ...form,
        capacityTonnes: Number(form.capacityTonnes),
        occupiedTonnes: Number(form.occupiedTonnes),
      });
      setModalOpen(false);
      setBanner({
        type: 'success',
        message: `${form.coldStorageAvailable ? 'Cold Storage Unit' : 'Ambient Warehouse'} "${form.name}" created.`,
      });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to create warehouse' });
    }
  };

  const handleAdjustSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem || !canAdjust) return;
    try {
      await adminApi.adjustInventoryQuantity(adjustItem, Number(newQty), adjustReason || 'Hub audit adjustment');
      setAdjustItem(null);
      setBanner({ type: 'success', message: `Adjusted stock for ${adjustItem.productName}.` });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Adjustment failed' });
    }
  };

  const handleLogMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdjust || !movementForm.warehouseId) return;
    try {
      await adminApi.logInventoryMovement({
        warehouseId: movementForm.warehouseId,
        movementType: movementForm.movementType,
        quantityKg: Number(movementForm.quantityKg),
        batchId: movementForm.batchId.trim() || undefined,
        referenceOrderId: movementForm.referenceOrderId.trim() || undefined,
      });
      setMovementModalOpen(false);
      setBanner({ type: 'success', message: `Recorded "${movementForm.movementType}" movement.` });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to log movement' });
    }
  };

  const totalCap = warehouses.reduce((s, w) => s + w.capacityTonnes, 0);
  const totalOcc = warehouses.reduce((s, w) => s + w.occupiedTonnes, 0);

  const renderHubCards = (items: WarehouseRecord[], emptyTitle: string, emptyDesc: string) =>
    loading ? (
      <div className="p-8 text-center text-xs text-slate-400">Loading facilities...</div>
    ) : items.length === 0 ? (
      <DataCard>
        <EmptyState
          icon={<Warehouse className="w-6 h-6" />}
          title={emptyTitle}
          description={emptyDesc}
        />
      </DataCard>
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {items.map(wh => {
          const pct =
            wh.capacityTonnes > 0 ? Math.min(100, Math.round((wh.occupiedTonnes / wh.capacityTonnes) * 100)) : 0;
          const whItems = inventory.filter(i => i.warehouseId === wh.id);
          const whKg = whItems.reduce((s, i) => s + i.availableQuantityKg, 0);
          return (
            <DataCard key={wh.id}>
              <div className="p-5 space-y-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{wh.name}</h3>
                    <p className="text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#176B45]" />
                      {wh.city}, {wh.state}
                    </p>
                  </div>
                  <StatusBadge tone={wh.coldStorageAvailable ? 'sky' : 'slate'}>
                    {wh.coldStorageAvailable ? 'Cold Storage' : 'Ambient Hub'}
                  </StatusBadge>
                </div>

                <p className="text-slate-600 dark:text-slate-400">{wh.location}</p>

                <div>
                  <div className="flex justify-between text-[11px] font-bold mb-1">
                    <span>
                      Capacity Utilization ({wh.occupiedTonnes} / {wh.capacityTonnes} t)
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-emerald-950 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${wh.coldStorageAvailable ? 'bg-sky-600' : 'bg-[#176B45]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-emerald-950 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3" /> {wh.contactPerson} ({wh.phone})
                  </span>
                  <span className="font-bold text-[#176B45] dark:text-emerald-400">
                    {whItems.length} batches • {whKg.toLocaleString('en-IN')} kg
                  </span>
                </div>
              </div>
            </DataCard>
          );
        })}
      </div>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouse & Cold Storage Hub"
        subtitle="Divided management for Cold Storage units, Ambient agro-warehouses, perishable batch inventory, and stock movements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1 bg-white dark:bg-[#101C17] p-1 rounded-xl border border-slate-200 dark:border-emerald-900/60">
              {(
                [
                  ['all_hubs', `All Facilities (${warehouses.length})`],
                  ['cold_storage', `Cold Storage (${coldStorageHubs.length})`],
                  ['ambient', `Ambient Warehouses (${ambientHubs.length})`],
                  ['inventory', `Batch Stock (${inventory.length})`],
                  ['movements', `Movements & Dispatch (${movements.length})`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    tab === k
                      ? 'bg-[#176B45] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {canCreate && (
              <button
                onClick={() => {
                  setForm(f => ({
                    ...f,
                    coldStorageAvailable: tab === 'ambient' ? false : true,
                  }));
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white text-xs font-bold shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>{tab === 'cold_storage' ? 'Add Cold Storage Unit' : 'Add Facility'}</span>
              </button>
            )}
          </div>
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Facilities"
          value={warehouses.length}
          hint={`${totalOcc.toLocaleString('en-IN')} / ${totalCap.toLocaleString('en-IN')} MT occupied`}
          icon={<Warehouse className="w-5 h-5" />}
          onClick={() => setTab('all_hubs')}
        />
        <KpiCard
          label="Cold Storage Units"
          value={coldStorageHubs.length}
          hint={`${coldOcc.toLocaleString('en-IN')} / ${coldCap.toLocaleString('en-IN')} MT cold capacity • ${coldInventory.length} batches`}
          icon={<ThermometerSnowflake className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
          onClick={() => setTab('cold_storage')}
        />
        <KpiCard
          label="Ambient Warehouses"
          value={ambientHubs.length}
          hint={`${inventory.length - coldInventory.length} ambient stock batches`}
          icon={<Boxes className="w-5 h-5" />}
          accent="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
          onClick={() => setTab('ambient')}
        />
        <KpiCard
          label="Perishable Expiry & Stock Alerts"
          value={expiringSoonCount + inventory.filter(i => i.availableQuantityKg <= 25).length}
          hint={`${expiringSoonCount} expiring <=14d • ${stockSubs.filter(s => s.status === 'pending').length} inbound queued`}
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
          onClick={() => setTab('inventory')}
        />
      </div>

      {tab === 'all_hubs' &&
        renderHubCards(
          warehouses,
          'No warehouses registered yet',
          'Create your first Cold Storage unit or Ambient agro-hub warehouse to track stock.',
        )}

      {tab === 'cold_storage' && (
        <div className="space-y-6">
          {renderHubCards(
            coldStorageHubs,
            'No cold storage units configured',
            'Add a cold-chain warehouse facility with coldStorageAvailable enabled.',
          )}
          <DataCard
            title="Cold-Chain Stored Perishable Batches"
            subtitle="Produce lots stored in cold-storage equipped hubs with expiry monitoring"
          >
            {coldInventory.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">
                No batches assigned to cold storage facilities yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Produce & Batch</th>
                      <th className="px-4 py-3">Cold Storage Hub</th>
                      <th className="px-4 py-3">Available / Reserved</th>
                      <th className="px-4 py-3">Expiry</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {coldInventory.map(item => {
                      const wh = coldStorageHubs.find(w => w.id === item.warehouseId);
                      return (
                        <tr key={item.id}>
                          <td className="px-4 py-3">
                            <div className="font-bold">{item.productName}</div>
                            <div className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
                              {item.batchId} • {item.grade}
                            </div>
                          </td>
                          <td className="px-4 py-3">{wh ? `${wh.name} (${wh.city})` : item.warehouseId}</td>
                          <td className="px-4 py-3 font-bold">
                            {item.availableQuantityKg} kg available ({item.reservedQuantityKg} kg reserved)
                          </td>
                          <td className="px-4 py-3">
                            {item.expiryDate ? (
                              <div className="flex items-center gap-1.5">
                                <span>{new Date(item.expiryDate).toLocaleDateString('en-IN')}</span>
                                {isExpiringSoon(item.expiryDate) && (
                                  <StatusBadge tone="amber">Expiring Soon</StatusBadge>
                                )}
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'ambient' &&
        renderHubCards(
          ambientHubs,
          'No ambient dry warehouses registered',
          'Add a dry/ambient grain or staples warehouse without cold storage.',
        )}

      {tab === 'inventory' && (
        <DataCard
          title="Warehouse & Cold-Storage Batch Inventory"
          subtitle="Filter by storage environment (Cold Storage vs Ambient), low stock, or expiry window"
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search produce, batch, farmer..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <select
                value={invFilter}
                onChange={e => setInvFilter(e.target.value as typeof invFilter)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              >
                <option value="all">All Batches</option>
                <option value="cold">Cold Storage Only</option>
                <option value="ambient">Ambient Only</option>
                <option value="low_stock">Low Stock (≤ 25 kg)</option>
                <option value="expiring">Expiring Within 14 Days</option>
              </select>
              <button
                onClick={() => navigate('/inventory')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-emerald-950/60 text-xs font-bold"
              >
                <span>Stock Queue</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          }
        >
          {filteredInventory.length === 0 ? (
            <EmptyState
              icon={<Boxes className="w-6 h-6" />}
              title="No matching warehouse batches"
              description="Adjust filters or approve farmer harvest stock arrivals."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Product & Batch</th>
                    <th className="px-4 py-3">Facility & Storage</th>
                    <th className="px-4 py-3">Available / Reserved</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3 text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {filteredInventory.map(item => {
                    const wh = warehouses.find(w => w.id === item.warehouseId);
                    const isCold = coldHubIds.has(item.warehouseId);
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-3">
                          <div className="font-bold">{item.productName}</div>
                          <div className="font-mono text-[11px] text-[#176B45] dark:text-emerald-400">
                            {item.batchId} • {item.farmerName}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{wh ? wh.name : item.warehouseId.slice(0, 8)}</div>
                          <StatusBadge tone={isCold ? 'sky' : 'slate'}>
                            {isCold ? 'Cold Chain' : 'Ambient'}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-extrabold ${
                              item.availableQuantityKg <= 25 ? 'text-rose-600' : 'text-[#176B45] dark:text-emerald-400'
                            }`}
                          >
                            {item.availableQuantityKg} kg
                          </span>{' '}
                          ({item.reservedQuantityKg} kg res.)
                        </td>
                        <td className="px-4 py-3">
                          {item.expiryDate ? new Date(item.expiryDate).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canAdjust && (
                            <button
                              onClick={() => {
                                setAdjustItem(item);
                                setNewQty(item.availableQuantityKg);
                                setAdjustReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-emerald-950/60 font-bold"
                            >
                              <Edit2 className="w-3.5 h-3.5" /> Adjust
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DataCard>
      )}

      {tab === 'movements' && (
        <div className="space-y-6">
          <DataCard
            title="Warehouse & Cold-Chain Stock Movements"
            subtitle="Inbound harvest receipts, reservations, dispatches, and spoilage logs"
            headerRight={
              canAdjust &&
              warehouses.length > 0 && (
                <button
                  onClick={() => {
                    setMovementForm({
                      warehouseId: warehouses[0]?.id || '',
                      movementType: 'Inbound Harvest',
                      quantityKg: 50,
                      batchId: '',
                      referenceOrderId: '',
                    });
                    setMovementModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B45] text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Log Movement
                </button>
              )
            }
          >
            {movements.length === 0 ? (
              <EmptyState
                icon={<ArrowLeftRight className="w-6 h-6" />}
                title="No movements logged"
                description="Stock movements across warehouses appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {movements.map(m => {
                  const wh = warehouses.find(w => w.id === m.warehouseId);
                  return (
                    <div key={m.id} className="p-4 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold">
                          {m.movementType} • {wh ? wh.name : m.warehouseId.slice(0, 8)}
                        </div>
                        <div className="text-slate-500">
                          Batch: {m.batchId || 'N/A'} • {new Date(m.createdAt).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <StatusBadge tone="emerald">{m.quantityKg} kg</StatusBadge>
                    </div>
                  );
                })}
              </div>
            )}
          </DataCard>

          <DataCard title="Hub Order Fulfilment Readiness" subtitle="Customer orders assigned to agro-hubs">
            {fulfilmentOrders.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No active fulfilment orders yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {fulfilmentOrders.slice(0, 12).map(ord => {
                  const wh = warehouses.find(w => w.id === ord.warehouseId);
                  return (
                    <div key={ord.id} className="p-4 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-mono font-bold text-[#176B45] dark:text-emerald-400">
                          {ord.orderNumber || ord.id.slice(0, 8)} • {ord.customerName}
                        </div>
                        <div className="text-slate-500">
                          Hub: {wh ? `${wh.name} (${wh.city})` : 'Unassigned'} • {ord.items.length} item(s)
                        </div>
                      </div>
                      <StatusBadge tone={ord.status === 'Delivered' ? 'emerald' : 'sky'}>
                        <PackageCheck className="w-3 h-3 mr-1 inline" />
                        {ord.status}
                      </StatusBadge>
                    </div>
                  );
                })}
              </div>
            )}
          </DataCard>
        </div>
      )}

      <AdminModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register Agro-Hub Warehouse"
      >
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Warehouse Name *</label>
            <input
              required
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Pure Krishi Bhiwandi Cold Hub"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Street / Park Address *</label>
            <input
              required
              value={form.location}
              onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">City *</label>
              <input
                required
                value={form.city}
                onChange={e => setForm(f => ({ ...f, city: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">State *</label>
              <input
                required
                value={form.state}
                onChange={e => setForm(f => ({ ...f, state: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Capacity (Tonnes) *</label>
              <input
                required
                type="number"
                min={1}
                value={form.capacityTonnes}
                onChange={e => setForm(f => ({ ...f, capacityTonnes: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Occupied (Tonnes)</label>
              <input
                type="number"
                min={0}
                value={form.occupiedTonnes}
                onChange={e => setForm(f => ({ ...f, occupiedTonnes: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Contact Person *</label>
              <input
                required
                value={form.contactPerson}
                onChange={e => setForm(f => ({ ...f, contactPerson: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Phone *</label>
              <input
                required
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={form.coldStorageAvailable}
              onChange={e => setForm(f => ({ ...f, coldStorageAvailable: e.target.checked }))}
            />
            <span>Cold Storage & Reefer Docks Available</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Create Warehouse
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal
        isOpen={Boolean(adjustItem)}
        onClose={() => setAdjustItem(null)}
        title={`Adjust Batch Stock: ${adjustItem?.productName || ''}`}
      >
        <form onSubmit={handleAdjustSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold mb-1">New Available Quantity (kg)</label>
            <input
              type="number"
              min={0}
              required
              value={newQty}
              onChange={e => setNewQty(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Reason *</label>
            <input
              required
              value={adjustReason}
              onChange={e => setAdjustReason(e.target.value)}
              placeholder="e.g. Cold room temperature check / cycle count"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Commit Adjustment
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal
        isOpen={movementModalOpen}
        onClose={() => setMovementModalOpen(false)}
        title="Log Facility Stock Movement"
      >
        <form onSubmit={handleLogMovement} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold mb-1">Warehouse / Cold Storage Hub *</label>
            <select
              required
              value={movementForm.warehouseId}
              onChange={e => setMovementForm(f => ({ ...f, warehouseId: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            >
              <option value="">Select facility...</option>
              {warehouses.map(w => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.coldStorageAvailable ? 'Cold Storage' : 'Ambient'})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Movement Type *</label>
              <select
                value={movementForm.movementType}
                onChange={e =>
                  setMovementForm(f => ({
                    ...f,
                    movementType: e.target.value as InventoryMovement['movementType'],
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="Inbound Harvest">Inbound Harvest</option>
                <option value="Order Reservation">Order Reservation</option>
                <option value="Dispatch Outbound">Dispatch Outbound</option>
                <option value="Adjustment / Loss">Adjustment / Loss</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Quantity (kg) *</label>
              <input
                type="number"
                required
                min={0.1}
                step="0.1"
                value={movementForm.quantityKg}
                onChange={e => setMovementForm(f => ({ ...f, quantityKg: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Batch ID</label>
              <input
                value={movementForm.batchId}
                onChange={e => setMovementForm(f => ({ ...f, batchId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Order Reference</label>
              <input
                value={movementForm.referenceOrderId}
                onChange={e => setMovementForm(f => ({ ...f, referenceOrderId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Record Movement
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
