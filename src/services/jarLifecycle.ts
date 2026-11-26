import type {
  Jar,
  JarStatus,
  JarTransaction,
  JarTransactionType,
  Order,
  VerificationResult,
} from '../types/domain';

export const ALLOWED_JAR_TRANSITIONS: Record<JarStatus, JarStatus[]> = {
  AVAILABLE_AT_PLANT: ['RESERVED_FOR_DELIVERY', 'ASSIGNED_TO_DELIVERY_STAFF', 'UNDER_INSPECTION', 'DAMAGED', 'MISSING', 'RETIRED'],
  RESERVED_FOR_DELIVERY: ['ASSIGNED_TO_DELIVERY_STAFF', 'AVAILABLE_AT_PLANT', 'DAMAGED', 'MISSING'],
  ASSIGNED_TO_DELIVERY_STAFF: ['WITH_CUSTOMER', 'RETURNED_TO_PLANT', 'DAMAGED', 'MISSING'],
  WITH_CUSTOMER: ['EMPTY_AWAITING_COLLECTION', 'ASSIGNED_TO_DELIVERY_STAFF', 'DAMAGED', 'MISSING'],
  EMPTY_AWAITING_COLLECTION: ['ASSIGNED_TO_DELIVERY_STAFF', 'DAMAGED', 'MISSING'],
  RETURNED_TO_PLANT: ['UNDER_INSPECTION', 'DAMAGED', 'MISSING'],
  UNDER_INSPECTION: ['AVAILABLE_AT_PLANT', 'DAMAGED', 'RETIRED'],
  DAMAGED: ['UNDER_INSPECTION', 'RETIRED'],
  MISSING: ['RETURNED_TO_PLANT', 'UNDER_INSPECTION', 'RETIRED'],
  RETIRED: [],
};

