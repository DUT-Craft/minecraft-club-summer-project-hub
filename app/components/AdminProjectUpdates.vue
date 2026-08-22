<template>
  <n-card class="manager-card" :bordered="false">
    <template #header>
      <div class="panel-head">
        <span class="eyebrow">Project Updates</span>
        <h2>项目动态管理</h2>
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
          {{ updates.length || loaded ? "刷新" : "加载动态" }}
        </n-button>
        <n-button size="small" type="primary" @click="openCreate">发布动态</n-button>
      </n-space>
    </template>

    <n-empty
      v-if="!updates.length"
      description="暂无动态，点击「发布动态」向关注者同步项目进展。"
    />
    <div v-else class="update-list">
      <article
        v-for="item in updates"
        :key="item.id"
        class="update-card"
      >
        <div class="update-head">
          <span class="update-title">{{ item.title || "（未命名动态）" }}</span>
          <n-tag :bordered="false" size="small" round :type="statusTagType(item.reviewStatus)">
            {{ statusLabel(item.reviewStatus) }}
          </n-tag>
        </div>
        <span class="update-time">{{ formatTime(item.createdAt) }}</span>
        <img v-if="item.imageUrl" :src="item.imageUrl" :alt="item.title" class="update-image" />
        <p v-if="item.content" class="update-content">{{ item.content }}</p>
        <div class="update-actions">
          <template v-if="props.adminMode && item.reviewStatus !== 'deleted'">
            <n-button
              v-if="item.reviewStatus !== 'approved'"
              size="small"
              type="primary"
              :loading="moderatingId === item.id"
              @click="handleModerate(item, 'APPROVED')"
            >
              通过
            </n-button>
            <n-button
              v-if="item.reviewStatus !== 'rejected'"
              size="small"
              :loading="moderatingId === item.id"
              @click="handleModerate(item, 'REJECTED')"
            >
              拒绝
            </n-button>
          </template>
          <n-button v-if="item.reviewStatus !== 'deleted'" size="small" @click="openEdit(item)">编辑</n-button>
          <n-popconfirm v-if="item.reviewStatus !== 'deleted'" @positive-click="handleDelete(item)">
            <template #trigger>
              <n-button size="small" quaternary type="error" :loading="deletingId === item.id">删除</n-button>
            </template>
            确定删除这条动态吗？删除后将不再公开展示。
          </n-popconfirm>
        </div>
      </article>
    </div>

    <!-- 发布 / 编辑动态：同一个弹窗，editingId 为空=新建，有值=编辑 -->
    <n-modal
      v-model:show="showModal"
      preset="card"
      :title="editingId ? '编辑动态' : '发布动态'"
      :bordered="false"
      style="width: min(640px, calc(100% - 28px))"
      :mask-closable="false"
    >
      <n-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-placement="top"
        :show-require-mark="false"
        size="medium"
        @submit.prevent="handleSubmit"
      >
        <n-form-item label="动态标题" path="title">
          <n-input v-model:value="form.title" placeholder="例如：第一周开发进展" />
        </n-form-item>
        <n-form-item label="正文" path="content">
          <n-input
            v-model:value="form.content"
            type="textarea"
            :rows="5"
            placeholder="向关注者同步本阶段的进展、成果或调整"
          />
        </n-form-item>
        <n-form-item label="配图" path="imageUrl">
          <n-space vertical :size="8" class="image-block">
            <n-space :size="8" align="center">
              <n-upload
                :custom-request="handleUpload"
                :show-file-list="false"
                accept=".jpg,.jpeg,.png,.gif,.webp,.bmp"
              >
                <n-button :loading="uploadingImage">{{ uploadingImage ? "上传中..." : "上传图片" }}</n-button>
              </n-upload>
              <n-input
                v-model:value="form.imageUrl"
                placeholder="或直接粘贴图片地址"
                clearable
                class="image-url-input"
              />
            </n-space>
            <img v-if="form.imageUrl" :src="form.imageUrl" alt="动态配图预览" class="image-preview" />
          </n-space>
        </n-form-item>
      </n-form>

      <template #footer>
        <div class="modal-footer">
          <n-button @click="showModal = false">取消</n-button>
          <n-button type="primary" :loading="submitting" @click="handleSubmit">
            {{ submitting ? "保存中..." : (editingId ? "保存修改" : "立即发布") }}
          </n-button>
        </div>
      </template>
    </n-modal>
  </n-card>
