import React from 'react';
import { GitCompare, Heart, ShoppingBag, Star } from 'lucide-react';
import { formatINR, t } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import { ProductVisual } from './ProductVisual';
import type { Product } from '../types/marketplace';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  layout?: 'grid' | 'list';
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect, layout = 'grid' }) => {
  const { addToCart, wishlistIds, toggleWishlist, compareIds, toggleCompare, language } = useMarketplace();
  const isWishlisted = wishlistIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);

  const discount =
    product.discountPercent ??
    (product.originalPrice > product.sellingPrice
      ? Math.round(((product.originalPrice - product.sellingPrice) / product.originalPrice) * 100)
      : 0);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (product.stock <= 0) return;
    addToCart({
      productId: product.id,
      title: product.title,
      brand: product.brand,
      sellerId: product.sellerId,
      sellerName: product.sellerName,
      price: product.sellingPrice,
      originalPrice: product.originalPrice,
      qty: 1,
      color: product.colors?.[0],
      size: product.sizes?.[0],
      ramStorage: product.ramStorage?.[0],
      image: product.images?.[0],
      gstRate: product.gstRate ?? 18,
      hsnCode: product.hsnCode ?? '8517',
    });
  };

  if (layout === 'list') {
    return (
      <article
        onClick={() => onSelect(product)}
        className="group cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row gap-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all"
      >
        <div className="w-full sm:w-52 aspect-[4/3] rounded-lg overflow-hidden bg-stone-100 dark:bg-slate-800 shrink-0">
          <ProductVisual
            src={product.images?.[0]}
            alt={product.title}
            categoryId={product.categoryId}
            brand={product.brand}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
          />
        </div>
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {product.brand} <span aria-hidden="true">·</span> {product.sellerName}
              {product.ratingAvg ? (
                <>
                  {' '}
                  <span aria-hidden="true">·</span>{' '}
                  <span className="inline-flex items-center gap-0.5 text-slate-700 dark:text-slate-200 font-medium">
                    {product.ratingAvg.toFixed(1)} <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                  </span>
                </>
              ) : null}
            </p>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-1 line-clamp-2">{product.title}</h3>
            {product.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">{product.description}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-baseline gap-2.5">
              <span className="text-lg font-bold font-mono-num text-slate-900 dark:text-white">
                {formatINR(product.sellingPrice)}
              </span>
              {product.originalPrice > product.sellingPrice && (
                <span className="text-xs line-through text-slate-400 font-mono-num">{formatINR(product.originalPrice)}</span>
              )}
              {discount > 0 && <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{discount}% off</span>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCompare(product.id);
                }}
                className={`p-2 rounded-lg border text-xs ${
                  isCompared
                    ? 'border-blue-600 text-blue-600 bg-blue-50 dark:bg-blue-950/40'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
                aria-label="Compare product"
              >
                <GitCompare className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleWishlist(product.id);
                }}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                aria-label="Toggle wishlist"
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-red-500 text-red-500' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleQuickAdd}
                disabled={product.stock <= 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                {product.stock > 0 ? t(language, 'addToCart') : t(language, 'outOfStock')}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      onClick={() => onSelect(product)}
      className="group cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      <div>
        <div className="relative aspect-[4/3] bg-stone-100 dark:bg-slate-800 overflow-hidden">
          <ProductVisual
            src={product.images?.[0]}
            alt={product.title}
            categoryId={product.categoryId}
            brand={product.brand}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
          />
          <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleWishlist(product.id);
              }}
              aria-label="Toggle wishlist"
              className="w-8 h-8 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-red-500 transition-colors"
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-red-500 text-red-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCompare(product.id);
              }}
              aria-label="Compare"
              className={`w-8 h-8 rounded-lg bg-white/90 dark:bg-slate-900/90 border flex items-center justify-center transition-colors ${
                isCompared
                  ? 'border-blue-600 text-blue-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600'
              }`}
            >
              <GitCompare className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate uppercase tracking-wider font-medium">{product.brand}</span>
            {product.ratingAvg ? (
              <span className="inline-flex items-center gap-0.5 text-slate-700 dark:text-slate-200 font-medium shrink-0">
                {product.ratingAvg.toFixed(1)}
                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
              </span>
            ) : null}
          </div>

          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5 line-clamp-2 min-h-[2.5rem]">
            {product.title}
          </h3>
        </div>
      </div>

      <div className="px-4 pb-4 pt-1 flex items-end justify-between gap-2">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold font-mono-num text-slate-900 dark:text-white">
              {formatINR(product.sellingPrice)}
            </span>
            {product.originalPrice > product.sellingPrice && (
              <span className="text-xs line-through text-slate-400 font-mono-num">{formatINR(product.originalPrice)}</span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {discount > 0 ? <span className="text-emerald-700 dark:text-emerald-400 font-medium">{discount}% off · </span> : null}
            {product.stock > 0 ? t(language, 'inStock') : <span className="text-red-600">{t(language, 'outOfStock')}</span>}
          </p>
        </div>

        <button
          type="button"
          onClick={handleQuickAdd}
          disabled={product.stock <= 0}
          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:opacity-90 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          Add
        </button>
      </div>
    </article>
  );
};
