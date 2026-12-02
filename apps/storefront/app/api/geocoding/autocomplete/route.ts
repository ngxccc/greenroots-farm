import { handleGeocodingAutocompleteGet } from "@/features/geocoding/api/autocomplete-handler";

export async function GET(request: Request) {
  return handleGeocodingAutocompleteGet(request);
}
