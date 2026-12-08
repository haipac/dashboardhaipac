import { auth } from "./firebase.js";

const apiBase = import.meta.env.VITE_HAIPAC_API_BASE_URL;
export async function api(path, options = {}) {
  if (!apiBase) throw new Error("API_NOT_CONFIGURED");
  const user = auth.currentUser;
  if (!user) throw new Error("AUTH_REQUIRED");
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
  if (options.body) headers.set("Content-Type", "application/json");
  const url = new URL(path.replace(/^\/+/, ""), apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
  const response = await fetch(url, { ...options, headers, cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || "REQUEST_FAILED");
    error.status = response.status;
    throw error;
  }
  return body;
}
