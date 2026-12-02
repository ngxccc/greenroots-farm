import { StorefrontShell } from "@/components/common/storefront-shell";
import { SystemIncidentView } from "@/components/common/system-incident-view";

export default function ForbiddenPage() {
  return (
    <StorefrontShell>
      <SystemIncidentView variant="403" />
    </StorefrontShell>
  );
}
