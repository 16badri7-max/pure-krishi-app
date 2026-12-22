import React, { useEffect, useMemo, useState } from 'react';
import {
  PackageCheck,
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Lock,
  Unlock,
  Tags,
  Upload,
  Archive,
  FlaskConical,
  Layers,
  Sparkles,
} from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';
import { uploadAdminStorageAsset } from '../lib/supabase';
import { STARTER_CATALOGUE_PRODUCTS } from '../data/starterCatalogue';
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
  FarmerProductSubmission,
  HarvestBatch,
  ProductBatchRecord,
  ProductCategory,
  ProductRecord,
  QualityInspection,
} from '../types/admin';

export const ProductsPage: React.FC = () => {
  const { user, accessToken } = useAdminAuth();
  const canApprove = canPerformAdminAction(user?.role, 'approve_products');

  const [tab, setTab] = useState<'submissions' | 'catalogue' | 'batches' | 'categories'>('catalogue');
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [submissions, setSubmissions] = useState<FarmerProductSubmission[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [productBatches, setProductBatches] = useState<ProductBatchRecord[]>([]);
  const [qualityInspections, setQualityInspections] = useState<QualityInspection[]>([]);
  const [harvestBatches, setHarvestBatches] = useState<HarvestBatch[]>([]);
  const [farmers, setFarmers] = useState<Array<{ id: string; name: string }>>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // Submission review modal
  const [reviewSub, setReviewSub] = useState<FarmerProductSubmission | null>(null);
  const [overrideTitle, setOverrideTitle] = useState('');
  const [overridePrice, setOverridePrice] = useState(0);
  const [overrideQty, setOverrideQty] = useState(0);
  const [overrideDesc, setOverrideDesc] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  // Product create/edit modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [prodForm, setProdForm] = useState({
    name: '',
    category: 'Vegetables',
    price: 50,
    mrp: 60,
    unit: 'kg',
    availableQuantity: 100,
    farmerName: 'Pure Krishi Partner Farm',
    farmerLocation: 'Nashik, Maharashtra',
    verificationBadge: 'NPOP Organic Certified',
    imageUrl: '',
    description: '',
    isPublished: true,
  });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [seedingCatalogue, setSeedingCatalogue] = useState(false);

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ id: '', name: '', description: '', icon: '🌱', isActive: true });

  // Product Batch modal
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({
    productId: '',
    harvestBatchId: '',
    farmerId: '',
    grade: 'Grade A',
    packedQuantity: 50,
    unitPrice: 60,
    expiryDate: '',
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const data = await adminApi.fetchProductsAndSubmissions();
      setProducts(data.products);
      setSubmissions(data.submissions);
      setCategories(data.categories);
      setProductBatches(data.productBatches || []);
      setQualityInspections(data.qualityInspections || []);
      setHarvestBatches(data.harvestBatches || []);
      setFarmers(data.farmers || []);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load catalogue' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useAdminRealtime(['products', 'farmer_product_submissions', 'categories', 'product_batches'], loadAll);

  const pendingSubmissions = submissions.filter(s => s.status === 'pending' || s.status === 'under_review');
  const livePublishedCount = products.filter(
    p => p.isPublished && p.isActive && p.approvalStatus === 'approved',
  ).length;

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(p => {
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.farmerName || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const matchCat = categoryFilter === 'all' || p.category === categoryFilter;
      return matchQ && matchCat;
    });
  }, [products, search, categoryFilter]);

  const openSubmissionReview = (sub: FarmerProductSubmission) => {
    setReviewSub(sub);
    setOverrideTitle(sub.productName);
    setOverridePrice(sub.proposedPrice);
    setOverrideQty(sub.proposedQuantity);
    setOverrideDesc(sub.description || '');
    setAdminNotes('');
  };

  const handleReviewDecision = async (decision: 'approved' | 'rejected' | 'under_review') => {
    if (!reviewSub || !canApprove) return;
    try {
      await adminApi.reviewProductSubmission(
        reviewSub.id,
        decision,
        {
          adminNotes,
          overrideTitle,
          overridePrice: Number(overridePrice),
          overrideQuantity: Number(overrideQty),
          overrideDescription: overrideDesc,
        },
        accessToken,
      );
      setBanner({
        type: 'success',
        message:
          decision === 'approved'
            ? `Approved "${overrideTitle}" and published directly to the Customer Marketplace catalogue.`
            : `Updated submission "${reviewSub.productName}" to ${decision} and notified farmer.`,
      });
      setReviewSub(null);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Review failed' });
    }
  };

  const openNewProduct = () => {
    setEditingProduct(null);
    setProdForm({
      name: '',
      category: categories[0]?.name || 'Vegetables',
      price: 50,
      mrp: 65,
      unit: 'kg',
      availableQuantity: 100,
      farmerName: 'Pure Krishi Partner Farm',
      farmerLocation: 'Nashik, Maharashtra',
      verificationBadge: 'NPOP Organic Certified',
      imageUrl: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80',
      description: '',
      isPublished: true,
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (prod: ProductRecord) => {
    setEditingProduct(prod);
    setProdForm({
      name: prod.name,
      category: prod.category,
      price: prod.sellingPrice || prod.price,
      mrp: prod.mrp || prod.price,
      unit: prod.unit,
      availableQuantity: prod.availableQuantity,
      farmerName: prod.farmerName || '',
      farmerLocation: prod.farmerLocation || '',
      verificationBadge: prod.verificationBadge || 'NPOP Organic Certified',
      imageUrl: prod.imageUrl || '',
      description: prod.description || '',
      isPublished: prod.isPublished && prod.isActive && prod.approvalStatus === 'approved',
    });
    setProductModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const url = await uploadAdminStorageAsset(file, 'products');
      setProdForm(prev => ({ ...prev, imageUrl: url }));
      setBanner({ type: 'success', message: 'Image uploaded to Supabase Storage.' });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Upload failed' });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canApprove) return;
    try {
      if (editingProduct) {
        await adminApi.updateProduct(editingProduct.id, {
          name: prodForm.name.trim(),
          category: prodForm.category,
          price: Number(prodForm.price),
          sellingPrice: Number(prodForm.price),
          mrp: Number(prodForm.mrp),
          unit: prodForm.unit,
          availableQuantity: Number(prodForm.availableQuantity),
          farmerName: prodForm.farmerName.trim() || 'Pure Krishi Partner Farm',
          farmerLocation: prodForm.farmerLocation.trim() || 'India',
          verificationBadge: prodForm.verificationBadge,
          imageUrl: prodForm.imageUrl,
          description: prodForm.description,
          isPublished: prodForm.isPublished,
          isActive: prodForm.isPublished,
          approvalStatus: prodForm.isPublished ? 'approved' : 'draft',
        });
        setBanner({ type: 'success', message: `Updated "${prodForm.name}" in shared database.` });
      } else {
        await adminApi.createProduct({
          ...prodForm,
          sellingPrice: Number(prodForm.price),
          isActive: prodForm.isPublished,
          approvalStatus: prodForm.isPublished ? 'approved' : 'draft',
        });
        setBanner({ type: 'success', message: `Created "${prodForm.name}" in live catalogue.` });
      }
      setProductModalOpen(false);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save product' });
    }
  };

  const handleSeedStarterCatalogue = async () => {
    if (!canApprove || seedingCatalogue) return;
    setSeedingCatalogue(true);
    try {
      const { inserted, skipped } = await adminApi.seedStarterCatalogue(STARTER_CATALOGUE_PRODUCTS);
      setBanner({
        type: 'success',
        message:
          inserted > 0
            ? `Added ${inserted} Pure Krishi products (including Apples, Tomatoes, Mangoes, Rice & Spices) and published them live to the Customer App! (${skipped} already existed).`
            : `All ${skipped} starter Pure Krishi products are already present in your catalogue.`,
      });
      setTab('catalogue');
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to load starter catalogue',
      });
    } finally {
      setSeedingCatalogue(false);
    }
  };

  const handleTogglePublish = async (prod: ProductRecord) => {
    if (!canApprove) return;
    const nextPub = !(prod.isPublished && prod.isActive && prod.approvalStatus === 'approved');
    try {
      await adminApi.updateProduct(prod.id, {
        isPublished: nextPub,
        isActive: nextPub,
        approvalStatus: nextPub ? 'approved' : 'draft',
      });
      setBanner({
        type: 'success',
        message: nextPub
          ? `"${prod.name}" is now PUBLISHED and visible in the Customer Application.`
          : `"${prod.name}" unpublished from Customer Application.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to toggle visibility' });
    }
  };

  const handleToggleLock = async (prod: ProductRecord) => {
    if (!canApprove) return;
    try {
      await adminApi.updateProduct(prod.id, {
        isLockedForCustomers: !prod.isLockedForCustomers,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to toggle B2B lock' });
    }
  };

  const handleDeactivateProduct = async (prod: ProductRecord) => {
    if (
      !canApprove ||
      !window.confirm(
        `Safely deactivate "${prod.name}"? It will be hidden from Customers while keeping historical order records intact.`,
      )
    ) {
      return;
    }
    try {
      await adminApi.deactivateProduct(prod.id);
      setBanner({
        type: 'success',
        message: `Safely deactivated "${prod.name}" and removed it from the live Customer catalogue.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Deactivate failed' });
    }
  };

  const handleDeleteProduct = async (prod: ProductRecord) => {
    if (!canApprove || !window.confirm(`Permanently delete "${prod.name}" from catalogue?`)) return;
    try {
      await adminApi.deleteProduct(prod.id);
      setBanner({ type: 'success', message: `Removed "${prod.name}" from catalogue.` });
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed';
      const isFkViolation =
        msg.toLowerCase().includes('foreign key') ||
        msg.includes('23503') ||
        msg.toLowerCase().includes('referenced');
      setBanner({
        type: 'error',
        message: isFkViolation
          ? `Cannot hard-delete "${prod.name}" because it has linked customer orders or batches. Click Deactivate instead to safely remove it from sale.`
          : msg,
      });
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canApprove || !batchForm.productId) return;
    try {
      await adminApi.createProductBatch({
        productId: batchForm.productId,
        harvestBatchId: batchForm.harvestBatchId || undefined,
        farmerId: batchForm.farmerId || undefined,
        grade: batchForm.grade,
        packedQuantity: Number(batchForm.packedQuantity),
        unitPrice: Number(batchForm.unitPrice),
        expiryDate: batchForm.expiryDate || undefined,
      });
      setBatchModalOpen(false);
      await loadAll();
      setBanner({ type: 'success', message: 'Recorded new packed product batch in shared database.' });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to create batch' });
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.saveCategory({
        id: catForm.id || undefined,
        name: catForm.name.trim(),
        description: catForm.description.trim(),
        icon: catForm.icon || '🌱',
        isActive: catForm.isActive,
      });
      setCatModalOpen(false);
      await loadAll();
      setBanner({ type: 'success', message: `Saved category "${catForm.name}".` });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save category' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Approval & Catalogue Management"
        subtitle="Approve farmer product submissions and publish directly to the live Customer Marketplace via shared Supabase."
        actions={
          canApprove && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => void handleSeedStarterCatalogue()}
                disabled={seedingCatalogue}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 hover:bg-amber-100 text-xs font-bold disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {seedingCatalogue
                    ? 'Loading Products...'
                    : `Load Pure Krishi Products (${STARTER_CATALOGUE_PRODUCTS.length})`}
                </span>
              </button>
              <button
                onClick={openNewProduct}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white text-xs font-bold shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Add Live Product</span>
              </button>
            </div>
          )
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Pending Farmer Approvals"
          value={pendingSubmissions.length}
          hint={`${submissions.length} total submissions`}
          icon={<PackageCheck className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
        <KpiCard
          label="Live Customer Catalogue SKUs"
          value={livePublishedCount}
          hint={`${products.length} total products`}
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <KpiCard
          label="Active Categories"
          value={categories.filter(c => c.isActive).length}
          hint={`${categories.length} configured`}
          icon={<Tags className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['submissions', `Farmer Approval Queue (${pendingSubmissions.length})`],
            ['catalogue', `Live Catalogue (${products.length})`],
            ['batches', `Batches & Quality (${productBatches.length})`],
            ['categories', `Categories (${categories.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              tab === k
                ? 'bg-[#176B45] text-white shadow-sm'
                : 'bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/60 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'submissions' && (
        <DataCard
          title="Farmer Product Submissions"
          subtitle="Approving publishes the product to products (is_published=true, approval_status='approved') and notifies the Farmer Portal"
        >
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading farmer submissions...</div>
          ) : submissions.length === 0 ? (
            <EmptyState
              icon={<PackageCheck className="w-6 h-6" />}
              title="No farmer product submissions yet"
              description="Submissions from the Farmer Portal will appear here for approval."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-950">
              {submissions.map(sub => (
                <div
                  key={sub.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="indigo">{sub.submissionType.replace('_', ' ')}</StatusBadge>
                      <StatusBadge
                        tone={
                          sub.status === 'approved'
                            ? 'emerald'
                            : sub.status === 'rejected'
                            ? 'rose'
                            : 'amber'
                        }
                      >
                        {sub.status}
                      </StatusBadge>
                      {sub.organicCertified && <StatusBadge tone="emerald">NPOP Organic</StatusBadge>}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{sub.productName}</h3>
                    <p className="text-slate-600 dark:text-slate-300">
                      Farmer: <strong>{sub.farmerName}</strong> • Category: <strong>{sub.category}</strong> •
                      Proposed: <strong>₹{sub.proposedPrice}/{sub.unit}</strong> • Qty:{' '}
                      <strong>{sub.proposedQuantity}</strong>
                    </p>
                    {sub.description && <p className="text-slate-500">{sub.description}</p>}
                  </div>

                  {canApprove && (
                    <button
                      onClick={() => openSubmissionReview(sub)}
                      className="px-4 py-2 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white font-bold shrink-0"
                    >
                      Review & Publish
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </DataCard>
      )}

      {tab === 'catalogue' && (
        <DataCard
          title="Live Product Catalogue"
          subtitle="Published products are immediately purchasable in the Customer Application"
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search SKU or farmer..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              >
                <option value="all">All Categories</option>
                {categories.map(c => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          }
        >
          {filteredProducts.length === 0 ? (
            <div className="p-8 text-center space-y-4">
              <EmptyState
                icon={<PackageCheck className="w-6 h-6" />}
                title={products.length === 0 ? 'Your live catalogue is currently empty' : 'No products match filters'}
                description={
                  products.length === 0
                    ? 'Load all 31 Pure Krishi starter products (including Himalayan Shimla Apples, Tomatoes, Onions, Mangoes & Spices) in one click, or add a product manually.'
                    : 'Create a new live product or adjust filters.'
                }
              />
              {canApprove && products.length === 0 && (
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    onClick={() => void handleSeedStarterCatalogue()}
                    disabled={seedingCatalogue}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white text-xs font-bold shadow-sm disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{seedingCatalogue ? 'Loading Products...' : `Load All ${STARTER_CATALOGUE_PRODUCTS.length} Products`}</span>
                  </button>
                  <button
                    onClick={openNewProduct}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#176B45] text-[#176B45] dark:text-emerald-300 text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Custom Product</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Farmer</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Customer Visibility</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {filteredProducts.map(prod => {
                    const isLive = prod.isPublished && prod.isActive && prod.approvalStatus === 'approved';
                    return (
                      <tr key={prod.id} className="hover:bg-slate-50/70 dark:hover:bg-emerald-950/20">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {prod.imageUrl && (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-emerald-900/50 shrink-0"
                              />
                            )}
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">{prod.name}</div>
                              <div className="text-[11px] text-slate-500">{prod.category} • {prod.unit}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {prod.farmerName || 'Pure Krishi'}
                        </td>
                        <td className="px-4 py-3 font-extrabold text-[#176B45] dark:text-emerald-400">
                          ₹{prod.sellingPrice || prod.price}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-bold ${
                              prod.availableQuantity <= prod.lowStockThreshold ? 'text-rose-600' : ''
                            }`}
                          >
                            {prod.availableQuantity}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            <StatusBadge tone={isLive ? 'emerald' : prod.isActive === false ? 'rose' : 'slate'}>
                              {isLive ? 'Published Live' : !prod.isActive ? 'Deactivated' : prod.approvalStatus}
                            </StatusBadge>
                            {prod.isLockedForCustomers && (
                              <StatusBadge tone="amber">B2B Locked</StatusBadge>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canApprove && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => void handleTogglePublish(prod)}
                                title={isLive ? 'Unpublish from Customer App' : 'Publish to Customer App'}
                                className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                              >
                                {isLive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                              <button
                                onClick={() => void handleToggleLock(prod)}
                                title={prod.isLockedForCustomers ? 'Unlock for B2C' : 'Lock for B2B'}
                                className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50"
                              >
                                {prod.isLockedForCustomers ? (
                                  <Unlock className="w-4 h-4" />
                                ) : (
                                  <Lock className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                onClick={() => openEditProduct(prod)}
                                title="Edit Product"
                                className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/50"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              {prod.isActive && (
                                <button
                                  onClick={() => void handleDeactivateProduct(prod)}
                                  title="Safely Deactivate Product (keeps order history)"
                                  className="p-1.5 rounded-lg text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/50"
                                >
                                  <Archive className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => void handleDeleteProduct(prod)}
                                title="Permanently Delete Product"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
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

      {tab === 'batches' && (
        <div className="space-y-6">
          <DataCard
            title="Packed Product Batches"
            subtitle="Track packed SKUs back to source harvest lots, unit pricing, and expiry dates"
            headerRight={
              canApprove && products.length > 0 && (
                <button
                  onClick={() => {
                    setBatchForm({
                      productId: products[0]?.id || '',
                      harvestBatchId: harvestBatches[0]?.id || '',
                      farmerId: farmers[0]?.id || '',
                      grade: 'Grade A',
                      packedQuantity: 50,
                      unitPrice: products[0]?.sellingPrice || products[0]?.price || 60,
                      expiryDate: '',
                    });
                    setBatchModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B45] text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Product Batch
                </button>
              )
            }
          >
            {productBatches.length === 0 ? (
              <EmptyState
                icon={<Layers className="w-6 h-6" />}
                title="No product batches logged yet"
                description="Create a product batch to link packed inventory to source harvests and expiry tracking."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Product SKU</th>
                      <th className="px-4 py-3">Farmer Source</th>
                      <th className="px-4 py-3">Grade</th>
                      <th className="px-4 py-3">Packed Qty</th>
                      <th className="px-4 py-3">Batch Price</th>
                      <th className="px-4 py-3">Expiry Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {productBatches.map(b => (
                      <tr key={b.id}>
                        <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                          {b.productName || b.productId.slice(0, 8)}
                          {b.harvestBatchId && (
                            <div className="text-[11px] font-normal text-slate-500">
                              Harvest Lot: {b.harvestBatchId.slice(0, 8)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">{b.farmerName || 'Partner Farm'}</td>
                        <td className="px-4 py-3">
                          <StatusBadge tone="emerald">{b.grade}</StatusBadge>
                        </td>
                        <td className="px-4 py-3 font-bold">{b.packedQuantity}</td>
                        <td className="px-4 py-3 font-bold text-[#176B45] dark:text-emerald-400">
                          ₹{b.unitPrice}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('en-IN') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>

          <DataCard
            title="Harvest Quality Inspections"
            subtitle="Laboratory & visual quality checks recorded across harvest batches before catalogue sale"
          >
            {qualityInspections.length === 0 ? (
              <EmptyState
                icon={<FlaskConical className="w-6 h-6" />}
                title="No quality inspections recorded"
                description="Quality inspections for incoming farmer harvest batches appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {qualityInspections.map(ins => {
                  const hb = harvestBatches.find(h => h.id === ins.harvestBatchId);
                  return (
                    <div key={ins.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            tone={
                              ins.status === 'Approved'
                                ? 'emerald'
                                : ins.status === 'Rejected'
                                ? 'rose'
                                : 'amber'
                            }
                          >
                            {ins.status}
                          </StatusBadge>
                          <StatusBadge tone="indigo">Grade {ins.assignedGrade}</StatusBadge>
                          {hb && <span className="font-bold text-slate-800 dark:text-white">{hb.cropName}</span>}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">
                          Residue: <strong>{ins.chemicalResidueStatus}</strong> • Defects:{' '}
                          <strong>{ins.visualDefectPercentage}%</strong>
                          {ins.moisturePercentage !== undefined && ` • Moisture: ${ins.moisturePercentage}%`}
                          {ins.brixSugarContent !== undefined && ` • Brix: ${ins.brixSugarContent}`}
                        </p>
                        {ins.observations && <p className="text-slate-500">{ins.observations}</p>}
                      </div>
                      <div className="text-[11px] text-slate-400 shrink-0">
                        Inspected {new Date(ins.inspectedAt).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'categories' && (
        <DataCard
          title="Catalogue Categories"
          subtitle="Categories synchronized across Customer shop and Farmer submission forms"
          headerRight={
            canApprove && (
              <button
                onClick={() => {
                  setCatForm({ id: '', name: '', description: '', icon: '🌱', isActive: true });
                  setCatModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B45] text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Category
              </button>
            )
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-5">
            {categories.map(cat => (
              <div
                key={cat.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-emerald-900/50 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="text-xl">{cat.icon}</div>
                  <div className="font-bold text-sm mt-1">{cat.name}</div>
                  <p className="text-xs text-slate-500 mt-0.5">{cat.description}</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusBadge tone={cat.isActive ? 'emerald' : 'slate'}>
                    {cat.isActive ? 'Active' : 'Hidden'}
                  </StatusBadge>
                  {canApprove && (
                    <button
                      onClick={() => {
                        setCatForm({
                          id: cat.id,
                          name: cat.name,
                          description: cat.description || '',
                          icon: cat.icon,
                          isActive: cat.isActive,
                        });
                        setCatModalOpen(true);
                      }}
                      className="text-xs font-bold text-[#176B45] hover:underline"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </DataCard>
      )}

      {/* Submission Review Modal */}
      <AdminModal
        isOpen={Boolean(reviewSub)}
        onClose={() => setReviewSub(null)}
        title={`Review Farmer Submission: ${reviewSub?.productName || ''}`}
        subtitle={`Submitted by ${reviewSub?.farmerName || ''} • Approving publishes immediately to Customer App`}
        maxWidth="2xl"
      >
        {reviewSub && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Approved Product Title</label>
                <input
                  value={overrideTitle}
                  onChange={e => setOverrideTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Selling Price (₹ / {reviewSub.unit})</label>
                <input
                  type="number"
                  min={1}
                  value={overridePrice}
                  onChange={e => setOverridePrice(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Approved Stock Quantity</label>
                <input
                  type="number"
                  min={0}
                  value={overrideQty}
                  onChange={e => setOverrideQty(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Admin Review Notes</label>
                <input
                  value={adminNotes}
                  onChange={e => setAdminNotes(e.target.value)}
                  placeholder="Feedback or QC notes for farmer"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">Marketplace Description</label>
              <textarea
                rows={3}
                value={overrideDesc}
                onChange={e => setOverrideDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100 dark:border-emerald-950">
              <button
                onClick={() => void handleReviewDecision('rejected')}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold inline-flex items-center gap-1"
              >
                <XCircle className="w-4 h-4" /> Reject
              </button>
              <button
                onClick={() => void handleReviewDecision('under_review')}
                className="px-4 py-2 rounded-xl bg-amber-500 text-white font-bold"
              >
                Mark Under Review
              </button>
              <button
                onClick={() => void handleReviewDecision('approved')}
                className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-4 h-4" /> Approve & Publish Live
              </button>
            </div>
          </div>
        )}
      </AdminModal>

      {/* Create / Edit Product Modal */}
      <AdminModal
        isOpen={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Edit Product: ${editingProduct.name}` : 'Create New Live Product'}
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Product Name *</label>
              <input
                required
                value={prodForm.name}
                onChange={e => setProdForm(p => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Category</label>
              <select
                value={prodForm.category}
                onChange={e => setProdForm(p => ({ ...p, category: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                {categories.map(c => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Selling Price (₹) *</label>
              <input
                required
                type="number"
                min={1}
                value={prodForm.price}
                onChange={e => setProdForm(p => ({ ...p, price: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Unit</label>
              <input
                required
                value={prodForm.unit}
                onChange={e => setProdForm(p => ({ ...p, unit: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Available Stock *</label>
              <input
                required
                type="number"
                min={0}
                value={prodForm.availableQuantity}
                onChange={e => setProdForm(p => ({ ...p, availableQuantity: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Verification Badge</label>
              <input
                value={prodForm.verificationBadge}
                onChange={e => setProdForm(p => ({ ...p, verificationBadge: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Product Image URL or Upload to Supabase Storage</label>
            <div className="flex gap-2">
              <input
                value={prodForm.imageUrl}
                onChange={e => setProdForm(p => ({ ...p, imageUrl: e.target.value }))}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
              <label className="px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 cursor-pointer inline-flex items-center gap-1 font-bold hover:bg-slate-50 dark:hover:bg-emerald-950/50">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? 'Uploading...' : 'Upload'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
              </label>
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Description</label>
            <textarea
              rows={3}
              value={prodForm.description}
              onChange={e => setProdForm(p => ({ ...p, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>

          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={prodForm.isPublished}
              onChange={e => setProdForm(p => ({ ...p, isPublished: e.target.checked }))}
            />
            <span>Publish immediately to Customer Application</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              {editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Category Modal */}
      <AdminModal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={catForm.id ? 'Edit Category' : 'Add Product Category'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4 text-xs">
          <div className="grid grid-cols-4 gap-3">
            <div>
              <label className="block font-bold mb-1">Icon</label>
              <input
                value={catForm.icon}
                onChange={e => setCatForm(c => ({ ...c, icon: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 text-center bg-white dark:bg-[#09120E]"
              />
            </div>
            <div className="col-span-3">
              <label className="block font-bold mb-1">Name *</label>
              <input
                required
                value={catForm.name}
                onChange={e => setCatForm(c => ({ ...c, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold mb-1">Description</label>
            <input
              value={catForm.description}
              onChange={e => setCatForm(c => ({ ...c, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={catForm.isActive}
              onChange={e => setCatForm(c => ({ ...c, isActive: e.target.checked }))}
            />
            <span>Active in Customer Storefront</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Save Category
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Product Batch Modal */}
      <AdminModal
        isOpen={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        title="Register Packed Product Batch"
      >
        <form onSubmit={handleCreateBatch} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold mb-1">Catalogue Product *</label>
            <select
              required
              value={batchForm.productId}
              onChange={e => setBatchForm(b => ({ ...b, productId: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            >
              <option value="">Select product...</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Source Farmer</label>
              <select
                value={batchForm.farmerId}
                onChange={e => setBatchForm(b => ({ ...b, farmerId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="">Not specified</option>
                {farmers.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Harvest Batch Link</label>
              <select
                value={batchForm.harvestBatchId}
                onChange={e => setBatchForm(b => ({ ...b, harvestBatchId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="">None</option>
                {harvestBatches.map(h => (
                  <option key={h.id} value={h.id}>
                    {h.cropName} ({h.expectedGrade})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-bold mb-1">Grade</label>
              <input
                required
                value={batchForm.grade}
                onChange={e => setBatchForm(b => ({ ...b, grade: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Packed Qty *</label>
              <input
                type="number"
                required
                min={1}
                value={batchForm.packedQuantity}
                onChange={e => setBatchForm(b => ({ ...b, packedQuantity: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Unit Price (₹) *</label>
              <input
                type="number"
                required
                min={1}
                value={batchForm.unitPrice}
                onChange={e => setBatchForm(b => ({ ...b, unitPrice: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold mb-1">Expiry Date (if applicable)</label>
            <input
              type="date"
              value={batchForm.expiryDate}
              onChange={e => setBatchForm(b => ({ ...b, expiryDate: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBatchModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Create Batch
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
