export const APPROVED_REMOTE_IMAGE_HOSTS = [
  "res.cloudinary.com",
  "placehold.co",
  "img.vietqr.io",
] as const;

export const APPROVED_REMOTE_IMAGE_HOST_SET: ReadonlySet<string> = new Set(
  APPROVED_REMOTE_IMAGE_HOSTS,
);