</template>

<script setup lang="ts">
import type { FormInst, FormRules, UploadCustomRequestOptions } from "naive-ui";
import type { ProjectUpdate } from "~/types/projectHub";

// 由父级（项目方管理页）传入：项目 ID + 当前会话的控制密码明文
const props = defineProps<{
  projectId: string | number;
  controlPassword?: string;
  adminMode?: boolean;
}>();

const message = useMessage();
const {
  loadProjectUpdatesAdmin,
  createProjectUpdate,
  updateProjectUpdate,
  deleteProjectUpdate,
  uploadProjectImage,
  uploadProjectImageAdmin,
  loadProjectUpdatesGlobalAdmin,
  createProjectUpdateGlobalAdmin,
  updateProjectUpdateGlobalAdmin,
  deleteProjectUpdateGlobalAdmin,
  moderateProjectUpdateAdmin,
} = useProjectHubApi();

const updates = ref<ProjectUpdate[]>([]);
const loading = ref(false);
const loaded = ref(false);
const moderatingId = ref<string | null>(null);
// deletingId 标记当前正在删除的动态，给删除按钮置 loading 并拦截重复点击。
const deletingId = ref<string | null>(null);
// 默认拉全部，让项目方一眼看到刚发布的 PENDING 与已公开的 APPROVED
const filter = ref<string>("");

const filterOptions = [
  { label: "全部", value: "" },
  { label: "待审核", value: "PENDING" },
  { label: "已公开", value: "APPROVED" },
  { label: "未通过", value: "REJECTED" },
  { label: "已删除", value: "DELETED" },
];

// 请求序号守卫：快速切换筛选时丢弃迟到的旧响应，避免旧数据覆盖新筛选结果。
let loadSeq = 0;

const load = async () => {
  const seq = ++loadSeq;
  try {
    loading.value = true;
    const list = props.adminMode
      ? await loadProjectUpdatesGlobalAdmin(props.projectId, filter.value || undefined)
      : await loadProjectUpdatesAdmin(props.projectId, props.controlPassword || "", filter.value || undefined);
    if (seq !== loadSeq) return;
    updates.value = list;
    loaded.value = true;
  } catch (error) {
    if (seq !== loadSeq) return;
    message.error(error instanceof Error && error.message ? error.message : "加载动态列表失败");
    updates.value = [];
  } finally {
    if (seq === loadSeq) {
      loading.value = false;
    }
  }
};

// 切换筛选时若已加载过则自动刷新，避免空列表悄悄请求
watch(filter, () => {
  if (loaded.value) {
    load();
  }
});

// 进入页面自动拉取一次动态列表，免去手动点「加载动态」
onMounted(() => {
  load();
});

/* ---------- 发布 / 编辑 ---------- */

const formRef = ref<FormInst | null>(null);
const showModal = ref(false);
const submitting = ref(false);
const uploadingImage = ref(false);
// editingId 为 null 表示新建；有值表示编辑对应 updateId
const editingId = ref<string | null>(null);

const form = reactive({
  title: "",
  content: "",
  imageUrl: "",
});

const rules: FormRules = {
  title: { required: true, message: "请填写动态标题", trigger: ["blur", "input"] },
  content: { required: true, message: "请填写动态正文", trigger: ["blur", "input"] },
};

const resetForm = () => {
  form.title = "";
  form.content = "";
  form.imageUrl = "";
  editingId.value = null;
};

const openCreate = () => {
  resetForm();
  showModal.value = true;
};

const openEdit = (item: ProjectUpdate) => {
  editingId.value = item.id;
  form.title = item.title ?? "";
  form.content = item.content ?? "";
  form.imageUrl = item.imageUrl ?? "";
  showModal.value = true;
};

