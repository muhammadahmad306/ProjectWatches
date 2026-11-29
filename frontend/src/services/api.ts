import { createApi } from "@reduxjs/toolkit/query/react";
import { createSlice } from "@reduxjs/toolkit";
let token: string | undefined;
let refreshing: Promise<boolean> | undefined;
const getCsrf = () =>
  document.cookie
    .split("; ")
    .find((c) => c.startsWith("chronolux_csrf="))
    ?.split("=")[1] ?? sessionStorage.getItem("chronolux.csrf");
export const authSlice = createSlice({
  name: "auth",
  initialState: { user: null as any, ready: false },
  reducers: {
    signedIn(state, action) {
      state.user = action.payload;
      state.ready = true;
    },
    signedOut(state) {
      state.user = null;
      state.ready = true;
    },
  },
});
let sessionChanged: (user: any) => void = () => {};
export function onSessionChanged(fn: (user: any) => void) {
  sessionChanged = fn;
}
export function acceptSession(data: any) {
  token = data.accessToken;
  sessionStorage.setItem("chronolux.csrf", data.csrfToken);
  sessionChanged(data.user);
}
export async function restore() {
  return navigator.locks
    ? navigator.locks.request("chronolux-refresh", restoreSession)
    : restoreSession();
}
async function restoreSession() {
  if (!getCsrf()) {
    sessionChanged(null);
    return false;
  }
  try {
    const res = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": getCsrf()!,
      },
    });
    if (!res.ok) throw new Error();
    acceptSession((await res.json()).data);
    return true;
  } catch {
    token = undefined;
    sessionStorage.removeItem("chronolux.csrf");
    sessionChanged(null);
    return false;
  }
}
export async function request(
  path: string,
  method = "GET",
  body?: unknown,
  extra: Record<string, string> = {},
  retry = true,
): Promise<any> {
  const res = await fetch(`/api/v1${path}`, {
    method,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "X-CSRF-Token": getCsrf() ?? "",
      ...extra,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 401 && retry && !path.startsWith("/auth/")) {
    refreshing ??= restore().finally(() => {
      refreshing = undefined;
    });
    if (await refreshing) return request(path, method, body, extra, false);
  }
  const json = await res.json();
  if (!res.ok) throw json.error ?? { message: "Request failed" };
  return json;
}
export async function logout() {
  await request("/auth/logout", "POST");
  token = undefined;
  sessionStorage.removeItem("chronolux.csrf");
  sessionChanged(null);
}
export const api = createApi({
  reducerPath: "api",
  baseQuery: async (arg: {
    path: string;
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  }) => {
    try {
      return {
        data: await request(arg.path, arg.method, arg.body, arg.headers),
      };
    } catch (error) {
      return { error };
    }
  },
  tagTypes: ["Data"],
  endpoints: (builder) => ({
    get: builder.query<any, string>({
      query: (path) => ({ path }),
      providesTags: ["Data"],
    }),
    send: builder.mutation<
      any,
      {
        path: string;
        method?: string;
        body?: unknown;
        headers?: Record<string, string>;
      }
    >({
      query: (arg) => ({ ...arg, method: arg.method ?? "POST" }),
      invalidatesTags: ["Data"],
    }),
  }),
});
export const { useGetQuery, useSendMutation } = api;

export async function uploadMedia(file: File) {
  if (file.size > 5 * 1024 * 1024)
    throw { message: "Images must be at most 5 MB" };
  const response = await fetch("/api/v1/admin/media", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": file.type, Authorization: `Bearer ${token}` },
    body: file,
  });
  const result = await response.json();
  if (!response.ok) throw result.error;
  return result.data;
}
