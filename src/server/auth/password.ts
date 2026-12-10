import { hash, verify } from "@node-rs/argon2";

export const PASSWORD_MIN_LENGTH = 8;

// Argon2id is the library default; keeping it out of the options object avoids
// depending on the package's ambient const enum under isolatedModules.
const OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password, OPTIONS);
  } catch {
    return false;
  }
}

export function passwordProblems(password: string): "tooShort" | "needsLetterDigit" | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "tooShort";
  if (!/[A-Za-z\u0600-\u06FF]/.test(password) || !/\d/.test(password)) {
    return "needsLetterDigit";
  }
  return null;
}
