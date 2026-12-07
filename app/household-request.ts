import type { User } from "firebase/auth";

export async function householdRequest<T>(body: Record<string, string>, user?: User) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
  const response = await fetch("/api/households", { method: "POST", headers, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Household request failed.");
  return result as T;
}
