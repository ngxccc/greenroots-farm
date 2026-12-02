import type { components } from "@/types/api-schema";

export type CustomerAddress = components["schemas"]["AddressDto"];

export type CreateCustomerAddressInput =
  components["schemas"]["CreateAddressDto"];

export type UpdateCustomerAddressInput =
  components["schemas"]["UpdateAddressDto"];
