import {createFetch, type FetchOptions} from "ofetch";
import type {ApiResult} from "~/types/http";
import {
    clearAdminSession,
    readAdminAccessToken,
    replaceAdminAccessToken,
} from "./useAdminAuth";

type ParamMode = "query" | "json";
type QueryParams = Record<string, unknown>;
type JsonBody = BodyInit | Record<string, any> | null | undefined;

export interface HttpRequestOptions<T> extends Omit<FetchOptions<"json">, "baseURL" | "query" | "params" | "body"> {
    method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
    payloadMode?: ParamMode;
    params?: QueryParams;
    body?: T;
}

const SUCCESS_CODE = "200";
const SUCCESS_CODE_ALTERNATE = "0";
let refreshPromise: Promise<string> | null = null;

function normalizeAuthorization(token?: string | null) {
    const rawToken = token?.trim();
    if (!rawToken) {
        return "";
    }

    if (/^bearer\s+/i.test(rawToken)) {
        return rawToken;
    }

    return `Bearer ${rawToken}`;
}

function getResponseCode(response: ApiResult<unknown>) {
    const rawCode = response.status;
    if (rawCode === null || rawCode === undefined) {
        return "";
    }

    return String(rawCode);
}

function getResponseMessage(response: ApiResult<unknown>) {
    return response.message ?? "Request failed";
}

function assertSuccessfulResponse<T>(response: ApiResult<T>): ApiResult<T> {
    const responseCode = getResponseCode(response);
    if (responseCode !== SUCCESS_CODE && responseCode !== SUCCESS_CODE_ALTERNATE) {
        throw createError({
            statusCode: Number(responseCode) || 500,
            statusMessage: getResponseMessage(response),
            data: response,
        });
    }
    return response;
}

