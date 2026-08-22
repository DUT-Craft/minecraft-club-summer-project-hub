import type {
  Idea,
  Project,
  ProjectComment,
  ProjectUpdate,
  ProjectUpdatePayload,
  ReviewStatus,
  SubmitCommentPayload,
  SubmitIdeaPayload,
  SubmitJoinPayload,
  SubmitProjectPayload,
  UpdateProjectPayload,
} from "~/types/projectHub";
import type { AdminRole } from "~/composables/useAdminAuth";
import { getHttpErrorStatus, type HttpRequestOptions } from "~/composables/useHttp";

const PAGED_LIST_SIZE = 100;
const MAX_PAGED_REQUESTS = 1000;
type HttpGetOptions = Omit<HttpRequestOptions<Record<string, unknown>>, "method" | "payloadMode" | "params" | "body">;

const normalizeAdminRole = (value: unknown): AdminRole | null => {
  if (typeof value !== "string") return null;
  const role = value.trim().toUpperCase().replace(/^ROLE_/, "");
  if (role === "SUPER_ADMIN" || role === "ADMIN") return "SUPER_ADMIN";
  if (role === "PROJECT_MANAGER") return "PROJECT_MANAGER";
  return null;
};

const resolveAdminRole = (profile: { role?: unknown; authorities?: unknown }): AdminRole | null => {
  const explicitRole = normalizeAdminRole(profile.role);
  if (explicitRole) return explicitRole;

  if (!Array.isArray(profile.authorities)) return null;
  for (const authority of profile.authorities) {
    const role = normalizeAdminRole(authority);
    if (role) return role;
  }
  return null;
};

const expectArray = <T>(value: unknown, label: string): T[] => {
  if (!Array.isArray(value)) {
    throw new Error(`${label}响应格式错误：应返回数组`);
  }
  return value as T[];
};

const optionalArray = <T>(value: unknown, label: string): T[] => {
  if (value === null || value === undefined) return [];
  return expectArray<T>(value, label);
};

// 管理员分页接口的 data 被 SpringDoc 泛型擦除为空 object，实际可能是：
// ① 分页包装 { list: T[], total, page, size }；② 裸数组 T[]；③ 带其它键的对象。
// 这里兼容解析，取 list / records / items / data 中第一个数组，否则直接当数组。
const extractList = <T>(value: unknown): T[] => {
  if (Array.isArray(value)) {
    return value as T[];
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["list", "records", "items", "data", "content"]) {
      if (Array.isArray(record[key])) {
        return record[key] as T[];
      }
    }
  }
  throw new Error("分页接口响应格式错误：未找到数据列表");
};

interface PageEnvelope<T> {
  items: T[];
  paged: boolean;
  total?: number;
  totalPages?: number;
}

const optionalNonNegativeNumber = (value: unknown): number | undefined => {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

const extractPage = <T>(value: unknown): PageEnvelope<T> => {
  if (Array.isArray(value)) {
    return { items: value as T[], paged: false };
  }
  const record = value && typeof value === "object" ? value as Record<string, unknown> : null;
  if (!record) {
    throw new Error("分页接口响应格式错误：未找到分页数据");
  }
  return {
    items: extractList<T>(record),
    paged: true,
    total: optionalNonNegativeNumber(record.totalElements ?? record.total),
    totalPages: optionalNonNegativeNumber(record.totalPages),
  };
};

const normalizeProject = (project: Project): Project => ({
  ...project,
  status: normalizeProjectStatus(project.status || project.projectStatus),
  progress: Number.isFinite(Number(project.progress)) ? Math.min(100, Math.max(0, Number(project.progress))) : 0,
  ownerMinecraftId: project.ownerMinecraftId || project.submitterMinecraftId,
});

const normalizeProjectStatus = (status?: string): string => {
  const value = (status || "PREPARING").toUpperCase();
  return value === "APPROVED" ? "PREPARING" : value;
};

const extractFileUrl = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") {
    throw new Error("上传响应格式错误：未包含文件地址");
  }
  const record = value as Record<string, unknown>;
  for (const key of ["url", "link", "path", "fileUrl", "downloadUrl", "data"]) {
    const picked = record[key];
    if (typeof picked === "string") return picked;
  }
  throw new Error("上传响应格式错误：未包含文件地址");
};

const normalizeIdea = (idea: Idea): Idea => ({
  ...idea,
  nickname: idea.nickname || idea.submitterName || "匿名同学",
});

const SUPPORTED_IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp"]);
const SUPPORTED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp", "image/bmp", "image/x-bmp", "image/x-ms-bmp"]);

export const assertSupportedImage = (file: File) => {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = file.type.toLowerCase();
  if (!SUPPORTED_IMAGE_EXTENSIONS.has(extension) || !SUPPORTED_IMAGE_MIMES.has(mime)) {
    throw new Error("仅支持 JPG、PNG、GIF、WebP 或 BMP 图片，不支持 SVG");
  }
};

// openapi.json 中 /api/project/object-items 与 /api/project/minds 的原始实体字段名
// 与前端 Project / Idea 类型不一致，这里做一次映射
const toNumericId = (value: string | number): number => {
  const id = typeof value === "number" ? value : Number(value.trim());
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("项目 ID 必须为正整数");
  }
  return id;
};

const toNumericIds = (values: (string | number)[]): number[] => values.map(toNumericId);

