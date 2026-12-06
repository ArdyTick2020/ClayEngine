export interface CategoryRecord {
  id: string;
  name: string;
  enName: string;
  icon: string;
  color: string;
  description: string;
}

export interface PricePoint {
  date: string;
  price: number;
}

export interface ProductRecord {
  id: string;
  sku: string;
  categoryId: string;
  brand: string;
  title: string;
  shortTitle: string;
  price: number;
  originalPrice: number;
  discountPercent: number;
  rating: number;
  reviewCount: number;
  salesVolume: number;
  isPrime: boolean;
  isDeal: boolean;
  badge: string;
  theme: [string, string];
  motif: string;
  summary: string;
  highlights: string[];
  specs: Record<string, string>;
  priceHistory: PricePoint[];
  createdAt: string;
}

export interface InventoryRecord {
  productId: string;
  sku: string;
  stock: number;
  reserved: number;
  lowStockThreshold: number;
  warehouse: string;
  updatedAt: string;
}

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  phone: string;
  tier: string;
  avatarColor: string;
  bio: string;
  createdAt: string;
}

export type PublicUser = Omit<UserRecord, 'passwordHash'>;

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface AddressRecord {
  id: string;
  userId: string;
  recipient: string;
  phone: string;
  province: string;
  city: string;
  detail: string;
  postalCode: string;
  tag: string;
  isDefault: boolean;
}

export interface CartItemRecord {
  productId: string;
  quantity: number;
  selected: boolean;
  addedAt: string;
}

export interface CartRecord {
  userId: string;
  updatedAt: string;
  items: CartItemRecord[];
}

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

export interface OrderItemRecord {
  productId: string;
  title: string;
  categoryId: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  motif: string;
  theme: [string, string];
}

export interface OrderTimelineEntry {
  status: OrderStatus;
  time: string;
  label: string;
}

export interface OrderRecord {
  id: string;
  userId: string;
  status: OrderStatus;
  paymentMethod: string;
  deliveryMethod: 'STANDARD' | 'EXPRESS';
  shippingFee: number;
  subtotal: number;
  discount: number;
  totalAmount: number;
  note: string;
  trackingNumber?: string;
  addressSnapshot: AddressRecord;
  items: OrderItemRecord[];
  timeline: OrderTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  content: string;
  verified: boolean;
  helpful: number;
  createdAt: string;
}

export interface IdempotencyEntry {
  orderId: string;
  userId: string;
  createdAt: string;
}

export interface AuthenticatedRequest {
  user?: PublicUser;
  token?: string;
  headers: Record<string, string | string[] | undefined>;
}
