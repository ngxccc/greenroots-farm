import { APPROVED_REMOTE_IMAGE_HOST_SET } from "@/constants/image-hosts.constant";

export function isApprovedStorefrontImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" &&
      APPROVED_REMOTE_IMAGE_HOST_SET.has(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function filterApprovedProductImages(
  imageUrls: readonly string[],
): string[] {
  return imageUrls.filter(isApprovedStorefrontImageUrl);
}