interface ObjectItemNeedMember {
  skill?: string;
  number?: number;
  context?: string;
}

interface ObjectItemTagResponse {
  name?: string;
}

interface ObjectItemResponse {
  id?: number | string;
  title?: string;
  type?: string;
  introduction?: string;
  description?: string;
  status?: string;
  leader?: string;
  leaderMcId?: string;
  needMembers?: ObjectItemNeedMember[];
  tags?: Array<string | ObjectItemTagResponse>;
  contactInformation?: string;
  createTime?: string;
  updateTime?: string;
  coverImageUrl?: string;
  progress?: number;
  ownerId?: number;
  hasControlPassword?: boolean;
}

interface MindResponse {
  id?: number | string;
  title?: string;
  nickName?: string;
  content?: string;
  mcId?: string;
  status?: string;
  createTime?: string;
  updateTime?: string;
  trackingToken?: string;
}

// 项目详情页子资源（项目动态 / 项目评论 / 加入申请）的原始实体字段名。
// 对应 openapi.json 中的 /api/project/object-items/{id}/updates|comments|join-applications。
interface ObjectItemUpdateResponse {
  id?: number | string;
  objectItemId?: number | string;
  title?: string;
  content?: string;
  imageUrl?: string;
  status?: string;
  createTime?: string;
  updateTime?: string;
}

interface ObjectItemCommentResponse {
  id?: number | string;
  objectItemId?: number | string;
  nickName?: string;
  content?: string;
  status?: string;
  createTime?: string;
  updateTime?: string;
}

export interface JoinApplicationResponse {
  id?: number | string;
  objectItemId?: number | string;
  nickName?: string;
  mcId?: string;
  contact?: string;
  reason?: string;
  skill?: string;
  status?: string;
  rejectReason?: string;
  createTime?: string;
  updateTime?: string;
  trackingToken?: string;
}

// 后端英文枚举（PENDING/APPROVED/REJECTED/...）→ 前端 ReviewStatus 联合，供管理端按真实状态展示
const mapReviewStatus = (status?: string): ReviewStatus => {
  switch ((status || "").toUpperCase()) {
    case "PENDING":
      return "pending";
    case "REJECTED":
      return "rejected";
    case "ACCEPTED":
      return "accepted";
    case "CONTACTED":
      return "contacted";
    case "DELETED":
      return "deleted";
    case "APPROVED":
    case "PREPARING":
    case "RECRUITING":
    case "IN_PROGRESS":
    case "PAUSED":
      return "approved";
    default:
      return "pending";
  }
};

const normalizeTags = (tags?: Array<string | ObjectItemTagResponse>): string[] | undefined => {
  if (!tags) return undefined;
  const normalized = tags
    .map((tag) => typeof tag === "string" ? tag : tag.name)
    .map((tag) => tag?.trim())
    .filter((tag): tag is string => Boolean(tag));
  return [...new Set(normalized)];
};

const mapObjectItemToProject = (item: ObjectItemResponse): Project => ({
  id: String(item.id ?? ""),
  title: item.title ?? "",
  type: item.type ?? "",
  summary: item.introduction,
  description: item.description ?? "",
  status: normalizeProjectStatus(item.status),
  projectStatus: normalizeProjectStatus(item.status),
  ownerName: item.leader ?? "",
  ownerMinecraftId: item.leaderMcId,
  skills: normalizeTags(item.tags),
  publicContact: item.contactInformation,
  coverImageUrl: item.coverImageUrl,
  progress: Number(item.progress ?? 0),
  recruitmentNeeds: optionalArray<ObjectItemNeedMember>(item.needMembers, "项目招募需求")
    .map((need) => ({
    skill: need.skill ?? "",
    count: need.number ?? 0,
    work: need.context ?? "",
  })),
  reviewStatus: mapReviewStatus(item.status),
  createdAt: item.createTime ?? "",
  updatedAt: item.updateTime,
});

const mapMindToIdea = (mind: MindResponse): Idea => ({
  id: String(mind.id ?? ""),
  title: mind.title ?? "",
  content: mind.content ?? "",
  nickname: mind.nickName,
  submitterName: mind.nickName,
  minecraftId: mind.mcId,
  reviewStatus: mapReviewStatus(mind.status),
  createdAt: mind.createTime ?? "",
  trackingToken: mind.trackingToken,
});

const mapObjectItemUpdateToProjectUpdate = (item: ObjectItemUpdateResponse): ProjectUpdate => ({
  id: String(item.id ?? ""),
  projectId: String(item.objectItemId ?? ""),
  title: item.title ?? "",
  content: item.content ?? "",
  imageUrl: item.imageUrl,
  reviewStatus: mapReviewStatus(item.status),
  createdAt: item.createTime ?? "",
});

const mapObjectItemCommentToProjectComment = (item: ObjectItemCommentResponse): ProjectComment => ({
  id: String(item.id ?? ""),
  projectId: String(item.objectItemId ?? ""),
  nickname: item.nickName ?? "",
  content: item.content ?? "",
  reviewStatus: mapReviewStatus(item.status),
  createdAt: item.createTime ?? "",
  updatedAt: item.updateTime,
});

