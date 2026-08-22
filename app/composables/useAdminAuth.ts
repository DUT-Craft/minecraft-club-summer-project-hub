// 全局管理员会话。与项目方（useOwnerSession，按项目 + controlPassword）不同：
// 管理员用账号密码登录拿到 token，可管理全部项目 / 想法，没有单项目限制。
//
// access token 只保存在当前标签页的 sessionStorage，useHttp 按请求读取并写入 Bearer 头。
// 续期方式：useHttp 在 401 时携带当前 token 调 POST /auth/refresh 换新（后端校验
// Redis 会话白名单，登出/改密后旧 token 立即失效）；不再把 access token 写进 localStorage 或 JS Cookie。
export type AdminRole = "SUPER_ADMIN" | "PROJECT_MANAGER";

export interface AdminSession {
  token: string;
  username: string;
  role: AdminRole;
  loginAt: string;
}

const STORAGE_KEY = "global-admin-session";
const TOKEN_COOKIE = "chat_auth_token";

// 模块级 ref：SPA 客户端导航期间直接可用；SSR 时永远为 null（管理页用 onMounted 兜底，避免服务端重定向）
const pending = ref<AdminSession | null>(null);

const isClient = () => typeof window !== "undefined";
const isAdminRole = (value: unknown): value is AdminRole =>
  value === "SUPER_ADMIN" || value === "PROJECT_MANAGER";

const normalizeSession = (value: unknown): AdminSession | null => {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.token !== "string"
    || !record.token.trim()
    || typeof record.username !== "string"
    || typeof record.loginAt !== "string"
    || !isAdminRole(record.role)
  ) {
    return null;
  }
  return {
    token: record.token,
    username: record.username,
    role: record.role,
    loginAt: record.loginAt,
  };
};

const readStoredSession = (): AdminSession | null => {
  if (!isClient()) return null;
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const session = normalizeSession(JSON.parse(raw));
    if (!session) sessionStorage.removeItem(STORAGE_KEY);
    return session;
  } catch {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
};

const persistSession = (session: AdminSession) => {
  pending.value = session;
  if (isClient()) {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }
};

export const replaceAdminAccessToken = (token: string): boolean => {
  const normalizedToken = token.trim();
  const current = pending.value ?? readStoredSession();
  if (!normalizedToken || !current) return false;

  persistSession({ ...current, token: normalizedToken });
  return true;
};

export const clearAdminSession = () => {
  pending.value = null;
  if (isClient()) {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  }
};

export const readAdminAccessToken = (): string => {
  if (!pending.value) {
    pending.value = readStoredSession();
  }
  return pending.value?.token?.trim() ?? "";
};

export const useAdminAuth = () => {
  // 清理旧版本写入的 JS Cookie；新的 access token 不再进入 Cookie。
  const legacyTokenCookie = useCookie<string | null>(TOKEN_COOKIE, { path: "/" });

  const write = (session: AdminSession) => {
    persistSession(session);
    legacyTokenCookie.value = null;
  };

  const read = (): AdminSession | null => {
    if (pending.value) {
      return pending.value;
    }
    const stored = readStoredSession();
    if (stored) {
      persistSession(stored);
      legacyTokenCookie.value = null;
      return stored;
    }
    return null;
  };

  const clear = () => {
    clearAdminSession();
    legacyTokenCookie.value = null;
  };

  return { write, read, clear };
};
