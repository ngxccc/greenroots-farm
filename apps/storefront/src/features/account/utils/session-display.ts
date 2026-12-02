import { formatViDateTime } from "@/lib/format";

const MOBILE_DEVICE_RE = /iphone|ipad|ipod|android|mobile/i;
const RAW_USER_AGENT_RE = /^(?:Mozilla\/|Opera\/)|AppleWebKit\/|Gecko\//i;

const BROWSER_RULES: readonly (readonly [RegExp, string])[] = [
  [/Edg(?:A|iOS)?\//i, "Microsoft Edge"],
  [/(?:OPR|Opera)\//i, "Opera"],
  [/SamsungBrowser\//i, "Samsung Internet"],
  [/(?:Firefox|FxiOS)\//i, "Firefox"],
  [/(?:Chrome|CriOS)\//i, "Chrome"],
  [/Safari\//i, "Safari"],
];

const OS_RULES: readonly (readonly [RegExp, string])[] = [
  [/iPhone/i, "iPhone"],
  [/iPad/i, "iPad"],
  [/Android/i, "Android"],
  [/Windows/i, "Windows"],
  [/Macintosh|Mac OS X/i, "macOS"],
  [/CrOS/i, "ChromeOS"],
  [/Linux/i, "Linux"],
];

function stripControlCharacters(value: string): string {
  let result = "";
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f) {
      result += ch;
    }
  }
  return result;
}

function sanitizeDisplayText(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const cleaned = stripControlCharacters(value).trim();
  return cleaned.length > 0 ? cleaned : null;
}

function matchFirstRule(
  value: string,
  rules: readonly (readonly [RegExp, string])[],
): string | null {
  for (const [pattern, label] of rules) {
    if (pattern.test(value)) {
      return label;
    }
  }
  return null;
}

export function formatSessionDeviceLabel(deviceName: string | null): string {
  const cleaned = sanitizeDisplayText(deviceName);
  if (!cleaned) {
    return "Thiết bị không xác định";
  }

  if (!RAW_USER_AGENT_RE.test(cleaned)) {
    return cleaned;
  }

  const browser = matchFirstRule(cleaned, BROWSER_RULES);
  const os = matchFirstRule(cleaned, OS_RULES);

  if (browser && os) {
    return `${browser} · ${os}`;
  }
  if (browser) {
    return browser;
  }
  if (os) {
    return `Trình duyệt trên ${os}`;
  }
  return cleaned;
}

export function isMobileSessionDevice(deviceName: string | null): boolean {
  const cleaned = sanitizeDisplayText(deviceName);
  return cleaned ? MOBILE_DEVICE_RE.test(cleaned) : false;
}

export function formatSessionIpAddress(ipAddress: string | null): string {
  return sanitizeDisplayText(ipAddress) ?? "IP không xác định";
}

export function formatSessionTimestamp(
  isoDate: string | null | undefined,
): string {
  const cleaned = sanitizeDisplayText(isoDate);
  if (!cleaned || Number.isNaN(new Date(cleaned).getTime())) {
    return "Không xác định";
  }
  return formatViDateTime(cleaned);
}
