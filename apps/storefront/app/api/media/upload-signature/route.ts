import { handleUploadSignaturePost } from "@/features/orders/api/upload-signature-handler";

export async function POST(request: Request) {
  return handleUploadSignaturePost(request);
}
