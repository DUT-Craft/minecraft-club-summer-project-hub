<template>
  <main class="mc-page">
    <MinecraftSiteHeader />

    <n-config-provider :theme="null" :theme-overrides="themeOverrides">
      <n-card class="page-head" :bordered="false">
        <div class="head-info">
          <span class="head-eyebrow">Idea Wall</span>
          <h1>想法墙</h1>
          <span v-if="approvedIdeaCount" class="head-count">已公开 {{ approvedIdeaCount }} 条</span>
        </div>
        <n-button size="large" type="primary" @click="navigateTo('/submit#idea')">
          提交想法
        </n-button>
      </n-card>

      <n-alert
        v-if="publicDataError"
        class="data-alert"
        :bordered="false"
        type="error"
        title="公开想法加载失败"
      >
        {{ publicDataError }}
        <n-button size="small" @click="loadIdeas">重新加载</n-button>
      </n-alert>

      <div v-if="!publicDataError && loading" class="loading-state">
        <n-spin size="large" />
      </div>

      <div v-else-if="!publicDataError && ideas.length" class="idea-grid">
        <n-card v-for="idea in ideas" :key="idea.id" class="idea-card" :bordered="false">
          <span class="idea-date">{{ formatDate(idea.createdAt) }}</span>
          <h2 class="idea-title">{{ idea.title }}</h2>
          <p class="idea-content">{{ idea.content }}</p>
          <strong class="idea-author">
            {{ idea.nickname || "匿名同学" }}
            <small v-if="idea.minecraftId">/ {{ idea.minecraftId }}</small>
          </strong>
        </n-card>
      </div>

      <n-empty
        v-else-if="!publicDataError"
        class="empty-space"
        description="想法墙还没有公开内容"
      >
        <template #extra>
          <n-button type="primary" @click="navigateTo('/submit#idea')">提交想法</n-button>
        </template>
      </n-empty>
    </n-config-provider>
  </main>
</template>

<script setup lang="ts">
import type { Idea } from "~/types/projectHub";
import { getHttpErrorMessage } from "~/composables/useHttp";


definePageMeta({
  layout: false,
});

// 数据源（openapi.json）：
// - 想法列表：GET /api/project/minds?status=APPROVED（已按 APPROVED 过滤，组合式函数内按创建时间倒序）
// - 想法总数：GET /api/project/minds/count/approved（用于头部统计）
const { loadPublicIdeas, loadApprovedIdeaCount } = useProjectHubApi();
const ideas = ref<Idea[]>([]);
const approvedIdeaCount = ref(0);
const publicDataError = ref("");
// 加载中标志：避免数据未返回时闪现“想法墙还没有公开内容”空态。
const loading = ref(true);

const loadIdeas = async () => {
  publicDataError.value = "";
  loading.value = true;
  try {
    const [list, count] = await Promise.all([
      loadPublicIdeas(),
      loadApprovedIdeaCount(),
    ]);
    ideas.value = list;
    approvedIdeaCount.value = count;
  } catch (error) {
    publicDataError.value = getHttpErrorMessage(error, "公开想法加载失败，请稍后重试");
  } finally {
    loading.value = false;
  }
};

onMounted(loadIdeas);

// Minecraft 暖色主题（草地绿主色 + 羊皮纸卡片），见 useMinecraftTheme
const { themeOverrides } = useMinecraftTheme();

const formatDate = (value: string) => value ? new Date(value).toLocaleDateString("zh-CN") : "未记录日期";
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

.page-head,
.idea-grid,
.empty-space,
.data-alert,
.loading-state {
  width: min(1180px, calc(100% - 28px));
  margin: 22px auto 0;
}

.loading-state {
  display: grid;
  place-items: center;
  padding: 80px 0;
}

/* 把 Naive UI 卡片包成 Minecraft 风格的木边面板 */
:deep(.n-card) {
  border: 2px solid #5a3a21;
  box-shadow: 0 6px 0 #5a3a21;
}

.page-head :deep(.n-card-content) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.head-eyebrow {
  display: block;
  color: #6b8f32;
  font-weight: 900;
  font-size: 13px;
}

.head-info h1 {
  margin: 6px 0 0;
  font-size: clamp(32px, 4vw, 52px);
  line-height: 1.08;
  color: #2d2418;
}

.head-count {
  display: block;
  margin-top: 6px;
  color: #795b36;
  font-size: 13px;
  font-weight: 700;
}

.idea-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 16px;
}

.idea-date {
  display: block;
  color: #6b8f32;
  font-size: 13px;
  font-weight: 900;
}

.idea-title {
  margin: 8px 0 10px;
  font-size: 22px;
  color: #2d2418;
}

.idea-content {
  margin: 0;
  color: #60462b;
  line-height: 1.75;
  white-space: pre-wrap;
}

.idea-author {
  display: block;
  margin-top: 16px;
  color: #2d2418;
}

.idea-author small {
  color: #795b36;
}

@media (width <= 680px) {
  .page-head :deep(.n-card-content) {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
