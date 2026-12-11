import React, { useEffect, useState } from 'react';
import { Warehouse, Plus, ThermometerSnowflake, MapPin, Phone } from 'lucide-react';
import { adminApi } from '../lib/adminApi';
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
import type { WarehouseInventoryItem, WarehouseRecord } from '../types/admin';

export const WarehousesPage: React.FC = () => {
  const { user } = useAdminAuth();
  const canCreate = user?.role === 'super_admin' || user?.role === 'operations_admin';
  const canView = canPerformAdminAction(user?.role, 'manage_warehouses') || user?.role === 'delivery_partner';

  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [inventory, setInventory] = useState<WarehouseInventoryItem[]>([]);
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
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.fetchWarehouseAndInventory();
      setWarehouses(res.warehouses);
      setInventory(res.inventory);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load warehouses' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canView) void load();
  }, [canView]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createWarehouse({
        ...form,
        capacityTonnes: Number(form.capacityTonnes),
        occupiedTonnes: Number(form.occupiedTonnes),
      });
      setModalOpen(false);
      setBanner({ type: 'success', message: `Warehouse "${form.name}" created.` });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to create warehouse' });
    }
  };

  const totalCap = warehouses.reduce((s, w) => s + w.capacityTonnes, 0);
  const totalOcc = warehouses.reduce((s, w) => s + w.occupiedTonnes, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouse & Cold-Chain Management"
        subtitle="Regional agro-hub facilities, cold storage capacity utilization, and hub dispatch coordination."
        actions={
          canCreate && (
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white text-xs font-bold shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add Agro-Hub Warehouse</span>
            </button>
          )
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Active Agro-Hubs"
          value={warehouses.length}
          hint={`${warehouses.filter(w => w.coldStorageAvailable).length} cold-storage equipped`}
          icon={<Warehouse className="w-5 h-5" />}
        />
        <KpiCard
          label="Total Capacity"
          value={`${totalCap.toLocaleString('en-IN')} t`}
          hint={`${totalOcc.toLocaleString('en-IN')} tonnes occupied`}
          icon={<ThermometerSnowflake className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        />
        <KpiCard
          label="Tracked Inventory Batches"
          value={inventory.length}
          hint={`${inventory.reduce((s, i) => s + i.availableQuantityKg, 0).toLocaleString('en-IN')} kg available`}
          icon={<Warehouse className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-400">Loading warehouses...</div>
      ) : warehouses.length === 0 ? (
        <DataCard>
          <EmptyState
            icon={<Warehouse className="w-6 h-6" />}
            title="No warehouses registered yet"
            description="Create your first regional agro-hub warehouse to track inventory and dispatches."
          />
        </DataCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {warehouses.map(wh => {
            const pct = wh.capacityTonnes > 0 ? Math.min(100, Math.round((wh.occupiedTonnes / wh.capacityTonnes) * 100)) : 0;
            const whItems = inventory.filter(i => i.warehouseId === wh.id);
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
                      {wh.coldStorageAvailable ? 'Cold Chain' : 'Ambient'}
                    </StatusBadge>
                  </div>

                  <p className="text-slate-600 dark:text-slate-400">{wh.location}</p>

                  <div>
                    <div className="flex justify-between text-[11px] font-bold mb-1">
                      <span>Utilization ({wh.occupiedTonnes} / {wh.capacityTonnes} t)</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-emerald-950 overflow-hidden">
                      <div
                        className="h-full bg-[#176B45] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-emerald-950 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {wh.contactPerson} ({wh.phone})
                    </span>
                    <span className="font-bold text-[#176B45] dark:text-emerald-400">
                      {whItems.length} batches
                    </span>
                  </div>
                </div>
              </DataCard>
            );
          })}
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
    </div>
  );
};
