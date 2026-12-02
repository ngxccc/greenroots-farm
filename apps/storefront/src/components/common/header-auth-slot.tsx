import { connection } from "next/server";
import { Skeleton } from "@greenroots/ui";
import {
  getHeaderAddresses,
  getServerSession,
} from "@/features/auth/services/session.server";
import { HeaderAuthControls } from "./header-auth-controls";

export function HeaderAuthSkeleton() {
  return (
    <Skeleton aria-hidden="true" className="h-8 w-28 rounded-lg bg-white/15" />
  );
}

export async function HeaderAuthSlot() {
  await connection();
  const user = await getServerSession();
  const initialAddresses = user ? await getHeaderAddresses() : null;
  return (
    <HeaderAuthControls
      initialUser={user}
      initialAddresses={initialAddresses}
    />
  );
}
