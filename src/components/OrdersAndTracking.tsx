import React, { useState } from 'react';
import { CheckCircle2, FileText, Package, Printer, RotateCcw, Truck, XCircle } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR } from '../lib/i18n';
import { useMarketplace } from '../context/MarketplaceContext';
import type { Order, OrderStatus } from '../types/marketplace';

const TRACKING_STAGES: OrderStatus[] = [
  'Order Placed',
  'Payment Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

interface GstBreakdown {
  taxRegime: string;
  taxableTotal: number;
  totalTax: number;
  lineBreakdowns: {
    title: string;
    hsnCode: string;
    qty: number;
    gstRate: number;
    taxableValue: number;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
  }[];
}

export const OrdersAndTracking: React.FC<{ onGoSupport: () => void }> = ({ onGoSupport }) => {
  const { firebaseUser, orders, returns, signInWithGoogle, addToast } = useMarketplace();
  const [returnModalOrder, setReturnModalOrder] = useState<Order | null>(null);
  const [returnType, setReturnType] = useState<'return' | 'replacement' | 'refund'>('return');
  const [returnReason, setReturnReason] = useState('');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [invoiceGst, setInvoiceGst] = useState<GstBreakdown | null>(null);

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Package className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="text-xl font-display font-bold">Sign in to view your orders</h1>
        <p className="text-xs text-slate-500">Track deliveries, download GST invoices, or manage returns.</p>
        <button type="button" onClick={signInWithGoogle} className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold">
          Sign in with Google
        </button>
      </div>
    );
  }

  const handleCancelOrder = async (order: Order) => {
    try {
      const nextTimeline = [
        ...order.timeline,
        { status: 'Cancelled' as OrderStatus, note: 'Cancelled by customer', timestamp: new Date().toISOString() },
      ];
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'Cancelled',
        timeline: nextTimeline,
        updatedAt: serverTimestamp(),
      });
      addToast(`Order ${order.orderNumber} cancelled.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnModalOrder || !returnReason.trim()) return;
    const returnId = `ret_${Date.now()}`;
    try {
      await setDoc(doc(db, 'returns', returnId), {
        orderId: returnModalOrder.id,
        uid: firebaseUser.uid,
        sellerId: returnModalOrder.sellerIds[0] || 'seller-aether-direct',
        type: returnType,
        reason: returnReason.slice(0, 400),
        status: 'Return Requested',
        amount: returnModalOrder.totalAmount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'orders', returnModalOrder.id), {
        status: 'Return Requested',
        timeline: [
          ...returnModalOrder.timeline,
          { status: 'Return Requested', note: `${returnType}: ${returnReason}`, timestamp: new Date().toISOString() },
        ],
        updatedAt: serverTimestamp(),
      });
      addToast('Return request submitted.', 'success');
      setReturnModalOrder(null);
      setReturnReason('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `returns/${returnId}`);
    }
  };

  const handleOpenInvoice = async (order: Order) => {
    setInvoiceOrder(order);
    try {
      const res = await fetch('/api/invoices/gst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: order.items,
          customerState: order.shippingAddress.state,
          sellerState: 'Karnataka',
        }),
      });
      if (res.ok) {
        setInvoiceGst(await res.json());
      }
    } catch {
      setInvoiceGst(null);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">My Orders & Tracking</h1>
          <p className="text-xs text-slate-500 mt-1">Real-time shipment milestones, GST invoices, and return requests</p>
        </div>
        <button
          type="button"
          onClick={onGoSupport}
          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Need Help with an Order?
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center">
          <Package className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">No orders placed yet</p>
          <p className="text-xs text-slate-500 mt-1">Once you complete checkout, your tracking timeline and GST invoice appear here.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const stageIdx = TRACKING_STAGES.indexOf(order.status);
            const canCancel = ['Order Placed', 'Payment Confirmed', 'Processing', 'Packed'].includes(order.status);
            const canReturn = order.status === 'Delivered';
            const linkedReturn = returns.find((r) => r.orderId === order.id);

            return (
              <div
                key={order.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 font-mono-num">
                      Order {order.orderNumber} · {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                    </p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      Status: {order.status}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold font-mono-num text-slate-900 dark:text-white mr-2">
                      {formatINR(order.totalAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenInvoice(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <FileText className="w-3.5 h-3.5" /> GST Invoice
                    </button>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancel
                      </button>
                    )}
                    {canReturn && !linkedReturn && (
                      <button
                        type="button"
                        onClick={() => setReturnModalOrder(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Return / Refund
                      </button>
                    )}
                  </div>
                </div>

                {/* Visual Progress Timeline */}
                {stageIdx >= 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 pt-1">
                    {TRACKING_STAGES.map((stage, idx) => {
                      const done = idx <= stageIdx;
                      return (
                        <div key={stage} className="flex flex-col gap-1.5">
                          <div className={`h-1.5 rounded-full ${done ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-800'}`} />
                          <span className={`text-[11px] leading-tight ${done ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400'}`}>
                            {stage}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Items & Carrier */}
                <div className="grid md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2">
                    {order.items.map((item, i) => (
                      <div key={i} className="flex justify-between text-slate-700 dark:text-slate-300">
                        <span>
                          {item.qty} × {item.title}
                        </span>
                        <span className="font-mono-num font-medium">{formatINR(item.price * item.qty)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="bg-stone-50 dark:bg-slate-800/50 rounded-xl p-3 space-y-1 text-slate-600 dark:text-slate-300">
                    <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-blue-600" /> {order.carrier || 'HM Logistics'} ·{' '}
                      <span className="font-mono-num">{order.trackingCode || 'Pending AWB'}</span>
                    </p>
                    <p>
                      Ship to: {order.shippingAddress.fullName}, {order.shippingAddress.city} ({order.shippingAddress.pincode})
                    </p>
                    {linkedReturn && (
                      <p className="text-amber-700 dark:text-amber-400 font-semibold pt-1">
                        Return Status: {linkedReturn.status} ({linkedReturn.type})
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Return / Refund Request Modal */}
      {returnModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSubmitReturn}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h3 className="text-base font-semibold">Request Return / Refund ({returnModalOrder.orderNumber})</h3>
            <select
              value={returnType}
              onChange={(e) => setReturnType(e.target.value as 'return' | 'replacement' | 'refund')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="return">Return & Refund</option>
              <option value="replacement">Item Replacement</option>
              <option value="refund">Refund Only (Damaged / Missing)</option>
            </select>
            <textarea
              required
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Describe the issue..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReturnModalOrder(null)} className="px-4 py-2 text-xs text-slate-600">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* GST Tax Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white text-slate-900 p-8 shadow-2xl space-y-6">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-xl font-display font-bold">TAX INVOICE (GST COMPLIANT)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  HM Marketplace · Order #{invoiceOrder.orderNumber}
                </p>
              </div>
              <div className="flex gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                >
                  <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-semibold text-slate-500">Billed & Shipped To:</p>
                <p className="font-semibold mt-1">{invoiceOrder.shippingAddress.fullName}</p>
                <p>
                  {invoiceOrder.shippingAddress.street}, {invoiceOrder.shippingAddress.city},{' '}
                  {invoiceOrder.shippingAddress.state} – {invoiceOrder.shippingAddress.pincode}
                </p>
                <p>Phone: {invoiceOrder.shippingAddress.phone}</p>
              </div>
              <div className="sm:text-right">
                <p className="font-semibold text-slate-500">Tax Regime:</p>
                <p className="font-semibold mt-1">{invoiceGst?.taxRegime || 'GST Inclusive'}</p>
                <p>Payment Ref: {invoiceOrder.paymentRef || invoiceOrder.paymentMethod.toUpperCase()}</p>
              </div>
            </div>

            <table className="w-full text-xs border-collapse border border-slate-200">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2.5 text-left border border-slate-200">Item</th>
                  <th className="p-2.5 text-left border border-slate-200">HSN</th>
                  <th className="p-2.5 text-right border border-slate-200">Qty</th>
                  <th className="p-2.5 text-right border border-slate-200">Taxable</th>
                  <th className="p-2.5 text-right border border-slate-200">GST %</th>
                  <th className="p-2.5 text-right border border-slate-200">Tax</th>
                  <th className="p-2.5 text-right border border-slate-200">Total</th>
                </tr>
              </thead>
              <tbody>
                {(invoiceGst?.lineBreakdowns || []).map((row, idx) => (
                  <tr key={idx}>
                    <td className="p-2.5 border border-slate-200">{row.title}</td>
                    <td className="p-2.5 border border-slate-200 font-mono-num">{row.hsnCode}</td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono-num">{row.qty}</td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono-num">{formatINR(row.taxableValue)}</td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono-num">{row.gstRate}%</td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono-num">
                      {formatINR(row.cgst + row.sgst + row.igst)}
                    </td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono-num font-semibold">{formatINR(row.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end text-xs">
              <div className="w-64 space-y-1.5">
                <div className="flex justify-between">
                  <span>Taxable Value</span>
                  <span className="font-mono-num">{formatINR(invoiceGst?.taxableTotal ?? invoiceOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Total GST</span>
                  <span className="font-mono-num">{formatINR(invoiceGst?.totalTax ?? invoiceOrder.gstAmount ?? 0)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-2 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span className="font-mono-num">{formatINR(invoiceOrder.totalAmount)}</span>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Electronically generated GST invoice on HM Marketplace.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