export const useProjectHubApi = () => {
  const runtimeConfig = useRuntimeConfig();
  const baseURL = (runtimeConfig.public.apiBase as string) || "/api";
  const apiOrigin = (() => {
    try {
      return new URL(baseURL).origin;
    } catch {
      return "";
    }
  })();

  const normalizeAssetUrl = (value?: string): string | undefined => {
    if (!value) return undefined;
    try {
      const parsed = apiOrigin ? new URL(value, apiOrigin) : new URL(value);
      if (["localhost", "127.0.0.1", "0.0.0.0"].includes(parsed.hostname)) {
        const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
        return apiOrigin ? `${apiOrigin}${path}` : path;
      }
      return parsed.toString();
    } catch {
      return value;
    }
  };

  const normalizeApiProject = (project: Project): Project => ({
    ...normalizeProject(project),
    coverImageUrl: normalizeAssetUrl(project.coverImageUrl),
  });

  const normalizeApiUpdate = (update: ProjectUpdate): ProjectUpdate => ({
    ...update,
    imageUrl: normalizeAssetUrl(update.imageUrl),
  });

  // openapi 接口通过统一 http 客户端调用（useHttp，baseURL 已含 /api）
  // httpDelete 走 query；httpRequest 用于 DELETE /files 这类需要请求体的特殊场景。
  const { get, post, put, patch, delete: httpDelete, request: httpRequest } = useHttp();
  const fetchAllPages = async <T>(
    url: string,
    params: Record<string, unknown> | undefined,
    label: string,
    options?: HttpGetOptions,
  ): Promise<T[]> => {
    const items: T[] = [];
    for (let page = 0; page < MAX_PAGED_REQUESTS; page += 1) {
      const value = await get<unknown>(
        url,
        { ...params, page, size: PAGED_LIST_SIZE },
        options,
      );
      const envelope = extractPage<T>(value);
      items.push(...envelope.items);

      if (!envelope.paged || envelope.items.length === 0) return items;
      if (envelope.total !== undefined && items.length >= envelope.total) {
        return items.slice(0, envelope.total);
      }
      if (envelope.totalPages !== undefined && page + 1 >= envelope.totalPages) return items;
      if (envelope.items.length < PAGED_LIST_SIZE) return items;
    }
    throw new Error(`${label}分页数量异常，请缩小查询范围`);
  };
  const projectPasswordOptions = (controlPassword: string) => ({
    headers: { "X-Project-Control-Password": controlPassword },
  });
  const trackingTokenOptions = (trackingToken: string) => ({
    headers: { "X-Submission-Tracking-Token": trackingToken },
  });

  // 首页公开展示与项目广场共用完整公开项目集合。
  const loadPublicProjects = async (): Promise<Project[]> => {
    return loadPublicProjectCatalog();
  };

  // 想法墙 / 首页公开展示：GET /api/project/minds?status=APPROVED（openapi.json）
  // 接口已按 APPROVED 过滤；走统一 http 客户端（useHttp）拉取 ApiResult<MindVO[]> 并解包，
  // 与 loadApprovedIdeaCount / loadPublicProjectCatalog 等公开查询保持同一调用口径。
  // 这里再按创建时间倒序，方便页面直接渲染。
  const loadPublicIdeas = async (): Promise<Idea[]> => {
    const minds = await fetchAllPages<MindResponse>("/project/minds", { status: "APPROVED" }, "想法列表");
    return minds
      .map(mapMindToIdea)
      .map(normalizeIdea)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  };

  // 项目广场（mall 页）数据源：GET /api/project/object-items?status=...
  // 接口仅支持单个 status，并行请求各公开状态后合并；
  // 公开状态 = PREPARING（筹备中）+ RECRUITING（招募中）+ IN_PROGRESS（制作中）+ PAUSED（暂缓）。
  // APPROVED 是旧数据的审核态，暂时一并查询并在映射层显示为 PREPARING。
  const loadPublicProjectCatalog = async (): Promise<Project[]> => {
    const publicStatuses = ["PREPARING", "RECRUITING", "IN_PROGRESS", "PAUSED", "APPROVED"] as const;
    const items = await fetchAllPages<ObjectItemResponse>(
      "/project/object-items",
      { statuses: publicStatuses },
      "项目列表",
    );
    const seen = new Set<string>();
    return items
      .filter((item) => {
        const id = String(item.id ?? "");
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map(mapObjectItemToProject)
      .map(normalizeApiProject);
  };

  // 公开总数专用接口（openapi.json）：
  // - 制作中项目总数：GET /api/project/object-items/count/in-progress
  // - 审核通过想法总数：GET /api/project/minds/count/approved
  // count 接口的 data 在 openapi 中是泛型 object，真实结构未声明，
  // 这里兼容数字直接返回 / { count } / { total } 等常见形态，异常格式直接报错。
  const pickCount = (value: unknown): number => {
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === "string") {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      for (const key of ["count", "total", "value", "number", "num"] as const) {
        const picked = record[key];
        if (typeof picked === "number") {
          return picked;
        }
        if (typeof picked === "string") {
          const parsed = Number(picked);
          if (Number.isFinite(parsed)) {
            return parsed;
          }
        }
      }
    }
    throw new Error("统计接口响应格式错误：未找到有效数字");
  };

  const loadApprovedIdeaCount = async (): Promise<number> => {
    const data = await get<unknown>("/project/minds/count/approved");
    return pickCount(data);
  };

  // 项目详情页（project[id].vue）数据源：
  // - 单个项目：GET /api/project/object-items/{id}（openapi.json 已提供）
  // - 项目动态：GET /api/project/object-items/{id}/updates?status=APPROVED（openapi.json）
  // - 项目评论：GET /api/project/object-items/{id}/comments?status=APPROVED（openapi.json）
  const loadProjectById = async (id: string | number): Promise<Project | null> => {
    try {
      const item = await get<ObjectItemResponse>(`/project/object-items/${id}`);
      return normalizeApiProject(mapObjectItemToProject(item));
    } catch (error) {
      if (getHttpErrorStatus(error) === 404) return null;
      throw error;
    }
  };

  const loadProjectUpdates = async (projectId: string | number): Promise<ProjectUpdate[]> => {
    const items = await fetchAllPages<ObjectItemUpdateResponse>(
      `/project/object-items/${projectId}/updates`,
      { status: "APPROVED" },
      "项目动态列表",
    );
    return items
      .map(mapObjectItemUpdateToProjectUpdate)
      .map(normalizeApiUpdate)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  };

  const loadProjectComments = async (projectId: string | number): Promise<ProjectComment[]> => {
    const items = await fetchAllPages<ObjectItemCommentResponse>(
      `/project/object-items/${projectId}/comments`,
      { status: "APPROVED" },
      "项目评论列表",
    );
    return items
      .map(mapObjectItemCommentToProjectComment)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  };

  return {
    loadPublicProjects,
    loadPublicIdeas,
    loadPublicProjectCatalog,
    loadApprovedIdeaCount,
    loadProjectById,
    loadProjectUpdates,
    loadProjectComments,
    // 投稿页：POST /api/project/object-items（ObjectItemSaveRequest）
    // 前端表单字段映射到接口字段：ownerName→leader、ownerMinecraftId→leaderMcId、
    // publicContact→contactInformation、ownerPassword→controlPassword、
    // recruitmentNeeds→needMembers（count→number、work→context）。
    // 新投稿固定 status = PENDING，由后端审核流程推进，不信任客户端传入的 status。
    submitProject: async (body: SubmitProjectPayload): Promise<Project> => {
      const item = await post<ObjectItemResponse>("/project/object-items", {
        title: body.title,
        type: body.type,
        introduction: body.introduction,
        description: body.description,
        status: "PENDING",
        leader: body.ownerName,
        leaderMcId: body.ownerMinecraftId,
        contactInformation: body.publicContact,
        controlPassword: body.ownerPassword,
        needMembers: (body.recruitmentNeeds ?? []).map((need) => ({
          skill: need.skill,
          number: need.count,
          context: need.work,
        })),
        tags: body.tags ?? [],
        progress: body.progress ?? 0,
      }, { payloadMode: "json" });

      return normalizeApiProject(mapObjectItemToProject(item));
    },
    // 投稿页：POST /api/project/minds（MindSaveRequest）
    // 前端表单字段映射：nickname→nickName、minecraftId→mcId；新投稿固定 status = PENDING。
    submitIdea: async (body: SubmitIdeaPayload): Promise<Idea> => {
      const mind = await post<MindResponse>("/project/minds", {
        title: body.title,
        content: body.content,
        nickName: body.nickname,
        mcId: body.minecraftId,
        status: "PENDING",
      }, { payloadMode: "json" });

      return normalizeIdea(mapMindToIdea(mind));
    },
    loadTrackedIdea: async (id: string | number, trackingToken: string): Promise<Idea> => {
      const mind = await get<MindResponse>(
        `/project/minds/${id}/status`,
        undefined,
        trackingTokenOptions(trackingToken),
      );
      return normalizeIdea(mapMindToIdea(mind));
    },
    // 项目详情页：POST /api/project/object-items/{id}/join-applications（openapi.json）
    // 请求体仅含 nickName / mcId / contact / reason；objectItemId 取自路径 id；
    // status 由后端固定为 PENDING，不传。
    submitJoin: async (body: SubmitJoinPayload): Promise<JoinApplicationResponse> => {
      const response = await post<JoinApplicationResponse>(
        `/project/object-items/${body.projectId}/join-applications`,
        {
          nickName: body.nickname,
          mcId: body.minecraftId,
          contact: body.contact,
          reason: body.reason,
          skill: body.skill,
        },
        { payloadMode: "json" },
      );
      return response;
    },
    loadTrackedJoinApplication: async (
      projectId: string | number,
      applicationId: string | number,
      trackingToken: string,
    ): Promise<JoinApplicationResponse> => {
      return get<JoinApplicationResponse>(
        `/project/object-items/${projectId}/join-applications/${applicationId}/status`,
        undefined,
        trackingTokenOptions(trackingToken),
      );
    },
    // 项目详情页：POST /api/project/object-items/{id}/comments（openapi.json）
    // 请求体仅含 nickName / content；objectItemId 取自路径 id；
    // status 由后端固定为 PENDING，审核通过后才会在公开列表展示，因此请求体不传 status。
    submitComment: async (body: SubmitCommentPayload): Promise<ProjectComment> => {
      const item = await post<ObjectItemCommentResponse>(
        `/project/object-items/${body.projectId}/comments`,
        {
          nickName: body.nickname,
          content: body.content,
        },
        { payloadMode: "json" },
      );

      return mapObjectItemCommentToProjectComment(item);
    },
    // 项目方登录（openapi.json）：POST /api/admin/project/object-items/{id}/verify
    // 传入项目 ID（路径）+ 控制密码（请求体 controlPassword），校验通过后返回项目详情。
    // 与普通用户登录不同：项目方没有 token，后续所有 /api/admin/project/... 操作都要求每次请求
    // 带上 controlPassword，所以前端需要在会话里留存 controlPassword 明文（见 useOwnerSession）。
    verifyProjectOwner: async (projectId: string | number, controlPassword: string): Promise<Project> => {
      const item = await post<ObjectItemResponse>(
        `/admin/project/object-items/${projectId}/verify`,
        { controlPassword },
        { payloadMode: "json" },
      );

      return normalizeApiProject(mapObjectItemToProject(item));
    },
    // 项目方编辑项目信息：PUT /api/admin/project/object-items/{id}（openapi.json）
    // 与公开 POST 投稿不同，管理端更新请求体额外携带 controlPassword 做身份校验；
    // 字段映射沿用 submitProject 的口径（ownerName→leader 等）。
    // 不传 controlPassword 以外的敏感字段；status 仅在 4 个运营状态间切换。
    updateProject: async (
      projectId: string | number,
      controlPassword: string,
      body: UpdateProjectPayload,
    ): Promise<Project> => {
      const item = await put<ObjectItemResponse>(
        `/admin/project/object-items/${projectId}`,
        {
          controlPassword,
          title: body.title,
          type: body.type,
          introduction: body.introduction,
          description: body.description,
          status: body.status,
          leader: body.ownerName,
          leaderMcId: body.ownerMinecraftId,
          contactInformation: body.publicContact,
          needMembers: body.recruitmentNeeds?.map((need) => ({
            skill: need.skill,
            number: need.count,
            context: need.work,
          })),
          tags: body.tags,
          coverImageUrl: body.coverImageUrl,
          progress: body.progress,
        },
        { payloadMode: "json" },
      );

      return normalizeApiProject(mapObjectItemToProject(item));
    },
    // 项目方修改管理密码：PATCH /api/admin/project/object-items/{id}/password（openapi.json）
    // 校验当前 controlPassword 通过后替换为 newControlPassword；前端需同步更新会话里的明文密码。
    changeControlPassword: async (
      projectId: string | number,
      controlPassword: string,
      newControlPassword: string,
    ): Promise<void> => {
      await patch(
        `/admin/project/object-items/${projectId}/password`,
        { controlPassword, newControlPassword },
        { payloadMode: "json" },
      );
    },
    // 项目方查看加入申请列表：GET /api/admin/project/object-items/{id}/join-applications
    // 控制密码放在专用请求头，避免进入浏览器历史、代理日志和访问日志；status 仍走 query。
    loadJoinApplications: async (
      projectId: string | number,
      controlPassword: string,
      status?: string,
    ): Promise<JoinApplicationResponse[]> => {
      const items = await fetchAllPages<JoinApplicationResponse>(
        `/admin/project/object-items/${projectId}/join-applications`,
        status ? { status } : undefined,
        "加入申请列表",
        projectPasswordOptions(controlPassword),
      );
      return items;
    },
    // 项目方同意加入申请：POST .../join-applications/{applicationId}/accept（openapi.json）
    // controlPassword 走请求体（与 accept/reject 两个接口的 openapi 定义一致）。
    acceptJoinApplication: async (
      projectId: string | number,
      applicationId: string | number,
      controlPassword: string,
    ): Promise<void> => {
      await post(
        `/admin/project/object-items/${projectId}/join-applications/${applicationId}/accept`,
        { controlPassword },
        { payloadMode: "json" },
      );
    },
    // 项目方拒绝加入申请：POST .../join-applications/{applicationId}/reject（openapi.json）
    rejectJoinApplication: async (
      projectId: string | number,
      applicationId: string | number,
      controlPassword: string,
      rejectReason?: string,
    ): Promise<void> => {
      await post(
        `/admin/project/object-items/${projectId}/join-applications/${applicationId}/reject`,
        { controlPassword, rejectReason },
        { payloadMode: "json" },
      );
    },
    loadJoinApplicationsGlobalAdmin: async (
      projectId: string | number,
      status?: string,
    ): Promise<JoinApplicationResponse[]> => {
      return fetchAllPages<JoinApplicationResponse>(
        `/admin/object-items/${projectId}/join-applications`,
        status ? { status } : undefined,
        "管理员加入申请列表",
      );
    },
    acceptJoinApplicationGlobalAdmin: async (
      projectId: string | number,
      applicationId: string | number,
    ): Promise<void> => {
      await post(`/admin/object-items/${projectId}/join-applications/${applicationId}/accept`);
    },
    rejectJoinApplicationGlobalAdmin: async (
      projectId: string | number,
      applicationId: string | number,
      rejectReason?: string,
    ): Promise<void> => {
      await post(
        `/admin/object-items/${projectId}/join-applications/${applicationId}/reject`,
        { rejectReason },
        { payloadMode: "json" },
      );
    },
    // 项目方软删除项目：DELETE /api/admin/project/object-items/{id}（openapi.json）
    // 注意此接口的 controlPassword 走请求体（与 verify/update 一致），不是 query，
    // 因此不能用走 query 的 httpDelete，改用 httpRequest 显式指定 method=DELETE + json body。
    deleteProject: async (projectId: string | number, controlPassword: string): Promise<void> => {
      await httpRequest<void>(
        `/admin/project/object-items/${projectId}`,
        { controlPassword },
        { method: "DELETE", payloadMode: "json" },
      );
    },
    // 项目方查看全状态动态列表：GET /api/admin/project/object-items/{id}/updates（openapi.json）
    // 含 PENDING，供项目方管理（编辑 / 删除待审动态）。密码走请求头，status 走 query。
    loadProjectUpdatesAdmin: async (
      projectId: string | number,
      controlPassword: string,
      status?: string,
    ): Promise<ProjectUpdate[]> => {
      const items = await fetchAllPages<ObjectItemUpdateResponse>(
        `/admin/project/object-items/${projectId}/updates`,
        status ? { status } : undefined,
        "项目方动态列表",
        projectPasswordOptions(controlPassword),
      );
      return items
        .map(mapObjectItemUpdateToProjectUpdate)
        .map(normalizeApiUpdate)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
    // 项目方发布动态：POST /api/admin/project/object-items/{id}/updates（openapi.json）
    // 项目方已通过 controlPassword 身份校验，发布状态由后端固定为 APPROVED。
    createProjectUpdate: async (
      projectId: string | number,
      controlPassword: string,
      body: ProjectUpdatePayload,
    ): Promise<ProjectUpdate> => {
      const item = await post<ObjectItemUpdateResponse>(
        `/admin/project/object-items/${projectId}/updates`,
        {
          controlPassword,
          title: body.title,
          content: body.content,
          imageUrl: body.imageUrl,
        },
        { payloadMode: "json" },
      );
      return normalizeApiUpdate(mapObjectItemUpdateToProjectUpdate(item));
    },
    // 项目方修改动态：PUT /api/admin/project/object-items/{id}/updates/{updateId}（openapi.json）
    // 空值字段表示不修改；编辑表单不传 status，避免误改可见性。
    updateProjectUpdate: async (
      projectId: string | number,
      updateId: string | number,
      controlPassword: string,
      body: ProjectUpdatePayload,
    ): Promise<ProjectUpdate> => {
      const item = await put<ObjectItemUpdateResponse>(
        `/admin/project/object-items/${projectId}/updates/${updateId}`,
        {
          controlPassword,
          title: body.title,
          content: body.content,
          imageUrl: body.imageUrl,
        },
        { payloadMode: "json" },
      );
      return normalizeApiUpdate(mapObjectItemUpdateToProjectUpdate(item));
    },
    // 项目方删除动态：DELETE /api/admin/project/object-items/{id}/updates/{updateId}（openapi.json）
    // 控制密码走专用请求头，避免出现在 URL 中。
    deleteProjectUpdate: async (
      projectId: string | number,
      updateId: string | number,
      controlPassword: string,
    ): Promise<void> => {
      await httpDelete(
        `/admin/project/object-items/${projectId}/updates/${updateId}`,
        undefined,
        projectPasswordOptions(controlPassword),
      );
    },
    loadProjectUpdatesGlobalAdmin: async (
      projectId: string | number,
      status?: string,
    ): Promise<ProjectUpdate[]> => {
      const items = await fetchAllPages<ObjectItemUpdateResponse>(
        `/admin/object-items/${projectId}/updates`,
        status ? { status } : undefined,
        "管理员动态列表",
      );
      return items
        .map(mapObjectItemUpdateToProjectUpdate)
        .map(normalizeApiUpdate)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
    createProjectUpdateGlobalAdmin: async (
      projectId: string | number,
      body: ProjectUpdatePayload,
    ): Promise<ProjectUpdate> => {
      const item = await post<ObjectItemUpdateResponse>(
        `/admin/object-items/${projectId}/updates`,
        {
          title: body.title,
          content: body.content,
          imageUrl: body.imageUrl,
        },
        { payloadMode: "json" },
      );
      return normalizeApiUpdate(mapObjectItemUpdateToProjectUpdate(item));
    },
    updateProjectUpdateGlobalAdmin: async (
      projectId: string | number,
      updateId: string | number,
      body: ProjectUpdatePayload,
    ): Promise<ProjectUpdate> => {
      const item = await put<ObjectItemUpdateResponse>(
        `/admin/object-items/${projectId}/updates/${updateId}`,
        {
          title: body.title,
          content: body.content,
          imageUrl: body.imageUrl,
        },
        { payloadMode: "json" },
      );
      return normalizeApiUpdate(mapObjectItemUpdateToProjectUpdate(item));
    },
    deleteProjectUpdateGlobalAdmin: async (
      projectId: string | number,
      updateId: string | number,
    ): Promise<void> => {
      await httpDelete(`/admin/object-items/${projectId}/updates/${updateId}`);
    },
    // 项目方查看全状态评论列表：GET /api/admin/project/object-items/{id}/comments（openapi.json）
    // 含 PENDING，供项目方审核。密码走请求头，status 走 query。
    loadProjectCommentsAdmin: async (
      projectId: string | number,
      controlPassword: string,
      status?: string,
    ): Promise<ProjectComment[]> => {
      const items = await fetchAllPages<ObjectItemCommentResponse>(
        `/admin/project/object-items/${projectId}/comments`,
        status ? { status } : undefined,
        "项目评论列表",
        projectPasswordOptions(controlPassword),
      );
      return items
        .map(mapObjectItemCommentToProjectComment)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
    // 项目方审核评论：PATCH /api/admin/project/object-items/{id}/comments/{commentId}/status（openapi.json）
    // 把 PENDING 评论置为 APPROVED（公开）/ REJECTED / DELETED。controlPassword + status 走请求体。
    moderateProjectComment: async (
      projectId: string | number,
      commentId: string | number,
      controlPassword: string,
      status: string,
    ): Promise<void> => {
      await patch(
        `/admin/project/object-items/${projectId}/comments/${commentId}/status`,
        { controlPassword, status },
        { payloadMode: "json" },
      );
    },
    loadProjectCommentsGlobalAdmin: async (
      projectId: string | number,
      status?: string,
    ): Promise<ProjectComment[]> => {
      const items = await fetchAllPages<ObjectItemCommentResponse>(
        `/admin/object-items/${projectId}/comments`,
        status ? { status } : undefined,
        "管理员项目评论列表",
      );
      return items
        .map(mapObjectItemCommentToProjectComment)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
    uploadProjectImage: async (
      projectId: string | number,
      controlPassword: string,
      file: File,
    ): Promise<string> => {
      assertSupportedImage(file);
      const formData = new FormData();
      formData.append("file", file);
      const result = await post<unknown, FormData>(
        `/admin/project/object-items/${projectId}/images`,
        formData,
        { payloadMode: "json", ...projectPasswordOptions(controlPassword) },
      );
      return extractFileUrl(result);
    },
    uploadProjectImageAdmin: async (projectId: string | number, file: File): Promise<string> => {
      assertSupportedImage(file);
      const formData = new FormData();
      formData.append("file", file);
      const result = await post<unknown, FormData>(
        `/admin/object-items/${projectId}/images`,
        formData,
        { payloadMode: "json" },
      );
      return extractFileUrl(result);
    },
    /* ---------- 全局管理员（token 鉴权，管理全部项目 / 想法） ---------- */
    // 登录成功后用新 token 查询 /auth/me，角色只采信后端鉴权结果。
    adminLogin: async (username: string, password: string): Promise<{ token: string; username: string; role: AdminRole }> => {
      const data = await post<Record<string, unknown>>("/auth/login", { username, password }, { payloadMode: "json" });
      const record = (data ?? {}) as Record<string, unknown>;
      const token = String(
        record.token ?? record.accessToken ?? record.access_token ?? record.authorization ?? "",
      ).trim();
      if (!token) throw new Error("登录响应中未包含访问令牌");
      const authorization = /^bearer\s+/i.test(token) ? token : `Bearer ${token}`;
      const profile = await get<{ username?: string; role?: unknown; authorities?: unknown }>("/auth/me", undefined, {
        headers: { Authorization: authorization },
      });
      const role = resolveAdminRole(profile);
      if (!role) {
        throw new Error("账号角色无效，请联系总管理员");
      }
      return {
        token,
        username: profile.username?.trim() || username,
        role,
      };
    },
    adminLogout: async (): Promise<void> => {
      await post("/auth/logout", undefined, { payloadMode: "json" });
    },
    sendPasswordResetCode: async (email: string): Promise<void> => {
      await post(
        "/auth/verification-code",
        { email, scene: "RESET_PASSWORD" },
        { payloadMode: "json" },
      );
    },
    resetAdminPassword: async (email: string, emailCode: string, newPassword: string): Promise<void> => {
      await post(
        "/auth/reset-password",
        { email, emailCode, newPassword },
        { payloadMode: "json" },
      );
    },
      // 管理员查询项目列表（全状态）：GET /api/admin/object-items?statuses=（openapi.json）
      // 后端已提供管理员专用分页接口：statuses[] 多状态过滤，一次请求即可拿到含 PENDING 的全量。
      // data 是被泛型擦除的空 object，按分页包装 { list, total, page, size } 或裸数组两种形态兼容解析。
    listProjectsAdmin: async (status?: string): Promise<Project[]> => {
      const items = await fetchAllPages<ObjectItemResponse>(
        "/admin/object-items",
        status ? { statuses: [status] } : undefined,
        "管理员项目列表",
      );
      return items.map(mapObjectItemToProject).map(normalizeApiProject);
    },
    getProjectAdmin: async (id: string | number): Promise<Project | null> => {
      try {
        const item = await get<ObjectItemResponse>(`/admin/object-items/${id}`);
        return normalizeApiProject(mapObjectItemToProject(item));
      } catch (error) {
        if (getHttpErrorStatus(error) === 404) return null;
        throw error;
      }
    },
      // 管理员批量更新项目状态：PUT /api/admin/object-items/batch/status（openapi.json）
      // 后端已提供专用接口：body 为 { ids, status }，JWT 鉴权，无需 controlPassword。
    updateProjectStatusBatch: async (items: { id: string | number; status: string }[]): Promise<void> => {
        // 同一状态才能批量，按 status 分组各发一次请求
        const groups = new Map<string, number[]>();
        for (const it of items) {
            const arr = groups.get(it.status) ?? [];
            arr.push(toNumericId(it.id));
            groups.set(it.status, arr);
        }
        await Promise.all(
            [...groups.entries()].map(([status, ids]) =>
                put("/admin/object-items/batch/status", {ids, status}, {payloadMode: "json"}),
            ),
      );
    },
    // 管理员批量删除项目（软删除）：DELETE /api/project/object-items/batch，JWT 鉴权，请求体为 { ids }。
    // 仅总管理可调用，不需要 controlPassword。
    deleteProjectBatch: async (ids: (string | number)[]): Promise<void> => {
      await httpRequest("/project/object-items/batch", { ids: toNumericIds(ids) }, { method: "DELETE", payloadMode: "json" });
    },
    // 管理员修改单个项目信息：PUT /api/project/object-items/{id}（openapi.json，全局接口）
    // 与项目方的 PUT /admin/project/object-items/{id} 不同：全局接口面向管理员，走 JWT 鉴权，
    // 不携带 controlPassword（openapi 该接口 body 里的 controlPassword 字段仅项目方自服务时使用）。
    updateProjectAdmin: async (projectId: string | number, body: UpdateProjectPayload): Promise<Project> => {
      const item = await put<ObjectItemResponse>(
        `/project/object-items/${projectId}`,
        {
          id: projectId,
          title: body.title,
          type: body.type,
          introduction: body.introduction,
          description: body.description,
          ...(body.status === undefined ? {} : { status: body.status }),
          leader: body.ownerName,
          leaderMcId: body.ownerMinecraftId,
          contactInformation: body.publicContact,
          needMembers: body.recruitmentNeeds?.map((need) => ({
            skill: need.skill,
            number: need.count,
            context: need.work,
          })),
          tags: body.tags,
          coverImageUrl: body.coverImageUrl,
          progress: body.progress,
        },
        { payloadMode: "json" },
      );
      return normalizeApiProject(mapObjectItemToProject(item));
    },
      // 管理员查询想法列表（全状态）：GET /api/admin/minds?statuses=（openapi.json）
      // 后端已提供管理员专用分页接口：statuses[] 多状态过滤，一次请求拿全量。
      // data 按分页包装 { list, ... } 或裸数组兼容解析。
    listIdeasAdmin: async (status?: string): Promise<Idea[]> => {
      const minds = await fetchAllPages<MindResponse>(
        "/admin/minds",
        status ? { statuses: [status] } : undefined,
        "管理员想法列表",
      );
      return minds.map(mapMindToIdea).map(normalizeIdea);
    },
    // 管理员查询单个想法：使用 JWT 专用详情接口，可读取待审核和已拒绝内容。
    getIdeaAdmin: async (id: string | number): Promise<Idea | null> => {
      try {
        const mind = await get<MindResponse>(`/admin/minds/${id}`);
        return normalizeIdea(mapMindToIdea(mind));
      } catch (error) {
        if (getHttpErrorStatus(error) === 404) return null;
        throw error;
      }
    },
    // 管理员修改单个想法：PUT /api/project/minds/{id}（openapi.json）
    // minds 更新不需要 controlPassword（与项目不同），管理员可直接改任意字段；空值字段不修改。
    updateIdeaAdmin: async (
      id: string | number,
      body: { title?: string; content?: string; nickName?: string; mcId?: string; status?: string },
    ): Promise<Idea> => {
      const mind = await put<MindResponse>(
        `/project/minds/${id}`,
        { id, title: body.title, content: body.content, nickName: body.nickName, mcId: body.mcId, status: body.status },
        { payloadMode: "json" },
      );
      return normalizeIdea(mapMindToIdea(mind));
    },
      // 管理员批量更新想法状态：PUT /api/admin/minds/batch/status（openapi.json），body 为 { ids, status }，JWT 鉴权。
    updateIdeaStatusBatch: async (items: { id: string | number; status: string }[]): Promise<void> => {
        const groups = new Map<string, number[]>();
        for (const it of items) {
            const arr = groups.get(it.status) ?? [];
            arr.push(toNumericId(it.id));
            groups.set(it.status, arr);
        }
        await Promise.all(
            [...groups.entries()].map(([status, ids]) =>
                put("/admin/minds/batch/status", {ids, status}, {payloadMode: "json"}),
            ),
        );
    },
      // 管理员审核项目评论：PATCH /api/admin/object-items/{id}/comments/{commentId}/status（openapi.json）
      // 后端已提供 JWT 版审核接口，body 只含 status（APPROVED/REJECTED/DELETED），无需 controlPassword。
      moderateProjectCommentAdmin: async (
          projectId: string | number,
          commentId: string | number,
          status: string,
      ): Promise<void> => {
          await patch(
              `/admin/object-items/${projectId}/comments/${commentId}/status`,
              {status},
              {payloadMode: "json"},
          );
      },
      // 管理员审核项目动态：PATCH /api/admin/object-items/{id}/updates/{updateId}/status（openapi.json）
      // JWT 鉴权，body 只含 status（APPROVED/REJECTED/DELETED），无需 controlPassword。
      moderateProjectUpdateAdmin: async (
          projectId: string | number,
          updateId: string | number,
          status: string,
      ): Promise<void> => {
          await patch(
              `/admin/object-items/${projectId}/updates/${updateId}/status`,
              {status},
        { payloadMode: "json" },
      );
    },
    // 管理员批量删除想法：DELETE /api/project/minds/batch，请求体 { ids }。
    deleteIdeaBatch: async (ids: (string | number)[]): Promise<void> => {
      await httpRequest("/project/minds/batch", { ids: toNumericIds(ids) }, { method: "DELETE", payloadMode: "json" });
    },
  };
};
