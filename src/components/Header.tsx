import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  ChevronDown,
  Globe,
  Heart,
  HelpCircle,
  LayoutGrid,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Mic,
  Moon,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Sun,
  User,
  X,
} from 'lucide-react';
import { LANGUAGES, formatINR, t } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import { PWAInstallButton } from './PWAInstallButton';
import type { LanguageCode, Product } from '../types/marketplace';

export type ActivePage =
  | 'home'
  | 'catalog'
  | 'product'
  | 'checkout'
  | 'orders'
  | 'account'
  | 'seller'
  | 'admin'
  | 'support';

interface HeaderProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage, categoryId?: string) => void;
  onSelectProduct: (product: Product) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onSmartSearchResults: (ids: string[], summary: string) => void;
}

const POPULAR_SEARCHES = ['5G Smartphone', 'ANC Headphones', 'Linen Shirt', 'Espresso Machine', 'Running Shoes', 'Chronograph Watch'];

export const Header: React.FC<HeaderProps> = ({
  activePage,
  onNavigate,
  onSelectProduct,
  searchQuery,
  onSearchChange,
  onOpenCart,
  onOpenWishlist,
  onSmartSearchResults,
}) => {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    theme,
    toggleTheme,
    language,
    setLanguage,
    pincode,
    pincodeInfo,
    checkPincode,
    categories,
    products,
    cart,
    wishlistIds,
    notifications,
    markNotificationRead,
    searchHistory,
    recordSearch,
    signInWithGoogle,
    signOutUser,
    addToast,
  } = useMarketplace();

  const [searchFocused, setSearchFocused] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinDraft, setPinDraft] = useState(pincode);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showAllCats, setShowAllCats] = useState(false);
  const [aiSearching, setAiSearching] = useState(false);
  const [listening, setListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const suggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.sellerName.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [searchQuery, products]);

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      recordSearch(searchQuery.trim());
    }
    setSearchFocused(false);
    onNavigate('catalog');
  };

  const handleSmartSearch = async () => {
    const q = searchQuery.trim();
    if (!q) {
      addToast('Type a natural-language query or product description first.', 'info');
      return;
    }
    setAiSearching(true);
    try {
      const compactCatalog = products.map((p) => ({
        id: p.id,
        title: p.title,
        brand: p.brand,
        categoryId: p.categoryId,
        price: p.sellingPrice,
      }));
      const res = await fetch('/api/ai/smart-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, catalog: compactCatalog }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || 'Smart search failed.', 'error');
        return;
      }
      recordSearch(q);
      onSmartSearchResults(data.matchedProductIds || [], data.intentSummary || `Smart results for "${q}"`);
      setSearchFocused(false);
      onNavigate('catalog');
    } catch {
      addToast('Unable to reach Smart Search right now.', 'error');
    } finally {
      setAiSearching(false);
    }
  };

  const handleVoiceSearch = () => {
    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      addToast('Voice search is not supported in this browser.', 'info');
      return;
    }
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = language === 'hi' ? 'hi-IN' : language === 'gu' ? 'gu-IN' : 'en-IN';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        onSearchChange(transcript);
        recordSearch(transcript);
        onNavigate('catalog');
      }
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      addToast('Could not capture voice input.', 'error');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleVisualSearchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiSearching(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1] || '';
        const compactCatalog = products.map((p) => ({
          id: p.id,
          title: p.title,
          brand: p.brand,
          categoryId: p.categoryId,
          price: p.sellingPrice,
        }));
        const res = await fetch('/api/ai/visual-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: base64, mimeType: file.type, catalog: compactCatalog }),
        });
        const data = await res.json();
        if (!res.ok) {
          addToast(data.error || 'Visual search unavailable.', 'error');
        } else {
          onSmartSearchResults(
            data.matchedProductIds || [],
            `Visual match for "${data.detectedItem || 'uploaded image'}"`
          );
          onNavigate('catalog');
          addToast(`Matched: ${data.detectedItem || 'Catalog items'}`, 'success');
        }
        setAiSearching(false);
      };
      reader.readAsDataURL(file);
    } catch {
      setAiSearching(false);
      addToast('Visual search failed.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
      {/* Main Header Row */}
      <div className="max-w-[1440px] mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 rounded-md"
          aria-label="HM Marketplace Home"
        >
          <span className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-display font-extrabold text-sm flex items-center justify-center tracking-tight">
            HM
          </span>
          <span className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white hidden sm:inline">
            HM
          </span>
        </button>

        {/* Zone 2: Pincode + Smart Search */}
        <div className="flex-1 max-w-2xl flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => {
              setPinDraft(pincode);
              setShowPinModal(true);
            }}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            title={pincodeInfo ? `${pincodeInfo.region} · ${pincodeInfo.standardEta}` : 'Select delivery pincode'}
          >
            <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span className="font-mono-num">{pincode}</span>
          </button>

          <form onSubmit={handleSubmitSearch} className="flex-1 relative">
            <div className="flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/80 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20">
              <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t(language, 'searchPlaceholder')}
                className="w-full bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                aria-label="Search marketplace"
              />
              <button
                type="button"
                onClick={handleVoiceSearch}
                title="Voice Search"
                aria-label="Voice Search"
                className={`p-1.5 mr-0.5 rounded-md transition-colors ${
                  listening ? 'text-red-600 bg-red-50 dark:bg-red-950' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Visual Image Search"
                aria-label="Visual Image Search"
                className="p-1.5 mr-0.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleVisualSearchUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleSmartSearch}
                disabled={aiSearching}
                title="AI Smart Search"
                className="mr-1 px-2.5 py-1 rounded-md bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3 h-3" />
                <span className="hidden sm:inline">{aiSearching ? 'Matching...' : 'Smart'}</span>
              </button>
            </div>

            {/* Instant Search Autocomplete Dropdown */}
            {searchFocused && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-3 z-50 space-y-3">
                {suggestions.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold text-slate-400 px-2 mb-1">Matching Products</p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {suggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={() => {
                            recordSearch(item.title);
                            onSelectProduct(item);
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center justify-between px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                        >
                          <div className="min-w-0 pr-3">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.title}</p>
                            <p className="text-xs text-slate-500">
                              {item.brand} · {item.sku}
                            </p>
                          </div>
                          <span className="text-xs font-semibold font-mono-num text-slate-900 dark:text-slate-100 shrink-0">
                            {formatINR(item.sellingPrice)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {searchHistory.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold text-slate-400 px-2 mb-1.5">Recent Searches</p>
                    <div className="flex flex-wrap gap-1.5 px-2">
                      {searchHistory.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onMouseDown={() => {
                            onSearchChange(term);
                            onNavigate('catalog');
                            setSearchFocused(false);
                          }}
                          className="text-xs px-2.5 py-1 rounded-md bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-[11px] font-semibold text-slate-400 px-2 mb-1.5">Popular on HM</p>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {POPULAR_SEARCHES.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onMouseDown={() => {
                          onSearchChange(term);
                          recordSearch(term);
                          onNavigate('catalog');
                          setSearchFocused(false);
                        }}
                        className="text-xs px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-600 hover:text-blue-600"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Zone 3: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden xl:block">
            <PWAInstallButton />
          </div>

          {/* Language Switcher */}
          <div className="hidden md:flex items-center border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs">
            <Globe className="w-3.5 h-3.5 text-slate-500 mr-1" />
            <select
              aria-label="Select language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="bg-transparent text-slate-700 dark:text-slate-200 font-medium focus:outline-none cursor-pointer"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-white dark:bg-slate-900">
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Notifications */}
          {firebaseUser && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifs((v) => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-600 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-sm font-semibold">Notifications</span>
                    <button type="button" onClick={() => setShowNotifs(false)} className="text-slate-400 hover:text-slate-700">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 text-center">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className={`w-full text-left py-2.5 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 ${
                            n.read ? 'opacity-65' : ''
                          }`}
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Wishlist */}
          <button
            type="button"
            onClick={onOpenWishlist}
            aria-label="Open Wishlist"
            className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Heart className="w-4 h-4" />
            {wishlistIds.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-900 dark:bg-blue-600 text-[10px] font-bold text-white flex items-center justify-center">
                {wishlistIds.length}
              </span>
            )}
          </button>

          {/* Cart */}
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">{t(language, 'cart')}</span>
            <span className="font-mono-num">({cartCount})</span>
          </button>

          {/* Account Menu / Sign In */}
          <div className="relative">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => setShowAccountMenu((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5" />
                <span className="hidden sm:inline max-w-[90px] truncate">{userProfile?.displayName || 'Account'}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t(language, 'signIn')}</span>
              </button>
            )}

            {showAccountMenu && firebaseUser && (
              <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl py-2 z-50">
                <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{userProfile?.displayName}</p>
                  <p className="text-xs text-slate-500 truncate">{firebaseUser.email}</p>
                  <p className="text-xs text-blue-600 dark:text-blue-400 font-medium mt-1 font-mono-num">
                    {userProfile?.loyaltyPoints ?? 0} HM Points
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAccountMenu(false);
                    onNavigate('account');
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5"
                >
                  <User className="w-4 h-4" /> My Profile & Addresses
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAccountMenu(false);
                    onNavigate('orders');
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5"
                >
                  <Package className="w-4 h-4" /> {t(language, 'orders')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAccountMenu(false);
                    onNavigate('seller');
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5"
                >
                  <Store className="w-4 h-4" /> {t(language, 'sellerHub')}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      onNavigate('admin');
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-blue-600 dark:text-blue-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5"
                  >
                    <ShieldCheck className="w-4 h-4" /> {t(language, 'adminPortal')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowAccountMenu(false);
                    onNavigate('support');
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5"
                >
                  <HelpCircle className="w-4 h-4" /> {t(language, 'support')}
                </button>
                <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      signOutUser();
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2.5"
                  >
                    <LogOut className="w-4 h-4" /> {t(language, 'signOut')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Navigation Bar */}
      <div className="border-t border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-8 h-11 flex items-center gap-5 overflow-x-auto no-scrollbar text-xs font-medium">
          <button
            type="button"
            onClick={() => setShowAllCats((v) => !v)}
            className="inline-flex items-center gap-1.5 text-slate-900 dark:text-white font-semibold hover:text-blue-600 whitespace-nowrap shrink-0"
          >
            <Menu className="w-3.5 h-3.5" />
            <span>{t(language, 'allCategories')}</span>
          </button>

          {categories.slice(0, 9).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('catalog', cat.id)}
              className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {cat.name}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-4 shrink-0 pl-4 border-l border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onNavigate('seller')}
              className={`whitespace-nowrap shrink-0 hover:text-blue-600 ${
                activePage === 'seller' ? 'text-blue-600 font-semibold' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Become a Seller
            </button>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className={`whitespace-nowrap shrink-0 hover:text-blue-600 ${
                activePage === 'orders' ? 'text-blue-600 font-semibold' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t(language, 'orders')}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`whitespace-nowrap shrink-0 hover:text-blue-600 ${
                  activePage === 'admin' ? 'text-blue-600 font-semibold' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Admin
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mega Category Drawer */}
      {showAllCats && (
        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg">
          <div className="max-w-[1440px] mx-auto px-4 lg:px-8 py-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Browse All {categories.length} Marketplace Categories
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllCats(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setShowAllCats(false);
                    onNavigate('catalog', cat.id);
                  }}
                  className="text-left p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-600 dark:hover:border-blue-500 transition-colors"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{cat.name}</p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{cat.subcategories.slice(0, 2).join(' · ')}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pincode Modal */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Delivery Location</h3>
              <button type="button" onClick={() => setShowPinModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">Enter a 6-digit Indian PIN code to check delivery speed and Cash on Delivery eligibility.</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await checkPincode(pinDraft);
                if (ok) setShowPinModal(false);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={6}
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 400001"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono-num focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
              >
                Apply
              </button>
            </form>
            {pincodeInfo && (
              <div className="text-xs text-slate-600 dark:text-slate-300 bg-stone-50 dark:bg-slate-800/70 rounded-lg p-3 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {pincodeInfo.pincode} · {pincodeInfo.region}
                </p>
                <p>Standard Delivery: {pincodeInfo.standardEta}</p>
                <p>Express Delivery: {pincodeInfo.expressEta}</p>
                <p>Same-Day Metro Dispatch: {pincodeInfo.sameDayAvailable ? 'Available' : 'Not available'}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
