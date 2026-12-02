import { handleComplaintMediaDelete } from "@/features/orders/api/delete-complaint-media-handler";

export async function DELETE(request: Request) {
  return handleComplaintMediaDelete(request);
}
