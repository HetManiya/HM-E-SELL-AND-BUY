import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatINR, t } from '../lib/i18n';
import { makeVariantKey, useMarketplace } from '../context/MarketplaceContext';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ open, onClose, onCheckout }) => {
  const { cart, products, updateCartQty, removeFromCart, language } = useMarketplace();

  if (!open) return null;

  const subtotal = cart.reduce((s, item) => s + item.price * item.qty, 0);
  const mrpTotal = cart.reduce((s, item) => s + item.originalPrice * item.qty, 0);
  const savings = Math.max(0, mrpTotal - subtotal);
  const deliveryFee = subtotal >= 999 || subtotal === 0 ? 0 : 79;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full flex flex-col border-l border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t(language, 'cart')} ({cart.reduce((a, b) => a + b.qty, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-2xl bg-stone-100 dark:bg-slate-800 flex items-center justify-center mb-3">
                <ShoppingBag className="w-6 h-6 text-slate-400" />
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t(language, 'emptyCart')}</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Explore today&apos;s deals across 19 categories and add items to your bag.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            cart.map((item) => {
              const prod = products.find((p) => p.id === item.productId);
              const maxStock = prod?.stock ?? 10;
              return (
                <div
                  key={makeVariantKey(item.productId, item.color, item.size, item.ramStorage)}
                  className="flex gap-3.5 pb-4 border-b border-slate-100 dark:border-slate-800"
                >
                  <div className="w-20 h-20 rounded-lg overflow-hidden bg-stone-100 dark:bg-slate-800 shrink-0">
                    <ProductVisual
                      src={item.image}
                      alt={item.title}
                      categoryId={prod?.categoryId || 'electronics'}
                      brand={item.brand}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-500">{item.brand} · {item.sellerName}</p>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">{item.title}</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {[item.color, item.size, item.ramStorage].filter(Boolean).join(' · ') || 'Standard Variant'}
                    </p>
                    <div className="flex items-center justify-between mt-2.5">
                      <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.color, item.size, item.ramStorage, item.qty - 1)}
                          aria-label="Decrease quantity"
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 text-xs font-mono-num font-semibold">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQty(
                              item.productId,
                              item.color,
                              item.size,
                              item.ramStorage,
                              Math.min(maxStock, item.qty + 1)
                            )
                          }
                          aria-label="Increase quantity"
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold font-mono-num text-slate-900 dark:text-white">
                          {formatINR(item.price * item.qty)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId, item.color, item.size, item.ramStorage)}
                          aria-label="Remove item"
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-900/90 space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal (GST inclusive)</span>
                <span className="font-mono-num font-medium">{formatINR(subtotal)}</span>
              </div>
              {savings > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Catalog Discount</span>
                  <span className="font-mono-num font-medium">-{formatINR(savings)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Standard Delivery</span>
                <span className="font-mono-num font-medium">{deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
                <span>Estimated Total</span>
                <span className="font-mono-num">{formatINR(subtotal + deliveryFee)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onCheckout();
              }}
              className="w-full py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors"
            >
              {t(language, 'checkout')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
