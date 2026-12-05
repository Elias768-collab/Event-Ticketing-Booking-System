
export function createMockPaymentGateway() {
  const refunds = new Map();

  return {
    async charge({ amountCents, outcome = "success" }) {
      if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
        throw new TypeError("A valid payment amount is required.");
      }

      if (!["success", "declined"].includes(outcome)) {
        throw new TypeError("Payment outcome must be success or declined.");
      }

      if (outcome === "declined") {
        return {
          success: false,
          code: "PAYMENT_DECLINED",
          message: "The payment was declined.",
        };
      }

      return {
        success: true,
        transactionId: `mock-${crypto.randomUUID()}`,
        amountCents,
      };
    },

    async refund({ transactionId, amountCents }) {
      if (
        typeof transactionId !== "string" ||
        !transactionId.trim() ||
        !Number.isSafeInteger(amountCents) ||
        amountCents <= 0
      ) {
        throw new TypeError("Invalid refund details.");
      }

      // Prevent duplicate refunds for the same transaction.
      if (refunds.has(transactionId)) {
        const existing = refunds.get(transactionId);

        if (existing.amountCents !== amountCents) {
          throw new TypeError("Refund amount does not match the previous refund.");
        }

        return existing;
      }

      const result = {
        success: true,
        refundId: `refund-${crypto.randomUUID()}`,
        transactionId,
        amountCents,
      };

      refunds.set(transactionId, result);

      return result;
    },
  };
}
