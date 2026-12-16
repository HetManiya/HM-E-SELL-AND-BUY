import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Lock, MapPin, Plus, ShieldCheck, Tag, Truck } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, t } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import type { DeliveryOption, Order, PaymentMethod } from '../types/marketplace';

interface CheckoutFlowProps {
  onOrderSuccess: (orderId: string) => void;
  onBackToCart: () => void;
}

export const CheckoutFlow: React.FC<CheckoutFlowProps> = ({ onOrderSuccess, onBackToCart }) => {
  const {
    firebaseUser,
    userProfile,
    signInWithGoogle,
    cart,
    clearCart,
    addresses,
    saveAddress,
    coupons,
    sellers,
    orders,
    pincodeInfo,
    checkPincode,
    addToast,
    language,
  } = useMarketplace();

  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    phone: '',
    pincode: pincodeInfo?.pincode || '400001',
    street: '',
    city: '',
    state: '',
    landmark: '',
    label: 'Home' as 'Home' | 'Work' | 'Other',
  });

  const [deliveryOption, setDeliveryOption] = useState<DeliveryOption>('standard');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [useLoyalty, setUseLoyalty] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [placing, setPlacing] = useState(false);
  const [gatewayNotice, setGatewayNotice] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (addresses.length > 0 && !selectedAddressId) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      setSelectedAddressId(def.id);
    }
  }, [addresses, selectedAddressId]);

  const activeAddress = addresses.find((a) => a.id === selectedAddressId) || null;

  useEffect(() => {
    if (activeAddress?.pincode) {
      checkPincode(activeAddress.pincode);
    }
  }, [activeAddress?.pincode]);

  const subtotal = useMemo(() => cart.reduce((s, item) => s + item.price * item.qty, 0), [cart]);

  const gstAmount = useMemo(
    () =>
      Number(
        cart
          .reduce((sum, item) => {
            const rate = item.gstRate ?? 18;
            const gross = item.price * item.qty;
            return sum + (gross - gross / (1 + rate / 100));
          }, 0)
          .toFixed(2)
      ),
    [cart]
  );

  const deliveryFeeBase = useMemo(() => {
    if (deliveryOption === 'same_day') return 149;
    if (deliveryOption === 'express') return 99;
    return subtotal >= 999 ? 0 : 79;
  }, [deliveryOption, subtotal]);

  const appliedCoupon = coupons.find((c) => c.code === appliedCouponCode && c.isActive);

  const couponDiscount = useMemo(() => {
    if (!appliedCoupon || subtotal < appliedCoupon.minOrder) return 0;
    if (appliedCoupon.discountType === 'free_delivery') return deliveryFeeBase;
    if (appliedCoupon.discountType === 'flat') return Math.min(subtotal, appliedCoupon.value);
    if (appliedCoupon.discountType === 'percent') {
      const raw = Math.round((subtotal * appliedCoupon.value) / 100);
      return appliedCoupon.maxDiscount ? Math.min(raw, appliedCoupon.maxDiscount) : raw;
    }
    return 0;
  }, [appliedCoupon, subtotal, deliveryFeeBase]);

  const loyaltyPointsAvailable = userProfile?.loyaltyPoints ?? 0;
  const loyaltyDiscount = useLoyalty ? Math.min(loyaltyPointsAvailable, Math.max(0, subtotal - couponDiscount)) : 0;
  const deliveryFee = appliedCoupon?.discountType === 'free_delivery' ? 0 : deliveryFeeBase;
  const totalAmount = Math.max(1, subtotal - couponDiscount - loyaltyDiscount + deliveryFee);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    const found = coupons.find((c) => c.code === code && c.isActive);
    if (!found) {
      addToast('Invalid or expired coupon code.', 'error');
      return;
    }
    if (subtotal < found.minOrder) {
      addToast(`Minimum order of ${formatINR(found.minOrder)} required for ${code}.`, 'error');
      return;
    }
    if (found.firstOrderOnly && orders.length > 0) {
      addToast(`${code} is valid only on your first order.`, 'error');
      return;
    }
    setAppliedCouponCode(code);
    addToast(`Coupon ${code} applied!`, 'success');
  };

  const persistOrderInFirestore = async (
    orderStatus: Order['status'],
    paymentStatus: Order['paymentStatus'],
    paymentRef: string
  ) => {
    if (!firebaseUser || !activeAddress) return;
    const orderId = `ord_${Date.now()}`;
    const orderNumber = `HM-${String(Date.now()).slice(-7)}`;
    const sellerIds = Array.from(new Set(cart.map((c) => c.sellerId)));
    const nowIso = new Date().toISOString();

    const orderDoc = {
      orderNumber,
      uid: firebaseUser.uid,
      sellerIds,
      items: cart,
      shippingAddress: {
        fullName: activeAddress.fullName,
        phone: activeAddress.phone,
        pincode: activeAddress.pincode,
        street: activeAddress.street,
        city: activeAddress.city,
        state: activeAddress.state,
      },
      deliveryOption,
      paymentMethod,
      paymentStatus,
      paymentRef,
      subtotal,
      discount: couponDiscount,
      ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
      loyaltyDiscount,
      deliveryFee,
      gstAmount,
      totalAmount,
      status: orderStatus,
      timeline: [
        {
          status: orderStatus,
          note: paymentStatus === 'verified' ? `Payment verified (${paymentRef})` : 'Order placed with Cash on Delivery',
          timestamp: nowIso,
        },
      ],
      carrier: pincodeInfo?.courierPartner || 'HM Express Logistics',
      trackingCode: `TRK${String(Date.now()).slice(-8)}`,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderDoc);

      // Create seller settlement records
      sellerIds.forEach((sid, idx) => {
        const sellerItemsTotal = cart.filter((i) => i.sellerId === sid).reduce((s, i) => s + i.price * i.qty, 0);
        const sellerObj = sellers.find((s) => s.sellerId === sid);
        const rate = sellerObj?.commissionRate ?? 10;
        const comm = Number(((sellerItemsTotal * rate) / 100).toFixed(2));
        const net = Number((sellerItemsTotal - comm).toFixed(2));
        batch.set(doc(db, 'settlements', `stl_${Date.now()}_${idx}`), {
          sellerId: sid,
          orderId,
          grossAmount: sellerItemsTotal,
          commissionRate: rate,
          commissionAmount: comm,
          netAmount: net,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      // Notification
      batch.set(doc(db, 'notifications', `ntf_${Date.now()}`), {
        uid: firebaseUser.uid,
        title: `Order ${orderNumber} Placed`,
        message: `Your order of ${formatINR(totalAmount)} is confirmed and being prepared.`,
        category: 'order',
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      // Update loyalty points (+10 points per order minus redeemed)
      const earnedPoints = Math.min(200, Math.floor(totalAmount / 100));
      const nextPoints = Math.max(0, loyaltyPointsAvailable - loyaltyDiscount + earnedPoints);
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        loyaltyPoints: nextPoints,
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      await clearCart();
      const createdOrder: Order = {
        id: orderId,
        ...orderDoc,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setConfirmedOrder(createdOrder);
      addToast(`Order ${orderNumber} confirmed!`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    }
  };

  const handleConfirmOrder = async () => {
    setGatewayNotice(null);
    if (!firebaseUser) {
      addToast('Please sign in to complete your order.', 'error');
      return;
    }
    if (!activeAddress) {
      addToast('Select or add a delivery address.', 'error');
      return;
    }
    if (cart.length === 0) {
      addToast('Your cart is empty.', 'error');
      return;
    }

    setPlacing(true);
    try {
      if (paymentMethod === 'cod') {
        const res = await fetch('/api/payments/cod-validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amountInr: totalAmount, pincode: activeAddress.pincode }),
        });
        const data = await res.json();
        if (!res.ok) {
          addToast(data.error || 'COD unavailable for this order.', 'error');
          setPlacing(false);
          return;
        }
        await persistOrderInFirestore('Order Placed', 'cod_due', data.paymentRef);
        setPlacing(false);
        return;
      }

      // Online payment flow via Razorpay server order + cryptographic verification
      const createRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountInr: totalAmount, receipt: `hm_${Date.now()}` }),
      });
      const createData = await createRes.json();

      if (!createRes.ok) {
        setGatewayNotice(
          createData.error ||
            'Razorpay live credentials are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets, or choose Cash on Delivery (COD).'
        );
        setPlacing(false);
        return;
      }

      // Dynamically load Razorpay script if needed
      if (!(window as unknown as { Razorpay?: any }).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Razorpay Checkout SDK.'));
          document.body.appendChild(script);
        });
      }

      const RazorpayCtor = (window as unknown as { Razorpay: new (opts: any) => any }).Razorpay;
      const rzp = new RazorpayCtor({
        key: createData.keyId,
        amount: createData.amount,
        currency: createData.currency,
        name: 'HM Marketplace',
        description: `Order Payment (${cart.length} items)`,
        order_id: createData.orderId,
        prefill: {
          name: activeAddress.fullName,
          email: firebaseUser.email || '',
          contact: activeAddress.phone,
        },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const verifyRes = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(response),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok || !verifyData.verified) {
            addToast(verifyData.error || 'Payment verification failed.', 'error');
            setPlacing(false);
            return;
          }
          await persistOrderInFirestore('Payment Confirmed', 'verified', verifyData.paymentRef);
          setPlacing(false);
        },
        modal: {
          ondismiss: () => {
            setPlacing(false);
            addToast('Payment cancelled before completion.', 'info');
          },
        },
      });
      rzp.open();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Checkout failed.', 'error');
      setPlacing(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Order {confirmedOrder.orderNumber} Confirmed
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Payment Status: <span className="font-semibold">{confirmedOrder.paymentStatus}</span> · Total Paid/Due:{' '}
            <span className="font-mono-num font-bold">{formatINR(confirmedOrder.totalAmount)}</span>
          </p>
          <p className="text-xs text-slate-500">
            Delivering to {confirmedOrder.shippingAddress.fullName}, {confirmedOrder.shippingAddress.street},{' '}
            {confirmedOrder.shippingAddress.city} – {confirmedOrder.shippingAddress.pincode}
          </p>
          <div className="pt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onOrderSuccess(confirmedOrder.id)}
              className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
            >
              Track Order & Invoice
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-display font-bold">Your checkout bag is empty</h1>
        <button
          type="button"
          onClick={onBackToCart}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold"
        >
          Browse Marketplace
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-8 py-8">
      <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white mb-6">Secure Checkout</h1>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Step 1: Account */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500">01. Account</p>
                {firebaseUser ? (
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {userProfile?.displayName} ({firebaseUser.email})
                  </p>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">Sign in with Google to place and track your order</p>
                )}
              </div>
              {!firebaseUser && (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                >
                  Sign in with Google
                </button>
              )}
            </div>
          </section>

          {/* Step 2: Delivery Address */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-blue-600" /> 02. Delivery Address
              </p>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => setShowNewAddress((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Address
                </button>
              )}
            </div>

            {addresses.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-3">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`cursor-pointer p-3.5 rounded-xl border text-xs space-y-1 ${
                      selectedAddressId === addr.id
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">{addr.fullName}</span>
                      <input
                        type="radio"
                        name="addr"
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="accent-blue-600"
                      />
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {addr.street}, {addr.city}, {addr.state} – <span className="font-mono-num">{addr.pincode}</span>
                    </p>
                    <p className="text-slate-500">Phone: {addr.phone} · {addr.label}</p>
                  </label>
                ))}
              </div>
            )}

            {(showNewAddress || (firebaseUser && addresses.length === 0)) && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await saveAddress({ ...addrForm, isDefault: addresses.length === 0 });
                  setShowNewAddress(false);
                }}
                className="grid sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs"
              >
                <input
                  required
                  placeholder="Full Name"
                  value={addrForm.fullName}
                  onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                />
                <input
                  required
                  placeholder="Mobile Number"
                  value={addrForm.phone}
                  onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                />
                <input
                  required
                  maxLength={6}
                  pattern="^[1-9][0-9]{5}$"
                  placeholder="6-digit PIN Code"
                  value={addrForm.pincode}
                  onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '') })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num"
                />
                <input
                  required
                  placeholder="City"
                  value={addrForm.city}
                  onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                />
                <input
                  required
                  placeholder="Street, Building, Flat No."
                  value={addrForm.street}
                  onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })}
                  className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                />
                <input
                  required
                  placeholder="State"
                  value={addrForm.state}
                  onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                />
                <select
                  value={addrForm.label}
                  onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value as 'Home' | 'Work' | 'Other' })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Other">Other</option>
                </select>
                <div className="sm:col-span-2 flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-semibold">
                    Save Address
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Step 3: Delivery Option */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-blue-600" /> 03. Delivery Speed
            </p>
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <label
                className={`cursor-pointer p-3 rounded-xl border ${
                  deliveryOption === 'standard' ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <input type="radio" name="del" checked={deliveryOption === 'standard'} onChange={() => setDeliveryOption('standard')} className="mr-2 accent-blue-600" />
                <span className="font-semibold">Standard</span>
                <p className="text-slate-500 mt-1">{pincodeInfo?.standardEta || '2-4 days'} · {subtotal >= 999 ? 'FREE' : '₹79'}</p>
              </label>
              <label
                className={`cursor-pointer p-3 rounded-xl border ${
                  deliveryOption === 'express' ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <input type="radio" name="del" checked={deliveryOption === 'express'} onChange={() => setDeliveryOption('express')} className="mr-2 accent-blue-600" />
                <span className="font-semibold">Express Air</span>
                <p className="text-slate-500 mt-1">{pincodeInfo?.expressEta || 'Next day'} · ₹99</p>
              </label>
              <label
                className={`cursor-pointer p-3 rounded-xl border ${
                  !pincodeInfo?.sameDayAvailable ? 'opacity-50' : ''
                } ${
                  deliveryOption === 'same_day' ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <input
                  type="radio"
                  name="del"
                  disabled={!pincodeInfo?.sameDayAvailable}
                  checked={deliveryOption === 'same_day'}
                  onChange={() => setDeliveryOption('same_day')}
                  className="mr-2 accent-blue-600"
                />
                <span className="font-semibold">Same-Day</span>
                <p className="text-slate-500 mt-1">{pincodeInfo?.sameDayAvailable ? 'Today by 9 PM · ₹149' : 'Metro PINs only'}</p>
              </label>
            </div>
          </section>

          {/* Step 4: Payment Method */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-blue-600" /> 04. Payment Method
            </p>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              {(
                [
                  ['cod', 'Cash on Delivery (COD)', 'Pay via cash or UPI at doorstep (orders up to ₹50,000)'],
                  ['upi', 'UPI (GPay / PhonePe / BHIM)', 'Verified server-side via Razorpay'],
                  ['card', 'Credit / Debit Card', 'Visa, Mastercard, RuPay via Razorpay'],
                  ['netbanking', 'Net Banking', 'All major Indian banks via Razorpay'],
                  ['wallet', 'Digital Wallets', 'Supported wallets via Razorpay'],
                ] as [PaymentMethod, string, string][]
              ).map(([id, label, desc]) => (
                <label
                  key={id}
                  className={`cursor-pointer p-3.5 rounded-xl border space-y-1 ${
                    paymentMethod === id ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                    <input type="radio" name="pay" checked={paymentMethod === id} onChange={() => setPaymentMethod(id)} className="accent-blue-600" />
                    <span>{label}</span>
                  </div>
                  <p className="text-slate-500 pl-5">{desc}</p>
                </label>
              ))}
            </div>

            {gatewayNotice && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                {gatewayNotice}
              </div>
            )}
          </section>
        </div>

        {/* Order Summary Sidebar */}
        <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 sticky top-28">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Order Summary ({cart.length} items)</h2>

          <div className="max-h-48 overflow-y-auto space-y-2 text-xs">
            {cart.map((item, idx) => (
              <div key={idx} className="flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300 truncate">
                  {item.qty} × {item.title}
                </span>
                <span className="font-mono-num font-semibold shrink-0">{formatINR(item.price * item.qty)}</span>
              </div>
            ))}
          </div>

          {/* Coupon Form */}
          <form onSubmit={handleApplyCoupon} className="flex gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Coupon (e.g. HM10)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent pl-8 pr-2 py-1.5 text-xs font-mono-num"
              />
            </div>
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold">
              {t(language, 'applyCoupon')}
            </button>
          </form>

          {loyaltyPointsAvailable > 0 && (
            <label className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/60 cursor-pointer">
              <span>Redeem {loyaltyPointsAvailable} HM Points</span>
              <input type="checkbox" checked={useLoyalty} onChange={(e) => setUseLoyalty(e.target.checked)} className="accent-blue-600" />
            </label>
          )}

          <div className="space-y-2 text-xs pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Items Subtotal</span>
              <span className="font-mono-num">{formatINR(subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Included GST</span>
              <span className="font-mono-num">{formatINR(gstAmount)}</span>
            </div>
            {couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Coupon ({appliedCouponCode})</span>
                <span className="font-mono-num">-{formatINR(couponDiscount)}</span>
              </div>
            )}
            {loyaltyDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Loyalty Points</span>
                <span className="font-mono-num">-{formatINR(loyaltyDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Delivery Fee</span>
              <span className="font-mono-num">{deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-3 border-t border-slate-200 dark:border-slate-800">
              <span>Total Payable</span>
              <span className="font-mono-num">{formatINR(totalAmount)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={placing}
            onClick={handleConfirmOrder}
            className="w-full py-3 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            {placing ? 'Processing...' : t(language, 'placeOrder')}
          </button>

          <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Server-verified checkout & GST invoice
          </p>
        </aside>
      </div>
    </div>
  );
};
