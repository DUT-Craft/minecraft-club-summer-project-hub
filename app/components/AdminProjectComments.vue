<template>
  <n-card class="manager-card" :bordered="false">
    <template #header>
      <div class="panel-head">
        <span class="eyebrow">Comment Moderation</span>
        <h2>评论审核</h2>
      </div>
    </template>
    <template #header-extra>
      <n-space :size="8" align="center" wrap>
        <n-select
          v-model:value="filter"
          :options="filterOptions"
          size="small"
          class="filter-select"
        />
        <n-button size="small" :loading="loading" @click="load">
          {{ comments.length || loaded ? "刷新" : "加载评论" }}
        </n-button>
      </n-space>
    </template>

    <n-empty
      v-if="!comments.length"
      :description="filter ? '当前筛选下暂无评论，点击右上角「刷新」可重新拉取。' : '暂无评论，点击右上角「刷新」可重新拉取。'"
    />
    <div v-else class="comment-list">
      <article
        v-for="item in comments"
        :key="item.id"
        class="comment-card"
      >
        <div class="comment-head">
          <span class="comment-author">{{ item.nickname || "匿名访客" }}</span>
          <n-tag :bordered="false" size="small" round :type="statusTagType(item.reviewStatus)">
            {{ statusLabel(item.reviewStatus) }}
          </n-tag>
        </div>
        <span class="comment-time">{{ formatTime(item.createdAt) }}</span>
        <p class="comment-content">{{ item.content || "（空内容）" }}</p>
        <div class="comment-actions">
          <template v-if="item.reviewStatus === 'pending'">
            <n-button
              size="small"
              type="primary"
              :loading="processingId === item.id"
              @click="handleModerate(item, 'APPROVED')"
            >
              通过
            </n-button>
            <n-button
              size="small"
              :loading="processingId === item.id"
              @click="handleModerate(item, 'REJECTED')"
            >
              拒绝
            </n-button>
          </template>
          <n-popconfirm @positive-click="handleModerate(item, 'DELETED')">
            <template #trigger>
              <n-button size="small" quaternary type="error" :loading="processingId === item.id">删除</n-button>
            </template>
            确定删除这条评论吗？
          </n-popconfirm>
        </div>
      </article>
    </div>
  </n-card>
</template>

<script setup lang="ts">
import type { ProjectComment } from "~/types/projectHub";

const props = defineProps<{
  projectId: string | number;
  controlPassword?: string;
  adminMode?: boolean;
}>();

const message = useMessage();
const {
  loadProjectCommentsAdmin,
  loadProjectCommentsGlobalAdmin,
  moderateProjectComment,
  moderateProjectCommentAdmin,
} = useProjectHubApi();

const comments = ref<ProjectComment[]>([]);
const loading = ref(false);
const loaded = ref(false);
// 默认拉待审核：项目方最关心的就是等待处理的评论
const filter = ref<string>("PENDING");
// processingId 标记当前在 通过/拒绝/删除 的评论，给该行所有按钮置 loading
const processingId = ref<string | null>(null);

const filterOptions = [
  { label: "待审核", value: "PENDING" },
  { label: "已公开", value: "APPROVED" },
  { label: "未通过", value: "REJECTED" },
  { label: "全部", value: "" },
];

// 请求序号守卫：快速切换筛选时丢弃迟到的旧响应，避免旧数据覆盖新筛选结果。
let loadSeq = 0;

const load = async () => {
  const seq = ++loadSeq;
  try {
    loading.value = true;
    const list = props.adminMode
      ? await loadProjectCommentsGlobalAdmin(props.projectId, filter.value || undefined)
      : await loadProjectCommentsAdmin(props.projectId, props.controlPassword || "", filter.value || undefined);
    if (seq !== loadSeq) return;
    comments.value = list;
    loaded.value = true;
  } catch (error) {
    if (seq !== loadSeq) return;
    message.error(error instanceof Error && error.message ? error.message : "加载评论列表失败");
    comments.value = [];
  } finally {
    if (seq === loadSeq) {
      loading.value = false;
    }
  }
};

watch(filter, () => {
  if (loaded.value) {
    load();
  }
});

// 进入页面自动拉取一次待审核评论，免去手动点「加载评论」
onMounted(() => {
  load();
});

const handleModerate = async (item: ProjectComment, status: "APPROVED" | "REJECTED" | "DELETED") => {
  try {
    processingId.value = item.id;
    if (props.adminMode) {
      await moderateProjectCommentAdmin(props.projectId, item.id, status);
    } else {
      await moderateProjectComment(props.projectId, item.id, props.controlPassword || "", status);
    }
    const action = status === "APPROVED" ? "已通过" : status === "REJECTED" ? "已拒绝" : "已删除";
    message.success(`评论${action}`);
    // 通过/拒绝/删除后该条会离开「待审核」视图，重新加载保持列表与后端一致
    await load();
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "操作失败，请稍后再试");
  } finally {
    processingId.value = null;
  }
};

const formatTime = (value?: string) => (value ? new Date(value).toLocaleString("zh-CN") : "未记录时间");

const statusLabel = (status?: string) => {
  switch (status) {
    case "pending": return "待审核";
    case "approved": return "已公开";
    case "rejected": return "未通过";
    case "deleted": return "已删除";
    default: return status || "未知";
  }
};

const statusTagType = (status?: string): "warning" | "success" | "error" | "default" => {
  switch (status) {
    case "pending": return "warning";
    case "approved": return "success";
    case "rejected": return "error";
    case "deleted": return "default";
    default: return "default";
  }
};
</script>

<style scoped>
.manager-card {
  width: min(1080px, calc(100% - 28px));
  margin: 16px auto 0;
}

:deep(.n-card) {
  border: 2px solid #5a3a21;
  box-shadow: 0 6px 0 #5a3a21;
}

.panel-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.eyebrow {
  color: #6b8f32;
  font-weight: 900;
  font-size: 13px;
  letter-spacing: 0.12em;
}

.panel-head h2 {
  margin: 0;
  color: #2d2418;
}

.filter-select {
  width: 120px;
}

.comment-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.comment-card {
  position: relative;
  padding: 14px 16px 14px 20px;
  border: 2px solid #8b6a3d;
  border-radius: 10px;
  background: #fff8df;
  box-shadow: 0 3px 0 rgba(90, 58, 33, 0.18);
  overflow: hidden;
}

.comment-card::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 5px;
  background: #6b8f32;
}

.comment-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 2px;
}

.comment-author {
  font-weight: 900;
  color: #2d2418;
  font-size: 16px;
  word-break: break-word;
}

.comment-time {
  display: block;
  margin-bottom: 8px;
  color: #795b36;
  font-size: 13px;
  font-weight: 700;
}

.comment-content {
  margin: 0;
  color: #4f3924;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.comment-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
</style>
