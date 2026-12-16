import React, { useMemo, useState } from 'react';
import { ArrowRight, ShieldCheck, Sparkles, Star, Store, Truck } from 'lucide-react';
import { HERO_BANNER_IMAGE } from '../data/seedCatalog';
import { formatINR, t } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import { ProductCard } from './ProductCard';
import { ProductVisual } from './ProductVisual';
import type { Product } from '../types/marketplace';
import type { ActivePage } from './Header';

interface StorefrontHomeProps {
  onNavigate: (page: ActivePage, categoryId?: string) => void;
  onSelectProduct: (product: Product) => void;
}

type ShelfTab = 'deals' | 'bestsellers' | 'trending' | 'new' | 'budget' | 'recommended';

export const StorefrontHome: React.FC<StorefrontHomeProps> = ({ onNavigate, onSelectProduct }) => {
  const {
    categories,
    products,
    brands,
    sellers,
    promotions,
    siteConfig,
    recentlyViewedIds,
    cart,
    language,
    catalogLoading,
    addToast,
  } = useMarketplace();

  const [activeTab, setActiveTab] = useState<ShelfTab>('deals');
  const [aiRecIds, setAiRecIds] = useState<string[] | null>(null);
  const [aiRecRationale, setAiRecRationale] = useState<string>('');
  const [loadingRec, setLoadingRec] = useState(false);

  const activePromo = promotions.find((p) => p.isActive) || promotions[0];

  const handleLoadAiRecs = async () => {
    setActiveTab('recommended');
    if (aiRecIds && aiRecIds.length > 0) return;
    setLoadingRec(true);
    try {
      const compactCatalog = products.map((p) => ({
        id: p.id,
        title: p.title,
        brand: p.brand,
        categoryId: p.categoryId,
        price: p.sellingPrice,
      }));
      const res = await fetch('/api/ai/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recentIds: recentlyViewedIds,
          cartIds: cart.map((c) => c.productId),
          catalog: compactCatalog,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || 'Personalized recommendations unavailable right now.', 'info');
      } else {
        setAiRecIds(data.recommendedIds || []);
        setAiRecRationale(data.rationale || '');
      }
    } catch {
      addToast('Unable to fetch personalized picks.', 'error');
    } finally {
      setLoadingRec(false);
    }
  };

  const shelfProducts = useMemo(() => {
    switch (activeTab) {
      case 'deals':
        return products.filter((p) => p.isDeal).slice(0, 8);
      case 'bestsellers':
        return products.filter((p) => p.isBestSeller).slice(0, 8);
      case 'trending':
        return products.filter((p) => p.isTrending).slice(0, 8);
      case 'new':
        return products.filter((p) => p.isNewArrival).slice(0, 8);
      case 'budget':
        return products.filter((p) => p.sellingPrice <= 1999).slice(0, 8);
      case 'recommended':
        if (aiRecIds && aiRecIds.length > 0) {
          return products.filter((p) => aiRecIds.includes(p.id)).slice(0, 8);
        }
        return products.slice(0, 8);
    }
  }, [activeTab, products, aiRecIds]);

  const recentProducts = useMemo(
    () => recentlyViewedIds.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => Boolean(p)).slice(0, 4),
    [recentlyViewedIds, products]
  );

  return (
    <div className="space-y-12 pb-16">
      {/* Slim Promotional Bar */}
      {activePromo && (
        <div className="bg-slate-900 dark:bg-blue-950/60 text-white text-xs border-b border-slate-800">
          <div className="max-w-[1440px] mx-auto px-4 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              {activePromo.title} — <span className="text-slate-300">{activePromo.subtitle}</span>
            </p>
            {activePromo.discountLabel && (
              <button
                type="button"
                onClick={() => onNavigate('catalog', activePromo.categoryId)}
                className="font-semibold text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                {activePromo.discountLabel} →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Editorial Storefront Hero */}
      <section className="max-w-[1440px] mx-auto px-4 lg:px-8 pt-6">
        <div className="grid lg:grid-cols-12 gap-6 items-stretch rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="lg:col-span-5 p-8 lg:p-12 flex flex-col justify-between">
            <div className="space-y-4">
              <p className="text-xs font-semibold tracking-wider uppercase text-blue-600 dark:text-blue-400">
                HM Marketplace · {t(language, 'tagline')}
              </p>
              <h1 className="text-3xl lg:text-4xl font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.15]">
                {siteConfig.heroHeadline}
              </h1>
              <p className="text-sm lg:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
                {siteConfig.heroSubheadline}
              </p>
            </div>

            <div className="pt-8 space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('catalog')}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Catalog
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('seller')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Sell on HM
                </button>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Verified Sellers</span>
                </div>
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Pincode Delivery</span>
                </div>
                <div className="flex items-center gap-2">
                  <Store className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>GST Invoices</span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-[280px] lg:min-h-[420px] bg-stone-200 dark:bg-slate-800">
            <img
              src={HERO_BANNER_IMAGE}
              alt="HM Flagship Marketplace Collection"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent flex items-end p-6">
              <div className="text-white">
                <p className="text-xs uppercase tracking-wider text-stone-200">Flagship Showcase</p>
                <p className="text-sm font-semibold">Electronics, Audio, Apparel & Home · {products.length} Active Listings</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Curated Category Visual Tiles */}
      <section className="max-w-[1440px] mx-auto px-4 lg:px-8">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">Shop by Category</h2>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            View all {categories.length} categories →
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {categories.slice(0, 12).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('catalog', cat.id)}
              className="group text-left rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden hover:border-blue-600 dark:hover:border-blue-500 transition-colors"
            >
              <div className="aspect-[4/3] bg-stone-100 dark:bg-slate-800 overflow-hidden">
                <ProductVisual
                  src={cat.imageUrl}
                  alt={cat.name}
                  categoryId={cat.id}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              </div>
              <div className="p-3">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{cat.name}</p>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">{cat.subcategories[0] || 'Explore'}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Tabbed Merchandising Shelf */}
      <section className="max-w-[1440px] mx-auto px-4 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto no-scrollbar">
            {(
              [
                ['deals', t(language, 'deals')],
                ['bestsellers', t(language, 'bestSellers')],
                ['trending', t(language, 'trending')],
                ['new', t(language, 'newArrivals')],
                ['budget', t(language, 'budgetShopping')],
              ] as [ShelfTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === key
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleLoadAiRecs}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'recommended'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t(language, 'recommended')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Browse full marketplace →
          </button>
        </div>

        {activeTab === 'recommended' && aiRecRationale && (
          <p className="text-xs text-slate-600 dark:text-slate-300 mb-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5">
            {aiRecRationale}
          </p>
        )}

        {catalogLoading || loadingRec ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {shelfProducts.map((product) => (
              <ProductCard key={product.id} product={product} onSelect={onSelectProduct} />
            ))}
          </div>
        )}
      </section>

      {/* Recently Viewed (if user browsed items) */}
      {recentProducts.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 lg:px-8">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white mb-4">{t(language, 'recentlyViewed')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recentProducts.map((product) => (
              <ProductCard key={product.id} product={product} onSelect={onSelectProduct} />
            ))}
          </div>
        </section>
      )}

      {/* Top Brands & Featured Sellers */}
      <section className="max-w-[1440px] mx-auto px-4 lg:px-8 grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white mb-4">{t(language, 'topBrands')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onNavigate('catalog')}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-600 text-left transition-colors"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{b.name}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{b.featured ? 'Official Store' : 'Partner Brand'}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">{t(language, 'featuredSellers')}</h2>
            <button
              type="button"
              onClick={() => onNavigate('seller')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Join as Seller →
            </button>
          </div>
          <div className="space-y-3">
            {sellers.slice(0, 3).map((s) => (
              <div
                key={s.sellerId}
                className="flex items-center justify-between p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{s.businessName}</p>
                  <p className="text-xs text-slate-500">
                    {s.city || 'India'} · Sales {formatINR(s.totalSales)}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-100 font-mono-num">
                  {s.rating.toFixed(1)} <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
