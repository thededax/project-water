import { createSeedDatabaseState } from '../data/seedData';
import type {
  Customer,
  DayOfWeek,
  DeliverySlotId,
  DemoDatabaseState,
  Jar,
  JarStatus,
  Order,
  OrderStatus,
  PaymentMethod,
  Subscription,
  UserAccount,
} from '../types/domain';
import { todayDateIST } from '../utils/format';
import {
  createJarTransaction,
  findJarByCode,
  isValidJarTransition,
  validateEmptyJarCollection,
  validateFullJarDelivery,
  type ScanValidationResponse,
} from './jarLifecycle';
import { appendPaymentEntry } from './paymentEngine';
import {
  calculateWeeklyAmount,
  generateScheduledDeliveriesForSubscription,
  getNextDeliveryDate,
} from './subscriptionEngine';

const STORAGE_KEY = 'organise_water_demo_db_v1';
const CHANNEL_NAME = 'organise_water_sync';

export type StoreListener = (state: DemoDatabaseState) => void;

class DemoStore {
  private state: DemoDatabaseState;
  private listeners: Set<StoreListener> = new Set();
  private channel: BroadcastChannel | null = null;

  constructor() {
    this.state = this.loadInitialState();
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (ev) => {
        if (ev.data?.type === 'STATE_UPDATED' && ev.data?.state) {
          this.state = ev.data.state as DemoDatabaseState;
          this.notifyListeners(false);
        }
      };
    }
  }

  private loadInitialState(): DemoDatabaseState {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as DemoDatabaseState;
          if (parsed && parsed.version === 1 && Array.isArray(parsed.jars)) {
            return parsed;
          }
        }
      } catch {
        // Ignore corrupted localStorage and re-seed
      }
    }
    const seeded = createSeedDatabaseState();
    this.persist(seeded);
    return seeded;
  }

  private persist(nextState: DemoDatabaseState): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch {
        // Ignore quota errors in headless environments
      }
    }
  }

  private commit(nextState: DemoDatabaseState): void {
    this.state = nextState;
    this.persist(nextState);
    this.notifyListeners(true);
  }

  private notifyListeners(broadcast: boolean): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
    if (broadcast && this.channel) {
      this.channel.postMessage({ type: 'STATE_UPDATED', state: this.state });
    }
  }

  public subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): DemoDatabaseState {
    return this.state;
  }

  // ---------------- AUTHENTICATION & ACCESS CONTROL ----------------

  public authenticate(email: string, password: string): UserAccount | null {
    const normalized = email.trim().toLowerCase();
    return (
      this.state.users.find(
        (u) => u.email.toLowerCase() === normalized && u.password === password
      ) ?? null
    );
  }

  public registerDemoCustomer(input: {
    name: string;
    mobile: string;
    email: string;
    password: string;
    address: string;
    locality: string;
    landmark: string;
  }): { ok: true; user: UserAccount; customer: Customer } | { ok: false; error: string } {
    const emailNorm = input.email.trim().toLowerCase();
    if (this.state.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      return { ok: false, error: 'An account with this email already exists.' };
    }

    const nowIso = new Date().toISOString();
    const nextNum = this.state.customers.length + 1;
    const customerId = `CUST-${String(nextNum).padStart(3, '0')}`;
    const userId = `USR-${customerId}`;
    const supplierId = this.state.suppliers[0]?.id ?? 'SUP-BGP-01';

    const customer: Customer = {
      id: customerId,
      supplierId,
      userId,
      name: input.name.trim(),
      mobile: input.mobile.trim(),
      email: emailNorm,
      address: input.address.trim(),
      locality: input.locality.trim(),
      landmark: input.landmark.trim(),
      depositPaid: 0,
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const user: UserAccount = {
      id: userId,
      email: emailNorm,
      password: input.password,
      role: 'CUSTOMER',
      name: customer.name,
      phone: customer.mobile,
      supplierId,
      customerId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.commit({
      ...this.state,
      customers: [...this.state.customers, customer],
      users: [...this.state.users, user],
    });

    return { ok: true, user, customer };
  }

  public canViewCustomer(actor: UserAccount, customerId: string): boolean {
    if (actor.role === 'SUPPLIER_ADMIN') {
      const cust = this.state.customers.find((c) => c.id === customerId);
      return cust?.supplierId === actor.supplierId;
    }
    if (actor.role === 'CUSTOMER') {
      return actor.customerId === customerId;
    }
    if (actor.role === 'DELIVERY_STAFF') {
      return this.state.orders.some(
        (o) => o.assignedStaffId === actor.staffId && o.customerId === customerId
      );
    }
    return false;
  }

  public canAccessAdminFinancials(actor: UserAccount): boolean {
    return actor.role === 'SUPPLIER_ADMIN';
  }

  // ---------------- ONE-TIME ORDERS ----------------

  public createOneTimeOrder(input: {
    customerId: string;
    quantity: number;
    deliveryDate: string;
    slotId: DeliverySlotId;
    instructions?: string;
  }): Order {
    const customer = this.state.customers.find((c) => c.id === input.customerId);
    if (!customer) throw new Error('Customer not found.');
    const supplier = this.state.suppliers.find((s) => s.id === customer.supplierId);
    const unitPrice = supplier?.pricePerCan ?? 40;
    const totalAmount = input.quantity * unitPrice;
    const nowIso = new Date().toISOString();
    const orderNum = 1001 + this.state.orders.length;
    const orderId = `ORD-${orderNum}`;

    const order: Order = {
      id: orderId,
      supplierId: customer.supplierId,
      customerId: customer.id,
      orderType: 'ONE_TIME',
      quantity: input.quantity,
      unitPrice,
      totalAmount,
      deliveryDate: input.deliveryDate,
      slotId: input.slotId,
      instructions: input.instructions?.trim() || undefined,
      status: 'Pending',
      paymentStatus: 'Pending',
      expectedEmptyJars: input.quantity,
      deliveredFullJarIds: [],
      collectedEmptyJarIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const orderItem = {
      id: `OITEM-${orderId}`,
      orderId,
      supplierId: customer.supplierId,
      customerId: customer.id,
      productId: 'PROD-20L-RO',
      productName: '20L Packaged RO Drinking Water Jar',
      quantity: input.quantity,
      unitPrice,
      lineTotal: totalAmount,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const paymentRecord = {
      id: `PAY-${2001 + this.state.payments.length}`,
      supplierId: customer.supplierId,
      customerId: customer.id,
      orderId,
      billingPeriod: `Order ${orderId}`,
      amountDue: totalAmount,
      amountPaid: 0,
      outstandingAmount: totalAmount,
      method: 'UPI' as PaymentMethod,
      status: 'Pending' as const,
      paymentDate: input.deliveryDate,
      entries: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.commit({
      ...this.state,
      orders: [order, ...this.state.orders],
      orderItems: [orderItem, ...this.state.orderItems],
      payments: [paymentRecord, ...this.state.payments],
    });

    return order;
  }

  public updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    assignedStaffId?: string
  ): Order {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Order not found.');
    const nowIso = new Date().toISOString();

    const updatedOrder: Order = {
      ...order,
      status,
      assignedStaffId: assignedStaffId ?? order.assignedStaffId,
      updatedAt: nowIso,
    };

    this.commit({
      ...this.state,
      orders: this.state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    });

    return updatedOrder;
  }

  /**
   * Assigns delivery staff to an order and optionally assigns specific AVAILABLE_AT_PLANT jars
   * atomically, preventing two staff members from claiming the same jar.
   */
  public assignStaffAndJarsToOrder(
    orderId: string,
    staffId: string,
    jarIds: string[] = []
  ): { ok: true; order: Order } | { ok: false; error: string } {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };

    const staff = this.state.deliveryStaff.find(
      (s) => s.id === staffId && s.supplierId === order.supplierId
    );
    if (!staff) return { ok: false, error: 'Delivery staff not found for this supplier.' };

    const nowIso = new Date().toISOString();
    const updatedJars = [...this.state.jars];
    const newTx = [...this.state.jarTransactions];
    const newAssignments = [...this.state.jarAssignments];

    for (const jId of jarIds) {
      const idx = updatedJars.findIndex((j) => j.id === jId);
      if (idx === -1) return { ok: false, error: `Jar ${jId} not found.` };
      const jar = updatedJars[idx];
      if (jar.supplierId !== order.supplierId) {
        return { ok: false, error: `Jar ${jId} belongs to another supplier.` };
      }
      if (jar.status === 'ASSIGNED_TO_DELIVERY_STAFF' && jar.currentStaffId !== staffId) {
        return {
          ok: false,
          error: `Jar ${jId} is already assigned to another delivery staff (${jar.currentStaffId}).`,
        };
      }
      if (jar.status !== 'AVAILABLE_AT_PLANT' && jar.status !== 'RESERVED_FOR_DELIVERY') {
        return {
          ok: false,
          error: `Jar ${jId} cannot be assigned (current status: ${jar.status}).`,
        };
      }

      const prevStatus = jar.status;
      updatedJars[idx] = {
        ...jar,
        status: 'ASSIGNED_TO_DELIVERY_STAFF',
        currentStaffId: staffId,
        currentOrderId: orderId,
        lastTransactionAt: nowIso,
        updatedAt: nowIso,
      };

      newTx.push(
        createJarTransaction({
          jarId: jar.id,
          qrToken: jar.qrToken,
          supplierId: jar.supplierId,
          orderId,
          staffId,
          transactionType: 'ASSIGNED_TO_STAFF',
          previousStatus: prevStatus,
          newStatus: 'ASSIGNED_TO_DELIVERY_STAFF',
          verificationResult: 'SUCCESS',
          notes: `Assigned to ${staff.name} for ${orderId}`,
          timestamp: nowIso,
        })
      );

      newAssignments.push({
        id: `JASG-${Date.now()}-${jar.id}`,
        jarId: jar.id,
        supplierId: jar.supplierId,
        orderId,
        staffId,
        customerId: order.customerId,
        status: 'Active',
        assignedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    const updatedOrder: Order = {
      ...order,
      assignedStaffId: staffId,
      status: order.status === 'Pending' || order.status === 'Accepted' || order.status === 'Preparing'
        ? 'Out for Delivery'
        : order.status,
      updatedAt: nowIso,
    };

    this.commit({
      ...this.state,
      orders: this.state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
      jars: updatedJars,
      jarTransactions: newTx,
      jarAssignments: newAssignments,
    });

    return { ok: true, order: updatedOrder };
  }

  // ---------------- SUBSCRIPTIONS ----------------

  public createSubscription(input: {
    customerId: string;
    cansPerDelivery: number;
    deliveryDays: DayOfWeek[];
    slotId: DeliverySlotId;
    startDate: string;
  }): Subscription {
    const customer = this.state.customers.find((c) => c.id === input.customerId);
    if (!customer) throw new Error('Customer not found.');
    const supplier = this.state.suppliers.find((s) => s.id === customer.supplierId);
    const unitPrice = supplier?.pricePerCan ?? 40;
    const nowIso = new Date().toISOString();
    const id = `SUB-${String(this.state.subscriptions.length + 1).padStart(3, '0')}`;

    const sub: Subscription = {
      id,
      supplierId: customer.supplierId,
      customerId: customer.id,
      cansPerDelivery: input.cansPerDelivery,
      deliveryDays: input.deliveryDays,
      slotId: input.slotId,
      startDate: input.startDate,
      unitPrice,
      weeklyAmount: calculateWeeklyAmount(input.cansPerDelivery, input.deliveryDays, unitPrice),
      status: 'Active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const generated = generateScheduledDeliveriesForSubscription(
      sub,
      this.state.scheduledDeliveries,
      14,
      todayDateIST()
    );
    const allScheduled = [...this.state.scheduledDeliveries, ...generated];
    sub.nextDeliveryDate = getNextDeliveryDate(sub, allScheduled);

    this.commit({
      ...this.state,
      subscriptions: [sub, ...this.state.subscriptions],
      scheduledDeliveries: allScheduled,
    });

    return sub;
  }

  public pauseSubscription(subscriptionId: string): Subscription {
    const sub = this.state.subscriptions.find((s) => s.id === subscriptionId);
    if (!sub) throw new Error('Subscription not found.');
    const nowIso = new Date().toISOString();
    const updated: Subscription = {
      ...sub,
      status: 'Paused',
      nextDeliveryDate: undefined,
      updatedAt: nowIso,
    };

    // Cancel future unfulfilled scheduled deliveries when paused
    const today = todayDateIST();
    const updatedScheduled = this.state.scheduledDeliveries.map((d) =>
      d.subscriptionId === subscriptionId && d.scheduledDate >= today && d.status === 'Scheduled'
        ? { ...d, status: 'Cancelled' as const, updatedAt: nowIso }
        : d
    );

    this.commit({
      ...this.state,
      subscriptions: this.state.subscriptions.map((s) => (s.id === subscriptionId ? updated : s)),
      scheduledDeliveries: updatedScheduled,
    });

    return updated;
  }

  public resumeSubscription(subscriptionId: string): Subscription {
    const sub = this.state.subscriptions.find((s) => s.id === subscriptionId);
    if (!sub) throw new Error('Subscription not found.');
    if (sub.status === 'Cancelled') throw new Error('Cancelled subscriptions cannot be resumed.');

    const nowIso = new Date().toISOString();
    const resumed: Subscription = {
      ...sub,
      status: 'Active',
      updatedAt: nowIso,
    };

    const generated = generateScheduledDeliveriesForSubscription(
      resumed,
      this.state.scheduledDeliveries,
      14,
      todayDateIST()
    );
    const allScheduled = [...this.state.scheduledDeliveries, ...generated];
    resumed.nextDeliveryDate = getNextDeliveryDate(resumed, allScheduled);

    this.commit({
      ...this.state,
      subscriptions: this.state.subscriptions.map((s) => (s.id === subscriptionId ? resumed : s)),
      scheduledDeliveries: allScheduled,
    });

    return resumed;
  }

  public cancelSubscription(subscriptionId: string): Subscription {
    const sub = this.state.subscriptions.find((s) => s.id === subscriptionId);
    if (!sub) throw new Error('Subscription not found.');
    const nowIso = new Date().toISOString();
    const cancelled: Subscription = {
      ...sub,
      status: 'Cancelled',
      nextDeliveryDate: undefined,
      updatedAt: nowIso,
    };

    const today = todayDateIST();
    const updatedScheduled = this.state.scheduledDeliveries.map((d) =>
      d.subscriptionId === subscriptionId && d.scheduledDate >= today && d.status === 'Scheduled'
        ? { ...d, status: 'Cancelled' as const, updatedAt: nowIso }
        : d
    );

    this.commit({
      ...this.state,
      subscriptions: this.state.subscriptions.map((s) => (s.id === subscriptionId ? cancelled : s)),
      scheduledDeliveries: updatedScheduled,
    });

    return cancelled;
  }

  public updateSubscriptionSchedule(
    subscriptionId: string,
    updates: {
      cansPerDelivery?: number;
      deliveryDays?: DayOfWeek[];
      slotId?: DeliverySlotId;
    }
  ): Subscription {
    const sub = this.state.subscriptions.find((s) => s.id === subscriptionId);
    if (!sub) throw new Error('Subscription not found.');
    const nowIso = new Date().toISOString();
    const cans = updates.cansPerDelivery ?? sub.cansPerDelivery;
    const days = updates.deliveryDays ?? sub.deliveryDays;
    const slotId = updates.slotId ?? sub.slotId;

    const updated: Subscription = {
      ...sub,
      cansPerDelivery: cans,
      deliveryDays: days,
      slotId,
      weeklyAmount: calculateWeeklyAmount(cans, days, sub.unitPrice),
      updatedAt: nowIso,
    };

    // Regenerate future scheduled deliveries if Active
    const today = todayDateIST();
    const cleaned = this.state.scheduledDeliveries.map((d) =>
      d.subscriptionId === subscriptionId && d.scheduledDate >= today && d.status === 'Scheduled'
        ? { ...d, status: 'Cancelled' as const, updatedAt: nowIso }
        : d
    );
    const generated = generateScheduledDeliveriesForSubscription(updated, cleaned, 14, today);
    const allScheduled = [...cleaned, ...generated];
    updated.nextDeliveryDate = getNextDeliveryDate(updated, allScheduled);

    this.commit({
      ...this.state,
      subscriptions: this.state.subscriptions.map((s) => (s.id === subscriptionId ? updated : s)),
      scheduledDeliveries: allScheduled,
    });

    return updated;
  }

  // ---------------- PAYMENTS (APPEND-ONLY) ----------------

  public recordPayment(
    paymentId: string,
    amount: number,
    method: PaymentMethod,
    recordedBy: string,
    note?: string
  ) {
    const existing = this.state.payments.find((p) => p.id === paymentId);
    if (!existing) throw new Error('Payment record not found.');

    const updatedPayment = appendPaymentEntry(existing, amount, method, recordedBy, note);
    const updatedOrders = existing.orderId
      ? this.state.orders.map((o) =>
          o.id === existing.orderId ? { ...o, paymentStatus: updatedPayment.status } : o
        )
      : this.state.orders;

    this.commit({
      ...this.state,
      payments: this.state.payments.map((p) => (p.id === paymentId ? updatedPayment : p)),
      orders: updatedOrders,
    });

    return updatedPayment;
  }

  // ---------------- SMART QR JAR INVENTORY & SCANNING ----------------

  public registerNewJar(supplierId: string, notes?: string): Jar {
    const nowIso = new Date().toISOString();
    let nextNum = this.state.jars.length + 1;
    let id = `JAR-${String(nextNum).padStart(6, '0')}`;
    while (this.state.jars.some((j) => j.id === id)) {
      nextNum += 1;
      id = `JAR-${String(nextNum).padStart(6, '0')}`;
    }
    const hex = ((nextNum * 7919 + 104729) % 0xffff).toString(16).toUpperCase().padStart(4, '0');
    const qrToken = `OWJ-BGP-${String(nextNum).padStart(6, '0')}-${hex}`;

    const jar: Jar = {
      id,
      qrToken,
      supplierId,
      status: 'AVAILABLE_AT_PLANT',
      registeredAt: nowIso,
      lastTransactionAt: nowIso,
      notes,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const tx = createJarTransaction({
      jarId: jar.id,
      qrToken: jar.qrToken,
      supplierId,
      transactionType: 'REGISTERED',
      previousStatus: 'NONE',
      newStatus: 'AVAILABLE_AT_PLANT',
      verificationResult: 'SUCCESS',
      notes: notes ?? 'Newly registered jar at plant',
      timestamp: nowIso,
    });

    this.commit({
      ...this.state,
      jars: [jar, ...this.state.jars],
      jarTransactions: [tx, ...this.state.jarTransactions],
    });

    return jar;
  }

  public scanDeliverFullJar(
    orderId: string,
    staffId: string,
    qrOrJarId: string
  ): ScanValidationResponse {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) {
      return {
        valid: false,
        code: 'UNREGISTERED_JAR',
        title: 'ORDER NOT FOUND',
        message: `Order ${orderId} does not exist.`,
      };
    }

    const jar = findJarByCode(this.state.jars, qrOrJarId);
    const validation = validateFullJarDelivery(
      jar,
      order,
      staffId,
      order.deliveredFullJarIds
    );
    const nowIso = new Date().toISOString();

    if (!validation.valid) {
      if (jar) {
        const failTx = createJarTransaction({
          jarId: jar.id,
          qrToken: jar.qrToken,
          supplierId: jar.supplierId,
          customerId: order.customerId,
          orderId: order.id,
          staffId,
          transactionType: 'VALIDATION_FAILED',
          previousStatus: jar.status,
          newStatus: jar.status, // Unchanged!
          verificationResult: validation.code,
          notes: validation.message,
          timestamp: nowIso,
        });
        this.commit({
          ...this.state,
          jarTransactions: [failTx, ...this.state.jarTransactions],
        });
      }
      return validation;
    }

    // Valid handover: atomically update jar -> WITH_CUSTOMER
    const validJar = validation.jar!;
    const prevStatus = validJar.status;
    const updatedJar: Jar = {
      ...validJar,
      status: 'WITH_CUSTOMER',
      currentCustomerId: order.customerId,
      currentOrderId: order.id,
      currentStaffId: undefined,
      lastTransactionAt: nowIso,
      updatedAt: nowIso,
    };

    const updatedOrder: Order = {
      ...order,
      deliveredFullJarIds: [...order.deliveredFullJarIds, validJar.id],
      updatedAt: nowIso,
    };

    const tx = createJarTransaction({
      jarId: validJar.id,
      qrToken: validJar.qrToken,
      supplierId: validJar.supplierId,
      customerId: order.customerId,
      orderId: order.id,
      staffId,
      transactionType: 'DELIVERED_TO_CUSTOMER',
      previousStatus: prevStatus,
      newStatus: 'WITH_CUSTOMER',
      verificationResult: 'SUCCESS',
      notes: `Delivered full jar to ${order.customerId} for ${order.id}`,
      timestamp: nowIso,
    });

    this.commit({
      ...this.state,
      jars: this.state.jars.map((j) => (j.id === validJar.id ? updatedJar : j)),
      orders: this.state.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
      jarTransactions: [tx, ...this.state.jarTransactions],
      jarAssignments: this.state.jarAssignments.map((a) =>
        a.jarId === validJar.id && a.orderId === order.id && a.status === 'Active'
          ? { ...a, status: 'Completed' as const, completedAt: nowIso, updatedAt: nowIso }
          : a
      ),
    });

    return {
      ...validation,
      jar: updatedJar,
    };
  }

  public scanCollectEmptyJar(
    orderId: string,
    staffId: string,
    qrOrJarId: string
  ): ScanValidationResponse {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) {
      return {
        valid: false,
        code: 'UNREGISTERED_JAR',
        title: 'ORDER NOT FOUND',
        message: `Order ${orderId} does not exist.`,
      };
    }

    const jar = findJarByCode(this.state.jars, qrOrJarId);
    const validation = validateEmptyJarCollection(jar, order, staffId, order.collectedEmptyJarIds);
    const nowIso = new Date().toISOString();

    if (!validation.valid) {
      if (jar) {
        const failTx = createJarTransaction({
          jarId: jar.id,
          qrToken: jar.qrToken,
          supplierId: jar.supplierId,
          customerId: order.customerId,
          orderId: order.id,
          staffId,
          transactionType: 'VALIDATION_FAILED',
          previousStatus: jar.status,
          newStatus: jar.status, // Unchanged!
          verificationResult: validation.code,
          notes: validation.message,
          timestamp: nowIso,
        });
        this.commit({
          ...this.state,
          jarTransactions: [failTx, ...this.state.jarTransactions],
        });
      }
      return validation;
    }

    // Valid collection: moves into delivery staff custody (NOT AVAILABLE_AT_PLANT!)
    const validJar = validation.jar!;
    const prevStatus = validJar.status;
    const updatedJar: Jar = {
      ...validJar,
      status: 'ASSIGNED_TO_DELIVERY_STAFF',
      currentCustomerId: undefined,
      currentOrderId: order.id,
      currentStaffId: staffId,
      lastTransactionAt: nowIso,
      updatedAt: nowIso,
    };

    const updatedOrder: Order = {
      ...order,
      collectedEmptyJarIds: [...order.collectedEmptyJarIds, validJar.id],
      updatedAt: nowIso,
    };

    const tx = createJarTransaction({
      jarId: validJar.id,
      qrToken: validJar.qrToken,
      supplierId: validJar.supplierId,
      customerId: order.customerId,
      orderId: order.id,
      staffId,
      transactionType: 'COLLECTED_FROM_CUSTOMER',
      previousStatus: prevStatus,
      newStatus: 'ASSIGNED_TO_DELIVERY_STAFF',
      verificationResult: 'SUCCESS',
      notes: `Empty jar collected by ${staffId} from ${order.customerId}; in staff custody pending plant return`,
      timestamp: nowIso,
    });

    this.commit({
      ...this.state,
      jars: this.state.jars.map((j) => (j.id === validJar.id ? updatedJar : j)),
      orders: this.state.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
      jarTransactions: [tx, ...this.state.jarTransactions],
    });

    return {
      ...validation,
      jar: updatedJar,
    };
  }

  public completeDelivery(
    orderId: string,
    staffId: string,
    allowAdminException = false
  ): { ok: true; order: Order } | { ok: false; error: string } {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (order.assignedStaffId && order.assignedStaffId !== staffId && !allowAdminException) {
      return { ok: false, error: 'This order is assigned to another delivery staff member.' };
    }

    if (order.deliveredFullJarIds.length < order.quantity && !allowAdminException) {
      return {
        ok: false,
        error: `Cannot mark delivered: ${order.deliveredFullJarIds.length}/${order.quantity} full jars scanned.`,
      };
    }

    const nowIso = new Date().toISOString();
    const updatedOrder: Order = {
      ...order,
      status: 'Delivered',
      deliveredAt: nowIso,
      updatedAt: nowIso,
    };

    this.commit({
      ...this.state,
      orders: this.state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    });

    return { ok: true, order: updatedOrder };
  }

  public reportDeliveryProblem(
    orderId: string,
    staffId: string,
    reason: string
  ): { ok: true; order: Order } | { ok: false; error: string } {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (order.assignedStaffId && order.assignedStaffId !== staffId) {
      return { ok: false, error: 'Order is assigned to another delivery staff member.' };
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      return { ok: false, error: 'Please enter a problem description.' };
    }

    const nowIso = new Date().toISOString();
    const updatedOrder: Order = {
      ...order,
      instructions: order.instructions
        ? `${order.instructions} | [Staff Issue: ${cleanReason}]`
        : `[Staff Issue: ${cleanReason}]`,
      updatedAt: nowIso,
    };

    const notif = {
      id: `NOTIF-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      supplierId: order.supplierId,
      customerId: order.customerId,
      title: `Delivery Issue Reported (${order.id})`,
      message: `Staff ${staffId} reported: ${cleanReason}`,
      read: false,
      createdAt: nowIso,
    };

    this.commit({
      ...this.state,
      orders: this.state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
      notifications: [notif, ...this.state.notifications],
    });

    return { ok: true, order: updatedOrder };
  }

  public transitionJarByAdmin(
    jarId: string,
    newStatus: JarStatus,
    adminUserId: string,
    notes?: string
  ): { ok: true; jar: Jar } | { ok: false; error: string } {
    const jar = this.state.jars.find((j) => j.id === jarId);
    if (!jar) return { ok: false, error: 'Jar not found.' };

    if (!isValidJarTransition(jar.status, newStatus)) {
      return {
        ok: false,
        error: `Invalid jar transition from ${jar.status} to ${newStatus}.`,
      };
    }

    const nowIso = new Date().toISOString();
    const txTypeMap: Partial<Record<JarStatus, Parameters<typeof createJarTransaction>[0]['transactionType']>> = {
      RETURNED_TO_PLANT: 'RETURNED_TO_PLANT',
      UNDER_INSPECTION: 'INSPECTION_STARTED',
      AVAILABLE_AT_PLANT: 'RETURNED_TO_PLANT',
      DAMAGED: 'MARKED_DAMAGED',
      MISSING: 'MARKED_MISSING',
      RETIRED: 'RETIRED',
    };

    const updatedJar: Jar = {
      ...jar,
      status: newStatus,
      currentCustomerId:
        newStatus === 'AVAILABLE_AT_PLANT' ||
        newStatus === 'RETURNED_TO_PLANT' ||
        newStatus === 'UNDER_INSPECTION' ||
        newStatus === 'RETIRED'
          ? undefined
          : jar.currentCustomerId,
      currentStaffId:
        newStatus === 'AVAILABLE_AT_PLANT' ||
        newStatus === 'RETURNED_TO_PLANT' ||
        newStatus === 'UNDER_INSPECTION' ||
        newStatus === 'RETIRED'
          ? undefined
          : jar.currentStaffId,
      currentOrderId:
        newStatus === 'AVAILABLE_AT_PLANT' || newStatus === 'RETIRED'
          ? undefined
          : jar.currentOrderId,
      lastTransactionAt: nowIso,
      updatedAt: nowIso,
    };

    const tx = createJarTransaction({
      jarId: jar.id,
      qrToken: jar.qrToken,
      supplierId: jar.supplierId,
      transactionType: txTypeMap[newStatus] ?? 'INSPECTION_STARTED',
      previousStatus: jar.status,
      newStatus,
      verificationResult: 'SUCCESS',
      notes: notes ?? `Admin (${adminUserId}) transitioned jar to ${newStatus}`,
      timestamp: nowIso,
    });

    this.commit({
      ...this.state,
      jars: this.state.jars.map((j) => (j.id === jarId ? updatedJar : j)),
      jarTransactions: [tx, ...this.state.jarTransactions],
    });

    return { ok: true, jar: updatedJar };
  }

  // ---------------- DEMO RESET ----------------

  public resetDemoData(): DemoDatabaseState {
    const fresh = createSeedDatabaseState();
    this.commit(fresh);
    return fresh;
  }
}

export const demoStore = new DemoStore();
