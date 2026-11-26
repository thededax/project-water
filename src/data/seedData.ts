import type {
  AppNotification,
  Customer,
  DayOfWeek,
  DeliverySlot,
  DeliveryStaff,
  DemoDatabaseState,
  Jar,
  JarAssignment,
  JarStatus,
  JarTransaction,
  Order,
  OrderItem,
  OrderStatus,
  PaymentRecord,
  Product,
  ScheduledDelivery,
  ServiceArea,
  Subscription,
  Supplier,
  SystemSettings,
  UserAccount,
} from '../types/domain';
import { addDaysIST, todayDateIST } from '../utils/format';
import {
  calculateWeeklyAmount,
  generateScheduledDeliveriesForSubscription,
} from '../services/subscriptionEngine';

const SUPPLIER_ID = 'SUP-BGP-01';
const PRICE_PER_CAN = 40;
const DEPOSIT_PER_JAR = 150;

const BHAGALPUR_LOCALITIES = [
  { locality: 'Tilkamanjhi', pincode: '812001', landmark: 'Near Tilkamanjhi Chowk' },
  { locality: 'Adampur', pincode: '812001', landmark: 'Opposite Adampur Clock Tower' },
  { locality: 'Khalifabagh', pincode: '812002', landmark: 'Near Khalifabagh Market' },
  { locality: 'Sabour', pincode: '813210', landmark: 'Near BAU Main Gate' },
  { locality: 'Nathnagar', pincode: '812006', landmark: 'Near Champa Nagar Crossing' },
  { locality: 'Zero Mile', pincode: '813210', landmark: 'Near Zero Mile Chowk' },
  { locality: 'Barari', pincode: '812003', landmark: 'Near Barari Ghat Road' },
  { locality: 'Tatarpur', pincode: '812002', landmark: 'Near Tatarpur Masjid Road' },
  { locality: 'Mirjanhat', pincode: '812005', landmark: 'Near Mirjanhat Sheetla Sthan' },
  { locality: 'Bhikhanpur', pincode: '812001', landmark: 'Near Gumti No. 3' },
];

const CUSTOMER_NAMES = [
  'Rahul Kumar',
  'Priya Kumari',
  'Amitesh Jha',
  'Sunita Devi',
  'Vikash Thakur',
  'Anjali Sinha',
  'Rajeshwar Prasad',
  'Neha Choudhary',
  'Manish Verma',
  'Pooja Mishra',
  'Deepak Sah',
  'Kavita Singh',
  'Saurabh Tiwari',
  'Ritu Bharti',
  'Nitin Poddar',
  'Shalini Gupta',
  'Ashish Bhagat',
  'Meera Pandey',
  'Rohan Keshri',
  'Suman Raj',
];

function padJar(num: number): string {
  return `JAR-${String(num).padStart(6, '0')}`;
}

function makeQrToken(num: number): string {
  const hex = ((num * 7919 + 104729) % 0xffff).toString(16).toUpperCase().padStart(4, '0');
  return `OWJ-BGP-${String(num).padStart(6, '0')}-${hex}`;
}

