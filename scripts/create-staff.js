
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { createDatabase } from "../src/db/connection.js";
import { createSQLiteRepository } from "../src/repositories/sqlite.js";
import { hashPassword } from "../src/lib/password.js";

function ask(question) {
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    terminal.question(question, (answer) => {
      terminal.close();
      resolve(answer.trim());
    });
  });
}

// Read the password without displaying its characters.
function askPassword(question) {
  if (!process.stdin.isTTY) {
    return ask(question);
  }

  return new Promise((resolve) => {
    const stdin = process.stdin;
    let password = "";

    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();

    function handleInput(key) {
      const character = key.toString();

      if (character === "\u0003") {
        stdin.setRawMode(false);
        stdin.pause();
        process.stdout.write("\n");
        process.exit(1);
      }

      if (character === "\r" || character === "\n") {
        stdin.removeListener("data", handleInput);
        stdin.setRawMode(false);
        stdin.pause();
        process.stdout.write("\n");
        resolve(password);
        return;
      }

      if (character === "\u007f" || character === "\b") {
        password = password.slice(0, -1);
        return;
      }

      if (character >= " ") {
        password += character;
      }
    }

    stdin.on("data", handleInput);
  });
}

async function main() {
  const email = (await ask("Staff email: ")).toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address.");
  }

  const password = await askPassword("Staff password (minimum 8 characters): ");

  if (password.length < 8) {
    throw new Error("Password must contain at least 8 characters.");
  }

  const confirmation = await askPassword("Confirm password: ");

  if (password !== confirmation) {
    throw new Error("Passwords do not match.");
  }

  const db = createDatabase();

  try {
    const repository = createSQLiteRepository(db);

    await repository.createUser({
      id: randomUUID(),
      email,
      passwordHash: await hashPassword(password),
      role: "staff",
    });

    console.log(`Staff account created successfully for ${email}.`);
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error("Could not create staff account:", error.message);
  process.exitCode = 1;
});
