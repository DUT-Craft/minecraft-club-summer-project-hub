export type ReviewStatus = "pending" | "approved" | "rejected" | "contacted" | "accepted" | "deleted";

export interface RecruitmentNeed {
  id?: string;
  skill: string;
  count: number;
  work: string;
}

export interface ProjectUpdate {
  id: string;
  projectId: string;
  projectTitle?: string;
  title: string;
  content: string;
  imageUrl?: string;
  reviewStatus?: ReviewStatus;
  createdAt: string;
}

export interface ProjectComment {
  id: string;
  projectId: string;
  projectTitle?: string;
  nickname: string;
  content: string;
  reviewStatus?: ReviewStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface Project {
  id: string;
  title: string;
  summary?: string;
  type: string;
  status?: string;
  projectStatus?: string;
  ownerName: string;
  ownerMinecraftId?: string;
  submitterMinecraftId?: string;
  neededMembers?: number;
  skills?: string[];
  description: string;
  publicContact?: string;
  privateContact?: string;
  coverImageUrl?: string;
  progress: number;
  reviewStatus: ReviewStatus;
  recruitmentNeeds?: RecruitmentNeed[];
  createdAt: string;
  updatedAt?: string;
}

export interface Idea {
  id: string;
  title: string;
  content: string;
  nickname?: string;
  submitterName?: string;
  minecraftId?: string;
  reviewStatus: ReviewStatus;
  createdAt: string;
  trackingToken?: string;
}

export type AnonymousSubmissionKind = "idea" | "join";

export interface AnonymousSubmissionRecord {
  kind: AnonymousSubmissionKind;
  id: string;
  projectId?: string;
  title: string;
  trackingToken: string;
  status: string;
  submittedAt: string;
  updatedAt?: string;
  rejectReason?: string;
}

export interface DataSnapshot {
  projects: Project[];
  ideas: Idea[];
  projectUpdates: ProjectUpdate[];
  projectComments: ProjectComment[];
}

export interface SubmitProjectPayload {
  title: string;
  type: string;
  introduction?: string;
  tags?: string[];
  ownerName: string;
  ownerMinecraftId: string;
  description: string;
  publicContact: string;
  ownerPassword: string;
  recruitmentNeeds: RecruitmentNeed[];
  progress?: number;
  coverImage?: File;
}

export interface SubmitIdeaPayload {
  title: string;
  content: string;
  nickname: string;
  submitterName?: string;
  minecraftId: string;
}

export interface SubmitJoinPayload {
  projectId: string;
  nickname: string;
  minecraftId: string;
  contact: string;
  reason: string;
  skill?: string;
}

export interface SubmitCommentPayload {
  projectId: string;
  nickname: string;
  content: string;
}

// 项目方后台「编辑项目信息」表单：字段全部可选，只更新被改动的展示类属性。
// 与 SubmitProjectPayload 的区别：投稿是全新创建（含 ownerPassword），编辑是增量修改已存在项目。
export interface UpdateProjectPayload {
  title?: string;
  type?: string;
  introduction?: string;
  description?: string;
  // 仅允许在 4 个运营状态间切换（PREPARING/RECRUITING/IN_PROGRESS/PAUSED）；
  // 审核类状态（PENDING/APPROVED/REJECTED/DELETED）由管理员侧推进，前端不直接设置
  status?: string;
  ownerName?: string;
  ownerMinecraftId?: string;
  publicContact?: string;
  tags?: string[];
  recruitmentNeeds?: RecruitmentNeed[];
  coverImageUrl?: string;
  progress?: number;
}

// 项目方或管理员发布 / 编辑项目动态的请求体（对应后端 ObjectItemUpdateManage*Request）。
// 发布时 title / content 必填；编辑时空值字段表示不修改对应属性。
// 动态审核状态只能通过专用审核接口修改，不能夹带在创建或编辑请求中。
export interface ProjectUpdatePayload {
  title?: string;
  content?: string;
  imageUrl?: string;
}
