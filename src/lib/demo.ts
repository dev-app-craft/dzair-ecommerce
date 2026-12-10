export const DEMO_EMAIL = "demo@dzair.local";

const DEV_DEMO_PASSWORD = "dzair-dev-pass";

export function demoPassword(): string | null {
  const fromEnv = process.env.DZAIR_DEMO_PASSWORD?.trim();
  if (fromEnv) return fromEnv;
  return process.env.NODE_ENV === "production" ? null : DEV_DEMO_PASSWORD;
}
