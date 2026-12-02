export const STAFF_SORT_OPTIONS = [
  "createdAt:desc",
  "createdAt:asc",
  "fullName:asc",
  "fullName:desc",
  "email:asc",
  "email:desc",
] as const;

export type StaffSortOption = (typeof STAFF_SORT_OPTIONS)[number];
