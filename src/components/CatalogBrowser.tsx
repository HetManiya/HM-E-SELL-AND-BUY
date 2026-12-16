import React, { useMemo, useState } from 'react';
import { Filter, Grid, List, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { formatINR } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import { ProductCard } from './ProductCard';
import type { Product } from '../types/marketplace';

interface CatalogBrowserProps {
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  searchQuery: string;
  smartMatchedIds: string[] | null;
  smartSummary: string;
  onClearSmartMatch: () => void;
  onSelectProduct: (product: Product) => void;
}

type SortOption = 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'popularity';

export const CatalogBrowser: React.FC<CatalogBrowserProps> = ({
  selectedCategoryId,
  onSelectCategory,
  searchQuery,
  smartMatchedIds,
  smartSummary,
  onClearSmartMatch,
  onSelectProduct,
}) => {
  const { categories, brands, products } = useMarketplace();

  const [selectedBrand, setSelectedBrand] = useState<string>('all');
  const [maxPrice, setMaxPrice] = useState<number>(100000);
  const [minRating, setMinRating] = useState<number>(0);
  const [minDiscount, setMinDiscount] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [selectedSize, setSelectedSize] = useState<string>('all');
  const [selectedColor, setSelectedColor] = useState<string>('all');
  const [selectedRam, setSelectedRam] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('popularity');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState<number>(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const pageSize = 12;

  const availableColors = useMemo(
    () => Array.from(new Set(products.flatMap((p) => p.colors || []))).slice(0, 12),
    [products]
  );
  const availableSizes = useMemo(
    () => Array.from(new Set(products.flatMap((p) => p.sizes || []))).slice(0, 12),
    [products]
  );
  const availableRam = useMemo(
    () => Array.from(new Set(products.flatMap((p) => p.ramStorage || []))).slice(0, 8),
    [products]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (smartMatchedIds && smartMatchedIds.length > 0 && !smartMatchedIds.includes(p.id)) {
        return false;
      }
      if (selectedCategoryId && selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (selectedBrand !== 'all' && p.brand !== selectedBrand) {
        return false;
      }
      if (p.sellingPrice > maxPrice) return false;
      if ((p.ratingAvg || 0) < minRating) return false;
      const disc =
        p.discountPercent ??
        (p.originalPrice > p.sellingPrice ? Math.round(((p.originalPrice - p.sellingPrice) / p.originalPrice) * 100) : 0);
      if (disc < minDiscount) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (selectedColor !== 'all' && !(p.colors || []).includes(selectedColor)) return false;
      if (selectedSize !== 'all' && !(p.sizes || []).includes(selectedSize)) return false;
      if (selectedRam !== 'all' && !(p.ramStorage || []).includes(selectedRam)) return false;

      if (q && !(smartMatchedIds && smartMatchedIds.length > 0)) {
        const hay = `${p.title} ${p.brand} ${p.sku} ${p.sellerName} ${p.description || ''} ${p.subcategory || ''}`.toLowerCase();
        // Typo-tolerant token matching
        const tokens = q.split(/\s+/).filter(Boolean);
        const matchesAll = tokens.every((tok) => hay.includes(tok) || (tok.length > 4 && hay.includes(tok.slice(0, tok.length - 1))));
        if (!matchesAll) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      switch (sortBy) {
        case 'price_asc':
          return a.sellingPrice - b.sellingPrice;
        case 'price_desc':
          return b.sellingPrice - a.sellingPrice;
        case 'rating':
          return (b.ratingAvg || 0) - (a.ratingAvg || 0);
        case 'newest':
          return (b.isNewArrival ? 1 : 0) - (a.isNewArrival ? 1 : 0);
        case 'popularity':
        default:
          return (b.ratingCount || 0) - (a.ratingCount || 0);
      }
    });
  }, [
    products,
    smartMatchedIds,
    selectedCategoryId,
    selectedBrand,
    maxPrice,
    minRating,
    minDiscount,
    inStockOnly,
    selectedColor,
    selectedSize,
    selectedRam,
    searchQuery,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const activeCategory = categories.find((c) => c.id === selectedCategoryId);

  const resetFilters = () => {
    onSelectCategory('all');
    setSelectedBrand('all');
    setMaxPrice(100000);
    setMinRating(0);
    setMinDiscount(0);
    setInStockOnly(false);
    setSelectedColor('all');
    setSelectedSize('all');
    setSelectedRam('all');
    onClearSmartMatch();
    setPage(1);
  };

  const filterPanel = (
    <div className="space-y-6 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4" /> Filters
        </span>
        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      {/* Category */}
      <div>
        <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-2">Category</label>
        <select
          value={selectedCategoryId || 'all'}
          onChange={(e) => {
            onSelectCategory(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
        >
          <option value="all">All 19 Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Price Ceiling */}
      <div>
        <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200 mb-2">
          <span>Max Price</span>
          <span className="font-mono-num">{formatINR(maxPrice)}</span>
        </div>
        <input
          type="range"
          min={500}
          max={100000}
          step={500}
          value={maxPrice}
          onChange={(e) => {
            setMaxPrice(Number(e.target.value));
            setPage(1);
          }}
          className="w-full accent-blue-600"
        />
      </div>

      {/* Brand */}
      <div>
        <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-2">Brand</label>
        <select
          value={selectedBrand}
          onChange={(e) => {
            setSelectedBrand(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
        >
          <option value="all">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.name}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {/* Customer Rating */}
      <div>
        <p className="font-semibold text-slate-800 dark:text-slate-200 mb-2">Customer Rating</p>
        <div className="space-y-1.5">
          {[4.5, 4, 3, 0].map((r) => (
            <label key={r} className="flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300">
              <input
                type="radio"
                name="minRating"
                checked={minRating === r}
                onChange={() => {
                  setMinRating(r);
                  setPage(1);
                }}
                className="accent-blue-600"
              />
              <span>{r === 0 ? 'Any Rating' : `${r} ★ & above`}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Discount */}
      <div>
        <p className="font-semibold text-slate-800 dark:text-slate-200 mb-2">Discount</p>
        <div className="space-y-1.5">
          {[0, 15, 25, 30].map((d) => (
            <label key={d} className="flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300">
              <input
                type="radio"
                name="minDisc"
                checked={minDiscount === d}
                onChange={() => {
                  setMinDiscount(d);
                  setPage(1);
                }}
                className="accent-blue-600"
              />
              <span>{d === 0 ? 'All Discounts' : `${d}% or more`}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Variant Filters: Color, Size, RAM */}
      {availableColors.length > 0 && (
        <div>
          <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-2">Color</label>
          <select
            value={selectedColor}
            onChange={(e) => setSelectedColor(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          >
            <option value="all">Any Color</option>
            {availableColors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      )}

      {availableSizes.length > 0 && (
        <div>
          <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-2">Size</label>
          <select
            value={selectedSize}
            onChange={(e) => setSelectedSize(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          >
            <option value="all">Any Size</option>
            {availableSizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      )}

      {availableRam.length > 0 && (
        <div>
          <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-2">RAM / Storage</label>
          <select
            value={selectedRam}
            onChange={(e) => setSelectedRam(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          >
            <option value="all">Any Memory</option>
            {availableRam.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      )}

      <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200 font-medium pt-2 border-t border-slate-100 dark:border-slate-800">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => setInStockOnly(e.target.checked)}
          className="accent-blue-600"
        />
        <span>In Stock Only</span>
      </label>
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-8 py-8">
      {/* Category Header Banner */}
      {activeCategory && (
        <div className="mb-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Category · {activeCategory.subcategories.join(' · ')}</p>
            <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-0.5">{activeCategory.name}</h1>
            {activeCategory.description && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{activeCategory.description}</p>}
          </div>
          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className="text-xs font-medium text-blue-600 hover:underline"
          >
            Show all categories
          </button>
        </div>
      )}

      {smartSummary && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-4 py-3 text-xs text-blue-900 dark:text-blue-200">
          <span>
            <strong>Smart Search:</strong> {smartSummary}
          </span>
          <button type="button" onClick={onClearSmartMatch} className="font-semibold hover:underline">
            Clear
          </button>
        </div>
      )}

      <div className="flex gap-8">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 h-fit sticky top-32">
          {filterPanel}
        </aside>

        {/* Product Results Column */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                <Filter className="w-3.5 h-3.5" /> Filters
              </button>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Showing <span className="font-semibold text-slate-900 dark:text-white font-mono-num">{filtered.length}</span> products
              </p>
            </div>

            <div className="flex items-center gap-3">
              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium"
              >
                <option value="popularity">Sort: Popularity</option>
                <option value="newest">Sort: Newest First</option>
                <option value="price_asc">Sort: Price Low to High</option>
                <option value="price_desc">Sort: Price High to Low</option>
                <option value="rating">Sort: Best Rated</option>
              </select>

              <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`p-1.5 rounded-md ${viewMode === 'grid' ? 'bg-slate-900 dark:bg-blue-600 text-white' : 'text-slate-500'}`}
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`p-1.5 rounded-md ${viewMode === 'list' ? 'bg-slate-900 dark:bg-blue-600 text-white' : 'text-slate-500'}`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {paginated.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center">
              <p className="text-base font-semibold text-slate-900 dark:text-white">No matching products found</p>
              <p className="text-xs text-slate-500 mt-1">Try broadening your price ceiling or clearing active category filters.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
              >
                Reset All Filters
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {paginated.map((p) => (
                <ProductCard key={p.id} product={p} onSelect={onSelectProduct} layout="grid" />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {paginated.map((p) => (
                <ProductCard key={p.id} product={p} onSelect={onSelectProduct} layout="list" />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-8">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPage(n)}
                  className={`w-9 h-9 rounded-lg text-xs font-mono-num font-semibold border ${
                    page === n
                      ? 'bg-slate-900 dark:bg-blue-600 text-white border-transparent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex justify-start bg-black/50 lg:hidden">
          <div className="w-72 bg-white dark:bg-slate-900 h-full overflow-y-auto p-5">
            <div className="flex justify-end mb-3">
              <button type="button" onClick={() => setMobileFiltersOpen(false)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      )}
    </div>
  );
};
