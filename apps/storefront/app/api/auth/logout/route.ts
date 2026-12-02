import type { NextRequest } from "next/server";
import { handleLogoutPost } from "@/features/auth/services/logout-handler";

export async function POST(request: NextRequest) {
  return handleLogoutPost(request);
}
