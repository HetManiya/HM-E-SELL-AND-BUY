import React from 'react';
import { Bell, BellRing, Heart, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatINR, t } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import { ProductVisual } from './ProductVisual';
import type { Product } from '../types/marketplace';

interface WishlistModalProps {
  open: boolean;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
}

export const WishlistModal: React.FC<WishlistModalProps> = ({ open, onClose, onSelectProduct }) => {
  const {
    products,
    wishlistIds,
    priceAlertIds,
    stockAlertIds,
    toggleWishlist,
    togglePriceAlert,
    toggleStockAlert,
    addToCart,
    language,
  } = useMarketplace();

  if (!open) return null;

  const savedProducts = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl max-h-[85vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-red-500 fill-red-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t(language, 'wishlist')} ({savedProducts.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wishlist"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {savedProducts.length === 0 ? (
            <div className="text-center py-12">
              <Heart className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t(language, 'emptyWishlist')}</p>
              <p className="text-xs text-slate-500 mt-1">Save items to track price drops and restock alerts.</p>
            </div>
          ) : (
            savedProducts.map((p) => {
              const hasPriceAlert = priceAlertIds.includes(p.id);
              const hasStockAlert = stockAlertIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  className="flex flex-col sm:flex-row gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectProduct(p);
                    }}
                    className="w-full sm:w-28 aspect-[4/3] rounded-lg overflow-hidden bg-stone-100 dark:bg-slate-800 shrink-0"
                  >
                    <ProductVisual src={p.images?.[0]} alt={p.title} categoryId={p.categoryId} brand={p.brand} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-500">{p.brand} · {p.sellerName}</p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(p);
                      }}
                      className="text-sm font-semibold text-slate-900 dark:text-white text-left hover:underline line-clamp-1"
                    >
                      {p.title}
                    </button>
                    <p className="text-sm font-bold font-mono-num text-slate-900 dark:text-white mt-1">
                      {formatINR(p.sellingPrice)}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      <button
                        type="button"
                        onClick={async () => {
                          await addToCart({
                            productId: p.id,
                            title: p.title,
                            brand: p.brand,
                            sellerId: p.sellerId,
                            sellerName: p.sellerName,
                            price: p.sellingPrice,
                            originalPrice: p.originalPrice,
                            qty: 1,
                            color: p.colors?.[0],
                            size: p.sizes?.[0],
                            ramStorage: p.ramStorage?.[0],
                            image: p.images?.[0],
                            gstRate: p.gstRate ?? 18,
                            hsnCode: p.hsnCode ?? '8517',
                          });
                          await toggleWishlist(p.id);
                        }}
                        disabled={p.stock <= 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-40"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" /> Move to Cart
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePriceAlert(p.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs ${
                          hasPriceAlert
                            ? 'border-amber-500 text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {hasPriceAlert ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                        Price Alert
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStockAlert(p.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs ${
                          hasStockAlert
                            ? 'border-blue-500 text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Stock Alert
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p.id)}
                        className="ml-auto p-1.5 text-slate-400 hover:text-red-600"
                        aria-label="Remove from wishlist"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
