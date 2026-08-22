<template>
  <main class="mc-page">
    <MinecraftSiteHeader />

    <n-config-provider :theme="null" :theme-overrides="themeOverrides">
      <section class="submit-shell">
        <div class="tabs">
          <n-button size="large" :type="mode === 'project' ? 'primary' : 'default'" @click="mode = 'project'">投稿项目</n-button>
          <n-button size="large" :type="mode === 'idea' ? 'primary' : 'default'" @click="mode = 'idea'">提交想法</n-button>
        </div>

        <n-card v-if="mode === 'project'" class="panel" :bordered="false">
          <n-form
            ref="projectFormRef"
            :model="projectForm"
            :rules="projectRules"
            label-placement="top"
            :show-require-mark="false"
            @submit.prevent="handleSubmitProject"
          >
            <div class="form-head">
              <p>Project Draft</p>
              <h1>写清项目介绍和招工需求</h1>
            </div>

            <n-form-item label="项目标题" path="title">
              <n-input v-model:value="projectForm.title" placeholder="例如：暑假主城建设计划" />
            </n-form-item>

            <div class="two-col">
              <n-form-item label="项目类型" path="type">
                <n-input v-model:value="projectForm.type" placeholder="可自定义，例如 建筑 / 生电 / 活动" />
              </n-form-item>
              <n-form-item label="标签">
                <n-input v-model:value="projectForm.tagsText" placeholder="用逗号分隔，例如 建筑,红石,生电" />
              </n-form-item>
            </div>

            <div class="two-col">
              <n-form-item label="项目进度（%）" path="progress">
                <n-input-number
                  v-model:value="projectForm.progress"
                  :min="0"
                  :max="100"
                  :step="5"
                  :show-button="true"
                  class="full-control"
                />
              </n-form-item>
              <n-form-item label="项目封面">
                <n-upload
                  :custom-request="selectCover"
                  :show-file-list="false"
                  accept=".jpg,.jpeg,.png,.gif,.webp,.bmp"
                >
                  <n-button>{{ coverFile ? "更换封面" : "选择封面" }}</n-button>
                </n-upload>
                <span v-if="coverFile" class="file-note">{{ coverFile.name }}</span>
              </n-form-item>
            </div>

            <img v-if="coverPreview" :src="coverPreview" alt="项目封面预览" class="cover-preview" />

            <n-form-item label="项目简介" path="introduction">
              <n-input v-model:value="projectForm.introduction" placeholder="一句话概括这个项目" />
            </n-form-item>

            <n-form-item label="负责人昵称" path="ownerName">
              <n-input v-model:value="projectForm.ownerName" placeholder="你的社团昵称" />
            </n-form-item>

            <n-form-item label="项目详细介绍" path="description">
              <n-input
                v-model:value="projectForm.description"
                type="textarea"
                :rows="7"
                placeholder="主要写这个项目想做什么、怎么玩、希望做成什么样。"
              />
            </n-form-item>

            <div class="needs">
              <div class="needs-head">
                <strong>招工需求（可选）</strong>
                <n-button size="small" type="primary" @click="addNeed">添加一条</n-button>
              </div>
              <div v-for="(need, index) in projectForm.recruitmentNeeds" :key="need.id" class="need-row">
                <n-input v-model:value="need.skill" placeholder="技能/方向" />
                <n-input-number v-model:value="need.count" :min="1" :show-button="false" placeholder="人数" />
                <n-input v-model:value="need.work" type="textarea" :rows="2" placeholder="大概工作内容" />
                <n-button size="small" @click="removeNeed(index)">删除</n-button>
              </div>
            </div>

            <div class="two-col">
              <n-form-item label="你的 Minecraft ID" path="ownerMinecraftId">
                <n-input v-model:value="projectForm.ownerMinecraftId" placeholder="Java / 基岩版 ID" />
              </n-form-item>
              <n-form-item label="联系方式" path="publicContact">
                <n-input v-model:value="projectForm.publicContact" placeholder="QQ / 群号 / Discord 等，会公开展示" />
              </n-form-item>
            </div>

            <n-form-item label="项目管理密码" path="ownerPassword">
              <n-input v-model:value="projectForm.ownerPassword" type="password" placeholder="以后项目发起者后台使用" />
            </n-form-item>

            <n-form-item label="确认管理密码" path="ownerPasswordConfirm">
              <n-input
                v-model:value="projectForm.ownerPasswordConfirm"
                type="password"
                placeholder="再输一遍，避免手误导致无法管理项目"
              />
            </n-form-item>

            <n-alert :bordered="false" type="warning" class="password-note">
              管理密码丢失后将无法自助找回（只能联系总管理员处理），请务必记牢。
            </n-alert>

            <n-button type="primary" attr-type="submit" :loading="submitting">
              {{ submitting ? "提交中..." : "提交项目，等待处理" }}
            </n-button>
          </n-form>
        </n-card>

        <n-card v-else class="panel" :bordered="false">
          <n-form
            ref="ideaFormRef"
            :model="ideaForm"
            :rules="ideaRules"
            label-placement="top"
            :show-require-mark="false"
            @submit.prevent="handleSubmitIdea"
          >
            <div class="form-head">
              <p>Idea Wall</p>
              <h1>把还没成型的点子先放到墙上</h1>
            </div>

            <n-form-item label="想法标题" path="title">
              <n-input v-model:value="ideaForm.title" placeholder="例如：每周末速通接力" />
            </n-form-item>
            <n-form-item label="想法内容" path="content">
              <n-input
                v-model:value="ideaForm.content"
                type="textarea"
                :rows="8"
                placeholder="写玩法、规则、需要的人、你希望大家怎么参与。"
              />
            </n-form-item>
            <div class="two-col">
              <n-form-item label="昵称" path="nickname">
                <n-input v-model:value="ideaForm.nickname" placeholder="你的昵称" />
              </n-form-item>
              <n-form-item label="Minecraft ID" path="minecraftId">
                <n-input v-model:value="ideaForm.minecraftId" placeholder="你的游戏 ID" />
              </n-form-item>
            </div>

            <n-button type="primary" attr-type="submit" :loading="submitting">
              {{ submitting ? "提交中..." : "提交想法，等待处理" }}
            </n-button>
          </n-form>
        </n-card>
      </section>
    </n-config-provider>
  </main>
