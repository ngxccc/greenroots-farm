import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { SystemIncidentView } from "@/components/common/system-incident-view";
import { isMaintenanceModeEnabled } from "@/env";

export interface MaintenanceRouteDeps {
  readonly checkConnection?: () => Promise<void>;
  readonly isEnabled?: () => boolean;
  readonly onNotFound?: () => never;
}

export async function renderMaintenanceRoute(
  deps?: MaintenanceRouteDeps,
): Promise<ReactNode> {
  await (deps?.checkConnection ?? connection)();
  const enabled = (deps?.isEnabled ?? isMaintenanceModeEnabled)();
  if (!enabled) {
    return (deps?.onNotFound ?? notFound)();
  }

  return <SystemIncidentView variant="maintenance" />;
}

async function MaintenanceContent() {
  return renderMaintenanceRoute();
}

export default function MaintenancePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10 text-center text-sm text-gray-500 lg:px-6">
          Đang kiểm tra trạng thái hệ thống...
        </div>
      }
    >
      <MaintenanceContent />
    </Suspense>
  );
}
