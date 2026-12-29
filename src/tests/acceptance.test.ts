import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QrScannerModal } from '../components/QrScannerModal';
import { demoStore } from '../services/demoStore';
import { calculateWeeklyAmount } from '../services/subscriptionEngine';
import { addDaysIST, todayDateIST } from '../utils/format';

vi.mock('html5-qrcode', () => ({
  Html5Qrcode: class MockHtml5Qrcode {
    start() {
      return Promise.reject(new Error('NotAllowedError: Camera permission denied'));
    }
    stop() {
      throw new Error('Cannot stop, scanner is not running or paused.');
    }
    clear() {
      // no-op
    }
  },
}));

describe('Organise Water MVP — 10 Acceptance Tests', () => {
  beforeEach(() => {
    demoStore.resetDemoData();
  });

  it('TEST 1: Customer Order -> Supplier Accepts -> Staff Assignment', () => {
    const customer = demoStore.authenticate('customer@waterdemo.in', 'Demo@1234');
    expect(customer).not.toBeNull();
    expect(customer?.role).toBe('CUSTOMER');

    const order = demoStore.createOneTimeOrder({
      customerId: customer!.customerId!,
      quantity: 2,
      deliveryDate: todayDateIST(),
      slotId: 'SLOT_MORNING',
      instructions: 'Near main gate',
    });
    expect(order.quantity).toBe(2);
    expect(order.totalAmount).toBe(80);
    expect(order.status).toBe('Pending');

    // Supplier sees and accepts order
    const accepted = demoStore.updateOrderStatus(order.id, 'Accepted');
    expect(accepted.status).toBe('Accepted');

    // Supplier assigns delivery staff & 2 available jars
    const assignRes = demoStore.assignStaffAndJarsToOrder(order.id, 'STAFF-001', [
      'JAR-000032',
      'JAR-000033',
    ]);
    expect(assignRes.ok).toBe(true);
    if (assignRes.ok) {
      expect(assignRes.order.assignedStaffId).toBe('STAFF-001');
      expect(assignRes.order.status).toBe('Out for Delivery');
    }
  });

  it('TEST 2: Full Jar Delivery — Scans 2 unique QR codes, both become WITH_CUSTOMER', () => {
    const staff = demoStore.authenticate('staff@waterdemo.in', 'Demo@1234');
    expect(staff?.staffId).toBe('STAFF-001');

    // ORD-1001 is seeded for CUST-001 with JAR-000011 and JAR-000012 assigned to STAFF-001
    const jar11 = demoStore.getState().jars.find((j) => j.id === 'JAR-000011')!;
    const scan1 = demoStore.scanDeliverFullJar('ORD-1001', 'STAFF-001', jar11.qrToken);
    expect(scan1.valid).toBe(true);
    expect(scan1.jar?.status).toBe('WITH_CUSTOMER');
    expect(scan1.jar?.currentCustomerId).toBe('CUST-001');

    // Cannot complete delivery until all 2 required jars are scanned
    const prematureComplete = demoStore.completeDelivery('ORD-1001', 'STAFF-001');
    expect(prematureComplete.ok).toBe(false);

    const scan2 = demoStore.scanDeliverFullJar('ORD-1001', 'STAFF-001', 'JAR-000012');
    expect(scan2.valid).toBe(true);
    expect(scan2.jar?.status).toBe('WITH_CUSTOMER');

    const complete = demoStore.completeDelivery('ORD-1001', 'STAFF-001');
    expect(complete.ok).toBe(true);

    // Customer sees updated jar count (2 seeded + 2 newly delivered = 4)
    const custJars = demoStore
      .getState()
      .jars.filter((j) => j.currentCustomerId === 'CUST-001' && j.status === 'WITH_CUSTOMER');
    expect(custJars.length).toBe(4);
  });

  it('TEST 3: Empty Jar Collection -> Staff Custody -> Plant Check-In -> Available at Plant', () => {
    // JAR-000001 is seeded as WITH_CUSTOMER for CUST-001
    const collectRes = demoStore.scanCollectEmptyJar('ORD-1001', 'STAFF-001', 'JAR-000001');
    expect(collectRes.valid).toBe(true);
    // Must be in staff custody, NOT AVAILABLE_AT_PLANT
    expect(collectRes.jar?.status).toBe('ASSIGNED_TO_DELIVERY_STAFF');
    expect(collectRes.jar?.currentStaffId).toBe('STAFF-001');

    // Admin checks it back into plant -> inspection -> available
    const returned = demoStore.transitionJarByAdmin('JAR-000001', 'RETURNED_TO_PLANT', 'USR-ADMIN-001');
    expect(returned.ok).toBe(true);
    const inspect = demoStore.transitionJarByAdmin('JAR-000001', 'UNDER_INSPECTION', 'USR-ADMIN-001');
    expect(inspect.ok).toBe(true);
    const avail = demoStore.transitionJarByAdmin('JAR-000001', 'AVAILABLE_AT_PLANT', 'USR-ADMIN-001');
    expect(avail.ok).toBe(true);
    if (avail.ok) {
      expect(avail.jar.status).toBe('AVAILABLE_AT_PLANT');
    }
  });

  it('TEST 4: Wrong Customer — Scanning jar belonging to CUST-002 during CUST-001 delivery rejects cleanly', () => {
    // JAR-000003 belongs to CUST-002
    const res = demoStore.scanCollectEmptyJar('ORD-1001', 'STAFF-001', 'JAR-000003');
    expect(res.valid).toBe(false);
    expect(res.code).toBe('WRONG_CUSTOMER');

    // Status must remain unchanged
    const jar3 = demoStore.getState().jars.find((j) => j.id === 'JAR-000003')!;
    expect(jar3.status).toBe('WITH_CUSTOMER');
    expect(jar3.currentCustomerId).toBe('CUST-002');
  });

  it('TEST 5: Duplicate QR Scan — Scanning same jar twice in one operation is rejected', () => {
    const first = demoStore.scanDeliverFullJar('ORD-1001', 'STAFF-001', 'JAR-000011');
    expect(first.valid).toBe(true);

    const second = demoStore.scanDeliverFullJar('ORD-1001', 'STAFF-001', 'JAR-000011');
    expect(second.valid).toBe(false);
    expect(second.code).toBe('ALREADY_SCANNED');
  });

  it('TEST 6: Weekly Subscription — MWF calculation, upcoming deliveries, and pause stops generation', () => {
    expect(calculateWeeklyAmount(2, ['Mon', 'Wed', 'Fri'], 40)).toBe(240);

    const sub = demoStore.createSubscription({
      customerId: 'CUST-001',
      cansPerDelivery: 2,
      deliveryDays: ['Mon', 'Wed', 'Fri'],
      slotId: 'SLOT_MORNING',
      startDate: todayDateIST(),
    });
    expect(sub.weeklyAmount).toBe(240);
    expect(sub.status).toBe('Active');

    const activeDeliveries = demoStore
      .getState()
      .scheduledDeliveries.filter((d) => d.subscriptionId === sub.id && d.status === 'Scheduled');
    expect(activeDeliveries.length).toBeGreaterThan(0);

    // Pause subscription
    const paused = demoStore.pauseSubscription(sub.id);
    expect(paused.status).toBe('Paused');

    const remainingScheduled = demoStore
      .getState()
      .scheduledDeliveries.filter((d) => d.subscriptionId === sub.id && d.status === 'Scheduled');
    expect(remainingScheduled.length).toBe(0);
  });

  it('TEST 7: Payment — Partial payment updates balance and preserves append-only entries', () => {
    // PAY-2005 is seeded Pending with amountDue: 80, amountPaid: 0
    const firstPart = demoStore.recordPayment('PAY-2005', 50, 'UPI', 'USR-ADMIN-001', 'Part 1');
    expect(firstPart.amountPaid).toBe(50);
    expect(firstPart.outstandingAmount).toBe(30);
    expect(firstPart.status).toBe('Partially Paid');
    expect(firstPart.entries.length).toBe(1);

    const secondPart = demoStore.recordPayment('PAY-2005', 30, 'Cash', 'USR-ADMIN-001', 'Part 2');
    expect(secondPart.amountPaid).toBe(80);
    expect(secondPart.outstandingAmount).toBe(0);
    expect(secondPart.status).toBe('Paid');
    // Prior entry is preserved
    expect(secondPart.entries.length).toBe(2);
    expect(secondPart.entries[0].amount).toBe(50);
  });

  it('TEST 8: Inventory — Status counts match actual jar records', () => {
    const jars = demoStore.getState().jars;
    expect(jars.length).toBe(50);
    const available = jars.filter((j) => j.status === 'AVAILABLE_AT_PLANT').length;
    const withCust = jars.filter((j) => j.status === 'WITH_CUSTOMER').length;
    const withStaff = jars.filter((j) => j.status === 'ASSIGNED_TO_DELIVERY_STAFF').length;
    const damaged = jars.filter((j) => j.status === 'DAMAGED').length;

    expect(available).toBe(19);
    expect(withCust).toBe(10);
    expect(withStaff).toBe(7);
    expect(damaged).toBe(2);
  });

  it('TEST 9: Access Control — Customer isolation, Staff financial restriction, Supplier isolation', () => {
    const cust1 = demoStore.authenticate('customer@waterdemo.in', 'Demo@1234')!;
    const staff1 = demoStore.authenticate('staff@waterdemo.in', 'Demo@1234')!;
    const admin1 = demoStore.authenticate('admin@waterdemo.in', 'Demo@1234')!;

    expect(demoStore.canViewCustomer(cust1, 'CUST-001')).toBe(true);
    expect(demoStore.canViewCustomer(cust1, 'CUST-002')).toBe(false);

    expect(demoStore.canAccessAdminFinancials(cust1)).toBe(false);
    expect(demoStore.canAccessAdminFinancials(staff1)).toBe(false);
    expect(demoStore.canAccessAdminFinancials(admin1)).toBe(true);
  });

  it('TEST 10: Demo Reset — Restores original seeded state', () => {
    demoStore.registerNewJar('SUP-BGP-01', 'Extra jar');
    expect(demoStore.getState().jars.length).toBe(51);

    demoStore.resetDemoData();
    expect(demoStore.getState().jars.length).toBe(50);
    expect(demoStore.getState().orders.length).toBe(15);
  });

  it('REGRESSION: Rejects over-delivery beyond order quantity and scanning on Cancelled orders', () => {
    // Deliver both required jars for ORD-1001 (quantity 2)
    expect(demoStore.scanDeliverFullJar('ORD-1001', 'STAFF-001', 'JAR-000011').valid).toBe(true);
    expect(demoStore.scanDeliverFullJar('ORD-1001', 'STAFF-001', 'JAR-000012').valid).toBe(true);

    // Scanning a 3rd jar assigned to STAFF-001 for ORD-1001 must be rejected
    const overDeliver = demoStore.scanDeliverFullJar('ORD-1001', 'STAFF-001', 'JAR-000013');
    expect(overDeliver.valid).toBe(false);
    expect(overDeliver.code).toBe('INVALID_TRANSITION');

    // Cancelled order cannot accept full or empty jar scans
    demoStore.updateOrderStatus('ORD-1001', 'Cancelled');
    const cancelledCollect = demoStore.scanCollectEmptyJar('ORD-1001', 'STAFF-001', 'JAR-000001');
    expect(cancelledCollect.valid).toBe(false);
    expect(cancelledCollect.code).toBe('INVALID_TRANSITION');
  });

  it('REGRESSION: Rejects empty jar collection by unassigned delivery staff', () => {
    // ORD-1001 is assigned to STAFF-001; STAFF-002 must be rejected
    const res = demoStore.scanCollectEmptyJar('ORD-1001', 'STAFF-002', 'JAR-000001');
    expect(res.valid).toBe(false);
    expect(res.code).toBe('NOT_ASSIGNED_TO_DELIVERY');
  });

  it('REGRESSION: Staff problem reporting logs notification and updates order notes', () => {
    const beforeNotifs = demoStore.getState().notifications.length;
    const res = demoStore.reportDeliveryProblem('ORD-1001', 'STAFF-001', 'Customer had only 1 empty jar');
    expect(res.ok).toBe(true);
    expect(demoStore.getState().notifications.length).toBe(beforeNotifs + 1);
    if (res.ok) {
      expect(res.order.instructions).toContain('Customer had only 1 empty jar');
    }
  });

  it('REGRESSION: addDaysIST handles month/DST boundaries accurately', () => {
    expect(addDaysIST('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDaysIST('2026-11-01', 1)).toBe('2026-11-02');
    expect(addDaysIST('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('REGRESSION: QrScannerModal closes and unmounts cleanly when html5-qrcode start() fails and stop() throws', async () => {
    const onClose = vi.fn();
    const onScan = vi.fn();
    const { rerender, unmount } = render(
      React.createElement(QrScannerModal, { open: true, title: 'Scan Full Jar', onClose, onScan })
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          'Camera unavailable or permission denied. Allow Camera access in your browser or type the jar label below (e.g. JAR-000001).'
        )
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Close scanner' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    expect(() => {
      rerender(React.createElement(QrScannerModal, { open: false, title: 'Scan Full Jar', onClose, onScan }));
      unmount();
      cleanup();
    }).not.toThrow();
  });
});
