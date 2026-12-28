export interface Env {
  DB: D1Database;
  FIREBASE_PROJECT_ID: string;
  PILOT_SUPPLIER_ID: string;
  ALLOWED_ORIGINS: string;
  AUDIT_IP_SALT?: string;
}

export interface RequestData {
  requestId: string;
  startedAt: number;
}
