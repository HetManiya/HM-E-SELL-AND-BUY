export type UserRole = 'customer' | 'seller' | 'admin';
export type LanguageCode = 'en' | 'hi' | 'gu';

export type OrderStatus =
  | 'Order Placed'
  | 'Payment Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Return Requested'
  | 'Return Approved'
  | 'Refund Initiated'
  | 'Refund Completed';

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet' | 'cod';
export type DeliveryOption = 'standard' | 'express' | 'same_day';

export interface UserPublic {
  uid: string;
  displayName: string;
  role: UserRole;
  preferredLanguage: LanguageCode;
  loyaltyPoints: number;
  referralCode: string;
  referredBy?: string;
  status: 'active' | 'suspended';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivate {
  uid: string;
  email: string;
  phone?: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  notifyOrders: boolean;
  notifyPromos: boolean;
  notifyWishlist: boolean;
  updatedAt?: unknown;
}

export interface SellerPublic {
  sellerId: string;
  uid: string;
  businessName: string;
  city?: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  rating: number;
  totalSales: number;
  commissionRate: number;
  availableBalance: number;
  featured?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SellerKyc {
  sellerId: string;
  uid: string;
  fullName: string;
  email: string;
  mobile: string;
  businessAddress: string;
  gstin?: string;
  pan?: string;
  bankAccountMasked?: string;
  ifsc?: string;
  documentsRef?: string;
  agreementAccepted: boolean;
  updatedAt?: unknown;
}

export interface Address {
  id: string;
  uid: string;
  fullName: string;
  phone: string;
  pincode: string;
  street: string;
  city: string;
  state: string;
  landmark?: string;
  label: 'Home' | 'Work' | 'Other';
  isDefault: boolean;
  createdAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  subcategories: string[];
  bannerTitle?: string;
  imageUrl?: string;
  isActive: boolean;
  displayOrder: number;
  createdAt?: unknown;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  featured: boolean;
  isActive: boolean;
  createdAt?: unknown;
}

export interface Product {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  sku: string;
  brand: string;
  categoryId: string;
  subcategory?: string;
  description?: string;
  specs?: Record<string, string>;
  sellingPrice: number;
  originalPrice: number;
  discountPercent?: number;
  stock: number;
  colors?: string[];
  sizes?: string[];
  ramStorage?: string[];
  images?: string[];
  warranty?: string;
  returnPolicy?: string;
  hsnCode?: string;
  gstRate?: number;
  ratingAvg?: number;
  ratingCount?: number;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  isDeal?: boolean;
  isTrending?: boolean;
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  uid: string;
  userName: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt?: unknown;
}

export interface QuestionAnswer {
  id: string;
  productId: string;
  uid: string;
  userName: string;
  question: string;
  answer?: string;
  answeredBy?: string;
  createdAt?: unknown;
  answeredAt?: unknown;
}

export interface CartItem {
  productId: string;
  title: string;
  brand: string;
  sellerId: string;
  sellerName: string;
  price: number;
  originalPrice: number;
  qty: number;
  color?: string;
  size?: string;
  ramStorage?: string;
  image?: string;
  gstRate?: number;
  hsnCode?: string;
}

export interface OrderTimelineStep {
  status: OrderStatus;
  note: string;
  timestamp: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  uid: string;
  sellerIds: string[];
  items: CartItem[];
  shippingAddress: {
    fullName: string;
    phone: string;
    pincode: string;
    street: string;
    city: string;
    state: string;
  };
  deliveryOption: DeliveryOption;
  paymentMethod: PaymentMethod;
  paymentStatus: 'pending' | 'verified' | 'cod_due' | 'failed' | 'refunded';
  paymentRef?: string;
  subtotal: number;
  discount?: number;
  couponCode?: string;
  loyaltyDiscount?: number;
  deliveryFee?: number;
  gstAmount?: number;
  totalAmount: number;
  status: OrderStatus;
  timeline: OrderTimelineStep[];
  carrier?: string;
  trackingCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  uid: string;
  sellerId: string;
  type: 'return' | 'replacement' | 'refund';
  reason: string;
  status: 'Return Requested' | 'Return Approved' | 'Refund Initiated' | 'Refund Completed' | 'Rejected';
  amount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  code: string;
  title: string;
  discountType: 'percent' | 'flat' | 'free_delivery' | 'bogo';
  value: number;
  minOrder: number;
  maxDiscount?: number;
  usageLimit: number;
  usedCount: number;
  firstOrderOnly?: boolean;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
}

export interface Promotion {
  id: string;
  title: string;
  subtitle?: string;
  type: 'banner' | 'flash_sale' | 'daily_deal' | 'bank_offer' | 'seasonal';
  discountLabel?: string;
  categoryId?: string;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
}

export interface Settlement {
  id: string;
  sellerId: string;
  orderId: string;
  grossAmount: number;
  commissionRate: number;
  commissionAmount: number;
  netAmount: number;
  status: 'pending' | 'settled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  uid: string;
  title: string;
  message: string;
  category: 'order' | 'payment' | 'shipping' | 'promo' | 'wishlist' | 'seller' | 'support';
  read: boolean;
  createdAt?: unknown;
}

export interface SupportTicket {
  id: string;
  uid: string;
  userName: string;
  orderId?: string;
  category: 'order' | 'return' | 'payment' | 'seller' | 'account' | 'other';
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
  createdAt?: unknown;
}

export interface SiteConfig {
  heroHeadline: string;
  heroSubheadline: string;
  supportEmail: string;
  supportPhone?: string;
  returnPolicyText?: string;
  updatedAt?: unknown;
}

export const FIELD_LIMITS = {
  displayNameMax: 80,
  titleMax: 180,
  descriptionMax: 2500,
  questionMax: 400,
  commentMax: 1000,
  subjectMax: 140,
  messageMax: 1200,
} as const;