</template>

<script setup lang="ts">
import type { FormInst, FormRules, UploadCustomRequestOptions } from "naive-ui";
import type { RecruitmentNeed } from "~/types/projectHub";
import { assertSupportedImage } from "~/composables/useProjectHubApi";
import { validateProjectControlPassword } from "~/composables/useProjectControlPassword";


definePageMeta({
  layout: false,
});

const message = useMessage();
const route = useRoute();
const { submitProject, submitIdea, uploadProjectImage, updateProject } = useProjectHubApi();
const { add: addAnonymousSubmission } = useAnonymousSubmissions();
// 投稿成功后把项目信息 + 表单里的明文密码带到 /submit/success 做一次性展示
const { write: writeSubmission } = useLastSubmission();
const mode = ref<"project" | "idea">("project");
const submitting = ref(false);

const projectFormRef = ref<FormInst | null>(null);
const ideaFormRef = ref<FormInst | null>(null);

const newNeed = (): RecruitmentNeed => ({
  id: String(Date.now() + Math.random()),
  skill: "",
  count: 1,
  work: "",
});

const projectForm = reactive({
  title: "",
  type: "",
  tagsText: "",
  introduction: "",
  ownerName: "",
  ownerMinecraftId: "",
  description: "",
  publicContact: "",
  ownerPassword: "",
  ownerPasswordConfirm: "",
  progress: 0,
  recruitmentNeeds: [newNeed()],
});

const coverFile = ref<File | null>(null);
const coverPreview = ref("");

const ideaForm = reactive({
  title: "",
  content: "",
  nickname: "",
  minecraftId: "",
});

