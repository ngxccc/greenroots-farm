"use server";

import type {
  CreateSubscriptionCheckoutInput,
  MockConfirmSubscriptionPayosInput,
} from "../schemas/subscription.schema";
import {
  type CancelSubscriptionActionResult,
  type ConfirmMockSubscriptionPayosActionResult,
  type CreateSubscriptionCheckoutActionResult,
  type GetSubscriptionActionResult,
  executeCancelSubscriptionAction,
  executeConfirmMockSubscriptionPayosAction,
  executeCreateSubscriptionCheckoutAction,
  executeGetSubscriptionAction,
} from "./subscription-actions.impl";

export async function createSubscriptionCheckoutAction(
  input: CreateSubscriptionCheckoutInput,
): Promise<CreateSubscriptionCheckoutActionResult> {
  return executeCreateSubscriptionCheckoutAction(input);
}

export async function getSubscriptionAction(
  subscriptionId: string,
): Promise<GetSubscriptionActionResult> {
  return executeGetSubscriptionAction(subscriptionId);
}

export async function cancelSubscriptionAction(
  subscriptionId: string,
): Promise<CancelSubscriptionActionResult> {
  return executeCancelSubscriptionAction(subscriptionId);
}

export async function confirmMockSubscriptionPayosAction(
  input: MockConfirmSubscriptionPayosInput,
): Promise<ConfirmMockSubscriptionPayosActionResult> {
  return executeConfirmMockSubscriptionPayosAction(input);
}
