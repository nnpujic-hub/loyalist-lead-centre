export async function cookies() {
  return {
    get(name) {
      if (name !== "lh_session") return undefined;
      const value = globalThis.__TEST_SESSION_TOKEN__;
      return typeof value === "string" && value ? { value } : undefined;
    },
  };
}