const projectRules: FormRules = {
  title: { required: true, message: "请填写项目标题", trigger: ["blur", "input"] },
  type: { required: true, message: "请填写项目类型", trigger: ["blur", "input"] },
  introduction: { required: true, message: "请填写项目简介", trigger: ["blur", "input"] },
  ownerName: { required: true, message: "请填写负责人昵称", trigger: ["blur", "input"] },
  description: { required: true, message: "请填写项目详细介绍", trigger: ["blur", "input"] },
  ownerMinecraftId: { required: true, message: "请填写 Minecraft ID", trigger: ["blur", "input"] },
  publicContact: { required: true, message: "请填写联系方式", trigger: ["blur", "input"] },
  ownerPassword: [
    { required: true, message: "请填写管理密码", trigger: ["blur", "input"] },
    {
      validator: (_rule: unknown, value: string) => validateProjectControlPassword(value) ?? true,
      trigger: ["blur", "input"],
    },
  ],
  ownerPasswordConfirm: [
    { required: true, message: "请再次填写管理密码", trigger: ["blur", "input"] },
    {
      validator: (_rule: unknown, value: string) =>
        value === projectForm.ownerPassword ? true : new Error("两次输入的管理密码不一致"),
      trigger: ["blur", "input"],
    },
  ],
};

const ideaRules: FormRules = {
  title: { required: true, message: "请填写想法标题", trigger: ["blur", "input"] },
  content: { required: true, message: "请填写想法内容", trigger: ["blur", "input"] },
  nickname: { required: true, message: "请填写昵称", trigger: ["blur", "input"] },
  minecraftId: { required: true, message: "请填写 Minecraft ID", trigger: ["blur", "input"] },
};

// Minecraft 暖色主题（草地绿主色 + 羊皮纸卡片 + 木边输入框），见 useMinecraftTheme
const { themeOverrides } = useMinecraftTheme();

const addNeed = () => {
  projectForm.recruitmentNeeds.push(newNeed());
};

const removeNeed = (index: number) => {
  projectForm.recruitmentNeeds.splice(index, 1);
};

const releaseCoverPreview = () => {
  if (coverPreview.value) {
    URL.revokeObjectURL(coverPreview.value);
    coverPreview.value = "";
  }
};

const resetProject = () => {
  Object.assign(projectForm, {
    title: "",
    type: "",
    tagsText: "",
    introduction: "",
    ownerName: "",
    ownerMinecraftId: "",
    description: "",
    publicContact: "",
    ownerPassword: "",
    ownerPasswordConfirm: "",
    progress: 0,
    recruitmentNeeds: [newNeed()],
  });
  coverFile.value = null;
  releaseCoverPreview();
  clearProjectDraft();
};

const selectCover = ({ file, onFinish, onError }: UploadCustomRequestOptions) => {
  const raw = file.file;
  if (!raw) {
    message.error("请选择图片文件");
    onError();
    return;
  }
  try {
    assertSupportedImage(raw);
  } catch (error) {
    message.error(error instanceof Error ? error.message : "Unsupported image format");
    onError();
    return;
  }
  if (raw.size > 10 * 1024 * 1024) {
    message.error("图片不能超过 10MB");
    onError();
    return;
  }
  releaseCoverPreview();
  coverFile.value = raw;
  coverPreview.value = URL.createObjectURL(raw);
  onFinish();
};

const parseTags = (text: string): string[] =>
  text
    .split(/[,，]/)
    .map((tag) => tag.trim())
    .filter(Boolean);

// ---------- 草稿自动保存（S-A01）：误刷新/误关标签页不丢长文本 ----------
// 只在客户端启用；密码类字段不落草稿；localStorage 中最多保留 24 小时，提交成功后清除。
const PROJECT_DRAFT_KEY = "submit-project-draft";
const DRAFT_SAVE_DEBOUNCE_MS = 600;
let draftTimer: ReturnType<typeof setTimeout> | undefined;

const isDraftWorthSaving = () =>
  Boolean(
    projectForm.title.trim()
    || projectForm.description.trim()
    || projectForm.introduction.trim()
    || projectForm.recruitmentNeeds.some((need) => need.skill.trim()),
  );

const persistProjectDraft = () => {
  if (typeof window === "undefined") return;
  if (!isDraftWorthSaving()) {
    clearProjectDraft();
    return;
  }
  const draft = {
    title: projectForm.title,
    type: projectForm.type,
    tagsText: projectForm.tagsText,
    introduction: projectForm.introduction,
    ownerName: projectForm.ownerName,
    ownerMinecraftId: projectForm.ownerMinecraftId,
    description: projectForm.description,
    publicContact: projectForm.publicContact,
    progress: projectForm.progress,
    recruitmentNeeds: projectForm.recruitmentNeeds.map(({ skill, count, work }) => ({ skill, count, work })),
    savedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(PROJECT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // 存储不可用（隐私模式/配额满）时静默放弃，不影响主流程。
  }
};

const clearProjectDraft = () => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PROJECT_DRAFT_KEY);
  } catch {
    // 存储不可用时不影响提交/重置主流程。
  }
};

