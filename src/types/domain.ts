export type UserRole = 'CUSTOMER' | 'SUPPLIER_ADMIN' | 'DELIVERY_STAFF';

export type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Preparing'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type SubscriptionStatus = 'Active' | 'Paused' | 'Cancelled';

export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export type DeliverySlotId = 'SLOT_MORNING' | 'SLOT_AFTERNOON' | 'SLOT_EVENING';

export type PaymentMethod = 'Cash' | 'UPI';

export type PaymentStatus = 'Paid' | 'Pending' | 'Partially Paid';

export type JarStatus =
  | 'AVAILABLE_AT_PLANT'
  | 'RESERVED_FOR_DELIVERY'
  | 'ASSIGNED_TO_DELIVERY_STAFF'
  | 'WITH_CUSTOMER'
  | 'EMPTY_AWAITING_COLLECTION'
  | 'RETURNED_TO_PLANT'
  | 'UNDER_INSPECTION'
  | 'DAMAGED'
  | 'MISSING'
  | 'RETIRED';

export type JarTransactionType =
  | 'REGISTERED'
  | 'RESERVED'
  | 'ASSIGNED_TO_STAFF'
  | 'DELIVERED_TO_CUSTOMER'
  | 'COLLECTED_FROM_CUSTOMER'
  | 'RETURNED_TO_PLANT'
  | 'INSPECTION_STARTED'
  | 'MARKED_DAMAGED'
  | 'MARKED_MISSING'
  | 'RETIRED'
  | 'VALIDATION_FAILED';

export type VerificationResult =
  | 'SUCCESS'
  | 'WRONG_CUSTOMER'
  | 'UNREGISTERED_JAR'
  | 'ALREADY_SCANNED'
  | 'WRONG_SUPPLIER'
  | 'DAMAGED_OR_MISSING'
  | 'NOT_ASSIGNED_TO_DELIVERY'
  | 'INVALID_TRANSITION';

export interface UserAccount {
  id: string;
  email: string;
  password: string; // Demo only — never used in production Firebase Auth
  role: UserRole;
  name: string;
  phone: string;
  supplierId: string;
  customerId?: string;
  staffId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  city: string;
  state: string;
  address: string;
  phone: string;
  fssaiLicense: string;
  pricePerCan: number;
  jarDepositAmount: number;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface ServiceArea {
  id: string;
  supplierId: string;
  locality: string;
  pincode: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface DeliverySlot {
  id: DeliverySlotId;
  supplierId: string;
  label: string;
  timeRange: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  supplierId: string;
  name: string;
  volumeLitres: number;
  unitPrice: number;
  depositPerJar: number;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  supplierId: string;
  userId: string;
  name: string;
  mobile: string;
  email?: string;
  address: string;
  locality: string;
  landmark: string;
  depositPaid: number;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryStaff {
  id: string;
  supplierId: string;
  userId: string;
  name: string;
  mobile: string;
  email: string;
  vehicleNumber: string;
  assignedAreas: string[];
  status: 'Active' | 'On Leave';
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  supplierId: string;
  customerId: string;
  orderType: 'ONE_TIME' | 'SUBSCRIPTION';
  subscriptionId?: string;
  scheduledDeliveryId?: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  deliveryDate: string; // YYYY-MM-DD in Asia/Kolkata
  slotId: DeliverySlotId;
  instructions?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  assignedStaffId?: string;
  expectedEmptyJars: number;
  deliveredFullJarIds: string[];
  collectedEmptyJarIds: string[];
  deliveryStartedAt?: string;
  deliveredAt?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  supplierId: string;
  customerId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  createdAt: string;
  updatedAt: string;
}

export interface Subscription {
  id: string;
  supplierId: string;
  customerId: string;
  cansPerDelivery: number;
  deliveryDays: DayOfWeek[];
  slotId: DeliverySlotId;
  startDate: string; // YYYY-MM-DD
  unitPrice: number;
  weeklyAmount: number;
  status: SubscriptionStatus;
  nextDeliveryDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledDelivery {
  id: string;
  subscriptionId: string;
  supplierId: string;
  customerId: string;
  scheduledDate: string; // YYYY-MM-DD
  slotId: DeliverySlotId;
  quantity: number;
  orderId?: string;
  status: 'Scheduled' | 'Order Created' | 'Completed' | 'Skipped' | 'Cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface PaymentEntry {
  id: string;
  paymentRecordId: string;
  amount: number;
  method: PaymentMethod;
  recordedBy: string;
  note?: string;
  recordedAt: string;
}

export interface PaymentRecord {
  id: string;
  supplierId: string;
  customerId: string;
  orderId?: string;
  subscriptionId?: string;
  billingPeriod: string;
  amountDue: number;
  amountPaid: number;
  outstandingAmount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  paymentDate: string;
  entries: PaymentEntry[]; // Append-only ledger entries
  createdAt: string;
  updatedAt: string;
}

export interface Jar {
  id: string; // e.g. JAR-000001
  qrToken: string; // Opaque non-sensitive token e.g. OWJ-BGP-000001-7F3A
  supplierId: string;
  status: JarStatus;
  currentCustomerId?: string;
  currentOrderId?: string;
  currentStaffId?: string;
  registeredAt: string;
  lastTransactionAt: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JarTransaction {
  id: string;
  jarId: string;
  qrToken: string;
  supplierId: string;
  customerId?: string;
  orderId?: string;
  deliveryId?: string;
  staffId?: string;
  transactionType: JarTransactionType;
  previousStatus: JarStatus | 'NONE';
  newStatus: JarStatus | 'NONE';
  timestamp: string;
  verificationResult: VerificationResult;
  notes?: string;
  exceptionRef?: string;
}

export interface JarAssignment {
  id: string;
  jarId: string;
  supplierId: string;
  orderId: string;
  staffId: string;
  customerId: string;
  status: 'Active' | 'Completed' | 'Cancelled';
  assignedAt: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  supplierId: string;
  userId?: string;
  customerId?: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface SystemSettings {
  id: string;
  supplierId: string;
  demoMode: boolean;
  timezone: 'Asia/Kolkata';
  currency: 'INR';
  defaultPricePerCan: number;
  defaultDepositPerJar: number;
  updatedAt: string;
}

export interface DemoDatabaseState {
  version: number;
  lastResetAt: string;
  users: UserAccount[];
  suppliers: Supplier[];
  serviceAreas: ServiceArea[];
  deliverySlots: DeliverySlot[];
  products: Product[];
  customers: Customer[];
  deliveryStaff: DeliveryStaff[];
  orders: Order[];
  orderItems: OrderItem[];
  subscriptions: Subscription[];
  scheduledDeliveries: ScheduledDelivery[];
  payments: PaymentRecord[];
  jars: Jar[];
  jarTransactions: JarTransaction[];
  jarAssignments: JarAssignment[];
  notifications: AppNotification[];
  systemSettings: SystemSettings[];
}
