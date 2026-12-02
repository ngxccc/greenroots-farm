export function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}đ`;
}

export function formatViDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return parsed.toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatViDateTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  const time = parsed.toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const date = formatViDate(isoDate);
  return `${time}, ${date}`;
}

export function getUserInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "GR";
  }

  if (words.length === 1) {
    const firstWord = Array.from(words[0] ?? "");
    return (firstWord[0] ?? "G").toLocaleUpperCase("vi-VN");
  }

  const secondLastChar = Array.from(words.at(-2) ?? "")[0] ?? "";
  const lastChar = Array.from(words.at(-1) ?? "")[0] ?? "";
  return `${secondLastChar}${lastChar}`.toLocaleUpperCase("vi-VN");
}
