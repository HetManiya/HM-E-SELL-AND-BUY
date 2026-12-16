import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  IndianRupee,
  MessageSquare,
  Package,
  Plus,
  Sparkles,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import type { Order, Product, ReturnRequest, SellerPublic, Settlement } from '../types/marketplace';

type SellerTab = 'overview' | 'products' | 'orders' | 'settlements' | 'qa';

export const SellerDashboard: React.FC = () => {
  const { firebaseUser, categories, products, questions, signInWithGoogle, addToast } = useMarketplace();

  const [sellerDoc, setSellerDoc] = useState<SellerPublic | null>(null);
  const [loadingSeller, setLoadingSeller] = useState(true);
  const [sellerProducts, setSellerProducts] = useState<Product[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);
  const [sellerReturns, setSellerReturns] = useState<ReturnRequest[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [tab, setTab] = useState<SellerTab>('overview');

  // Registration form
  const [regForm, setRegForm] = useState({
    fullName: '',
    businessName: '',
    email: '',
    mobile: '',
    businessAddress: '',
    city: '',
    gstin: '',
    pan: '',
    bankAccountMasked: '',
    ifsc: '',
    documentsRef: 'GST_Certificate_&_PAN_Verified.pdf',
    agreementAccepted: false,
  });

  // Add/Edit Product form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prodForm, setProdForm] = useState({
    title: '',
    sku: '',
    brand: '',
    categoryId: 'electronics',
    subcategory: '',
    description: '',
    sellingPrice: 1499,
    originalPrice: 1999,
    stock: 25,
    colors: 'Matte Black, Silver',
    sizes: '',
    ramStorage: '',
    warranty: '1 Year Brand Warranty',
    returnPolicy: '7 Days Easy Replacement',
    hsnCode: '8517',
    gstRate: 18,
    imageUrl: '',
  });
  const [aiPriceAdvice, setAiPriceAdvice] = useState<{ recommendedPrice: number; expectedConversionLift: string; strategyNote: string } | null>(null);
  const [loadingAiPrice, setLoadingAiPrice] = useState(false);

  // CSV bulk upload
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  // Q&A reply drafts
  const [qaReplies, setQaReplies] = useState<Record<string, string>>({});

  // Shipping info drafts
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, { carrier: string; trackingCode: string }>>({});

  const uid = firebaseUser?.uid;

  useEffect(() => {
    if (!uid) {
      setLoadingSeller(false);
      return;
    }
    setRegForm((prev) => ({
      ...prev,
      fullName: prev.fullName || firebaseUser?.displayName || '',
      email: prev.email || firebaseUser?.email || '',
    }));

    const unsubSeller = onSnapshot(
      doc(db, 'sellers', uid),
      (snap) => {
        setSellerDoc(snap.exists() ? (snap.data() as SellerPublic) : null);
        setLoadingSeller(false);
      },
      () => setLoadingSeller(false)
    );

    const unsubProds = onSnapshot(
      query(collection(db, 'products'), where('sellerId', '==', uid), limit(60)),
      (snap) => setSellerProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))),
      (err) => console.warn('Seller products:', err.message)
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('sellerIds', 'array-contains', uid), limit(50)),
      (snap) => setSellerOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))),
      (err) => console.warn('Seller orders:', err.message)
    );

    const unsubReturns = onSnapshot(
      query(collection(db, 'returns'), where('sellerId', '==', uid), limit(40)),
      (snap) => setSellerReturns(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReturnRequest, 'id'>) }))),
      (err) => console.warn('Seller returns:', err.message)
    );

    const unsubSettlements = onSnapshot(
      query(collection(db, 'settlements'), where('sellerId', '==', uid), limit(50)),
      (snap) => setSettlements(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Settlement, 'id'>) }))),
      (err) => console.warn('Seller settlements:', err.message)
    );

    return () => {
      unsubSeller();
      unsubProds();
      unsubOrders();
      unsubReturns();
      unsubSettlements();
    };
  }, [uid, firebaseUser]);

  const metrics = useMemo(() => {
    const totalOrders = sellerOrders.length;
    const pendingOrders = sellerOrders.filter((o) => ['Order Placed', 'Payment Confirmed', 'Processing', 'Packed'].includes(o.status)).length;
    const completedOrders = sellerOrders.filter((o) => o.status === 'Delivered').length;
    const cancelledOrders = sellerOrders.filter((o) => o.status === 'Cancelled').length;
    const revenue = sellerOrders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.items.filter((i) => i.sellerId === uid).reduce((s, i) => s + i.price * i.qty, 0), 0);
    return { totalOrders, pendingOrders, completedOrders, cancelledOrders, revenue };
  }, [sellerOrders, uid]);

  const sellerQuestions = useMemo(() => {
    const myProdIds = new Set(sellerProducts.map((p) => p.id));
    return questions.filter((q) => myProdIds.has(q.productId));
  }, [questions, sellerProducts]);

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Store className="w-10 h-10 text-blue-600 mx-auto" />
        <h1 className="text-xl font-display font-bold">HM Seller Hub</h1>
        <p className="text-xs text-slate-500">Sign in to register your storefront, list products, fulfill orders, and track settlements.</p>
        <button type="button" onClick={signInWithGoogle} className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold">
          Sign in with Google
        </button>
      </div>
    );
  }

  if (loadingSeller) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-sm text-slate-500">Loading Seller Hub...</div>;
  }

  const handleRegisterSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !regForm.agreementAccepted) {
      addToast('Please accept the HM Seller Agreement to apply.', 'error');
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'sellers', uid), {
        sellerId: uid,
        uid,
        businessName: regForm.businessName.trim().slice(0, 100),
        city: regForm.city.trim().slice(0, 80) || 'India',
        status: 'pending',
        rating: 4.5,
        totalSales: 0,
        commissionRate: 10,
        availableBalance: 0,
        featured: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'sellers', uid, 'private', 'kyc'), {
        sellerId: uid,
        uid,
        fullName: regForm.fullName.trim().slice(0, 100),
        email: regForm.email.trim().slice(0, 160),
        mobile: regForm.mobile.trim().slice(0, 20),
        businessAddress: regForm.businessAddress.trim().slice(0, 300),
        gstin: regForm.gstin.trim().slice(0, 20),
        pan: regForm.pan.trim().slice(0, 15),
        bankAccountMasked: regForm.bankAccountMasked.trim().slice(0, 32),
        ifsc: regForm.ifsc.trim().slice(0, 15),
        documentsRef: regForm.documentsRef.trim().slice(0, 200),
        agreementAccepted: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      addToast('Seller application submitted for Admin verification!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sellers/${uid}`);
    }
  };

  if (!sellerDoc) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 space-y-6">
          <div>
            <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">HM Vendor Onboarding</p>
            <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1">Register as an HM Seller</h1>
            <p className="text-xs text-slate-500 mt-1">Submit your business, GSTIN, PAN, and bank settlement details for verification.</p>
          </div>

          <form onSubmit={handleRegisterSeller} className="grid sm:grid-cols-2 gap-4 text-xs">
            <input required placeholder="Full Name" value={regForm.fullName} onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5" />
            <input required placeholder="Business / Store Name" value={regForm.businessName} onChange={(e) => setRegForm({ ...regForm, businessName: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5" />
            <input required type="email" placeholder="Business Email" value={regForm.email} onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5" />
            <input required placeholder="Mobile Number" value={regForm.mobile} onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-num" />
            <input required placeholder="Business Address" value={regForm.businessAddress} onChange={(e) => setRegForm({ ...regForm, businessAddress: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5" />
            <input required placeholder="City" value={regForm.city} onChange={(e) => setRegForm({ ...regForm, city: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5" />
            <input placeholder="GSTIN (15-char)" value={regForm.gstin} onChange={(e) => setRegForm({ ...regForm, gstin: e.target.value.toUpperCase() })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-num" />
            <input placeholder="PAN Number" value={regForm.pan} onChange={(e) => setRegForm({ ...regForm, pan: e.target.value.toUpperCase() })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-num" />
            <input placeholder="Bank Account (Masked e.g. XXXX-4821)" value={regForm.bankAccountMasked} onChange={(e) => setRegForm({ ...regForm, bankAccountMasked: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-num" />
            <input placeholder="Bank IFSC Code" value={regForm.ifsc} onChange={(e) => setRegForm({ ...regForm, ifsc: e.target.value.toUpperCase() })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-num" />
            <input placeholder="KYC Document Reference" value={regForm.documentsRef} onChange={(e) => setRegForm({ ...regForm, documentsRef: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5" />
            <label className="sm:col-span-2 flex items-center gap-2 cursor-pointer pt-2">
              <input type="checkbox" checked={regForm.agreementAccepted} onChange={(e) => setRegForm({ ...regForm, agreementAccepted: e.target.checked })} className="accent-blue-600" />
              <span>I confirm all KYC details are accurate and accept the HM Marketplace Seller Agreement & Commission Terms.</span>
            </label>
            <div className="sm:col-span-2 flex justify-end pt-2">
              <button type="submit" className="px-6 py-2.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700">
                Submit Seller Application
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (sellerDoc.status !== 'approved') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Clock className="w-10 h-10 text-amber-500 mx-auto" />
        <h1 className="text-xl font-display font-bold">Seller Verification: {sellerDoc.status.toUpperCase()}</h1>
        <p className="text-xs text-slate-500">
          Storefront <strong>{sellerDoc.businessName}</strong> is currently <strong>{sellerDoc.status}</strong>. Once an Admin approves your KYC documents in the Admin Portal, your Seller Dashboard and product publishing tools unlock automatically.
        </p>
      </div>
    );
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    const id = editingId || `prd_${Date.now()}`;
    const discountPercent = Math.max(0, Math.round(((prodForm.originalPrice - prodForm.sellingPrice) / prodForm.originalPrice) * 100));
    const payload = {
      sellerId: uid,
      sellerName: sellerDoc.businessName,
      title: prodForm.title.trim().slice(0, 180),
      sku: prodForm.sku.trim().slice(0, 64),
      brand: prodForm.brand.trim().slice(0, 80),
      categoryId: prodForm.categoryId,
      subcategory: prodForm.subcategory.trim().slice(0, 80),
      description: prodForm.description.trim().slice(0, 2500),
      sellingPrice: Number(prodForm.sellingPrice),
      originalPrice: Number(prodForm.originalPrice),
      discountPercent,
      stock: Math.max(0, Math.floor(Number(prodForm.stock))),
      colors: prodForm.colors ? prodForm.colors.split(',').map((s) => s.trim()).filter(Boolean) : [],
      sizes: prodForm.sizes ? prodForm.sizes.split(',').map((s) => s.trim()).filter(Boolean) : [],
      ramStorage: prodForm.ramStorage ? prodForm.ramStorage.split(',').map((s) => s.trim()).filter(Boolean) : [],
      images: prodForm.imageUrl ? [prodForm.imageUrl.trim()] : [],
      warranty: prodForm.warranty.trim().slice(0, 140),
      returnPolicy: prodForm.returnPolicy.trim().slice(0, 140),
      hsnCode: prodForm.hsnCode.trim().slice(0, 16),
      gstRate: Number(prodForm.gstRate),
      approvalStatus: editingId ? (sellerProducts.find((p) => p.id === editingId)?.approvalStatus ?? 'pending') : 'pending',
      updatedAt: serverTimestamp(),
      ...(editingId ? {} : { createdAt: serverTimestamp(), ratingAvg: 4.5, ratingCount: 0, isNewArrival: true }),
    };

    try {
      if (editingId) {
        const existingSnap = await getDoc(doc(db, 'products', editingId));
        if (existingSnap.exists()) {
          await updateDoc(doc(db, 'products', editingId), {
            title: payload.title,
            description: payload.description,
            sellingPrice: payload.sellingPrice,
            originalPrice: payload.originalPrice,
            discountPercent: payload.discountPercent,
            stock: payload.stock,
            colors: payload.colors,
            sizes: payload.sizes,
            ramStorage: payload.ramStorage,
            images: payload.images,
            warranty: payload.warranty,
            returnPolicy: payload.returnPolicy,
            updatedAt: serverTimestamp(),
          });
        }
        addToast('Product updated!', 'success');
      } else {
        await setDoc(doc(db, 'products', id), payload);
        addToast('Product submitted for Admin approval!', 'success');
      }
      setEditingId(null);
      setProdForm({ ...prodForm, title: '', sku: '', brand: '', description: '', imageUrl: '' });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    }
  };

  const handleAiPricing = async () => {
    if (!prodForm.title || prodForm.sellingPrice <= 0) {
      addToast('Enter product title and selling price first.', 'info');
      return;
    }
    setLoadingAiPrice(true);
    try {
      const peerPrices = products.filter((p) => p.categoryId === prodForm.categoryId).map((p) => p.sellingPrice).slice(0, 10);
      const res = await fetch('/api/ai/seller-pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: prodForm.title,
          category: prodForm.categoryId,
          currentPrice: prodForm.sellingPrice,
          mrp: prodForm.originalPrice,
          peerPrices,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || 'Pricing AI unavailable.', 'error');
      } else {
        setAiPriceAdvice(data);
      }
    } catch {
      addToast('Failed to fetch AI pricing recommendation.', 'error');
    } finally {
      setLoadingAiPrice(false);
    }
  };

  const handleBulkCsvUpload = async () => {
    if (!uid || !csvText.trim()) return;
    setImportingCsv(true);
    try {
      const res = await fetch('/api/seller/parse-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || 'CSV parse failed.', 'error');
        setImportingCsv(false);
        return;
      }
      const batch = writeBatch(db);
      (data.products as Record<string, unknown>[]).forEach((item, idx) => {
        const pid = `csv_${Date.now()}_${idx}`;
        batch.set(doc(db, 'products', pid), {
          ...item,
          sellerId: uid,
          sellerName: sellerDoc.businessName,
          approvalStatus: 'pending',
          ratingAvg: 4.5,
          ratingCount: 0,
          isNewArrival: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      addToast(`Imported ${data.products.length} products (${data.errors.length} skipped).`, 'success');
      setCsvText('');
    } catch {
      addToast('Bulk upload failed.', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleUpdateOrderStatus = async (order: Order, nextStatus: Order['status']) => {
    const draft = trackingDrafts[order.id];
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        ...(draft?.carrier ? { carrier: draft.carrier } : {}),
        ...(draft?.trackingCode ? { trackingCode: draft.trackingCode } : {}),
        timeline: [...order.timeline, { status: nextStatus, note: `Updated by ${sellerDoc.businessName}`, timestamp: new Date().toISOString() }],
        updatedAt: serverTimestamp(),
      });
      addToast(`Order ${order.orderNumber} updated to ${nextStatus}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const downloadSampleCsv = () => {
    const sample =
      'title,sku,brand,categoryId,subcategory,sellingPrice,originalPrice,stock,description,warranty,hsnCode,gstRate\n' +
      'Nordic Ceramic Pour-Over Dripper,NRD-DRP-01,NordOak,kitchen-appliances,Coffee & Espresso,1299,1799,40,Hand-glazed stoneware pour-over coffee dripper,1 Year Warranty,6912,12';
    const blob = new Blob([sample], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hm_bulk_products_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500">Seller Hub · Commission {sellerDoc.commissionRate}%</p>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">{sellerDoc.businessName}</h1>
        </div>
        <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          {(
            [
              ['overview', 'Analytics'],
              ['products', `Products (${sellerProducts.length})`],
              ['orders', `Orders (${sellerOrders.length})`],
              ['settlements', 'Settlements'],
              ['qa', `Q&A (${sellerQuestions.length})`],
            ] as [SellerTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                tab === id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview KPIs */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[
              ['Total Revenue', formatINR(metrics.revenue)],
              ['Available Balance', formatINR(sellerDoc.availableBalance)],
              ['Total Orders', String(metrics.totalOrders)],
              ['Pending Orders', String(metrics.pendingOrders)],
              ['Completed', String(metrics.completedOrders)],
              ['Cancelled', String(metrics.cancelledOrders)],
            ].map(([label, val]) => (
              <div key={label} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="text-xl font-bold font-mono-num text-slate-900 dark:text-white mt-1">{val}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <h2 className="text-base font-semibold mb-3">Product Catalog Performance</h2>
            {sellerProducts.length === 0 ? (
              <p className="text-xs text-slate-500">No products uploaded yet. Switch to the Products tab to add listings.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-4">Title</th>
                      <th className="py-2 pr-4">SKU</th>
                      <th className="py-2 pr-4">Price</th>
                      <th className="py-2 pr-4">Stock</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sellerProducts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-4 font-medium">{p.title}</td>
                        <td className="py-2.5 pr-4 font-mono-num">{p.sku}</td>
                        <td className="py-2.5 pr-4 font-mono-num">{formatINR(p.sellingPrice)}</td>
                        <td className="py-2.5 pr-4 font-mono-num">{p.stock}</td>
                        <td className="py-2.5 uppercase font-semibold">{p.approvalStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Products & Bulk CSV */}
      {tab === 'products' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveProduct} className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" /> {editingId ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={handleAiPricing}
                disabled={loadingAiPrice}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-600 text-blue-600 font-semibold hover:bg-blue-50 dark:hover:bg-blue-950/30"
              >
                <Sparkles className="w-3.5 h-3.5" /> {loadingAiPrice ? 'Analyzing...' : 'AI Price Advisor'}
              </button>
            </div>

            {aiPriceAdvice && (
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 space-y-1">
                <p className="font-semibold text-blue-900 dark:text-blue-200">
                  Suggested Optimal Price: {formatINR(aiPriceAdvice.recommendedPrice)} ({aiPriceAdvice.expectedConversionLift})
                </p>
                <p className="text-blue-800 dark:text-blue-300">{aiPriceAdvice.strategyNote}</p>
                <button
                  type="button"
                  onClick={() => setProdForm({ ...prodForm, sellingPrice: aiPriceAdvice.recommendedPrice })}
                  className="text-blue-700 dark:text-blue-300 font-semibold underline"
                >
                  Apply Suggested Price
                </button>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <input required placeholder="Product Title" value={prodForm.title} onChange={(e) => setProdForm({ ...prodForm, title: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input required placeholder="SKU" value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
              <input required placeholder="Brand" value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <select value={prodForm.categoryId} onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input placeholder="Subcategory" value={prodForm.subcategory} onChange={(e) => setProdForm({ ...prodForm, subcategory: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input required type="number" min={1} placeholder="Selling Price (₹)" value={prodForm.sellingPrice} onChange={(e) => setProdForm({ ...prodForm, sellingPrice: Number(e.target.value) })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
              <input required type="number" min={1} placeholder="Original MRP (₹)" value={prodForm.originalPrice} onChange={(e) => setProdForm({ ...prodForm, originalPrice: Number(e.target.value) })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
              <input required type="number" min={0} placeholder="Stock Quantity" value={prodForm.stock} onChange={(e) => setProdForm({ ...prodForm, stock: Number(e.target.value) })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
              <input placeholder="HSN Code" value={prodForm.hsnCode} onChange={(e) => setProdForm({ ...prodForm, hsnCode: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
              <input placeholder="Colors (comma-separated)" value={prodForm.colors} onChange={(e) => setProdForm({ ...prodForm, colors: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input placeholder="Sizes (comma-separated)" value={prodForm.sizes} onChange={(e) => setProdForm({ ...prodForm, sizes: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input placeholder="Image URL (optional)" value={prodForm.imageUrl} onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <textarea rows={3} placeholder="Description" value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="px-5 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700">
                {editingId ? 'Save Changes' : 'Publish Product'}
              </button>
              {editingId && (
                <button type="button" onClick={() => setEditingId(null)} className="px-4 py-2 rounded-lg border border-slate-300">
                  Cancel
                </button>
              )}
            </div>
          </form>

          {/* Bulk CSV & Product List */}
          <div className="lg:col-span-6 space-y-6">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-blue-600" /> Bulk Import via CSV
                </h2>
                <button type="button" onClick={downloadSampleCsv} className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline">
                  <Download className="w-3.5 h-3.5" /> Sample CSV
                </button>
              </div>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Paste CSV rows with header: title,sku,brand,categoryId,sellingPrice,originalPrice,stock..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent p-3 font-mono-num"
              />
              <button
                type="button"
                disabled={importingCsv || !csvText.trim()}
                onClick={handleBulkCsvUpload}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-semibold disabled:opacity-40"
              >
                {importingCsv ? 'Importing...' : 'Validate & Import CSV'}
              </button>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h3 className="text-sm font-semibold">Your Listings</h3>
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {sellerProducts.map((p) => (
                  <div key={p.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{p.title}</p>
                      <p className="text-slate-500">
                        {formatINR(p.sellingPrice)} · Stock {p.stock} · <span className="uppercase font-semibold">{p.approvalStatus}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(p.id);
                          setProdForm({
                            title: p.title,
                            sku: p.sku,
                            brand: p.brand,
                            categoryId: p.categoryId,
                            subcategory: p.subcategory || '',
                            description: p.description || '',
                            sellingPrice: p.sellingPrice,
                            originalPrice: p.originalPrice,
                            stock: p.stock,
                            colors: (p.colors || []).join(', '),
                            sizes: (p.sizes || []).join(', '),
                            ramStorage: (p.ramStorage || []).join(', '),
                            warranty: p.warranty || '',
                            returnPolicy: p.returnPolicy || '',
                            hsnCode: p.hsnCode || '8517',
                            gstRate: p.gstRate ?? 18,
                            imageUrl: p.images?.[0] || '',
                          });
                        }}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDoc(doc(db, 'products', p.id))}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        aria-label="Delete product"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Orders & Returns */}
      {tab === 'orders' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600" /> Order Fulfillment Queue
            </h2>
            {sellerOrders.length === 0 ? (
              <p className="text-xs text-slate-500">No incoming orders yet.</p>
            ) : (
              sellerOrders.map((ord) => (
                <div key={ord.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm">
                        {ord.orderNumber} · {ord.status}
                      </p>
                      <p className="text-slate-500">
                        {ord.shippingAddress.fullName}, {ord.shippingAddress.city} ({ord.shippingAddress.pincode})
                      </p>
                    </div>
                    <span className="font-mono-num font-bold text-sm">{formatINR(ord.totalAmount)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      placeholder="Carrier (e.g. Delhivery)"
                      value={trackingDrafts[ord.id]?.carrier ?? ord.carrier ?? ''}
                      onChange={(e) =>
                        setTrackingDrafts((prev) => ({
                          ...prev,
                          [ord.id]: { carrier: e.target.value, trackingCode: prev[ord.id]?.trackingCode ?? ord.trackingCode ?? '' },
                        }))
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5"
                    />
                    <input
                      placeholder="AWB Tracking #"
                      value={trackingDrafts[ord.id]?.trackingCode ?? ord.trackingCode ?? ''}
                      onChange={(e) =>
                        setTrackingDrafts((prev) => ({
                          ...prev,
                          [ord.id]: { carrier: prev[ord.id]?.carrier ?? ord.carrier ?? '', trackingCode: e.target.value },
                        }))
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5 font-mono-num"
                    />
                    {(['Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleUpdateOrderStatus(ord, st)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-blue-600 hover:text-white transition-colors"
                      >
                        Mark {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {sellerReturns.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h3 className="text-sm font-semibold">Return Requests</h3>
              {sellerReturns.map((ret) => (
                <div key={ret.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold">
                      Order {ret.orderId} · {ret.type.toUpperCase()} ({ret.status})
                    </p>
                    <p className="text-slate-500">{ret.reason}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateDoc(doc(db, 'returns', ret.id), { status: 'Return Approved', updatedAt: serverTimestamp() })}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      Approve Return
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDoc(doc(db, 'returns', ret.id), { status: 'Rejected', updatedAt: serverTimestamp() })}
                      className="px-3 py-1.5 rounded-lg border border-red-300 text-red-600"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Settlements */}
      {tab === 'settlements' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-blue-600" /> Commission & Settlement Ledger
          </h2>
          {settlements.length === 0 ? (
            <p className="text-xs text-slate-500">No settlement entries generated yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-4">Order ID</th>
                    <th className="py-2 pr-4">Gross</th>
                    <th className="py-2 pr-4">Commission</th>
                    <th className="py-2 pr-4">Net Payout</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {settlements.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-4 font-mono-num">{s.orderId}</td>
                      <td className="py-2.5 pr-4 font-mono-num">{formatINR(s.grossAmount)}</td>
                      <td className="py-2.5 pr-4 font-mono-num">
                        -{formatINR(s.commissionAmount)} ({s.commissionRate}%)
                      </td>
                      <td className="py-2.5 pr-4 font-mono-num font-bold">{formatINR(s.netAmount)}</td>
                      <td className="py-2.5 uppercase font-semibold inline-flex items-center gap-1">
                        {s.status === 'settled' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                        {s.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Customer Q&A */}
      {tab === 'qa' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-600" /> Customer Product Questions
          </h2>
          {sellerQuestions.length === 0 ? (
            <p className="text-xs text-slate-500">No questions on your listings yet.</p>
          ) : (
            sellerQuestions.map((qa) => (
              <div key={qa.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                <p className="font-semibold">Q: {qa.question}</p>
                {qa.answer ? (
                  <p className="text-emerald-700 dark:text-emerald-400">Answered: {qa.answer}</p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      placeholder="Write seller answer..."
                      value={qaReplies[qa.id] || ''}
                      onChange={(e) => setQaReplies({ ...qaReplies, [qa.id]: e.target.value })}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const ans = (qaReplies[qa.id] || '').trim();
                        if (!ans) return;
                        await updateDoc(doc(db, 'questions', qa.id), {
                          answer: ans,
                          answeredBy: sellerDoc.businessName,
                          answeredAt: serverTimestamp(),
                        });
                        addToast('Answer published', 'success');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold"
                    >
                      Reply
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
