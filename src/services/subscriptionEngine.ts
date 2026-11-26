import type { DayOfWeek, ScheduledDelivery, Subscription } from '../types/domain';
import { addDaysIST, getDayOfWeekIST, todayDateIST } from '../utils/format';

export function calculateWeeklyAmount(
  cansPerDelivery: number,
  deliveryDays: DayOfWeek[],
  unitPrice: number
): number {
  return Math.max(0, cansPerDelivery) * deliveryDays.length * Math.max(0, unitPrice);
}

/**
 * Generates future ScheduledDelivery records for an Active subscription.
 * - Paused and Cancelled subscriptions NEVER generate deliveries.
 * - Prevents duplicate deliveries for the same (subscriptionId, scheduledDate).
 */
export function generateScheduledDeliveriesForSubscription(
  subscription: Subscription,
  existing: ScheduledDelivery[],
  horizonDays = 14,
  fromDate = todayDateIST()
): ScheduledDelivery[] {
  if (subscription.status !== 'Active' || subscription.deliveryDays.length === 0) {
    return [];
  }

  const startBound = subscription.startDate > fromDate ? subscription.startDate : fromDate;
  const existingKeys = new Set(
    existing
      .filter((d) => d.subscriptionId === subscription.id && d.status !== 'Cancelled')
      .map((d) => `${d.subscriptionId}::${d.scheduledDate}`)
  );

  const generated: ScheduledDelivery[] = [];
  const nowIso = new Date().toISOString();

  for (let offset = 0; offset < horizonDays; offset++) {
    const dateStr = addDaysIST(startBound, offset);
    const dow = getDayOfWeekIST(dateStr);
    if (!subscription.deliveryDays.includes(dow)) continue;

    const key = `${subscription.id}::${dateStr}`;
    if (existingKeys.has(key)) continue;

    existingKeys.add(key);
    generated.push({
      id: `SCH-${subscription.id}-${dateStr.replace(/-/g, '')}`,
      subscriptionId: subscription.id,
      supplierId: subscription.supplierId,
      customerId: subscription.customerId,
      scheduledDate: dateStr,
      slotId: subscription.slotId,
      quantity: subscription.cansPerDelivery,
      status: 'Scheduled',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return generated;
}

export function getNextDeliveryDate(
  subscription: Subscription,
  scheduledDeliveries: ScheduledDelivery[]
): string | undefined {
  if (subscription.status !== 'Active') return undefined;
  const today = todayDateIST();
  const upcoming = scheduledDeliveries
    .filter(
      (d) =>
        d.subscriptionId === subscription.id &&
        d.scheduledDate >= today &&
        (d.status === 'Scheduled' || d.status === 'Order Created')
    )
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  return upcoming[0]?.scheduledDate;
}
