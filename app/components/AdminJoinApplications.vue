<template>
  <n-card class="manager-card" :bordered="false">
    <template #header>
      <div class="panel-head">
        <span class="eyebrow">Join Applications</span>
        <h2>加入申请管理</h2>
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
          {{ applications.length || loaded ? "刷新" : "加载申请" }}
        </n-button>
      </n-space>
    </template>

    <n-empty
      v-if="!applications.length"
      description="当前筛选下暂无加入申请。"
    />
    <div v-else class="application-list">
      <article
        v-for="application in applications"
        :key="application.id"
        class="application-card"
      >
        <div class="application-head">
          <span class="application-name">{{ application.nickName || "匿名申请人" }}</span>
          <n-tag :bordered="false" size="small" round :type="statusTagType(application.status)">
            {{ statusLabel(application.status) }}
          </n-tag>
        </div>
        <dl class="application-meta">
          <div>
            <dt>Minecraft ID</dt>
            <dd>{{ application.mcId || "--" }}</dd>
          </div>
          <div>
            <dt>联系方式</dt>
            <dd>{{ application.contact || "--" }}</dd>
          </div>
          <div>
            <dt>申请时间</dt>
            <dd>{{ formatTime(application.createTime) }}</dd>
          </div>
          <div v-if="application.skill">
            <dt>申请岗位</dt>
            <dd>{{ application.skill }}</dd>
          </div>
        </dl>
        <p v-if="application.reason" class="application-reason">{{ application.reason }}</p>
        <p v-if="application.rejectReason" class="reject-reason">
          拒绝理由：{{ application.rejectReason }}
        </p>
        <div v-if="isProcessable(application.status)" class="application-actions">
          <n-button
            type="primary"
            size="small"
            :loading="processingId === application.id"
            @click="handleAccept(application)"
          >
            同意
          </n-button>
          <n-button
            size="small"
            :loading="processingId === application.id"
            @click="openReject(application)"
          >
            拒绝
          </n-button>
        </div>
      </article>
    </div>

    <n-modal
      v-model:show="showRejectModal"
      preset="card"
      title="拒绝加入申请"
      :bordered="false"
      style="width: min(520px, calc(100% - 28px))"
      :mask-closable="false"
    >
      <n-input
        v-model:value="rejectReason"
        type="textarea"
        :rows="4"
        :maxlength="255"
        show-count
        placeholder="可选：填写拒绝理由，申请人可在状态查询中看到"
      />
      <template #footer>
        <div class="modal-actions">
          <n-button @click="showRejectModal = false">取消</n-button>
          <n-button type="error" :loading="rejecting" @click="confirmReject">确认拒绝</n-button>
        </div>
      </template>
    </n-modal>
  </n-card>
</template>

<script setup lang="ts">
import type { JoinApplicationResponse } from "~/composables/useProjectHubApi";

const props = defineProps<{
  projectId: string | number;
  controlPassword?: string;
  adminMode?: boolean;
}>();

const message = useMessage();
const {
  loadJoinApplications,
  acceptJoinApplication,
  rejectJoinApplication,
  loadJoinApplicationsGlobalAdmin,
  acceptJoinApplicationGlobalAdmin,
  rejectJoinApplicationGlobalAdmin,
} = useProjectHubApi();

const applications = ref<JoinApplicationResponse[]>([]);
const loading = ref(false);
const loaded = ref(false);
const processingId = ref<string | number | null>(null);
const filter = ref("PENDING");
const showRejectModal = ref(false);
const rejecting = ref(false);
const rejectingApplication = ref<JoinApplicationResponse | null>(null);
const rejectReason = ref("");

const filterOptions = [
  { label: "待处理", value: "PENDING" },
  { label: "已联系", value: "CONTACTED" },
  { label: "已同意", value: "ACCEPTED" },
  { label: "已拒绝", value: "REJECTED" },
  { label: "全部", value: "" },
];

// 请求序号守卫：快速切换筛选时丢弃迟到的旧响应，避免旧数据覆盖新筛选结果。
let loadSeq = 0;

