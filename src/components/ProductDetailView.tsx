import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  GitCompare,
  Heart,
  MapPin,
  MessageSquare,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  ZoomIn,
} from 'lucide-react';
import { formatINR, t } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import { ProductCard } from './ProductCard';
import { ProductVisual } from './ProductVisual';
import type { Product } from '../types/marketplace';

interface ProductDetailViewProps {
  product: Product;
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
  onBuyNow: () => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  onBack,
  onSelectProduct,
  onBuyNow,
}) => {
  const {
    products,
    reviews,
    questions,
    addToCart,
    wishlistIds,
    toggleWishlist,
    compareIds,
    toggleCompare,
    pincode,
    pincodeInfo,
    checkPincode,
    trackRecentlyViewed,
    submitReview,
    submitQuestion,
    firebaseUser,
    addToast,
    language,
  } = useMarketplace();

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [selectedColor, setSelectedColor] = useState(product.colors?.[0] || '');
  const [selectedSize, setSelectedSize] = useState(product.sizes?.[0] || '');
  const [selectedRam, setSelectedRam] = useState(product.ramStorage?.[0] || '');
  const [pinInput, setPinInput] = useState(pincode);

  // Review & Q&A forms
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [qaInput, setQaInput] = useState('');

  useEffect(() => {
    trackRecentlyViewed(product.id);
    setActiveImageIdx(0);
    setZoomed(false);
    setSelectedColor(product.colors?.[0] || '');
    setSelectedSize(product.sizes?.[0] || '');
    setSelectedRam(product.ramStorage?.[0] || '');
  }, [product.id]);

  const images = product.images && product.images.length > 0 ? product.images : [''];
  const isWishlisted = wishlistIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);

  const productReviews = useMemo(() => reviews.filter((r) => r.productId === product.id), [reviews, product.id]);
  const productQuestions = useMemo(() => questions.filter((q) => q.productId === product.id), [questions, product.id]);

  const relatedProducts = useMemo(
    () => products.filter((p) => p.id !== product.id && (p.categoryId === product.categoryId || p.brand === product.brand)).slice(0, 4),
    [products, product]
  );

  const frequentlyBoughtTogether = useMemo(
    () => products.filter((p) => p.id !== product.id && p.stock > 0).slice(0, 2),
    [products, product.id]
  );

  const discount =
    product.discountPercent ??
    (product.originalPrice > product.sellingPrice
      ? Math.round(((product.originalPrice - product.sellingPrice) / product.originalPrice) * 100)
      : 0);

  const buildCartPayload = () => ({
    productId: product.id,
    title: product.title,
    brand: product.brand,
    sellerId: product.sellerId,
    sellerName: product.sellerName,
    price: product.sellingPrice,
    originalPrice: product.originalPrice,
    qty: 1,
    color: selectedColor || undefined,
    size: selectedSize || undefined,
    ramStorage: selectedRam || undefined,
    image: product.images?.[0],
    gstRate: product.gstRate ?? 18,
    hsnCode: product.hsnCode ?? '8517',
  });

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?product=${product.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.title, text: `Check out ${product.title} on HM`, url: shareUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(shareUrl);
    addToast('Product link copied to clipboard', 'success');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-8 py-8 space-y-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Marketplace
      </button>

      {/* Main Contiguous PDP Module */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Sticky Gallery with Zoom */}
        <div className="lg:col-span-6 lg:sticky lg:top-28 space-y-3">
          <div
            onClick={() => setZoomed((z) => !z)}
            className="relative aspect-[4/3] rounded-2xl bg-stone-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden cursor-zoom-in"
          >
            <div className={`w-full h-full transition-transform duration-300 ${zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'}`}>
              <ProductVisual
                src={images[activeImageIdx]}
                alt={product.title}
                categoryId={product.categoryId}
                brand={product.brand}
              />
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomed((z) => !z);
              }}
              aria-label="Toggle image zoom"
              className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1"
            >
              <ZoomIn className="w-3.5 h-3.5" /> {zoomed ? 'Reset' : 'Zoom'}
            </button>
          </div>

          {images.length > 1 && (
            <div className="flex gap-3">
              {images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImageIdx(i)}
                  className={`w-20 aspect-[4/3] rounded-lg overflow-hidden border-2 ${
                    activeImageIdx === i ? 'border-blue-600' : 'border-slate-200 dark:border-slate-800 opacity-75'
                  }`}
                >
                  <ProductVisual src={img} alt={`${product.title} view ${i + 1}`} categoryId={product.categoryId} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Sticky Purchase Module */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 lg:p-8 space-y-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {product.brand} <span aria-hidden="true">·</span> SKU: <span className="font-mono-num">{product.sku}</span>
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100">
                {(product.ratingAvg || 4.7).toFixed(1)} <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" /> (
                {(product.ratingCount || 0) + productReviews.length} reviews)
              </span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-display font-bold text-slate-900 dark:text-white mt-2">
              {product.title}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Sold by <span className="font-semibold text-slate-800 dark:text-slate-200">{product.sellerName}</span>
            </p>
          </div>

          <div className="pb-5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold font-mono-num text-slate-900 dark:text-white">
                {formatINR(product.sellingPrice)}
              </span>
              {product.originalPrice > product.sellingPrice && (
                <span className="text-base line-through text-slate-400 font-mono-num">{formatINR(product.originalPrice)}</span>
              )}
              {discount > 0 && <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{discount}% off</span>}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Inclusive of all taxes (GST {product.gstRate ?? 18}%) ·{' '}
              <span className={product.stock > 0 ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-red-600 font-medium'}>
                {product.stock > 0 ? `${product.stock} units in stock` : 'Currently out of stock'}
              </span>
            </p>
          </div>

          {/* Variants */}
          {product.colors && product.colors.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">Color: {selectedColor}</p>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedColor(c)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      selectedColor === c
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.sizes && product.sizes.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">Size: {selectedSize}</p>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSize(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      selectedSize === s
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.ramStorage && product.ramStorage.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">Configuration: {selectedRam}</p>
              <div className="flex flex-wrap gap-2">
                {product.ramStorage.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRam(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      selectedRam === r
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => addToCart(buildCartPayload())}
              className="py-3 px-4 rounded-xl border border-slate-900 dark:border-blue-500 text-slate-900 dark:text-blue-400 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <ShoppingBag className="w-4 h-4" />
              {t(language, 'addToCart')}
            </button>
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={async () => {
                await addToCart(buildCartPayload());
                onBuyNow();
              }}
              className="py-3 px-4 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {t(language, 'buyNow')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-red-600 font-medium"
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-red-500 text-red-500' : ''}`} />
              {isWishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}
            </button>
            <button
              type="button"
              onClick={() => toggleCompare(product.id)}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-blue-600 font-medium"
            >
              <GitCompare className="w-4 h-4" />
              {isCompared ? 'In Compare Tray' : t(language, 'compare')}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 font-medium"
            >
              <Share2 className="w-4 h-4" /> Share Product
            </button>
          </div>

          {/* Pincode Delivery Estimator */}
          <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" /> Delivery & Serviceability
              </span>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  checkPincode(pinInput);
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  className="w-24 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-mono-num"
                />
                <button type="submit" className="px-2.5 py-1 rounded-md bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium">
                  Check
                </button>
              </form>
            </div>
            {pincodeInfo && (
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                  <Truck className="w-3.5 h-3.5" />
                  Deliverable to {pincodeInfo.pincode} ({pincodeInfo.region}) · {pincodeInfo.standardEta}
                </p>
                <p>
                  Express: {pincodeInfo.expressEta} ·{' '}
                  {pincodeInfo.sameDayAvailable ? 'Same-Day Dispatch Eligible' : 'Standard & Express Eligible'}
                </p>
              </div>
            )}
          </div>

          {/* Warranty & Return Policy */}
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Warranty</p>
                <p className="text-slate-500 mt-0.5">{product.warranty || '1 Year Manufacturer Warranty'}</p>
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 flex items-start gap-2">
              <RotateCcw className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Return Policy</p>
                <p className="text-slate-500 mt-0.5">{product.returnPolicy || '7 Days Easy Replacement'}</p>
              </div>
            </div>
          </div>

          {/* Description & Specs */}
          <div className="space-y-4 pt-2">
            {product.description && (
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5">Product Description</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{product.description}</p>
              </div>
            )}

            {product.specs && Object.keys(product.specs).length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Specifications</h2>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {Object.entries(product.specs).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-3 px-4 py-2.5">
                      <span className="text-slate-500 font-medium">{k}</span>
                      <span className="col-span-2 text-slate-900 dark:text-white font-medium">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Frequently Bought Together */}
      {frequentlyBoughtTogether.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">Frequently Bought Together</h2>
              <p className="text-xs text-slate-500">Bundle this item with top complementary essentials</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await addToCart(buildCartPayload());
                for (const item of frequentlyBoughtTogether) {
                  await addToCart({
                    productId: item.id,
                    title: item.title,
                    brand: item.brand,
                    sellerId: item.sellerId,
                    sellerName: item.sellerName,
                    price: item.sellingPrice,
                    originalPrice: item.originalPrice,
                    qty: 1,
                    image: item.images?.[0],
                    gstRate: item.gstRate ?? 18,
                    hsnCode: item.hsnCode ?? '8517',
                  });
                }
              }}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:opacity-90"
            >
              Add Bundle (
              {formatINR(product.sellingPrice + frequentlyBoughtTogether.reduce((s, p) => s + p.sellingPrice, 0))})
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {[product, ...frequentlyBoughtTogether].map((item) => (
              <div
                key={item.id}
                onClick={() => item.id !== product.id && onSelectProduct(item)}
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer hover:border-blue-500"
              >
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-stone-100 dark:bg-slate-800 shrink-0">
                  <ProductVisual src={item.images?.[0]} alt={item.title} categoryId={item.categoryId} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">{item.title}</p>
                  <p className="text-xs font-mono-num font-bold text-blue-600 mt-1">{formatINR(item.sellingPrice)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Reviews & Q&A Split */}
      <section className="grid lg:grid-cols-2 gap-8">
        {/* Customer Reviews */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Customer Reviews ({productReviews.length})
          </h2>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!revComment.trim()) return;
              await submitReview(product.id, revRating, revTitle, revComment);
              setRevTitle('');
              setRevComment('');
            }}
            className="space-y-3 p-4 rounded-xl bg-stone-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Write a Review</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRevRating(star)}
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star className={`w-4 h-4 ${star <= revRating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder="Headline (optional)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder={firebaseUser ? 'Share your experience with this product...' : 'Sign in to write a verified review'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:opacity-90"
            >
              Submit Review
            </button>
          </form>

          <div className="space-y-4">
            {productReviews.length === 0 ? (
              <p className="text-xs text-slate-500">No reviews yet. Be the first to review this item.</p>
            ) : (
              productReviews.map((rev) => (
                <div key={rev.id} className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      {rev.userName}
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 font-normal">
                          <Check className="w-3 h-3" /> Verified Buyer
                        </span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-mono-num font-semibold">
                      {rev.rating} <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    </span>
                  </div>
                  {rev.title && <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1">{rev.title}</p>}
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{rev.comment}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Questions & Answers */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-600" /> Questions & Answers ({productQuestions.length})
          </h2>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!qaInput.trim()) return;
              await submitQuestion(product.id, qaInput);
              setQaInput('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={qaInput}
              onChange={(e) => setQaInput(e.target.value)}
              placeholder={firebaseUser ? 'Ask a question about specs, warranty, or sizing...' : 'Sign in to ask a question'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">
              Ask
            </button>
          </form>

          <div className="space-y-4">
            {productQuestions.length === 0 ? (
              <p className="text-xs text-slate-500">No questions asked yet.</p>
            ) : (
              productQuestions.map((qa) => (
                <div key={qa.id} className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0 text-xs space-y-1.5">
                  <p className="font-semibold text-slate-900 dark:text-white">Q: {qa.question}</p>
                  {qa.answer ? (
                    <p className="text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">A:</span> {qa.answer}{' '}
                      <span className="text-slate-400">— {qa.answeredBy || 'Seller'}</span>
                    </p>
                  ) : (
                    <p className="text-slate-400 italic">Awaiting seller response</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section>
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white mb-4">Related Products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} onSelect={onSelectProduct} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
