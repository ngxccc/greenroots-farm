import { ComplaintStatus, UserRole } from "@greenroots/shared";

export const COMPLAINT_REASON_MIN_LENGTH = 10;

export const COMPLAINT_REASON_MAX_LENGTH = 2000;

export const COMPLAINT_MEDIA_URL_MAX_LENGTH = 500;

export const COMPLAINTS_STAFF_ALLOWED_ROLES = Object.freeze([
  UserRole.SALES,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
] as const);

export const COMPLAINTS_RESOLVE_ALLOWED_ROLES = Object.freeze([
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
] as const);

export const RESOLUTION_NOTE_MAX_LENGTH = 500;

export const REFUND_REFERENCE_CODE_MAX_LENGTH = 100;

export const TRIAGE_TARGET_STATUSES = Object.freeze([
  ComplaintStatus.TRIAGED,
  ComplaintStatus.REJECTED,
] as const);

export const TRIAGE_NOTE_MIN_LENGTH = 5;

export const TRIAGE_NOTE_MAX_LENGTH = 500;

export const COMPLAINT_SEARCH_MIN_LENGTH = 2;

export const COMPLAINT_SEARCH_MAX_LENGTH = 100;