export function createSeedDatabaseState(): DemoDatabaseState {
  const today = todayDateIST();
  const yesterday = addDaysIST(today, -1);
  const twoDaysAgo = addDaysIST(today, -2);
  const tomorrow = addDaysIST(today, 1);
  const nowIso = new Date().toISOString();

  const supplier: Supplier = {
    id: SUPPLIER_ID,
    name: 'Ganga Pure Waters — Bhagalpur',
    city: 'Bhagalpur',
    state: 'Bihar',
    address: 'Plot 14, Industrial Estate, Tilkamanjhi, Bhagalpur 812001',
    phone: '+91 94310 48210',
    fssaiLicense: '10424040000318 (DEMO)',
    pricePerCan: PRICE_PER_CAN,
    jarDepositAmount: DEPOSIT_PER_JAR,
    status: 'Active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const serviceAreas: ServiceArea[] = BHAGALPUR_LOCALITIES.map((loc, idx) => ({
    id: `AREA-${String(idx + 1).padStart(2, '0')}`,
    supplierId: SUPPLIER_ID,
    locality: loc.locality,
    pincode: loc.pincode,
    status: 'Active',
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const deliverySlots: DeliverySlot[] = [
    {
      id: 'SLOT_MORNING',
      supplierId: SUPPLIER_ID,
      label: 'Morning',
      timeRange: '07:00 AM – 10:00 AM',
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'SLOT_AFTERNOON',
      supplierId: SUPPLIER_ID,
      label: 'Afternoon',
      timeRange: '12:00 PM – 03:00 PM',
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'SLOT_EVENING',
      supplierId: SUPPLIER_ID,
      label: 'Evening',
      timeRange: '05:00 PM – 08:00 PM',
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const products: Product[] = [
    {
      id: 'PROD-20L-RO',
      supplierId: SUPPLIER_ID,
      name: '20L Packaged RO Drinking Water Jar',
      volumeLitres: 20,
      unitPrice: PRICE_PER_CAN,
      depositPerJar: DEPOSIT_PER_JAR,
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const deliveryStaff: DeliveryStaff[] = [
    {
      id: 'STAFF-001',
      supplierId: SUPPLIER_ID,
      userId: 'USR-STAFF-001',
      name: 'Ramesh Yadav',
      mobile: '+91 98352 11401',
      email: 'staff@waterdemo.in',
      vehicleNumber: 'BR-10-G-4821 (E-Rickshaw)',
      assignedAreas: ['Tilkamanjhi', 'Adampur', 'Bhikhanpur', 'Khalifabagh'],
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'STAFF-002',
      supplierId: SUPPLIER_ID,
      userId: 'USR-STAFF-002',
      name: 'Santosh Mandal',
      mobile: '+91 98352 11402',
      email: 'santosh@waterdemo.in',
      vehicleNumber: 'BR-10-G-5190 (Auto)',
      assignedAreas: ['Sabour', 'Zero Mile', 'Barari'],
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'STAFF-003',
      supplierId: SUPPLIER_ID,
      userId: 'USR-STAFF-003',
      name: 'Vikram Paswan',
      mobile: '+91 98352 11403',
      email: 'vikram@waterdemo.in',
      vehicleNumber: 'BR-10-G-6034 (E-Rickshaw)',
      assignedAreas: ['Nathnagar', 'Tatarpur', 'Mirjanhat'],
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const customers: Customer[] = CUSTOMER_NAMES.map((name, idx) => {
    const num = idx + 1;
    const id = `CUST-${String(num).padStart(3, '0')}`;
    const loc = BHAGALPUR_LOCALITIES[idx % BHAGALPUR_LOCALITIES.length];
    return {
      id,
      supplierId: SUPPLIER_ID,
      userId: `USR-${id}`,
      name,
      mobile: `+91 98350 ${String(10100 + num * 137).slice(0, 5)}`,
      email: num === 1 ? 'customer@waterdemo.in' : `cust${num}@waterdemo.in`,
      address: `House No. ${12 + num * 3}, Lane ${(idx % 5) + 1}, ${loc.locality}, Bhagalpur`,
      locality: loc.locality,
      landmark: loc.landmark,
      depositPaid: num <= 10 ? 300 : 150,
      status: 'Active',
      createdAt: new Date(Date.now() - (30 - idx) * 86400000).toISOString(),
      updatedAt: nowIso,
    };
  });

  const users: UserAccount[] = [
    {
      id: 'USR-ADMIN-001',
      email: 'admin@waterdemo.in',
      password: 'Demo@1234',
      role: 'SUPPLIER_ADMIN',
      name: 'Rajivranjan Singh (Plant Owner)',
      phone: '+91 94310 48210',
      supplierId: SUPPLIER_ID,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    ...deliveryStaff.map((s) => ({
      id: s.userId,
      email: s.email,
      password: 'Demo@1234',
      role: 'DELIVERY_STAFF' as const,
      name: s.name,
      phone: s.mobile,
      supplierId: SUPPLIER_ID,
      staffId: s.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    })),
    ...customers.slice(0, 3).map((c) => ({
      id: c.userId,
      email: c.email ?? `${c.id.toLowerCase()}@waterdemo.in`,
      password: 'Demo@1234',
      role: 'CUSTOMER' as const,
      name: c.name,
      phone: c.mobile,
      supplierId: SUPPLIER_ID,
      customerId: c.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    })),
  ];

  // 15 Demo One-Time Orders
  const orderConfigs: Array<{
    custIdx: number;
    qty: number;
    date: string;
    slot: DeliverySlot['id'];
    status: OrderStatus;
    payStatus: PaymentRecord['status'];
    staffId?: string;
    deliveredJars?: string[];
    collectedJars?: string[];
  }> = [
    // ORD-1001: Out for Delivery to Rahul Kumar (CUST-001) with STAFF-001 — ready for QR scan!
    { custIdx: 0, qty: 2, date: today, slot: 'SLOT_MORNING', status: 'Out for Delivery', payStatus: 'Pending', staffId: 'STAFF-001' },
    // ORD-1002: Out for Delivery to Priya Kumari (CUST-002) with STAFF-001
    { custIdx: 1, qty: 2, date: today, slot: 'SLOT_MORNING', status: 'Out for Delivery', payStatus: 'Paid', staffId: 'STAFF-001' },
    // ORD-1003: Accepted for today afternoon (ready to assign/prepare)
    { custIdx: 2, qty: 3, date: today, slot: 'SLOT_AFTERNOON', status: 'Accepted', payStatus: 'Pending' },
    // ORD-1004: Pending for today evening
    { custIdx: 3, qty: 1, date: today, slot: 'SLOT_EVENING', status: 'Pending', payStatus: 'Pending' },
    // ORD-1005: Preparing for today afternoon
    { custIdx: 4, qty: 2, date: today, slot: 'SLOT_AFTERNOON', status: 'Preparing', payStatus: 'Partially Paid', staffId: 'STAFF-002' },
    // ORD-1006: Out for delivery with STAFF-002
    { custIdx: 5, qty: 2, date: today, slot: 'SLOT_MORNING', status: 'Out for Delivery', payStatus: 'Pending', staffId: 'STAFF-002' },
    // ORD-1007: Out for delivery with STAFF-003
    { custIdx: 6, qty: 1, date: today, slot: 'SLOT_EVENING', status: 'Out for Delivery', payStatus: 'Paid', staffId: 'STAFF-003' },
    // ORD-1008: Delivered yesterday (CUST-001)
    { custIdx: 0, qty: 2, date: yesterday, slot: 'SLOT_MORNING', status: 'Delivered', payStatus: 'Paid', staffId: 'STAFF-001', deliveredJars: ['JAR-000001', 'JAR-000002'], collectedJars: [] },
    // ORD-1009: Delivered yesterday (CUST-002)
    { custIdx: 1, qty: 2, date: yesterday, slot: 'SLOT_AFTERNOON', status: 'Delivered', payStatus: 'Paid', staffId: 'STAFF-001', deliveredJars: ['JAR-000003', 'JAR-000004'], collectedJars: [] },
    // ORD-1010: Delivered two days ago (CUST-003)
    { custIdx: 2, qty: 2, date: twoDaysAgo, slot: 'SLOT_MORNING', status: 'Delivered', payStatus: 'Partially Paid', staffId: 'STAFF-002', deliveredJars: ['JAR-000005', 'JAR-000006'], collectedJars: [] },
    // ORD-1011: Delivered two days ago (CUST-004)
    { custIdx: 3, qty: 2, date: twoDaysAgo, slot: 'SLOT_EVENING', status: 'Delivered', payStatus: 'Paid', staffId: 'STAFF-003', deliveredJars: ['JAR-000007', 'JAR-000008'], collectedJars: [] },
    // ORD-1012: Pending tomorrow
    { custIdx: 7, qty: 4, date: tomorrow, slot: 'SLOT_MORNING', status: 'Pending', payStatus: 'Pending' },
    // ORD-1013: Accepted tomorrow
    { custIdx: 8, qty: 2, date: tomorrow, slot: 'SLOT_EVENING', status: 'Accepted', payStatus: 'Pending' },
    // ORD-1014: Cancelled
    { custIdx: 9, qty: 1, date: yesterday, slot: 'SLOT_AFTERNOON', status: 'Cancelled', payStatus: 'Pending' },
    // ORD-1015: Delivered
    { custIdx: 10, qty: 2, date: yesterday, slot: 'SLOT_MORNING', status: 'Delivered', payStatus: 'Paid', staffId: 'STAFF-002', deliveredJars: ['JAR-000009', 'JAR-000010'], collectedJars: [] },
  ];

  const orders: Order[] = orderConfigs.map((cfg, idx) => {
    const id = `ORD-${1001 + idx}`;
    const customer = customers[cfg.custIdx];
    const total = cfg.qty * PRICE_PER_CAN;
    return {
      id,
      supplierId: SUPPLIER_ID,
      customerId: customer.id,
      orderType: 'ONE_TIME',
      quantity: cfg.qty,
      unitPrice: PRICE_PER_CAN,
      totalAmount: total,
      deliveryDate: cfg.date,
      slotId: cfg.slot,
      instructions: idx === 0 ? 'Ring bell twice, keep near gate.' : undefined,
      status: cfg.status,
      paymentStatus: cfg.payStatus,
      assignedStaffId: cfg.staffId,
      expectedEmptyJars: cfg.qty,
      deliveredFullJarIds: cfg.deliveredJars ?? [],
      collectedEmptyJarIds: cfg.collectedJars ?? [],
      deliveredAt: cfg.status === 'Delivered' ? nowIso : undefined,
      createdAt: new Date(Date.now() - (15 - idx) * 3600000).toISOString(),
      updatedAt: nowIso,
    };
  });

  const orderItems: OrderItem[] = orders.map((o) => ({
    id: `OITEM-${o.id}`,
    orderId: o.id,
    supplierId: SUPPLIER_ID,
    customerId: o.customerId,
    productId: 'PROD-20L-RO',
    productName: '20L Packaged RO Drinking Water Jar',
    quantity: o.quantity,
    unitPrice: o.unitPrice,
    lineTotal: o.totalAmount,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  }));

  // 10 Active Subscriptions + 5 Paused Subscriptions = 15
  const subDaysList: DayOfWeek[][] = [
    ['Mon', 'Wed', 'Fri'],
    ['Tue', 'Thu', 'Sat'],
    ['Mon', 'Thu'],
    ['Mon', 'Wed', 'Fri', 'Sun'],
    ['Tue', 'Fri'],
  ];

  const subscriptions: Subscription[] = Array.from({ length: 15 }, (_, idx) => {
    const num = idx + 1;
    const isPaused = num > 10;
    const customer = customers[idx];
    const days = subDaysList[idx % subDaysList.length];
    const cans = (idx % 2) + 1;
    const slots: DeliverySlot['id'][] = ['SLOT_MORNING', 'SLOT_AFTERNOON', 'SLOT_EVENING'];
    return {
      id: `SUB-${String(num).padStart(3, '0')}`,
      supplierId: SUPPLIER_ID,
      customerId: customer.id,
      cansPerDelivery: cans,
      deliveryDays: days,
      slotId: slots[idx % 3],
      startDate: addDaysIST(today, -7),
      unitPrice: PRICE_PER_CAN,
      weeklyAmount: calculateWeeklyAmount(cans, days, PRICE_PER_CAN),
      status: isPaused ? 'Paused' : 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });

  const scheduledDeliveries: ScheduledDelivery[] = [];
  for (const sub of subscriptions) {
    const gen = generateScheduledDeliveriesForSubscription(sub, scheduledDeliveries, 14, today);
    scheduledDeliveries.push(...gen);
    if (gen.length > 0) {
      sub.nextDeliveryDate = gen[0].scheduledDate;
    }
  }

  // 50 Demo Water Jars with realistic lifecycle distribution + transactions
  const jars: Jar[] = [];
  const jarTransactions: JarTransaction[] = [];
  const jarAssignments: JarAssignment[] = [];

  for (let i = 1; i <= 50; i++) {
    const id = padJar(i);
    const qrToken = makeQrToken(i);
    let status: JarStatus = 'AVAILABLE_AT_PLANT';
    let currentCustomerId: string | undefined;
    let currentOrderId: string | undefined;
    let currentStaffId: string | undefined;

    if (i <= 2) {
      // With CUST-001 (Rahul Kumar) — ready for empty jar collection!
      status = 'WITH_CUSTOMER';
      currentCustomerId = 'CUST-001';
      currentOrderId = 'ORD-1008';
    } else if (i <= 4) {
      // With CUST-002 (Priya Kumari) — great for Wrong Customer test when scanning for CUST-001!
      status = 'WITH_CUSTOMER';
      currentCustomerId = 'CUST-002';
      currentOrderId = 'ORD-1009';
    } else if (i <= 6) {
      status = 'WITH_CUSTOMER';
      currentCustomerId = 'CUST-003';
      currentOrderId = 'ORD-1010';
    } else if (i <= 8) {
      status = 'WITH_CUSTOMER';
      currentCustomerId = 'CUST-004';
      currentOrderId = 'ORD-1011';
    } else if (i <= 10) {
      status = 'WITH_CUSTOMER';
      currentCustomerId = 'CUST-011';
      currentOrderId = 'ORD-1015';
    } else if (i <= 13) {
      // Assigned to STAFF-001 for ORD-1001 (CUST-001 needs 2 jars; JAR-000011, JAR-000012, JAR-000013)
      status = 'ASSIGNED_TO_DELIVERY_STAFF';
      currentStaffId = 'STAFF-001';
      currentOrderId = i <= 12 ? 'ORD-1001' : 'ORD-1002';
    } else if (i === 14) {
      status = 'ASSIGNED_TO_DELIVERY_STAFF';
      currentStaffId = 'STAFF-001';
      currentOrderId = 'ORD-1002';
    } else if (i <= 16) {
      status = 'ASSIGNED_TO_DELIVERY_STAFF';
      currentStaffId = 'STAFF-002';
      currentOrderId = 'ORD-1006';
    } else if (i === 17) {
      status = 'ASSIGNED_TO_DELIVERY_STAFF';
      currentStaffId = 'STAFF-003';
      currentOrderId = 'ORD-1007';
    } else if (i <= 20) {
      status = 'EMPTY_AWAITING_COLLECTION';
      currentCustomerId = `CUST-${String(i - 12).padStart(3, '0')}`;
    } else if (i <= 23) {
      status = 'RESERVED_FOR_DELIVERY';
      currentOrderId = 'ORD-1005';
    } else if (i <= 26) {
      status = 'RETURNED_TO_PLANT';
    } else if (i <= 28) {
      status = 'UNDER_INSPECTION';
    } else if (i <= 30) {
      status = 'DAMAGED';
    } else if (i === 31) {
      status = 'MISSING';
    } else {
      // 32..50 AVAILABLE_AT_PLANT (19 jars)
      status = 'AVAILABLE_AT_PLANT';
    }

    const regTime = new Date(Date.now() - 15 * 86400000).toISOString();
    jars.push({
      id,
      qrToken,
      supplierId: SUPPLIER_ID,
      status,
      currentCustomerId,
      currentOrderId,
      currentStaffId,
      registeredAt: regTime,
      lastTransactionAt: nowIso,
      createdAt: regTime,
      updatedAt: nowIso,
    });

    // Seed initial REGISTERED transaction
    jarTransactions.push({
      id: `JTX-INIT-${i}`,
      jarId: id,
      qrToken,
      supplierId: SUPPLIER_ID,
      transactionType: 'REGISTERED',
      previousStatus: 'NONE',
      newStatus: 'AVAILABLE_AT_PLANT',
      timestamp: regTime,
      verificationResult: 'SUCCESS',
      notes: 'Registered at Ganga Pure Waters plant, Bhagalpur',
    });

    if (status === 'WITH_CUSTOMER' && currentCustomerId) {
      jarTransactions.push({
        id: `JTX-DEL-${i}`,
        jarId: id,
        qrToken,
        supplierId: SUPPLIER_ID,
        customerId: currentCustomerId,
        orderId: currentOrderId,
        staffId: 'STAFF-001',
        transactionType: 'DELIVERED_TO_CUSTOMER',
        previousStatus: 'ASSIGNED_TO_DELIVERY_STAFF',
        newStatus: 'WITH_CUSTOMER',
        timestamp: new Date(Date.now() - 86400000).toISOString(),
        verificationResult: 'SUCCESS',
        notes: 'Full jar handed over to customer',
      });
    }

    if (status === 'ASSIGNED_TO_DELIVERY_STAFF' && currentStaffId && currentOrderId) {
      jarTransactions.push({
        id: `JTX-ASG-${i}`,
        jarId: id,
        qrToken,
        supplierId: SUPPLIER_ID,
        orderId: currentOrderId,
        staffId: currentStaffId,
        transactionType: 'ASSIGNED_TO_STAFF',
        previousStatus: 'AVAILABLE_AT_PLANT',
        newStatus: 'ASSIGNED_TO_DELIVERY_STAFF',
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        verificationResult: 'SUCCESS',
        notes: `Assigned to ${currentStaffId} for ${currentOrderId}`,
      });
      const ord = orders.find((o) => o.id === currentOrderId);
      if (ord) {
        jarAssignments.push({
          id: `JASG-${i}`,
          jarId: id,
          supplierId: SUPPLIER_ID,
          orderId: currentOrderId,
          staffId: currentStaffId,
          customerId: ord.customerId,
          status: 'Active',
          assignedAt: new Date(Date.now() - 3600000).toISOString(),
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }
  }

  // Realistic Payment Records
  const payments: PaymentRecord[] = [
    {
      id: 'PAY-2001',
      supplierId: SUPPLIER_ID,
      customerId: 'CUST-001',
      subscriptionId: 'SUB-001',
      billingPeriod: 'Weekly Subscription (Current Week)',
      amountDue: 240,
      amountPaid: 120,
      outstandingAmount: 120,
      method: 'UPI',
      status: 'Partially Paid',
      paymentDate: yesterday,
      entries: [
        {
          id: 'PAYE-2001-1',
          paymentRecordId: 'PAY-2001',
          amount: 120,
          method: 'UPI',
          recordedBy: 'USR-ADMIN-001',
          note: 'Initial UPI advance for week',
          recordedAt: new Date(Date.now() - 86400000).toISOString(),
        },
      ],
      createdAt: yesterday,
      updatedAt: nowIso,
    },
    {
      id: 'PAY-2002',
      supplierId: SUPPLIER_ID,
      customerId: 'CUST-001',
      orderId: 'ORD-1008',
      billingPeriod: 'Order ORD-1008',
      amountDue: 80,
      amountPaid: 80,
      outstandingAmount: 0,
      method: 'Cash',
      status: 'Paid',
      paymentDate: yesterday,
      entries: [
        {
          id: 'PAYE-2002-1',
          paymentRecordId: 'PAY-2002',
          amount: 80,
          method: 'Cash',
          recordedBy: 'USR-ADMIN-001',
          note: 'Cash collected at doorstep',
          recordedAt: new Date(Date.now() - 86400000).toISOString(),
        },
      ],
      createdAt: yesterday,
      updatedAt: nowIso,
    },
    {
      id: 'PAY-2003',
      supplierId: SUPPLIER_ID,
      customerId: 'CUST-002',
      orderId: 'ORD-1009',
      billingPeriod: 'Order ORD-1009',
      amountDue: 80,
      amountPaid: 80,
      outstandingAmount: 0,
      method: 'UPI',
      status: 'Paid',
      paymentDate: yesterday,
      entries: [
        {
          id: 'PAYE-2003-1',
          paymentRecordId: 'PAY-2003',
          amount: 80,
          method: 'UPI',
          recordedBy: 'USR-ADMIN-001',
          note: 'GPay / PhonePe settled',
          recordedAt: new Date(Date.now() - 86400000).toISOString(),
        },
      ],
      createdAt: yesterday,
      updatedAt: nowIso,
    },
    {
      id: 'PAY-2004',
      supplierId: SUPPLIER_ID,
      customerId: 'CUST-003',
      orderId: 'ORD-1010',
      billingPeriod: 'Order ORD-1010',
      amountDue: 80,
      amountPaid: 40,
      outstandingAmount: 40,
      method: 'Cash',
      status: 'Partially Paid',
      paymentDate: twoDaysAgo,
      entries: [
        {
          id: 'PAYE-2004-1',
          paymentRecordId: 'PAY-2004',
          amount: 40,
          method: 'Cash',
          recordedBy: 'USR-ADMIN-001',
          note: 'Partial cash payment',
          recordedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
        },
      ],
      createdAt: twoDaysAgo,
      updatedAt: nowIso,
    },
    {
      id: 'PAY-2005',
      supplierId: SUPPLIER_ID,
      customerId: 'CUST-005',
      orderId: 'ORD-1005',
      billingPeriod: 'Order ORD-1005',
      amountDue: 80,
      amountPaid: 0,
      outstandingAmount: 80,
      method: 'UPI',
      status: 'Pending',
      paymentDate: today,
      entries: [],
      createdAt: today,
      updatedAt: nowIso,
    },
    {
      id: 'PAY-2006',
      supplierId: SUPPLIER_ID,
      customerId: 'CUST-004',
      subscriptionId: 'SUB-004',
      billingPeriod: 'Weekly Subscription (Current Week)',
      amountDue: 160,
      amountPaid: 160,
      outstandingAmount: 0,
      method: 'UPI',
      status: 'Paid',
      paymentDate: yesterday,
      entries: [
        {
          id: 'PAYE-2006-1',
          paymentRecordId: 'PAY-2006',
          amount: 160,
          method: 'UPI',
          recordedBy: 'USR-ADMIN-001',
          recordedAt: new Date(Date.now() - 86400000).toISOString(),
        },
      ],
      createdAt: yesterday,
      updatedAt: nowIso,
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'NOTIF-001',
      supplierId: SUPPLIER_ID,
      customerId: 'CUST-001',
      title: 'Order Out for Delivery',
      message: 'Your order ORD-1001 (2 cans) is out for delivery with Ramesh Yadav.',
      read: false,
      createdAt: nowIso,
    },
  ];

  const systemSettings: SystemSettings[] = [
    {
      id: 'SETTINGS-DEFAULT',
      supplierId: SUPPLIER_ID,
      demoMode: true,
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      defaultPricePerCan: PRICE_PER_CAN,
      defaultDepositPerJar: DEPOSIT_PER_JAR,
      updatedAt: nowIso,
    },
  ];

  return {
    version: 1,
    lastResetAt: nowIso,
    users,
    suppliers: [supplier],
    serviceAreas,
    deliverySlots,
    products,
    customers,
    deliveryStaff,
    orders,
    orderItems,
    subscriptions,
    scheduledDeliveries,
    payments,
    jars,
    jarTransactions,
    jarAssignments,
    notifications,
    systemSettings,
  };
}
