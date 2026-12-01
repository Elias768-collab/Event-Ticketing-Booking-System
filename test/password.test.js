
import test from "node:test";
import assert from "node:assert/strict";

import {
  hashPassword,
  verifyPassword,
} from "../src/lib/password.js";

test("passwords are hashed and can be verified", async () => {
  const password = "MySecurePassword626";
  const hash = await hashPassword(password);

  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
});

test("the same password produces different hashes because of random salts", async () => {
  const password = "MySecurePassword123";

  const firstHash = await hashPassword(password);
  const secondHash = await hashPassword(password);

  assert.notEqual(firstHash, secondHash);
});

test("incorrect passwords are rejected", async () => {
  const hash = await hashPassword("MySecurePassword123");

  assert.equal(
    await verifyPassword("WrongPassword123", hash),
    false
  );
});

test("malformed stored hashes are rejected", async () => {
  assert.equal(
    await verifyPassword("MySecurePassword123", "not-a-valid-hash"),
    false
  );
});