const scheduleProjectDraft = () => {
  if (draftTimer) clearTimeout(draftTimer);
  draftTimer = setTimeout(persistProjectDraft, DRAFT_SAVE_DEBOUNCE_MS);
};

const restoreProjectDraft = () => {
  if (typeof window === "undefined") return;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(PROJECT_DRAFT_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  try {
    const draft = JSON.parse(raw) as Record<string, unknown>;
    if (typeof draft.savedAt !== "string") return;
    const savedAt = Date.parse(draft.savedAt);
    if (!Number.isFinite(savedAt)) {
      clearProjectDraft();
      return;
    }
    // 只恢复 24 小时内的草稿，过旧的内容直接丢弃。
    if (Date.now() - savedAt > 24 * 60 * 60 * 1000) {
      clearProjectDraft();
      return;
    }
    const restore = (key: keyof typeof projectForm) => {
      const value = draft[key];
      if (typeof value === "string") {
        (projectForm as Record<string, unknown>)[key] = value;
      }
    };
    restore("title");
    restore("type");
    restore("tagsText");
    restore("introduction");
    restore("ownerName");
    restore("ownerMinecraftId");
    restore("description");
    restore("publicContact");
    if (typeof draft.progress === "number") {
      projectForm.progress = Math.min(100, Math.max(0, draft.progress));
    }
    if (Array.isArray(draft.recruitmentNeeds)) {
      const needs = draft.recruitmentNeeds
        .filter((need): need is Record<string, unknown> => Boolean(need) && typeof need === "object")
        .slice(0, 20)
        .map((need) => ({
          id: String(Date.now() + Math.random()),
          skill: typeof need.skill === "string" ? need.skill : "",
          count: typeof need.count === "number" && need.count > 0 ? need.count : 1,
          work: typeof need.work === "string" ? need.work : "",
        }));
      if (needs.length) {
        projectForm.recruitmentNeeds = needs;
      }
    }
    message.info("已恢复上次未提交的草稿（密码不保存，请重新填写）");
  } catch {
    clearProjectDraft();
  }
};

watch(projectForm, scheduleProjectDraft, { deep: true });

onBeforeUnmount(() => {
  if (draftTimer) clearTimeout(draftTimer);
  persistProjectDraft();
});

const handleSubmitProject = async () => {
  try {
    await projectFormRef.value?.validate();
  } catch {
    return;
  }
  try {
    submitting.value = true;
    const ownerPassword = projectForm.ownerPassword.trim();
    let created = await submitProject({
      title: projectForm.title,
      type: projectForm.type,
      introduction: projectForm.introduction,
      tags: parseTags(projectForm.tagsText),
      ownerName: projectForm.ownerName,
      ownerMinecraftId: projectForm.ownerMinecraftId,
      description: projectForm.description,
      publicContact: projectForm.publicContact,
      ownerPassword,
      recruitmentNeeds: projectForm.recruitmentNeeds.map((need) => ({
        ...need,
        count: Number(need.count) || 1,
      })).filter((need) => need.skill.trim()),
      progress: projectForm.progress,
    });
    if (coverFile.value && created.id) {
      try {
        const coverUrl = await uploadProjectImage(created.id, ownerPassword, coverFile.value);
        created = await updateProject(created.id, ownerPassword, { coverImageUrl: coverUrl });
      } catch (error) {
        message.warning(error instanceof Error
          ? `项目已提交，但封面上传失败：${error.message}`
          : "项目已提交，但封面上传失败，可稍后在项目后台补充");
      }
    }
    // 后端返回的 controlPassword 是密文无法回显，这里把表单里的明文密码连同
    // 返回的项目信息存到 useLastSubmission，带到 /submit/success 做一次性展示
    writeSubmission({
      project: created,
      ownerPassword,
      submittedAt: new Date().toISOString(),
    });
    resetProject();
    await navigateTo("/submit/success");
  } catch (error) {
    message.error(error instanceof Error ? error.message : "提交失败，请确认后端接口是否已配置");
  } finally {
    submitting.value = false;
  }
};

const handleSubmitIdea = async () => {
  try {
    await ideaFormRef.value?.validate();
  } catch {
    return;
  }
  try {
    submitting.value = true;
    const submitted = await submitIdea({ ...ideaForm });
    if (submitted.id && submitted.trackingToken) {
      addAnonymousSubmission({
        kind: "idea",
        id: submitted.id,
        title: submitted.title || ideaForm.title,
        trackingToken: submitted.trackingToken,
        status: submitted.reviewStatus,
        submittedAt: submitted.createdAt || new Date().toISOString(),
      });
    }
    message.success("想法已提交，可在“我的提交”查看状态");
    Object.assign(ideaForm, {
      title: "",
      content: "",
      nickname: "",
      minecraftId: "",
    });
  } catch (error) {
    message.error(error instanceof Error ? error.message : "提交失败，请确认后端接口是否已配置");
  } finally {
    submitting.value = false;
  }
};

onMounted(() => {
  if (route.hash === "#idea") {
    mode.value = "idea";
  }
  restoreProjectDraft();
  window.addEventListener("beforeunload", persistProjectDraft);
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", persistProjectDraft);
  releaseCoverPreview();
});
</script>

<style scoped>
.mc-page {
  min-height: 100dvh;
  padding-bottom: 42px;
  color: #2d2418;
  background:
    radial-gradient(circle at 80% 8%, rgba(255, 215, 101, 0.44), transparent 21%),
    linear-gradient(rgba(97, 153, 202, 0.17) 1px, transparent 1px),
    linear-gradient(90deg, rgba(97, 153, 202, 0.17) 1px, transparent 1px),
    #dff0ff;
  background-size: auto, 26px 26px, 26px 26px, auto;
}

.submit-shell {
  width: min(900px, calc(100% - 28px));
  margin: 22px auto 0;
}

.tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
}

