import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ADMIN_EMAIL, auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../lib/firebase';
import {
  SEED_BRANDS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_PROMOTIONS,
  SEED_QUESTIONS,
  SEED_REVIEWS,
  SEED_SELLERS,
  SEED_SITE_CONFIG,
} from '../data/seedCatalog';
import type {
  Address,
  Brand,
  CartItem,
  Category,
  Coupon,
  LanguageCode,
  NotificationItem,
  Order,
  Product,
  Promotion,
  QuestionAnswer,
  ReturnRequest,
  Review,
  SellerPublic,
  SiteConfig,
  SupportTicket,
  UserPrivate,
  UserPublic,
} from '../types/marketplace';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface PincodeInfo {
  serviceable: boolean;
  pincode: string;
  region: string;
  standardEta: string;
  expressEta: string;
  sameDayAvailable: boolean;
  codAvailable: boolean;
  courierPartner: string;
}

interface MarketplaceContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserPublic | null;
  userPrivate: UserPrivate | null;
  isAdmin: boolean;
  mySeller: SellerPublic | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  pincode: string;
  pincodeInfo: PincodeInfo | null;
  checkPincode: (pin: string) => Promise<boolean>;
  toasts: ToastMessage[];
  addToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;

  // Catalog
  categories: Category[];
  brands: Brand[];
  products: Product[];
  sellers: SellerPublic[];
  coupons: Coupon[];
  promotions: Promotion[];
  siteConfig: SiteConfig;
  reviews: Review[];
  questions: QuestionAnswer[];
  catalogLoading: boolean;

  // User State
  cart: CartItem[];
  wishlistIds: string[];
  priceAlertIds: string[];
  stockAlertIds: string[];
  compareIds: string[];
  recentlyViewedIds: string[];
  searchHistory: string[];
  addresses: Address[];
  orders: Order[];
  returns: ReturnRequest[];
  notifications: NotificationItem[];
  supportTickets: SupportTicket[];

  // Actions
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  addToCart: (item: CartItem) => Promise<void>;
  updateCartQty: (productId: string, color?: string, size?: string, ramStorage?: string, qty?: number) => Promise<void>;
  removeFromCart: (productId: string, color?: string, size?: string, ramStorage?: string) => Promise<void>;
  clearCart: () => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  togglePriceAlert: (productId: string) => Promise<void>;
  toggleStockAlert: (productId: string) => Promise<void>;
  toggleCompare: (productId: string) => void;
  clearCompare: () => void;
  trackRecentlyViewed: (productId: string) => void;
  recordSearch: (term: string) => void;
  saveAddress: (addr: Omit<Address, 'id' | 'uid' | 'createdAt'>) => Promise<void>;
  deleteAddress: (id: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  submitReview: (productId: string, rating: number, title: string, comment: string) => Promise<void>;
  submitQuestion: (productId: string, question: string) => Promise<void>;
  submitSupportTicket: (category: SupportTicket['category'], subject: string, message: string, orderId?: string) => Promise<void>;
  publishInitialCatalogToFirestore: () => Promise<void>;
  updateNotificationPrefs: (prefs: { notifyOrders: boolean; notifyPromos: boolean; notifyWishlist: boolean }) => Promise<void>;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

export function makeVariantKey(productId: string, color?: string, size?: string, ramStorage?: string): string {
  return `${productId}__${color || ''}__${size || ''}__${ramStorage || ''}`;
}

function makeReferralCode(uid: string): string {
  return `HM${uid.slice(0, 6).toUpperCase()}`;
}

export const MarketplaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserPublic | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivate | null>(null);
  const [isAdminFlag, setIsAdminFlag] = useState(false);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('hm_theme') : null;
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('hm_lang') : null;
    return saved === 'hi' || saved === 'gu' ? saved : 'en';
  });

  const [pincode, setPincode] = useState<string>(() => localStorage.getItem('hm_pincode') || '400001');
  const [pincodeInfo, setPincodeInfo] = useState<PincodeInfo | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Live Firestore collections merged with seed baseline
  const [dbCategories, setDbCategories] = useState<Category[]>([]);
  const [dbBrands, setDbBrands] = useState<Brand[]>([]);
  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [dbSellers, setDbSellers] = useState<SellerPublic[]>([]);
  const [dbCoupons, setDbCoupons] = useState<Coupon[]>([]);
  const [dbPromotions, setDbPromotions] = useState<Promotion[]>([]);
  const [dbSiteConfig, setDbSiteConfig] = useState<SiteConfig | null>(null);
  const [dbReviews, setDbReviews] = useState<Review[]>([]);
  const [dbQuestions, setDbQuestions] = useState<QuestionAnswer[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('hm_guest_cart') || '[]');
    } catch {
      return [];
    }
  });
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('hm_guest_wishlist') || '[]');
    } catch {
      return [];
    }
  });
  const [priceAlertIds, setPriceAlertIds] = useState<string[]>([]);
  const [stockAlertIds, setStockAlertIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('hm_recent') || '[]');
    } catch {
      return [];
    }
  });
  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('hm_search_history') || '[]');
    } catch {
      return [];
    }
  });

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);

  const addToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('hm_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Startup connection check & initial pincode lookup
  useEffect(() => {
    testConnection();
    fetch('/api/shipping/pincode-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pincode }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.serviceable) setPincodeInfo(data);
      })
      .catch(() => {});
  }, []);

  const checkPincode = useCallback(
    async (pin: string) => {
      const cleaned = pin.trim();
      try {
        const res = await fetch('/api/shipping/pincode-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pincode: cleaned }),
        });
        const data = await res.json();
        if (!res.ok) {
          addToast(data.error || 'Invalid PIN code', 'error');
          return false;
        }
        setPincode(cleaned);
        setPincodeInfo(data);
        localStorage.setItem('hm_pincode', cleaned);
        addToast(`Delivery updated to ${cleaned} (${data.region})`, 'success');
        return true;
      } catch {
        addToast('Unable to verify PIN code right now.', 'error');
        return false;
      }
    },
    [addToast]
  );

  // Auth listener & User profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setUserProfile(null);
        setUserPrivate(null);
        setIsAdminFlag(false);
        setAddresses([]);
        setOrders([]);
        setReturns([]);
        setNotifications([]);
        setSupportTickets([]);
        return;
      }

      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        const isDefaultAdmin = user.email === ADMIN_EMAIL && user.emailVerified;

        if (!snap.exists()) {
          const profilePayload = {
            uid: user.uid,
            displayName: (user.displayName || user.email?.split('@')[0] || 'HM Shopper').slice(0, 80),
            role: 'customer',
            preferredLanguage: language,
            loyaltyPoints: 0,
            referralCode: makeReferralCode(user.uid),
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, profilePayload);

          const privateRef = doc(db, 'users', user.uid, 'private', 'info');
          await setDoc(privateRef, {
            uid: user.uid,
            email: user.email || '',
            phoneVerified: false,
            emailVerified: user.emailVerified,
            notifyOrders: true,
            notifyPromos: true,
            notifyWishlist: true,
            updatedAt: serverTimestamp(),
          });
        }

        const adminDoc = await getDoc(doc(db, 'admins', user.uid)).catch(() => null);
        setIsAdminFlag(Boolean(isDefaultAdmin || adminDoc?.exists()));
      } catch (err) {
        console.error('Profile sync error:', err);
      }
    });
    return unsub;
  }, [language]);

  // Public catalog listeners (bounded, safe for guest & signed-in browsing)
  useEffect(() => {
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'categories'), where('isActive', '==', true), limit(50)),
        (snap) => {
          setDbCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })));
        },
        (err) => console.warn('Categories listener:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'brands'), where('isActive', '==', true), limit(50)),
        (snap) => {
          setDbBrands(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Brand, 'id'>) })));
        },
        (err) => console.warn('Brands listener:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'products'), where('approvalStatus', '==', 'approved'), limit(120)),
        (snap) => {
          setDbProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
          setCatalogLoading(false);
        },
        (err) => {
          console.warn('Products listener:', err.message);
          setCatalogLoading(false);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'sellers'), where('status', '==', 'approved'), limit(50)),
        (snap) => {
          setDbSellers(snap.docs.map((d) => d.data() as SellerPublic));
        },
        (err) => console.warn('Sellers listener:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'coupons'), where('isActive', '==', true), limit(30)),
        (snap) => {
          setDbCoupons(snap.docs.map((d) => d.data() as Coupon));
        },
        (err) => console.warn('Coupons listener:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'promotions'), where('isActive', '==', true), limit(20)),
        (snap) => {
          setDbPromotions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Promotion, 'id'>) })));
        },
        (err) => console.warn('Promotions listener:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'siteConfig', 'main'),
        (snap) => {
          if (snap.exists()) setDbSiteConfig(snap.data() as SiteConfig);
        },
        (err) => console.warn('SiteConfig listener:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(80)),
        (snap) => {
          setDbReviews(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) })));
        },
        (err) => console.warn('Reviews listener:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'questions'), orderBy('createdAt', 'desc'), limit(80)),
        (snap) => {
          setDbQuestions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionAnswer, 'id'>) })));
        },
        (err) => console.warn('Questions listener:', err.message)
      )
    );

    return () => unsubs.forEach((u) => u());
  }, []);

  // User-scoped listeners (strictly gated on authReady && uid)
  const uid = firebaseUser?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            const p = snap.data() as UserPublic;
            setUserProfile(p);
            if (p.role === 'admin') setIsAdminFlag(true);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'private', 'info'),
        (snap) => {
          if (snap.exists()) setUserPrivate(snap.data() as UserPrivate);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/info`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'carts', uid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as { items?: CartItem[] };
            setCart(data.items || []);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `carts/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'wishlists', uid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as { productIds?: string[]; priceAlerts?: string[]; stockAlerts?: string[] };
            setWishlistIds(data.productIds || []);
            setPriceAlertIds(data.priceAlerts || []);
            setStockAlertIds(data.stockAlerts || []);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `wishlists/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'addresses'), where('uid', '==', uid), limit(20)),
        (snap) => setAddresses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Address, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'addresses')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'orders'), where('uid', '==', uid), limit(40)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
          setOrders(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'returns'), where('uid', '==', uid), limit(30)),
        (snap) => setReturns(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReturnRequest, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'returns')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('uid', '==', uid), limit(30)),
        (snap) => setNotifications(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'supportTickets'), where('uid', '==', uid), limit(30)),
        (snap) => setSupportTickets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'supportTickets')
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [authReady, uid]);

  // Merged catalog views (Firestore overrides seed by ID)
  const categories = useMemo(() => {
    const map = new Map<string, Category>();
    SEED_CATEGORIES.forEach((c) => map.set(c.id, c));
    dbCategories.forEach((c) => map.set(c.id, c));
    return Array.from(map.values()).sort((a, b) => a.displayOrder - b.displayOrder);
  }, [dbCategories]);

  const brands = useMemo(() => {
    const map = new Map<string, Brand>();
    SEED_BRANDS.forEach((b) => map.set(b.id, b));
    dbBrands.forEach((b) => map.set(b.id, b));
    return Array.from(map.values());
  }, [dbBrands]);

  const products = useMemo(() => {
    const map = new Map<string, Product>();
    SEED_PRODUCTS.forEach((p) => map.set(p.id, p));
    dbProducts.forEach((p) => map.set(p.id, p));
    return Array.from(map.values());
  }, [dbProducts]);

  const sellers = useMemo(() => {
    const map = new Map<string, SellerPublic>();
    SEED_SELLERS.forEach((s) => map.set(s.sellerId, s));
    dbSellers.forEach((s) => map.set(s.sellerId, s));
    return Array.from(map.values());
  }, [dbSellers]);

  const mySeller = useMemo(() => {
    if (!uid) return null;
    return dbSellers.find((s) => s.uid === uid) || null;
  }, [dbSellers, uid]);

  const coupons = useMemo(() => {
    const map = new Map<string, Coupon>();
    SEED_COUPONS.forEach((c) => map.set(c.code, c));
    dbCoupons.forEach((c) => map.set(c.code, c));
    return Array.from(map.values());
  }, [dbCoupons]);

  const promotions = useMemo(() => {
    const map = new Map<string, Promotion>();
    SEED_PROMOTIONS.forEach((p) => map.set(p.id, p));
    dbPromotions.forEach((p) => map.set(p.id, p));
    return Array.from(map.values());
  }, [dbPromotions]);

  const siteConfig = dbSiteConfig || SEED_SITE_CONFIG;

  const reviews = useMemo(() => {
    const map = new Map<string, Review>();
    SEED_REVIEWS.forEach((r) => map.set(r.id, r));
    dbReviews.forEach((r) => map.set(r.id, r));
    return Array.from(map.values());
  }, [dbReviews]);

  const questions = useMemo(() => {
    const map = new Map<string, QuestionAnswer>();
    SEED_QUESTIONS.forEach((q) => map.set(q.id, q));
    dbQuestions.forEach((q) => map.set(q.id, q));
    return Array.from(map.values());
  }, [dbQuestions]);

  // Actions
  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      localStorage.setItem('hm_lang', lang);
      if (uid && userProfile) {
        updateDoc(doc(db, 'users', uid), {
          preferredLanguage: lang,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [uid, userProfile]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      addToast(`Welcome back, ${cred.user.displayName || 'Shopper'}!`, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Sign-in failed.', 'error');
    }
  }, [addToast]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    addToast('Signed out of HM.', 'info');
  }, [addToast]);

  const persistCart = useCallback(
    async (next: CartItem[]) => {
      setCart(next);
      localStorage.setItem('hm_guest_cart', JSON.stringify(next));
      if (uid) {
        try {
          await setDoc(doc(db, 'carts', uid), {
            uid,
            items: next,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `carts/${uid}`);
        }
      }
    },
    [uid]
  );

  const addToCart = useCallback(
    async (item: CartItem) => {
      const key = makeVariantKey(item.productId, item.color, item.size, item.ramStorage);
      const existingIdx = cart.findIndex((c) => makeVariantKey(c.productId, c.color, c.size, c.ramStorage) === key);
      let next: CartItem[];
      if (existingIdx >= 0) {
        next = cart.map((c, idx) => (idx === existingIdx ? { ...c, qty: Math.min(10, c.qty + item.qty) } : c));
      } else {
        next = [...cart, item];
      }
      await persistCart(next);
      addToast(`Added "${item.title}" to cart`, 'success');
    },
    [cart, persistCart, addToast]
  );

  const updateCartQty = useCallback(
    async (productId: string, color?: string, size?: string, ramStorage?: string, qty = 1) => {
      const key = makeVariantKey(productId, color, size, ramStorage);
      const next =
        qty <= 0
          ? cart.filter((c) => makeVariantKey(c.productId, c.color, c.size, c.ramStorage) !== key)
          : cart.map((c) => (makeVariantKey(c.productId, c.color, c.size, c.ramStorage) === key ? { ...c, qty: Math.min(10, qty) } : c));
      await persistCart(next);
    },
    [cart, persistCart]
  );

  const removeFromCart = useCallback(
    async (productId: string, color?: string, size?: string, ramStorage?: string) => {
      const key = makeVariantKey(productId, color, size, ramStorage);
      const next = cart.filter((c) => makeVariantKey(c.productId, c.color, c.size, c.ramStorage) !== key);
      await persistCart(next);
      addToast('Item removed from cart', 'info');
    },
    [cart, persistCart, addToast]
  );

  const clearCart = useCallback(async () => {
    await persistCart([]);
  }, [persistCart]);

  const persistWishlist = useCallback(
    async (nextIds: string[], nextPrice = priceAlertIds, nextStock = stockAlertIds) => {
      setWishlistIds(nextIds);
      setPriceAlertIds(nextPrice);
      setStockAlertIds(nextStock);
      localStorage.setItem('hm_guest_wishlist', JSON.stringify(nextIds));
      if (uid) {
        try {
          await setDoc(doc(db, 'wishlists', uid), {
            uid,
            productIds: nextIds,
            priceAlerts: nextPrice,
            stockAlerts: nextStock,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `wishlists/${uid}`);
        }
      }
    },
    [uid, priceAlertIds, stockAlertIds]
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlistIds.includes(productId);
      const next = exists ? wishlistIds.filter((id) => id !== productId) : [...wishlistIds, productId];
      await persistWishlist(next);
      addToast(exists ? 'Removed from wishlist' : 'Saved to wishlist', 'success');
    },
    [wishlistIds, persistWishlist, addToast]
  );

  const togglePriceAlert = useCallback(
    async (productId: string) => {
      const exists = priceAlertIds.includes(productId);
      const next = exists ? priceAlertIds.filter((id) => id !== productId) : [...priceAlertIds, productId];
      await persistWishlist(wishlistIds, next, stockAlertIds);
      addToast(exists ? 'Price drop alert disabled' : 'Price drop alert enabled', 'info');
    },
    [wishlistIds, priceAlertIds, stockAlertIds, persistWishlist, addToast]
  );

  const toggleStockAlert = useCallback(
    async (productId: string) => {
      const exists = stockAlertIds.includes(productId);
      const next = exists ? stockAlertIds.filter((id) => id !== productId) : [...stockAlertIds, productId];
      await persistWishlist(wishlistIds, priceAlertIds, next);
      addToast(exists ? 'Stock alert disabled' : 'Back-in-stock alert enabled', 'info');
    },
    [wishlistIds, priceAlertIds, stockAlertIds, persistWishlist, addToast]
  );

  const toggleCompare = useCallback(
    (productId: string) => {
      setCompareIds((prev) => {
        if (prev.includes(productId)) {
          return prev.filter((id) => id !== productId);
        }
        if (prev.length >= 4) {
          addToast('You can compare up to 4 products at a time.', 'info');
          return prev;
        }
        addToast('Added to comparison tray', 'success');
        return [...prev, productId];
      });
    },
    [addToast]
  );

  const clearCompare = useCallback(() => setCompareIds([]), []);

  const trackRecentlyViewed = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 12);
      localStorage.setItem('hm_recent', JSON.stringify(next));
      return next;
    });
  }, []);

  const recordSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setSearchHistory((prev) => {
      const next = [clean, ...prev.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      localStorage.setItem('hm_search_history', JSON.stringify(next));
      return next;
    });
  }, []);

  const saveAddress = useCallback(
    async (addr: Omit<Address, 'id' | 'uid' | 'createdAt'>) => {
      if (!uid) {
        addToast('Please sign in to save delivery addresses.', 'error');
        return;
      }
      const id = `addr_${Date.now()}`;
      try {
        await setDoc(doc(db, 'addresses', id), {
          ...addr,
          uid,
          createdAt: serverTimestamp(),
        });
        addToast('Delivery address saved', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `addresses/${id}`);
      }
    },
    [uid, addToast]
  );

  const deleteAddress = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'addresses', id));
        addToast('Address deleted', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `addresses/${id}`);
      }
    },
    [addToast]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  }, []);

  const submitReview = useCallback(
    async (productId: string, rating: number, title: string, comment: string) => {
      if (!uid || !firebaseUser) {
        addToast('Sign in to post a verified review.', 'error');
        return;
      }
      const id = `rev_${Date.now()}`;
      const verifiedPurchase = orders.some((o) => o.items.some((i) => i.productId === productId));
      try {
        await setDoc(doc(db, 'reviews', id), {
          productId,
          uid,
          userName: (userProfile?.displayName || firebaseUser.displayName || 'Customer').slice(0, 80),
          rating,
          title: title.slice(0, 120),
          comment: comment.slice(0, 1000),
          verifiedPurchase,
          createdAt: serverTimestamp(),
        });
        addToast('Review published!', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reviews/${id}`);
      }
    },
    [uid, firebaseUser, userProfile, orders, addToast]
  );

  const submitQuestion = useCallback(
    async (productId: string, questionText: string) => {
      if (!uid || !firebaseUser) {
        addToast('Sign in to ask a product question.', 'error');
        return;
      }
      const id = `qa_${Date.now()}`;
      try {
        await setDoc(doc(db, 'questions', id), {
          productId,
          uid,
          userName: (userProfile?.displayName || firebaseUser.displayName || 'Customer').slice(0, 80),
          question: questionText.slice(0, 400),
          createdAt: serverTimestamp(),
        });
        addToast('Question submitted to seller & community!', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `questions/${id}`);
      }
    },
    [uid, firebaseUser, userProfile, addToast]
  );

  const submitSupportTicket = useCallback(
    async (category: SupportTicket['category'], subject: string, message: string, orderId?: string) => {
      if (!uid || !firebaseUser) {
        addToast('Sign in to create a support ticket.', 'error');
        return;
      }
      const id = `tkt_${Date.now()}`;
      try {
        await setDoc(doc(db, 'supportTickets', id), {
          uid,
          userName: (userProfile?.displayName || firebaseUser.displayName || 'Customer').slice(0, 80),
          ...(orderId ? { orderId } : {}),
          category,
          subject: subject.slice(0, 140),
          message: message.slice(0, 1200),
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addToast('Support ticket submitted. Our team will respond shortly.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
      }
    },
    [uid, firebaseUser, userProfile, addToast]
  );

  const updateNotificationPrefs = useCallback(
    async (prefs: { notifyOrders: boolean; notifyPromos: boolean; notifyWishlist: boolean }) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
          ...prefs,
          updatedAt: serverTimestamp(),
        });
        addToast('Notification preferences updated', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/private/info`);
      }
    },
    [uid, addToast]
  );

  const publishInitialCatalogToFirestore = useCallback(async () => {
    if (!isAdminFlag) {
      addToast('Admin access required to publish catalog.', 'error');
      return;
    }
    try {
      const batch = writeBatch(db);
      SEED_CATEGORIES.forEach((cat) => {
        batch.set(doc(db, 'categories', cat.id), { ...cat, createdAt: serverTimestamp() });
      });
      SEED_BRANDS.forEach((b) => {
        batch.set(doc(db, 'brands', b.id), { ...b, createdAt: serverTimestamp() });
      });
      SEED_COUPONS.forEach((c) => {
        batch.set(doc(db, 'coupons', c.code), c);
      });
      SEED_PROMOTIONS.forEach((p) => {
        batch.set(doc(db, 'promotions', p.id), p);
      });
      SEED_PRODUCTS.slice(0, 10).forEach((prod) => {
        batch.set(doc(db, 'products', prod.id), {
          ...prod,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, 'siteConfig', 'main'), {
        ...SEED_SITE_CONFIG,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      addToast('Initial catalog, categories, coupons & promotions published to Firestore!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'catalog_seed');
    }
  }, [isAdminFlag, addToast]);

  const value: MarketplaceContextValue = {
    authReady,
    firebaseUser,
    userProfile,
    userPrivate,
    isAdmin: isAdminFlag,
    mySeller,
    theme,
    toggleTheme,
    language,
    setLanguage,
    pincode,
    pincodeInfo,
    checkPincode,
    toasts,
    addToast,
    dismissToast,
    categories,
    brands,
    products,
    sellers,
    coupons,
    promotions,
    siteConfig,
    reviews,
    questions,
    catalogLoading,
    cart,
    wishlistIds,
    priceAlertIds,
    stockAlertIds,
    compareIds,
    recentlyViewedIds,
    searchHistory,
    addresses,
    orders,
    returns,
    notifications,
    supportTickets,
    signInWithGoogle,
    signOutUser,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    toggleWishlist,
    togglePriceAlert,
    toggleStockAlert,
    toggleCompare,
    clearCompare,
    trackRecentlyViewed,
    recordSearch,
    saveAddress,
    deleteAddress,
    markNotificationRead,
    submitReview,
    submitQuestion,
    submitSupportTicket,
    publishInitialCatalogToFirestore,
    updateNotificationPrefs,
  };

  return <MarketplaceContext.Provider value={value}>{children}</MarketplaceContext.Provider>;
};

export function useMarketplace(): MarketplaceContextValue {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used inside MarketplaceProvider');
  return ctx;
}
