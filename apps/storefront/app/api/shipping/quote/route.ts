import { handleShippingQuotePost } from "@/features/shipping/api/shipping-quote-handler";

export async function POST(request: Request) {
  return handleShippingQuotePost(request);
}