/* 把 Naive UI 卡片包成 Minecraft 风格的木边面板（原 .panel 阴影为 7px） */
:deep(.n-card) {
  border: 2px solid #5a3a21;
  box-shadow: 0 7px 0 #5a3a21;
}

.panel :deep(.n-card-content) {
  padding: 22px;
}

.panel :deep(.n-form) {
  display: grid;
  gap: 16px;
}

/* n-form-item 默认带 margin-bottom，这里由 n-form 的 grid gap 统一控制间距 */
.panel :deep(.n-form-item) {
  margin-bottom: 0;
}

/* 标签字重对齐原 label 的 font-weight: 900 */
.panel :deep(.n-form-item-label) {
  font-weight: 900;
}

.form-head p,
.form-head h1 {
  margin: 0;
}

.form-head p {
  color: #6b8f32;
  font-weight: 900;
}

.form-head h1 {
  margin-top: 5px;
  font-size: clamp(28px, 4vw, 46px);
}

.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.needs {
  display: grid;
  gap: 12px;
  padding: 14px;
  border: 2px solid #8b6a3d;
  border-radius: 10px;
  background: rgba(255, 248, 223, 0.72);
}

.needs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.need-row {
  display: grid;
  grid-template-columns: minmax(140px, 0.8fr) 90px minmax(220px, 1.2fr) auto;
  gap: 10px;
  align-items: start;
}

/* 招工需求行的输入控件填满各自网格列，n-input-number 在 90px 列内不溢出 */
.need-row :deep(.n-input),
.need-row :deep(.n-input-number) {
  width: 100%;
  min-width: 0;
}

.full-control {
  width: 100%;
}

.file-note {
  display: block;
  min-width: 0;
  margin-left: 10px;
  color: #795b36;
  overflow-wrap: anywhere;
}

.cover-preview {
  width: 100%;
  max-height: 360px;
  display: block;
  object-fit: cover;
  border: 2px solid #5a3a21;
  border-radius: 8px;
}

.password-note {
  margin: 0;
}

@media (width <= 760px) {
  .two-col,
  .need-row {
    grid-template-columns: 1fr;
  }
}
</style>
