import React from 'react';
import { Mail, Phone, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { PWAInstallButton } from './PWAInstallButton';
import type { ActivePage } from './Header';

interface FooterProps {
  onNavigate: (page: ActivePage, categoryId?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { categories, siteConfig, isAdmin, language } = useMarketplace();
  const topCategories = categories.slice(0, 6);

  return (
    <footer className="mt-16 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300">
      <div className="max-w-[1440px] mx-auto px-4 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-slate-200 dark:border-slate-800">
          <div className="lg:col-span-4 space-y-4">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex items-center gap-2.5 text-left"
            >
              <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-display font-bold text-base flex items-center justify-center tracking-tight">
                HM
              </span>
              <span>
                <span className="block font-display font-bold text-lg leading-none text-slate-900 dark:text-white">
                  HM
                </span>
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 tracking-wide mt-0.5">
                  Buy. Sell. Discover.
                </span>
              </span>
            </button>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 max-w-sm">
              India&apos;s multi-vendor marketplace connecting verified sellers and everyday shoppers with transparent GST invoicing, fast doorstep delivery, and protected payments.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <PWAInstallButton />
            </div>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
              Shop Categories
            </h3>
            <ul className="space-y-2 text-xs">
              {topCategories.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate('catalog', cat.id)}
                    className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors text-left"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
              Marketplace & Policies
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  Track Orders & GST Invoices
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('support')}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  Return & Refund Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('support')}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  Help Center & FAQs
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('seller')}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  Sell on HM (Seller Hub)
                </button>
              </li>
              {isAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors font-medium text-blue-600 dark:text-blue-400"
                  >
                    Admin Operations Console
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
              Customer Care
            </h3>
            <div className="space-y-2 text-xs">
              <p className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{siteConfig.supportEmail}</span>
              </p>
              {siteConfig.supportPhone && (
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{siteConfig.supportPhone}</span>
                </p>
              )}
            </div>
            <div className="pt-2 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Verified GST-compliant marketplace</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Pan-India pincode delivery checks</span>
              </p>
              <p className="flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>7 to 14 day eligible returns</span>
              </p>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p>© {new Date().getFullYear()} HM Marketplace. All rights reserved.</p>
          <p>Active language: {language.toUpperCase()} · Currency: INR (₹)</p>
        </div>
      </div>
    </footer>
  );
};