export function isValidJarTransition(from: JarStatus, to: JarStatus): boolean {
  return ALLOWED_JAR_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface ScanValidationResponse {
  valid: boolean;
  code: VerificationResult;
  title: string;
  message: string;
  jar?: Jar;
}

export function findJarByCode(jars: Jar[], codeOrId: string): Jar | undefined {
  const normalized = codeOrId.trim().toUpperCase();
  if (!normalized) return undefined;
  return jars.find(
    (j) => j.id.toUpperCase() === normalized || j.qrToken.toUpperCase() === normalized
  );
}

export function validateFullJarDelivery(
  jar: Jar | undefined,
  order: Order,
  staffId: string,
  alreadyScannedIds: string[]
): ScanValidationResponse {
  if (order.status === 'Cancelled' || order.status === 'Delivered') {
    return {
      valid: false,
      code: 'INVALID_TRANSITION',
      title: `ORDER ${order.status.toUpperCase()}`,
      message: `Cannot deliver jars for order ${order.id} because its status is ${order.status}.`,
      jar,
    };
  }

  if (order.deliveredFullJarIds.length >= order.quantity) {
    return {
      valid: false,
      code: 'INVALID_TRANSITION',
      title: 'ORDER QUANTITY MET',
      message: `All ${order.quantity} required full jars for order ${order.id} have already been scanned.`,
      jar,
    };
  }

  if (!jar) {
    return {
      valid: false,
      code: 'UNREGISTERED_JAR',
      title: 'UNREGISTERED JAR',
      message: 'This QR code does not belong to the supplier\'s registered inventory.',
    };
  }

  if (jar.supplierId !== order.supplierId) {
    return {
      valid: false,
      code: 'WRONG_SUPPLIER',
      title: 'WRONG SUPPLIER',
      message: 'This jar belongs to a different supplier and cannot be delivered here.',
      jar,
    };
  }

  if (jar.status === 'DAMAGED' || jar.status === 'MISSING' || jar.status === 'RETIRED') {
    return {
      valid: false,
      code: 'DAMAGED_OR_MISSING',
      title: `JAR ${jar.status}`,
      message: `Jar ${jar.id} is marked ${jar.status}. Normal delivery is blocked; contact admin.`,
      jar,
    };
  }

  if (alreadyScannedIds.includes(jar.id) || order.deliveredFullJarIds.includes(jar.id)) {
    return {
      valid: false,
      code: 'ALREADY_SCANNED',
      title: 'ALREADY SCANNED',
      message: `Jar ${jar.id} has already been recorded for this delivery operation.`,
      jar,
    };
  }

  if (jar.status === 'WITH_CUSTOMER' || jar.status === 'EMPTY_AWAITING_COLLECTION') {
    return {
      valid: false,
      code: 'WRONG_CUSTOMER',
      title: 'JAR WITH ANOTHER CUSTOMER',
      message: `Jar ${jar.id} is currently recorded with another customer (${jar.currentCustomerId ?? 'Unknown'}) and has not been returned to the plant.`,
      jar,
    };
  }

  if (
    jar.status !== 'ASSIGNED_TO_DELIVERY_STAFF' ||
    jar.currentStaffId !== staffId ||
    (jar.currentOrderId && jar.currentOrderId !== order.id)
  ) {
    return {
      valid: false,
      code: 'NOT_ASSIGNED_TO_DELIVERY',
      title: 'JAR NOT ASSIGNED TO DELIVERY',
      message: `Jar ${jar.id} (status: ${jar.status}) is not assigned to you for order ${order.id}.`,
      jar,
    };
  }

  return {
    valid: true,
    code: 'SUCCESS',
    title: 'VERIFIED FOR DELIVERY',
    message: `Jar ${jar.id} verified for handover to customer.`,
    jar,
  };
}

export function validateEmptyJarCollection(
  jar: Jar | undefined,
  order: Order,
  staffId: string,
  alreadyScannedIds: string[]
): ScanValidationResponse {
  if (order.status === 'Cancelled') {
    return {
      valid: false,
      code: 'INVALID_TRANSITION',
      title: 'ORDER CANCELLED',
      message: `Cannot collect empty jars for cancelled order ${order.id}.`,
      jar,
    };
  }

  if (order.assignedStaffId && order.assignedStaffId !== staffId) {
    return {
      valid: false,
      code: 'NOT_ASSIGNED_TO_DELIVERY',
      title: 'ORDER NOT ASSIGNED TO YOU',
      message: `Order ${order.id} is assigned to another delivery staff (${order.assignedStaffId}).`,
      jar,
    };
  }

  if (!jar) {
    return {
      valid: false,
      code: 'UNREGISTERED_JAR',
      title: 'UNREGISTERED JAR',
      message: 'This QR code does not belong to the supplier\'s registered inventory.',
    };
  }

  if (jar.supplierId !== order.supplierId) {
    return {
      valid: false,
      code: 'WRONG_SUPPLIER',
      title: 'WRONG SUPPLIER',
      message: 'This jar belongs to another supplier.',
      jar,
    };
  }

  if (jar.status === 'DAMAGED' || jar.status === 'MISSING' || jar.status === 'RETIRED') {
    return {
      valid: false,
      code: 'DAMAGED_OR_MISSING',
      title: `JAR ${jar.status}`,
      message: `Jar ${jar.id} is marked ${jar.status}. Require admin exception handling.`,
      jar,
    };
  }

  if (alreadyScannedIds.includes(jar.id) || order.collectedEmptyJarIds.includes(jar.id)) {
    return {
      valid: false,
      code: 'ALREADY_SCANNED',
      title: 'ALREADY SCANNED',
      message: `Jar ${jar.id} has already been collected in this operation.`,
      jar,
    };
  }

  if (jar.status !== 'WITH_CUSTOMER' && jar.status !== 'EMPTY_AWAITING_COLLECTION') {
    return {
      valid: false,
      code: 'INVALID_TRANSITION',
      title: 'NOT ELIGIBLE FOR COLLECTION',
      message: `Jar ${jar.id} is currently ${jar.status}, not with a customer.`,
      jar,
    };
  }

  if (jar.currentCustomerId !== order.customerId) {
    return {
      valid: false,
      code: 'WRONG_CUSTOMER',
      title: 'WRONG CUSTOMER',
      message: `This jar (${jar.id}) is registered to another customer (${jar.currentCustomerId ?? 'Unknown'}). Do not collect without admin exception.`,
      jar,
    };
  }

  return {
    valid: true,
    code: 'SUCCESS',
    title: 'VERIFIED FOR COLLECTION',
    message: `Empty jar ${jar.id} verified for collection into staff custody.`,
    jar,
  };
}

export function createJarTransaction(params: {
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
  verificationResult: VerificationResult;
  notes?: string;
  exceptionRef?: string;
  timestamp?: string;
}): JarTransaction {
  return {
    id: `JTX-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    jarId: params.jarId,
    qrToken: params.qrToken,
    supplierId: params.supplierId,
    customerId: params.customerId,
    orderId: params.orderId,
    deliveryId: params.deliveryId,
    staffId: params.staffId,
    transactionType: params.transactionType,
    previousStatus: params.previousStatus,
    newStatus: params.newStatus,
    timestamp: params.timestamp ?? new Date().toISOString(),
    verificationResult: params.verificationResult,
    notes: params.notes,
    exceptionRef: params.exceptionRef,
  };
}
