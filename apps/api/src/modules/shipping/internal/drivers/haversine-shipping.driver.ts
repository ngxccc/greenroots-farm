import { Injectable } from "@nestjs/common";
import { calculateDeliveryQuote } from "@greenroots/shared";
import type {
  ShippingDriver,
  ShippingDriverQuote,
  ShippingQuoteInput,
} from "../../shipping.interface";

@Injectable()
export class HaversineShippingDriver implements ShippingDriver {
  calculateQuote(input: ShippingQuoteInput): Promise<ShippingDriverQuote> {
    return Promise.resolve(
      calculateDeliveryQuote(input.origin, input.destination, input.config, {
        isSubscription: input.isSubscription,
      }),
    );
  }
}
