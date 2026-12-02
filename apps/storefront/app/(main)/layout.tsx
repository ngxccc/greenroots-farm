import type { ReactNode } from "react";
import { StorefrontShell } from "@/components/common/storefront-shell";

export default function MainStorefrontLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
