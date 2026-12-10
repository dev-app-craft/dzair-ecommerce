"use client";

import * as React from "react";

const COOKIE = "dz_csrf";

export function useCsrfToken(): string {
  const [token, setToken] = React.useState("");

  React.useEffect(() => {
    const existing = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${COOKIE}=`))
      ?.split("=")[1];

    if (existing) {
      setToken(existing);
      return;
    }

    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const fresh = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    document.cookie = `${COOKIE}=${fresh}; path=/; max-age=2592000; samesite=lax`;
    setToken(fresh);
  }, []);

  return token;
}
