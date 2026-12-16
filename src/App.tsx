import React, { useEffect, useState } from 'react';
import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext';
import { Header, type ActivePage } from './components/Header';
import { StorefrontHome } from './components/StorefrontHome';
import { CatalogBrowser } from './components/CatalogBrowser';
import { ProductDetailView } from './components/ProductDetailView';
import { CartDrawer } from './components/CartDrawer';
import { WishlistModal } from './components/WishlistModal';
import { CompareTray } from './components/CompareTray';
import { CheckoutFlow } from './components/CheckoutFlow';
import { OrdersAndTracking } from './components/OrdersAndTracking';
import { AccountHub } from './components/AccountHub';
import { SupportCenter } from './components/SupportCenter';
import { SellerDashboard } from './components/SellerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { Footer } from './components/Footer';
import { ToastContainer } from './components/ToastContainer';
import { OfflineIndicator } from './components/PWAInstallButton';
import type { Product } from './types/marketplace';

const MarketplaceShell: React.FC = () => {
  const { products } = useMarketplace();
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('product');
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [smartMatchedIds, setSmartMatchedIds] = useState<string[] | null>(null);
  const [smartSummary, setSmartSummary] = useState<string>('');
  const [cartOpen, setCartOpen] = useState<boolean>(false);
  const [wishlistOpen, setWishlistOpen] = useState<boolean>(false);

  const selectedProduct = selectedProductId
    ? products.find((p) => p.id === selectedProductId) || null
    : null;

  useEffect(() => {
    if (selectedProductId && selectedProduct && activePage === 'home') {
      setActivePage('product');
    }
  }, [selectedProductId, selectedProduct, activePage]);

  const updateProductUrl = (productId: string | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (productId) {
      url.searchParams.set('product', productId);
    } else {
      url.searchParams.delete('product');
    }
    window.history.replaceState({}, '', url.toString());
  };

  const handleNavigate = (page: ActivePage, categoryId?: string) => {
    if (page === 'catalog') {
      setSelectedCategoryId(categoryId || 'all');
    } else if (categoryId) {
      setSelectedCategoryId(categoryId);
    }
    if (page !== 'product') {
      setSelectedProductId(null);
      updateProductUrl(null);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectProduct = (product: Product) => {
    setSelectedProductId(product.id);
    updateProductUrl(product.id);
    setActivePage('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSmartSearchResults = (ids: string[], summary: string) => {
    setSmartMatchedIds(ids);
    setSmartSummary(summary);
    setSelectedCategoryId('all');
    setSelectedProductId(null);
    updateProductUrl(null);
    setActivePage('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Header
        activePage={activePage}
        onNavigate={handleNavigate}
        onSelectProduct={handleSelectProduct}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenCart={() => setCartOpen(true)}
        onOpenWishlist={() => setWishlistOpen(true)}
        onSmartSearchResults={handleSmartSearchResults}
      />

      <main className="flex-1">
        {activePage === 'home' && (
          <StorefrontHome
            onNavigate={handleNavigate}
            onSelectProduct={handleSelectProduct}
          />
        )}

        {activePage === 'catalog' && (
          <CatalogBrowser
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={setSelectedCategoryId}
            searchQuery={searchQuery}
            smartMatchedIds={smartMatchedIds}
            smartSummary={smartSummary}
            onClearSmartMatch={() => {
              setSmartMatchedIds(null);
              setSmartSummary('');
            }}
            onSelectProduct={handleSelectProduct}
          />
        )}

        {activePage === 'product' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            onBack={() => handleNavigate('catalog', selectedProduct.categoryId)}
            onSelectProduct={handleSelectProduct}
            onBuyNow={() => handleNavigate('checkout')}
          />
        )}

        {activePage === 'product' && !selectedProduct && (
          <CatalogBrowser
            selectedCategoryId="all"
            onSelectCategory={setSelectedCategoryId}
            searchQuery={searchQuery}
            smartMatchedIds={smartMatchedIds}
            smartSummary={smartSummary}
            onClearSmartMatch={() => {
              setSmartMatchedIds(null);
              setSmartSummary('');
            }}
            onSelectProduct={handleSelectProduct}
          />
        )}

        {activePage === 'checkout' && (
          <CheckoutFlow
            onOrderSuccess={() => handleNavigate('orders')}
            onBackToCart={() => {
              setActivePage('home');
              setCartOpen(true);
            }}
          />
        )}

        {activePage === 'orders' && (
          <OrdersAndTracking onGoSupport={() => handleNavigate('support')} />
        )}

        {activePage === 'account' && <AccountHub />}

        {activePage === 'support' && <SupportCenter />}

        {activePage === 'seller' && <SellerDashboard />}

        {activePage === 'admin' && <AdminDashboard />}
      </main>

      <Footer onNavigate={handleNavigate} />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onCheckout={() => {
          setCartOpen(false);
          handleNavigate('checkout');
        }}
      />

      <WishlistModal
        open={wishlistOpen}
        onClose={() => setWishlistOpen(false)}
        onSelectProduct={handleSelectProduct}
      />

      <CompareTray onSelectProduct={handleSelectProduct} />
      <ToastContainer />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <MarketplaceProvider>
      <MarketplaceShell />
    </MarketplaceProvider>
  );
}
