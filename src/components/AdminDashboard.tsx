import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  FileText,
  Layers,
  Package,
  ShieldCheck,
  Tag,
  Users,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import type {
  AuditLog,
  Coupon,
  Order,
  Product,
  Promotion,
  SellerPublic,
  Settlement,
  SupportTicket,
  UserPublic,
} from '../types/marketplace';

type AdminTab = 'overview' | 'users' | 'sellers' | 'catalog' | 'orders' | 'marketing' | 'cms' | 'audit';

export const AdminDashboard: React.FC = () => {
  const {
    firebaseUser,
    isAdmin,
    categories,
    products,
    siteConfig,
    publishInitialCatalogToFirestore,
    addToast,
  } = useMarketplace();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [allUsers, setAllUsers] = useState<UserPublic[]>([]);
  const [allSellers, setAllSellers] = useState<SellerPublic[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [allSettlements, setAllSettlements] = useState<Settlement[]>([]);
  const [allCoupons, setAllCoupons] = useState<Coupon[]>([]);
  const [allPromotions, setAllPromotions] = useState<Promotion[]>([]);
  const [allTickets, setAllTickets] = useState<SupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [userSearch, setUserSearch] = useState('');

  // Dynamic Category Form
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catSubs, setCatSubs] = useState('');

  // Coupon Form
  const [couponForm, setCouponForm] = useState({
    code: '',
    title: '',
    discountType: 'percent' as Coupon['discountType'],
    value: 15,
    minOrder: 999,
    maxDiscount: 1500,
    usageLimit: 1000,
  });

  // Promo Form
  const [promoForm, setPromoForm] = useState({
    title: '',
    subtitle: '',
    type: 'banner' as Promotion['type'],
    discountLabel: '',
  });

  // CMS Form
  const [cmsForm, setCmsForm] = useState({
    heroHeadline: siteConfig.heroHeadline,
    heroSubheadline: siteConfig.heroSubheadline,
    supportEmail: siteConfig.supportEmail,
    supportPhone: siteConfig.supportPhone || '',
    returnPolicyText: siteConfig.returnPolicyText || '',
  });

  // Support replies
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isAdmin) return;
    const unsubs: (() => void)[] = [];
    unsubs.push(onSnapshot(query(collection(db, 'users'), limit(100)), (s) => setAllUsers(s.docs.map((d) => d.data() as UserPublic))));
    unsubs.push(onSnapshot(query(collection(db, 'sellers'), limit(100)), (s) => setAllSellers(s.docs.map((d) => d.data() as SellerPublic))));
    unsubs.push(onSnapshot(query(collection(db, 'products'), limit(150)), (s) => setAllProducts(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })))));
    unsubs.push(onSnapshot(query(collection(db, 'orders'), limit(100)), (s) => setAllOrders(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })))));
    unsubs.push(onSnapshot(query(collection(db, 'settlements'), limit(100)), (s) => setAllSettlements(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Settlement, 'id'>) })))));
    unsubs.push(onSnapshot(query(collection(db, 'coupons'), limit(50)), (s) => setAllCoupons(s.docs.map((d) => d.data() as Coupon))));
    unsubs.push(onSnapshot(query(collection(db, 'promotions'), limit(50)), (s) => setAllPromotions(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Promotion, 'id'>) })))));
    unsubs.push(onSnapshot(query(collection(db, 'supportTickets'), limit(60)), (s) => setAllTickets(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) })))));
    unsubs.push(onSnapshot(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(60)), (s) => setAuditLogs(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })))));
    return () => unsubs.forEach((u) => u());
  }, [isAdmin]);

  const logAudit = async (action: string, targetType: string, targetId: string, details: string) => {
    if (!firebaseUser) return;
    await setDoc(doc(db, 'auditLogs', `log_${Date.now()}`), {
      actorUid: firebaseUser.uid,
      action,
      targetType,
      targetId,
      details,
      createdAt: serverTimestamp(),
    }).catch(() => {});
  };

  const kpis = useMemo(() => {
    const revenue = allOrders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + o.totalAmount, 0);
    const pendingOrders = allOrders.filter((o) => ['Order Placed', 'Payment Confirmed', 'Processing'].includes(o.status)).length;
    const pendingSellers = allSellers.filter((s) => s.status === 'pending').length;
    const refunds = allOrders.filter((o) => o.status.includes('Refund')).length;
    return {
      customers: allUsers.length,
      sellers: allSellers.length,
      products: allProducts.length || products.length,
      orders: allOrders.length,
      revenue,
      pendingOrders,
      pendingSellers,
      refunds,
    };
  }, [allUsers, allSellers, allProducts, products, allOrders]);

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-3">
        <ShieldCheck className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="text-xl font-display font-bold">Admin Portal Restricted</h1>
        <p className="text-xs text-slate-500">Sign in with your verified administrator account to access marketplace controls.</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-blue-600 font-semibold uppercase tracking-wider">HM Control Plane</p>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Administrator Portal</h1>
        </div>
        <button
          type="button"
          onClick={publishInitialCatalogToFirestore}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:opacity-90"
        >
          <Database className="w-3.5 h-3.5" /> Publish Initial Catalog to Firestore
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto no-scrollbar">
        {(
          [
            ['overview', 'Overview'],
            ['users', `Users (${allUsers.length})`],
            ['sellers', `Sellers (${allSellers.length})`],
            ['catalog', 'Products & Categories'],
            ['orders', `Orders (${allOrders.length})`],
            ['marketing', 'Offers & Coupons'],
            ['cms', 'CMS & Support'],
            ['audit', 'Audit Logs'],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              tab === id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Overview */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              ['Registered Users', String(kpis.customers)],
              ['Active & Pending Sellers', `${kpis.sellers} (${kpis.pendingSellers} pending)`],
              ['Total Catalog Products', String(kpis.products)],
              ['Total Orders', `${kpis.orders} (${kpis.pendingOrders} pending)`],
              ['Gross Marketplace Revenue', formatINR(kpis.revenue)],
              ['Refunded Orders', String(kpis.refunds)],
              ['Active Coupons', String(allCoupons.filter((c) => c.isActive).length)],
              ['Open Support Tickets', String(allTickets.filter((t) => t.status !== 'resolved').length)],
            ].map(([label, val]) => (
              <div key={label} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="text-lg font-bold font-mono-num text-slate-900 dark:text-white mt-1">{val}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h2 className="text-base font-semibold">Category Distribution</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {categories.slice(0, 9).map((c) => {
                const count = products.filter((p) => p.categoryId === c.id).length;
                const pct = Math.min(100, Math.max(8, count * 18));
                return (
                  <div key={c.id} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="truncate font-medium">{c.name}</span>
                      <span className="font-mono-num text-slate-500">{count} SKUs</span>
                    </div>
                    <div className="h-2 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Users */}
      {tab === 'users' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" /> User & Role Management
            </h2>
            <input
              placeholder="Search user name or UID..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-xs"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">User</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Points</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allUsers
                  .filter((u) => !userSearch || u.displayName.toLowerCase().includes(userSearch.toLowerCase()) || u.uid.includes(userSearch))
                  .map((u) => (
                    <tr key={u.uid}>
                      <td className="py-2.5 pr-4">
                        <p className="font-semibold">{u.displayName}</p>
                        <p className="text-slate-500 font-mono-num">{u.uid.slice(0, 12)}...</p>
                      </td>
                      <td className="py-2.5 pr-4 uppercase">{u.role}</td>
                      <td className="py-2.5 pr-4 font-mono-num">{u.loyaltyPoints}</td>
                      <td className="py-2.5 pr-4 uppercase font-semibold">{u.status}</td>
                      <td className="py-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = u.status === 'active' ? 'suspended' : 'active';
                            await updateDoc(doc(db, 'users', u.uid), { status: nextStatus, updatedAt: serverTimestamp() });
                            await logAudit(`USER_${nextStatus.toUpperCase()}`, 'user', u.uid, `Set status to ${nextStatus}`);
                            addToast(`User ${u.displayName} ${nextStatus}`, 'info');
                          }}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            const nextRole = e.target.value as UserPublic['role'];
                            await updateDoc(doc(db, 'users', u.uid), { role: nextRole, updatedAt: serverTimestamp() });
                            if (nextRole === 'admin') {
                              await setDoc(doc(db, 'admins', u.uid), { ...u, role: 'admin', updatedAt: serverTimestamp() });
                            }
                            await logAudit('ROLE_CHANGE', 'user', u.uid, `Role -> ${nextRole}`);
                            addToast(`Role updated to ${nextRole}`, 'success');
                          }}
                          className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                        >
                          <option value="customer">customer</option>
                          <option value="seller">seller</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sellers & Settlements */}
      {tab === 'sellers' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold">Seller Approvals & Commissions</h2>
            {allSellers.length === 0 ? (
              <p className="text-xs text-slate-500">No seller registrations in Firestore yet.</p>
            ) : (
              <div className="space-y-3">
                {allSellers.map((s) => (
                  <div key={s.sellerId} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div>
                      <p className="font-semibold text-sm">{s.businessName}</p>
                      <p className="text-slate-500">
                        {s.city || 'India'} · Commission {s.commissionRate}% · Status: <strong className="uppercase">{s.status}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'sellers', s.sellerId), { status: 'approved', updatedAt: serverTimestamp() });
                          await logAudit('SELLER_APPROVED', 'seller', s.sellerId, s.businessName);
                          addToast(`${s.businessName} approved!`, 'success');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'sellers', s.sellerId), { status: 'suspended', updatedAt: serverTimestamp() });
                          await logAudit('SELLER_SUSPENDED', 'seller', s.sellerId, s.businessName);
                          addToast(`${s.businessName} suspended.`, 'info');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 text-red-600"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Suspend
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h3 className="text-sm font-semibold">Pending Seller Settlements ({allSettlements.filter((s) => s.status === 'pending').length})</h3>
            {allSettlements.map((stl) => (
              <div key={stl.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-mono-num">
                  Seller {stl.sellerId.slice(0, 10)} · Order {stl.orderId} · Net {formatINR(stl.netAmount)} ({stl.status})
                </span>
                {stl.status === 'pending' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'settlements', stl.id), { status: 'settled', updatedAt: serverTimestamp() });
                      await logAudit('SETTLEMENT_PAID', 'settlement', stl.id, `Paid ${stl.netAmount}`);
                      addToast('Settlement marked as paid', 'success');
                    }}
                    className="px-3 py-1 rounded-lg bg-blue-600 text-white font-semibold"
                  >
                    Mark Settled
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Products & Dynamic Categories */}
      {tab === 'catalog' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" /> Add Dynamic Category (Zero Code)
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const slug = (catSlug || catName).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                if (!catName.trim() || !slug) return;
                try {
                  await setDoc(doc(db, 'categories', slug), {
                    name: catName.trim(),
                    slug,
                    subcategories: catSubs.split(',').map((s) => s.trim()).filter(Boolean),
                    isActive: true,
                    displayOrder: categories.length + 1,
                    createdAt: serverTimestamp(),
                  });
                  await logAudit('CATEGORY_CREATED', 'category', slug, catName);
                  addToast(`Category "${catName}" added live!`, 'success');
                  setCatName('');
                  setCatSlug('');
                  setCatSubs('');
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `categories/${slug}`);
                }
              }}
              className="space-y-3"
            >
              <input required placeholder="Category Name (e.g. Musical Instruments)" value={catName} onChange={(e) => setCatName(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input placeholder="Slug (auto-generated if empty)" value={catSlug} onChange={(e) => setCatSlug(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
              <input placeholder="Subcategories (comma-separated)" value={catSubs} onChange={(e) => setCatSubs(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
                Create Category
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h2 className="text-base font-semibold">Product Moderation Queue ({allProducts.length} Firestore Listings)</h2>
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
              {allProducts.map((p) => (
                <div key={p.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{p.title}</p>
                    <p className="text-slate-500">
                      {p.sellerName} · {formatINR(p.sellingPrice)} · <strong className="uppercase">{p.approvalStatus}</strong>
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {p.approvalStatus !== 'approved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'products', p.id), { approvalStatus: 'approved', updatedAt: serverTimestamp() });
                          await logAudit('PRODUCT_APPROVED', 'product', p.id, p.title);
                          addToast('Product approved for storefront', 'success');
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                      >
                        Approve
                      </button>
                    )}
                    {p.approvalStatus !== 'rejected' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'products', p.id), { approvalStatus: 'rejected', updatedAt: serverTimestamp() });
                          await logAudit('PRODUCT_REJECTED', 'product', p.id, p.title);
                          addToast('Product rejected', 'info');
                        }}
                        className="px-2.5 py-1 rounded border border-amber-400 text-amber-700"
                      >
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'products', p.id))}
                      className="px-2.5 py-1 rounded border border-red-300 text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Orders */}
      {tab === 'orders' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Package className="w-4 h-4 text-blue-600" /> All Marketplace Orders
          </h2>
          {allOrders.map((ord) => (
            <div key={ord.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-semibold text-sm">
                  {ord.orderNumber} · {ord.status}
                </p>
                <p className="text-slate-500">
                  {ord.shippingAddress.fullName} · {formatINR(ord.totalAmount)} · {ord.paymentMethod.toUpperCase()} ({ord.paymentStatus})
                </p>
              </div>
              <select
                value={ord.status}
                onChange={async (e) => {
                  const next = e.target.value as Order['status'];
                  await updateDoc(doc(db, 'orders', ord.id), {
                    status: next,
                    timeline: [...ord.timeline, { status: next, note: 'Updated by Admin', timestamp: new Date().toISOString() }],
                    updatedAt: serverTimestamp(),
                  });
                  await logAudit('ORDER_STATUS', 'order', ord.id, next);
                  addToast(`Order ${ord.orderNumber} -> ${next}`, 'success');
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
              >
                {['Order Placed', 'Payment Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Return Requested', 'Return Approved', 'Refund Initiated', 'Refund Completed'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {/* Offers & Marketing */}
      {tab === 'marketing' && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const code = couponForm.code.trim().toUpperCase();
              if (!code) return;
              await setDoc(doc(db, 'coupons', code), {
                ...couponForm,
                code,
                usedCount: 0,
                firstOrderOnly: false,
                isActive: true,
              });
              await logAudit('COUPON_CREATED', 'coupon', code, couponForm.title);
              addToast(`Coupon ${code} created!`, 'success');
              setCouponForm({ ...couponForm, code: '', title: '' });
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
          >
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Tag className="w-4 h-4 text-blue-600" /> Create Coupon Campaign
            </h2>
            <input required placeholder="Code (e.g. SAVE25)" value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
            <input required placeholder="Campaign Title" value={couponForm.title} onChange={(e) => setCouponForm({ ...couponForm, title: e.target.value })} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <div className="grid grid-cols-3 gap-2">
              <select value={couponForm.discountType} onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value as Coupon['discountType'] })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2">
                <option value="percent">% Off</option>
                <option value="flat">Flat ₹ Off</option>
                <option value="free_delivery">Free Delivery</option>
              </select>
              <input type="number" placeholder="Value" value={couponForm.value} onChange={(e) => setCouponForm({ ...couponForm, value: Number(e.target.value) })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-2 font-mono-num" />
              <input type="number" placeholder="Min Order ₹" value={couponForm.minOrder} onChange={(e) => setCouponForm({ ...couponForm, minOrder: Number(e.target.value) })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-2 font-mono-num" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Publish Coupon</button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const id = `promo_${Date.now()}`;
              await setDoc(doc(db, 'promotions', id), { ...promoForm, isActive: true });
              await logAudit('PROMO_CREATED', 'promotion', id, promoForm.title);
              addToast('Promotional banner published!', 'success');
              setPromoForm({ title: '', subtitle: '', type: 'banner', discountLabel: '' });
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
          >
            <h2 className="text-base font-semibold">Create Banner / Flash Sale</h2>
            <input required placeholder="Banner Title" value={promoForm.title} onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input placeholder="Subtitle" value={promoForm.subtitle} onChange={(e) => setPromoForm({ ...promoForm, subtitle: e.target.value })} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <select value={promoForm.type} onChange={(e) => setPromoForm({ ...promoForm, type: e.target.value as Promotion['type'] })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                <option value="banner">Homepage Banner</option>
                <option value="flash_sale">Flash Sale</option>
                <option value="daily_deal">Daily Deal</option>
                <option value="bank_offer">Bank Offer</option>
                <option value="seasonal">Seasonal Sale</option>
              </select>
              <input placeholder="CTA Label (e.g. Up to 40% Off)" value={promoForm.discountLabel} onChange={(e) => setPromoForm({ ...promoForm, discountLabel: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-semibold">Publish Promotion</button>
          </form>
        </div>
      )}

      {/* CMS & Support */}
      {tab === 'cms' && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await setDoc(doc(db, 'siteConfig', 'main'), { ...cmsForm, updatedAt: serverTimestamp() });
              await logAudit('CMS_UPDATED', 'siteConfig', 'main', cmsForm.heroHeadline);
              addToast('Storefront CMS updated!', 'success');
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
          >
            <h2 className="text-base font-semibold">Website & Storefront CMS</h2>
            <input required value={cmsForm.heroHeadline} onChange={(e) => setCmsForm({ ...cmsForm, heroHeadline: e.target.value })} placeholder="Hero Headline" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <textarea rows={2} required value={cmsForm.heroSubheadline} onChange={(e) => setCmsForm({ ...cmsForm, heroSubheadline: e.target.value })} placeholder="Hero Subheadline" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input required value={cmsForm.supportEmail} onChange={(e) => setCmsForm({ ...cmsForm, supportEmail: e.target.value })} placeholder="Support Email" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={cmsForm.supportPhone} onChange={(e) => setCmsForm({ ...cmsForm, supportPhone: e.target.value })} placeholder="Support Phone" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Site Config</button>
          </form>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h2 className="text-base font-semibold">Customer Support Tickets ({allTickets.length})</h2>
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {allTickets.map((tkt) => (
                <div key={tkt.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex justify-between font-semibold">
                    <span>{tkt.subject} ({tkt.userName})</span>
                    <span className="uppercase text-blue-600">{tkt.status}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{tkt.message}</p>
                  <div className="flex gap-2">
                    <input
                      placeholder="Reply to customer..."
                      value={ticketReplies[tkt.id] ?? tkt.adminReply ?? ''}
                      onChange={(e) => setTicketReplies({ ...ticketReplies, [tkt.id]: e.target.value })}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await updateDoc(doc(db, 'supportTickets', tkt.id), {
                          status: 'resolved',
                          adminReply: ticketReplies[tkt.id] || 'Resolved by HM Support.',
                          updatedAt: serverTimestamp(),
                        });
                        addToast('Ticket resolved', 'success');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Audit Logs */}
      {tab === 'audit' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" /> Marketplace Audit Logs
          </h2>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No administrative actions logged yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between gap-4">
                  <span>
                    <strong className="font-mono-num">{log.action}</strong> on {log.targetType}/{log.targetId}
                    {log.details ? ` — ${log.details}` : ''}
                  </span>
                  <span className="text-slate-400 font-mono-num">{log.actorUid.slice(0, 8)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
