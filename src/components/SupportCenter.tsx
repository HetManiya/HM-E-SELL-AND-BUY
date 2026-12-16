import React, { useState } from 'react';
import { HelpCircle, MessageSquare, Send } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import type { SupportTicket } from '../types/marketplace';

const FAQS = [
  {
    q: 'How do I track my HM order shipment?',
    a: 'Open My Orders from the top menu to view real-time 7-stage fulfillment milestones, carrier details, and tracking numbers.',
  },
  {
    q: 'How do returns and refunds work?',
    a: 'Eligible delivered orders show a Return / Refund button inside My Orders. Once approved, refunds are initiated to your original payment method or bank account.',
  },
  {
    q: 'How do I download a GST-compliant tax invoice?',
    a: 'Click GST Invoice on any placed order inside My Orders for an itemized HSN, CGST/SGST or IGST breakdown ready for print or PDF export.',
  },
  {
    q: 'How do I become a verified HM Seller?',
    a: 'Open Seller Hub from the navigation bar, submit your business details, GSTIN/PAN, and bank verification information. Once approved by an Admin, you can list products.',
  },
];

export const SupportCenter: React.FC = () => {
  const { firebaseUser, supportTickets, submitSupportTicket, signInWithGoogle, siteConfig } = useMarketplace();
  const [category, setCategory] = useState<SupportTicket['category']>('order');
  const [orderId, setOrderId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    await submitSupportTicket(category, subject, message, orderId || undefined);
    setSubject('');
    setMessage('');
    setOrderId('');
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-8 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Help Center & Customer Support</h1>
        <p className="text-xs text-slate-500 mt-1">
          Reach us at {siteConfig.supportEmail} {siteConfig.supportPhone ? `· ${siteConfig.supportPhone}` : ''}
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        {/* FAQs */}
        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-blue-600" /> Frequently Asked Questions
          </h2>
          {FAQS.map((item, idx) => (
            <div key={idx} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">{item.q}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>

        {/* Ticket Form & History */}
        <div className="lg:col-span-7 space-y-6">
          <form onSubmit={handleSubmit} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-600" /> Raise a Support Ticket
            </h2>
            {!firebaseUser ? (
              <div className="py-4 text-xs text-slate-500 space-y-3">
                <p>Sign in to submit and track support tickets linked to your orders.</p>
                <button type="button" onClick={signInWithGoogle} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
                  Sign in with Google
                </button>
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <option value="order">Order Issue</option>
                    <option value="return">Return / Refund</option>
                    <option value="payment">Payment / Invoice</option>
                    <option value="seller">Seller Inquiry</option>
                    <option value="account">Account</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="text"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="Order ID (optional)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                </div>
                <input
                  required
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                />
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe how our team can help..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  <Send className="w-3.5 h-3.5" /> Submit Ticket
                </button>
              </>
            )}
          </form>

          {firebaseUser && supportTickets.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h3 className="text-sm font-semibold">Your Recent Tickets</h3>
              <div className="space-y-3">
                {supportTickets.map((tkt) => (
                  <div key={tkt.id} className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{tkt.subject}</span>
                      <span className="uppercase text-blue-600">{tkt.status}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{tkt.message}</p>
                    {tkt.adminReply && (
                      <p className="text-emerald-700 dark:text-emerald-400 pt-1 font-medium">Admin Reply: {tkt.adminReply}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
