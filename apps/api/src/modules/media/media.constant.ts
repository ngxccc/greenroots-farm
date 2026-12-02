import { UserRole } from "@greenroots/shared";

export const MEDIA_CONSTRAINTS = Object.freeze({
  IMAGE: Object.freeze({
    MAX_BYTES: 5 * 1024 * 1024,
    ALLOWED_MIMES: Object.freeze([
      "image/jpeg",
      "image/png",
      "image/webp",
    ] as const),
    RESOURCE_TYPE: "image",
  }),
  VIDEO: Object.freeze({
    MAX_BYTES: 15 * 1024 * 1024,
    ALLOWED_MIMES: Object.freeze([
      "video/mp4",
      "video/quicktime",
      "video/webm",
    ] as const),
    RESOURCE_TYPE: "video",
  }),
} as const);

export const ALLOWED_MEDIA_FOLDERS = [
  "farming_logs",
  "complaints",
  "products",
  "waste_logs",
  "plots",
  "farms",
] as const;

export type MediaFolder = (typeof ALLOWED_MEDIA_FOLDERS)[number];

export const FOLDER_PERMISSIONS: Record<MediaFolder, readonly UserRole[]> =
  Object.freeze({
    farming_logs: [UserRole.FARM_STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN],
    waste_logs: [UserRole.FARM_STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN],
    plots: [UserRole.FARM_STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN],
    products: [UserRole.ADMIN, UserRole.SALES, UserRole.SUPER_ADMIN],
    farms: [UserRole.ADMIN, UserRole.SUPER_ADMIN],
    complaints: [UserRole.CUSTOMER, UserRole.ADMIN, UserRole.SUPER_ADMIN],
  });

export const MEDIA_RESOURCE_TYPES = ["image", "video"] as const;

export type MediaResourceType = (typeof MEDIA_RESOURCE_TYPES)[number];

export const IMAGE_ONLY_MEDIA_FOLDERS: readonly MediaFolder[] = Object.freeze([
  "plots",
  "farms",
  "products",
  "waste_logs",
]);

export const CLOUDINARY_ADMIN_API_BASE_URL = "https://api.cloudinary.com/v1_1";

export const CLOUDINARY_ADMIN_REQUEST_TIMEOUT_MS = 5_000;
