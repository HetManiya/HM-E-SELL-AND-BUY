import React, { useState } from 'react';
import { Award, Bell, CheckCircle2, Copy, MapPin, Phone, Trash2, User } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useMarketplace } from '../context/MarketplaceContext';

export const AccountHub: React.FC = () => {
  const {
    firebaseUser,
    userProfile,
    userPrivate,
    addresses,
    deleteAddress,
    updateNotificationPrefs,
    signInWithGoogle,
    addToast,
  } = useMarketplace();

  const [displayNameDraft, setDisplayNameDraft] = useState(userProfile?.displayName || '');
  const [mobileDraft, setMobileDraft] = useState(userPrivate?.phone || '');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <User className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="text-xl font-display font-bold">Sign in to manage your HM Account</h1>
        <button type="button" onClick={signInWithGoogle} className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold">
          Sign in with Google
        </button>
      </div>
    );
  }

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayNameDraft.trim()) return;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        displayName: displayNameDraft.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      addToast('Profile updated', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  };

  const handleSendOtp = async () => {
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: mobileDraft }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || 'SMS OTP gateway not configured.', 'info');
        return;
      }
      setOtpSent(true);
      addToast(data.message, 'success');
    } catch {
      addToast('Failed to initiate OTP.', 'error');
    }
  };

  const handleVerifyOtp = async () => {
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: mobileDraft, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || 'Invalid OTP.', 'error');
        return;
      }
      await updateDoc(doc(db, 'users', firebaseUser.uid, 'private', 'info'), {
        phone: mobileDraft,
        phoneVerified: true,
        updatedAt: serverTimestamp(),
      });
      setOtpSent(false);
      addToast('Mobile number verified!', 'success');
    } catch {
      addToast('Verification failed.', 'error');
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 lg:px-8 py-8 space-y-8">
      <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Account, Rewards & Preferences</h1>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Profile & Loyalty */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Profile Details</h2>
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Email Verified
            </span>
          </div>

          <form onSubmit={handleSaveName} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Display Name</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={displayNameDraft || userProfile?.displayName || ''}
                  onChange={(e) => setDisplayNameDraft(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                />
                <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-semibold">
                  Save
                </button>
              </div>
            </div>
          </form>

          {/* Mobile OTP Verification */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <label className="block font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-blue-600" /> Mobile OTP Verification
            </label>
            <div className="flex gap-2">
              <input
                type="tel"
                value={mobileDraft}
                onChange={(e) => setMobileDraft(e.target.value)}
                placeholder="+919876543210"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num"
              />
              <button type="button" onClick={handleSendOtp} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
                Send OTP
              </button>
            </div>
            {otpSent && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num"
                />
                <button type="button" onClick={handleVerifyOtp} className="px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold">
                  Verify
                </button>
              </div>
            )}
            {userPrivate?.phoneVerified && <p className="text-emerald-600 font-medium">Mobile verified: {userPrivate.phone}</p>}
          </div>

          {/* Loyalty & Referral */}
          <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <Award className="w-4 h-4 text-amber-600" /> HM Loyalty Points
              </span>
              <span className="text-lg font-bold font-mono-num">{userProfile?.loyaltyPoints ?? 0}</span>
            </div>
            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200 dark:border-slate-700">
              <span>Your Referral Code: <strong className="font-mono-num">{userProfile?.referralCode}</strong></span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(userProfile?.referralCode || '');
                  addToast('Referral code copied!', 'success');
                }}
                className="inline-flex items-center gap-1 text-blue-600 font-semibold"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
          </div>
        </section>

        {/* Notification Preferences & Saved Addresses */}
        <div className="space-y-6">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-600" /> Notification Preferences
            </h2>
            <div className="space-y-2.5 text-xs">
              {(
                [
                  ['notifyOrders', 'Order & Delivery Updates'],
                  ['notifyWishlist', 'Wishlist Price Drop & Restock Alerts'],
                  ['notifyPromos', 'Seasonal Offers & Flash Sales'],
                ] as const
              ).map(([key, label]) => {
                const checked = userPrivate?.[key] ?? true;
                return (
                  <label key={key} className="flex items-center justify-between cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        updateNotificationPrefs({
                          notifyOrders: key === 'notifyOrders' ? e.target.checked : userPrivate?.notifyOrders ?? true,
                          notifyPromos: key === 'notifyPromos' ? e.target.checked : userPrivate?.notifyPromos ?? true,
                          notifyWishlist: key === 'notifyWishlist' ? e.target.checked : userPrivate?.notifyWishlist ?? true,
                        })
                      }
                      className="accent-blue-600"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-600" /> Saved Addresses ({addresses.length})
            </h2>
            {addresses.length === 0 ? (
              <p className="text-xs text-slate-500">No addresses saved yet. Add one during checkout.</p>
            ) : (
              <div className="space-y-2.5">
                {addresses.map((addr) => (
                  <div key={addr.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {addr.fullName} ({addr.label})
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                        {addr.street}, {addr.city}, {addr.state} – {addr.pincode}
                      </p>
                    </div>
                    <button type="button" onClick={() => deleteAddress(addr.id)} className="text-slate-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
