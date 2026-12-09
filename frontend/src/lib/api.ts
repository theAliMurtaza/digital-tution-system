export type User = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  city: string;
  approval: string;
  verified: boolean;
  regions: string[];
  mfa_enabled: boolean;
  profile: Record<string, any>;
};
export type Listing = {
  id: string;
  reference: string;
  title: string;
  city: string;
  area: string;
  grade: string;
  curriculum: string;
  subjects: string[];
  mode: string;
  schedule: string;
  days: string[];
  fee: string;
  requirements: string;
  notes?: string;
  status: string;
  created_at: string;
  private_address?: string;
  parent_id?: string;
};
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const isForm = options.body instanceof FormData;
  const response = await fetch(`/api/v1${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(!isForm ? { "Content-Type": "application/json" } : {}),
      ...(options.method && options.method !== "GET"
        ? { "Idempotency-Key": crypto.randomUUID() }
        : {}),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : Array.isArray(data.detail)
          ? data.detail
              .map((e: any) => `${e.loc?.slice(1).join(" ")}: ${e.msg}`)
              .join("; ")
          : "Something went wrong. Please try again.",
    );
  return data;
}
export const post = <T = any>(path: string, data: unknown = {}) =>
  api<T>(path, { method: "POST", body: JSON.stringify(data) });
export const patch = <T = any>(path: string, data: unknown) =>
  api<T>(path, { method: "PATCH", body: JSON.stringify(data) });
export const staffRoles = [
  "admin",
  "coordinator",
  "manager",
  "finance",
  "verification",
];
export const opsRoles = ["admin", "coordinator", "manager"];
