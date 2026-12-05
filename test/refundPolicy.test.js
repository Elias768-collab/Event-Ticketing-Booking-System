import test from "node:test";
import assert from "node:assert/strict";

import { calculateRefund } from "../src/domain/refundPolicy.js";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-02T10:00:00.000Z");

function refundAfter(days, amountCents = 10001) {
  return calculateRefund({
    amountCents,
    startsAt: new Date(now.getTime() + days * DAY),
    now,
  });
}

test("refunds 100% exactly 7 days before the event", () => {
  assert.deepEqual(refundAfter(7), {
    percentage: 100,
    refundAmountCents: 10001,
  });
});

test("refunds 50% at 6 days and 23 hours", () => {
  assert.deepEqual(refundAfter(7 - 1 / 24), {
    percentage: 50,
    refundAmountCents: 5000,
  });
});

test("refunds 50% exactly 2 days before the event", () => {
  assert.deepEqual(refundAfter(2), {
    percentage: 50,
    refundAmountCents: 5000,
  });
});

test("refunds 0% at 1 day and 23 hours", () => {
  assert.deepEqual(refundAfter(2 - 1 / 24), {
    percentage: 0,
    refundAmountCents: 0,
  });
});

test("rejects cancellation after an event has started", () => {
  assert.throws(
    () => calculateRefund({
      amountCents: 10000,
      startsAt: now,
      now,
    }),
    { code: "EVENT_STARTED" }
  );
});

test("floors odd refund amounts to whole cents", () => {
  assert.equal(refundAfter(3, 999).refundAmountCents, 499);
});

test("rejects invalid amounts", () => {
  assert.throws(
    () => calculateRefund({
      amountCents: 10.5,
      startsAt: new Date(now.getTime() + DAY),
      now,
    }),
    { code: "VALIDATION" }
  );
});
