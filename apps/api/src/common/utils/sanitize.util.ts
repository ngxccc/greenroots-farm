import sanitizeHtml from "sanitize-html";

export function sanitizeString(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  return sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
}