const load = async () => {
  const seq = ++loadSeq;
  try {
    loading.value = true;
    const items = props.adminMode
      ? await loadJoinApplicationsGlobalAdmin(props.projectId, filter.value || undefined)
      : await loadJoinApplications(props.projectId, props.controlPassword || "", filter.value || undefined);
    if (seq !== loadSeq) return;
    applications.value = [...items].sort(
      (left, right) => applicationCreatedAt(right) - applicationCreatedAt(left),
    );
    loaded.value = true;
  } catch (error) {
    if (seq !== loadSeq) return;
    applications.value = [];
    message.error(error instanceof Error && error.message ? error.message : "加载加入申请失败");
  } finally {
    if (seq === loadSeq) {
      loading.value = false;
    }
  }
};

watch(filter, () => {
  if (loaded.value) void load();
});

onMounted(load);

const handleAccept = async (application: JoinApplicationResponse) => {
  if (application.id == null) return;
  try {
    processingId.value = application.id;
    if (props.adminMode) {
      await acceptJoinApplicationGlobalAdmin(props.projectId, application.id);
    } else {
      await acceptJoinApplication(props.projectId, application.id, props.controlPassword || "");
    }
    message.success("已同意加入申请");
    await load();
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "处理申请失败");
  } finally {
    processingId.value = null;
  }
};

const openReject = (application: JoinApplicationResponse) => {
  rejectingApplication.value = application;
  rejectReason.value = "";
  showRejectModal.value = true;
};

const confirmReject = async () => {
  const application = rejectingApplication.value;
  if (application?.id == null) return;
  try {
    rejecting.value = true;
    processingId.value = application.id;
    const reason = rejectReason.value.trim() || undefined;
    if (props.adminMode) {
      await rejectJoinApplicationGlobalAdmin(props.projectId, application.id, reason);
    } else {
      await rejectJoinApplication(props.projectId, application.id, props.controlPassword || "", reason);
    }
    showRejectModal.value = false;
    rejectingApplication.value = null;
    message.success("已拒绝加入申请");
    await load();
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "处理申请失败");
  } finally {
    rejecting.value = false;
    processingId.value = null;
  }
};

const isProcessable = (status?: string | null) =>
  status === "PENDING" || status === "CONTACTED";

const statusLabel = (status?: string | null) => {
  switch (status) {
    case "PENDING": return "待处理";
    case "CONTACTED": return "已联系";
    case "ACCEPTED": return "已同意";
    case "REJECTED": return "已拒绝";
    default: return status || "未知";
  }
};

const statusTagType = (status?: string | null): "warning" | "info" | "success" | "error" | "default" => {
  switch (status) {
    case "PENDING": return "warning";
    case "CONTACTED": return "info";
    case "ACCEPTED": return "success";
    case "REJECTED": return "error";
    default: return "default";
  }
};

const formatTime = (value?: string | null) =>
  value ? new Date(value).toLocaleString("zh-CN") : "未记录时间";

const applicationCreatedAt = (application: JoinApplicationResponse) => {
  const timestamp = Date.parse(application.createTime || "");
  return Number.isFinite(timestamp) ? timestamp : 0;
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
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0;
}

.panel-head h2 {
  margin: 0;
  color: #2d2418;
}

.filter-select {
  width: 120px;
}

.application-list {
  display: grid;
  gap: 12px;
}

.application-card {
  padding: 14px 16px;
  border: 2px solid #8b6a3d;
  border-radius: 8px;
  background: #fff8df;
}

.application-head,
.application-actions,
.modal-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.application-head {
  justify-content: space-between;
}

.application-name {
  min-width: 0;
  color: #2d2418;
  font-size: 16px;
  font-weight: 900;
  overflow-wrap: anywhere;
}

.application-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 16px;
  margin: 12px 0 0;
}

.application-meta div {
  min-width: 0;
}

.application-meta dt {
  color: #795b36;
  font-size: 12px;
  font-weight: 800;
}

.application-meta dd {
  margin: 3px 0 0;
  color: #2d2418;
  overflow-wrap: anywhere;
}

.application-reason,
.reject-reason {
  margin: 12px 0 0;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.reject-reason {
  color: #9b2c2c;
}

.application-actions {
  margin-top: 12px;
}

.modal-actions {
  justify-content: flex-end;
}

@media (width <= 640px) {
  .application-meta {
    grid-template-columns: 1fr;
  }
}
</style>
