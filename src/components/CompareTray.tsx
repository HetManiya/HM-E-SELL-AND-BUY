import React, { useState } from 'react';
import { GitCompare, X } from 'lucide-react';
import { formatINR } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import { ProductVisual } from './ProductVisual';
import type { Product } from '../types/marketplace';

interface CompareTrayProps {
  onSelectProduct: (p: Product) => void;
}

export const CompareTray: React.FC<CompareTrayProps> = ({ onSelectProduct }) => {
  const { compareIds, products, toggleCompare, clearCompare } = useMarketplace();
  const [openModal, setOpenModal] = useState(false);

  if (compareIds.length === 0) return null;
  const items = products.filter((p) => compareIds.includes(p.id));

  return (
    <>
      <div className="fixed bottom-4 right-4 z-40 bg-slate-900 dark:bg-slate-800 text-white rounded-xl shadow-2xl border border-slate-700 px-4 py-2.5 flex items-center gap-3">
        <GitCompare className="w-4 h-4 text-blue-400" />
        <span className="text-xs font-medium">{items.length} selected to compare</span>
        <button
          type="button"
          onClick={() => setOpenModal(true)}
          className="px-3 py-1 rounded-lg bg-blue-600 text-xs font-semibold hover:bg-blue-700"
        >
          Compare Now
        </button>
        <button type="button" onClick={clearCompare} aria-label="Clear compare" className="text-slate-400 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>

      {openModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-5xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Side-by-Side Product Comparison</h2>
              <button type="button" onClick={() => setOpenModal(false)} className="p-1.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-6">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-800 w-36 text-slate-500">Attribute</th>
                    {items.map((p) => (
                      <th key={p.id} className="p-3 border-b border-slate-200 dark:border-slate-800 min-w-[180px] align-top">
                        <div className="flex justify-between items-start gap-2 mb-2">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenModal(false);
                              onSelectProduct(p);
                            }}
                            className="font-semibold text-slate-900 dark:text-white hover:underline text-left line-clamp-2"
                          >
                            {p.title}
                          </button>
                          <button type="button" onClick={() => toggleCompare(p.id)} className="text-slate-400 hover:text-red-500">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-stone-100 dark:bg-slate-800">
                          <ProductVisual src={p.images?.[0]} alt={p.title} categoryId={p.categoryId} />
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr>
                    <td className="p-3 font-medium text-slate-500">Price</td>
                    {items.map((p) => (
                      <td key={p.id} className="p-3 font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatINR(p.sellingPrice)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-500">Brand</td>
                    {items.map((p) => (
                      <td key={p.id} className="p-3">{p.brand}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-500">Rating</td>
                    {items.map((p) => (
                      <td key={p.id} className="p-3 font-mono-num">{(p.ratingAvg || 4.5).toFixed(1)} ★</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-500">Availability</td>
                    {items.map((p) => (
                      <td key={p.id} className="p-3">{p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-500">Warranty</td>
                    {items.map((p) => (
                      <td key={p.id} className="p-3">{p.warranty || 'Standard 1 Year'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-500">Seller</td>
                    {items.map((p) => (
                      <td key={p.id} className="p-3">{p.sellerName}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
