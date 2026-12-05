
import { DomainError } from "../domain/errors.js";

export function createWaitlistService(repository, options = {}) {
  const clock = options.clock ?? { now: () => new Date() };
  const offerDurationMs = options.offerDurationMs ?? 10 * 60 * 1000;

  const requiredMethods = [
    "createWaitlistEntry",
    "listWaitingEntries",
    "createWaitlistOffer",
    "findWaitlistOffer",
    "updateWaitlistOffer",
    "updateWaitlistEntry",
    "acceptWaitlistOffer",
    "releaseReservedSeats",
    "findTierById",
    "listActiveWaitlistOffers",
  ];

  if (
    !repository ||
    requiredMethods.some((method) => typeof repository[method] !== "function")
  ) {
    throw new TypeError("A valid waitlist repository is required.");
  }

  function makeId() {
    return crypto.randomUUID();
  }

  async function offerSeats(tierId, availableQuantity, reserveSeats = true) {
    const entries = await repository.listWaitingEntries(tierId);

    // Preserve FIFO order: only consider the first person.
    const nextEntry = entries[0];

    if (!nextEntry || nextEntry.quantity > availableQuantity) {
      if (reserveSeats) {
        return { offered: false };
      }

      return { offered: false };
    }

    const now = clock.now();

    const offer = {
      id: makeId(),
      waitlistEntryId: nextEntry.id,
      tierId,
      quantity: nextEntry.quantity,
      expiresAt: new Date(
        now.getTime() + offerDurationMs
      ).toISOString(),
      createdAt: now.toISOString(),
    };

    const savedOffer = await repository.createWaitlistOffer(
      offer,
      { reserveSeats }
    );

    return { offered: true, offer: savedOffer };
  }

  return {
    async joinWaitlist({ tierId, quantity = 1, userId }) {
      if (
        typeof userId !== "string" ||
        !userId.trim() ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 10
      ) {
        throw new DomainError("VALIDATION", "Invalid waitlist details.");
      }

      return repository.createWaitlistEntry({
        id: makeId(),
        tierId,
        userId: userId.trim(),
        quantity,
        createdAt: clock.now().toISOString(),
      });
    },

    async offerAvailableSeats(tierId, quantity) {
      if (!Number.isInteger(quantity) || quantity < 1) {
        throw new DomainError("VALIDATION", "Invalid seat quantity.");
      }

      return offerSeats(tierId, quantity, true);
    },

    async listMyOffers(userId) {
      if (typeof userId !== "string" || !userId.trim()) {
        throw new DomainError("VALIDATION", "A valid user ID is required.");
      }

      return repository.listActiveWaitlistOffers(userId.trim());
    },

    async acceptOffer(offerId, userId) {
      const offer = await repository.findWaitlistOffer(offerId);

      if (!offer || offer.status !== "active") {
        throw new DomainError("OFFER_EXPIRED", "This offer is no longer active.");
      }

      if (new Date(offer.expiresAt).getTime() <= clock.now().getTime()) {
        throw new DomainError("OFFER_EXPIRED", "This offer has expired.");
      }

      if (typeof repository.findWaitlistEntryById !== "function") {
        throw new TypeError("Repository must support finding waitlist entries.");
      }

      const entry = await repository.findWaitlistEntryById(
        offer.waitlistEntryId
      );

      if (!entry || entry.userId !== userId) {
        throw new DomainError("FORBIDDEN", "This offer does not belong to you.");
      }

      const tier = await repository.findTierById(offer.tierId);

      if (!tier) {
        throw new DomainError("NOT_FOUND", "Ticket tier not found.");
      }

      const booking = {
        id: makeId(),
        reference: `WT-${makeId().slice(0, 8).toUpperCase()}`,
        tierId: offer.tierId,
        userId,
        quantity: offer.quantity,
        amountCents: tier.priceCents * offer.quantity,
        status: "pending",
        transactionId: null,
        createdAt: clock.now().toISOString(),
      };

      return repository.acceptWaitlistOffer(offerId, booking);
    },

    async expireOffers() {
      if (typeof repository.listExpiredWaitlistOffers !== "function") {
        throw new TypeError("Repository must support listing expired offers.");
      }

      const expiredOffers = await repository.listExpiredWaitlistOffers(
        clock.now().toISOString()
      );

      const results = [];

      for (const offer of expiredOffers) {
        await repository.updateWaitlistOffer(offer.id, {
          status: "expired",
        });

        await repository.updateWaitlistEntry(offer.waitlistEntryId, {
          status: "removed",
        });

        const next = await offerSeats(
          offer.tierId,
          offer.quantity,
          false
        );

        if (!next.offered) {
          await repository.releaseReservedSeats(
            offer.tierId,
            offer.quantity
          );
        }

        results.push({
          offerId: offer.id,
          nextOffer: next.offer ?? null,
        });
      }

      return results;
    },
  };
}
