import React, { useState } from 'react';
import {
  Smartphone,
  Laptop,
  Shirt,
  Sofa,
  Coffee,
  Sparkles,
  ShoppingBasket,
  Dumbbell,
  BookOpen,
  Gamepad2,
  Car,
  Watch,
  Footprints,
  Briefcase,
  Gem,
  Lamp,
  Headphones,
  Baby,
} from 'lucide-react';

interface ProductVisualProps {
  src?: string;
  alt: string;
  categoryId: string;
  brand?: string;
  className?: string;
}

const CATEGORY_ART: Record<string, { bg: string; icon: React.ComponentType<{ className?: string }>; label: string }> = {
  'mobiles-tablets': { bg: 'from-slate-100 to-stone-200 dark:from-slate-800 dark:to-slate-900', icon: Smartphone, label: 'Mobiles & Tablets' },
  electronics: { bg: 'from-zinc-100 to-slate-200 dark:from-slate-800 dark:to-zinc-900', icon: Headphones, label: 'Electronics' },
  'computers-laptops': { bg: 'from-slate-100 to-blue-50 dark:from-slate-800 dark:to-slate-900', icon: Laptop, label: 'Computers' },
  'fashion-men': { bg: 'from-stone-100 to-amber-50 dark:from-slate-800 dark:to-stone-900', icon: Shirt, label: "Men's Apparel" },
  'fashion-women': { bg: 'from-stone-100 to-rose-50 dark:from-slate-800 dark:to-stone-900', icon: Shirt, label: "Women's Apparel" },
  'kids-baby': { bg: 'from-sky-50 to-stone-100 dark:from-slate-800 dark:to-slate-900', icon: Baby, label: 'Kids & Baby' },
  'home-furniture': { bg: 'from-stone-100 to-neutral-200 dark:from-slate-800 dark:to-neutral-900', icon: Sofa, label: 'Home & Furniture' },
  'kitchen-appliances': { bg: 'from-zinc-100 to-stone-200 dark:from-slate-800 dark:to-zinc-900', icon: Coffee, label: 'Kitchen' },
  'beauty-personal-care': { bg: 'from-amber-50 to-stone-100 dark:from-slate-800 dark:to-stone-900', icon: Sparkles, label: 'Beauty & Care' },
  'grocery-essentials': { bg: 'from-emerald-50 to-stone-100 dark:from-slate-800 dark:to-slate-900', icon: ShoppingBasket, label: 'Grocery' },
  'sports-fitness': { bg: 'from-slate-100 to-emerald-50 dark:from-slate-800 dark:to-slate-900', icon: Dumbbell, label: 'Sports' },
  'books-stationery': { bg: 'from-stone-100 to-amber-50 dark:from-slate-800 dark:to-stone-900', icon: BookOpen, label: 'Books' },
  'toys-games': { bg: 'from-blue-50 to-stone-100 dark:from-slate-800 dark:to-slate-900', icon: Gamepad2, label: 'Toys & Games' },
  automotive: { bg: 'from-slate-200 to-zinc-100 dark:from-slate-800 dark:to-zinc-900', icon: Car, label: 'Automotive' },
  'watches-accessories': { bg: 'from-stone-100 to-slate-200 dark:from-slate-800 dark:to-slate-900', icon: Watch, label: 'Watches' },
  'shoes-footwear': { bg: 'from-stone-100 to-zinc-200 dark:from-slate-800 dark:to-zinc-900', icon: Footprints, label: 'Footwear' },
  'bags-luggage': { bg: 'from-amber-50 to-stone-200 dark:from-slate-800 dark:to-stone-900', icon: Briefcase, label: 'Bags & Luggage' },
  jewellery: { bg: 'from-amber-50 to-neutral-100 dark:from-slate-800 dark:to-neutral-900', icon: Gem, label: 'Jewellery' },
  'home-decor': { bg: 'from-stone-100 to-amber-50 dark:from-slate-800 dark:to-stone-900', icon: Lamp, label: 'Home Decor' },
};

export const ProductVisual: React.FC<ProductVisualProps> = ({
  src,
  alt,
  categoryId,
  brand,
  className = 'w-full h-full object-cover',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={className}
      />
    );
  }

  const art = CATEGORY_ART[categoryId] || {
    bg: 'from-stone-100 to-slate-200 dark:from-slate-800 dark:to-slate-900',
    icon: ShoppingBasket,
    label: 'HM Catalog',
  };
  const Icon = art.icon;

  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${art.bg} flex flex-col items-center justify-center p-4 text-slate-600 dark:text-slate-300 select-none`}
      aria-label={alt}
    >
      <div className="w-12 h-12 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center mb-2">
        <Icon className="w-6 h-6 text-slate-700 dark:text-slate-200" />
      </div>
      {brand && <span className="text-[11px] font-medium tracking-wide uppercase text-slate-500 dark:text-slate-400">{brand}</span>}
      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 text-center line-clamp-1 mt-0.5">{art.label}</span>
    </div>
  );
};
