import { NotFoundView } from "@/components/common/not-found-view";
import { StorefrontShell } from "@/components/common/storefront-shell";

export default function NotFoundPage() {
  return (
    <StorefrontShell>
      <NotFoundView />
    </StorefrontShell>
  );
}