const handleSubmit = async () => {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  try {
    submitting.value = true;
    if (editingId.value) {
      const payload = {
        title: form.title.trim(),
        content: form.content.trim(),
        imageUrl: form.imageUrl.trim(),
      };
      if (props.adminMode) {
        await updateProjectUpdateGlobalAdmin(props.projectId, editingId.value, payload);
      } else {
        await updateProjectUpdate(props.projectId, editingId.value, props.controlPassword || "", payload);
      }
      message.success("动态已更新");
    } else {
      const payload = {
        title: form.title.trim(),
        content: form.content.trim(),
        imageUrl: form.imageUrl.trim(),
      };
      if (props.adminMode) {
        await createProjectUpdateGlobalAdmin(props.projectId, payload);
      } else {
        await createProjectUpdate(props.projectId, props.controlPassword || "", payload);
      }
      message.success("动态已发布");
    }
    showModal.value = false;
    await load();
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "保存失败，请稍后再试");
  } finally {
    submitting.value = false;
  }
};

// deletingId 防止确认框双击重复发送删除请求。
const handleDelete = async (item: ProjectUpdate) => {
  if (item.id === deletingId.value) return;
  try {
    deletingId.value = item.id;
    if (props.adminMode) {
      await deleteProjectUpdateGlobalAdmin(props.projectId, item.id);
    } else {
      await deleteProjectUpdate(props.projectId, item.id, props.controlPassword || "");
    }
    message.success("动态已删除");
    await load();
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "删除失败，请稍后再试");
  } finally {
    deletingId.value = null;
  }
};

const handleModerate = async (item: ProjectUpdate, status: "APPROVED" | "REJECTED") => {
  if (!props.adminMode) return;
  try {
    moderatingId.value = item.id;
    await moderateProjectUpdateAdmin(props.projectId, item.id, status);
    message.success(status === "APPROVED" ? "动态已通过" : "动态已拒绝");
    await load();
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "审核失败，请稍后再试");
  } finally {
    moderatingId.value = null;
  }
};

const handleUpload = async ({ file, onFinish, onError }: UploadCustomRequestOptions) => {
  try {
    uploadingImage.value = true;
    const raw = file.file;
    if (!raw) {
      onError();
      return;
    }
    const url = props.adminMode
      ? await uploadProjectImageAdmin(props.projectId, raw)
      : await uploadProjectImage(props.projectId, props.controlPassword || "", raw);
    if (url) {
      form.imageUrl = url;
      onFinish();
    } else {
      message.error("上传成功但未解析到图片地址");
      onError();
    }
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "图片上传失败");
    onError();
  } finally {
    uploadingImage.value = false;
  }
};

const formatTime = (value?: string) => (value ? new Date(value).toLocaleString("zh-CN") : "未记录时间");

// reviewStatus 是前端 ReviewStatus 联合（pending/approved/...），这里映射为动态展示文案与配色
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

/* 与项目方管理页一致的 Minecraft 木边面板 */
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

.update-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.update-card {
  position: relative;
  padding: 14px 16px 14px 20px;
  border: 2px solid #8b6a3d;
  border-radius: 10px;
  background: #fff8df;
  box-shadow: 0 3px 0 rgba(90, 58, 33, 0.18);
  overflow: hidden;
}

.update-card::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 5px;
  background: #6b8f32;
}

.update-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 2px;
}

.update-head > * {
  min-width: 0;
}

.update-title {
  font-weight: 900;
  color: #2d2418;
  font-size: 16px;
  word-break: break-word;
}

.update-time {
  display: block;
  margin-bottom: 8px;
  color: #795b36;
  font-size: 13px;
  font-weight: 700;
}

.update-image {
  width: 100%;
  max-height: 220px;
  margin-bottom: 8px;
  object-fit: cover;
  border: 2px solid #5a3a21;
  border-radius: 8px;
}

.update-content {
  margin: 0;
  color: #4f3924;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.update-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.image-block {
  width: 100%;
}

.image-url-input {
  min-width: 220px;
}

.image-preview {
  width: 100%;
  max-height: 200px;
  object-fit: cover;
  border: 2px solid #5a3a21;
  border-radius: 8px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