type HttpErrorLike = {
    status?: unknown;
    statusCode?: unknown;
    statusMessage?: unknown;
    message?: unknown;
    data?: unknown;
    response?: {
        status?: unknown;
        _data?: unknown;
    };
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
    value !== null && typeof value === "object" ? value as Record<string, unknown> : null;

export const getHttpErrorStatus = (error: unknown): number | null => {
    const candidate = asRecord(error) as HttpErrorLike | null;
    if (!candidate) return null;

    const data = asRecord(candidate.data);
    const responseData = asRecord(candidate.response?._data);
    const rawStatus = candidate.statusCode
        ?? candidate.status
        ?? candidate.response?.status
        ?? data?.status
        ?? responseData?.status;
    const status = Number(rawStatus);
    return Number.isFinite(status) && status > 0 ? status : null;
};

export const getHttpErrorMessage = (error: unknown, fallback = "请求失败") => {
    const candidate = asRecord(error) as HttpErrorLike | null;
    if (!candidate) return fallback;

    const data = asRecord(candidate.data);
    const responseData = asRecord(candidate.response?._data);
    const message = responseData?.message
        ?? data?.message
        ?? candidate.statusMessage
        ?? candidate.message;
    return typeof message === "string" && message.trim() ? message : fallback;
};

export const useHttp = () => {
    const runtimeConfig = useRuntimeConfig();
    const apiBase = (runtimeConfig.public.apiBase as string) || "https://api.project.doh.ink/api";

    const http = createFetch({
        defaults: {
            baseURL: apiBase,
            headers: {
                Accept: "application/json",
            },
            credentials: "include",
        },
    });

    const refreshAdminAccessToken = (): Promise<string> => {
        if (!refreshPromise) {
            refreshPromise = (async () => {
                // 后端 /auth/refresh 从 Authorization 头或 body.accessToken 读取旧令牌；
                // 这里显式携带当前管理员令牌，换取新令牌（B-02 修复：此前既没带头也没带 body，
                // 后端只能拿到空令牌直接 401，导致续期永远失败）。
                const currentToken = readAdminAccessToken();
                const response = assertSuccessfulResponse(
                    await http<ApiResult<Record<string, unknown>>>("/auth/refresh", {
                        method: "POST",
                        headers: {
                            Accept: "application/json",
                            ...(currentToken ? { Authorization: normalizeAuthorization(currentToken) } : {}),
                        },
                        credentials: "include",
                    }),
                );
                const data = asRecord(response.data);
                const accessToken = typeof data?.accessToken === "string"
                    ? data.accessToken.trim()
                    : "";
                if (!accessToken || !replaceAdminAccessToken(accessToken)) {
                    throw new Error("刷新响应中未包含有效访问令牌");
                }
                return accessToken;
            })()
                .catch(() => {
                    clearAdminSession();
                    throw createError({
                        statusCode: 401,
                        statusMessage: "登录已过期，请重新登录",
                    });
                })
                .finally(() => {
                    refreshPromise = null;
                });
        }
        return refreshPromise;
    };

    const requestBase = async <TResponse, TPayload = Record<string, unknown>>(
        url: string,
        payload?: TPayload,
        options: HttpRequestOptions<TPayload> = {},
    ): Promise<ApiResult<TResponse>> => {
        const {payloadMode = "query", method = "GET", params, body, ...fetchOptions} = options;
        const query = payloadMode === "query"
            ? (params ?? (payload as QueryParams | undefined))
            : params;
        const requestBody = payloadMode === "json"
            ? ((body ?? payload) as JsonBody)
            : undefined;
        const requestHeaders = new Headers(fetchOptions.headers as HeadersInit | undefined);
        const hasExplicitAuthorization = requestHeaders.has("Authorization");
        const managedToken = hasExplicitAuthorization ? "" : readAdminAccessToken();
        const authorization = normalizeAuthorization(managedToken);
        if (authorization) {
            requestHeaders.set("Authorization", authorization);
        }

        const performRequest = async (headers: Headers) => {
            const response = await http<ApiResult<TResponse>>(url, {
                method,
                ...fetchOptions,
                query,
                headers,
                body: requestBody,
            });
            return assertSuccessfulResponse(response);
        };

        try {
            return await performRequest(requestHeaders);
        } catch (error) {
            // 仅当本次请求使用了托管令牌（而非调用方显式传入的 Authorization）且发生在客户端时，
            // 才尝试"换最新令牌重试 → 触发刷新"的恢复链路。
            if (getHttpErrorStatus(error) !== 401 || !managedToken || typeof window === "undefined") {
                throw error;
            }

            const latestToken = readAdminAccessToken();
            const retryToken = latestToken && latestToken !== managedToken
                ? latestToken
                : await refreshAdminAccessToken();
            const retryHeaders = new Headers(requestHeaders);
            retryHeaders.set("Authorization", normalizeAuthorization(retryToken));
            return performRequest(retryHeaders);
        }
    };

    const request = async <TResponse, TPayload = Record<string, unknown>>(
        url: string,
        payload?: TPayload,
        options: HttpRequestOptions<TPayload> = {},
    ): Promise<TResponse> => {
        const response = await requestBase<TResponse, TPayload>(url, payload, options);

        return response.data;
    };

    return {
        request,
        requestRaw: requestBase,
        get: <TResponse>(url: string, params?: QueryParams, options?: Omit<HttpRequestOptions<QueryParams>, "method" | "payloadMode" | "params" | "body">) =>
            request<TResponse>(url, params, {
                ...options,
                method: "GET",
                payloadMode: "query",
            }),
        getRaw: <TResponse>(url: string, params?: QueryParams, options?: Omit<HttpRequestOptions<QueryParams>, "method" | "payloadMode" | "params" | "body">) =>
            requestBase<TResponse>(url, params, {
                ...options,
                method: "GET",
                payloadMode: "query",
            }),
        post: <TResponse, TPayload = QueryParams>(url: string, payload?: TPayload, options?: Omit<HttpRequestOptions<TPayload>, "method">) =>
            request<TResponse, TPayload>(url, payload, {
                ...options,
                method: "POST",
            }),
        postRaw: <TResponse, TPayload = QueryParams>(url: string, payload?: TPayload, options?: Omit<HttpRequestOptions<TPayload>, "method">) =>
            requestBase<TResponse, TPayload>(url, payload, {
                ...options,
                method: "POST",
            }),
        put: <TResponse, TPayload = QueryParams>(url: string, payload?: TPayload, options?: Omit<HttpRequestOptions<TPayload>, "method">) =>
            request<TResponse, TPayload>(url, payload, {
                ...options,
                method: "PUT",
            }),
        putRaw: <TResponse, TPayload = QueryParams>(url: string, payload?: TPayload, options?: Omit<HttpRequestOptions<TPayload>, "method">) =>
            requestBase<TResponse, TPayload>(url, payload, {
                ...options,
                method: "PUT",
            }),
        patch: <TResponse, TPayload = QueryParams>(url: string, payload?: TPayload, options?: Omit<HttpRequestOptions<TPayload>, "method">) =>
            request<TResponse, TPayload>(url, payload, {
                ...options,
                method: "PATCH",
            }),
        patchRaw: <TResponse, TPayload = QueryParams>(url: string, payload?: TPayload, options?: Omit<HttpRequestOptions<TPayload>, "method">) =>
            requestBase<TResponse, TPayload>(url, payload, {
                ...options,
                method: "PATCH",
            }),
        delete: <TResponse>(url: string, params?: QueryParams, options?: Omit<HttpRequestOptions<QueryParams>, "method" | "payloadMode" | "params" | "body">) =>
            request<TResponse>(url, params, {
                ...options,
                method: "DELETE",
                payloadMode: "query",
            }),
        deleteRaw: <TResponse>(url: string, params?: QueryParams, options?: Omit<HttpRequestOptions<QueryParams>, "method" | "payloadMode" | "params" | "body">) =>
            requestBase<TResponse>(url, params, {
                ...options,
                method: "DELETE",
                payloadMode: "query",
            }),
    };
};
