<template>
  <main class="hub-page">
    <MinecraftSiteHeader />

    <n-config-provider :theme="null" :theme-overrides="themeOverrides">
      <div v-if="publicDataError" class="wide-shell data-alert">
        <n-alert :bordered="false" type="error" title="公开数据加载失败">
          {{ publicDataError }}
          <n-button size="small" @click="loadPublicData">重新加载</n-button>
        </n-alert>
      </div>
      <section class="grid-paper">
        <div class="wide-shell hero-shell">
          <section class="hero-copy">
            <n-tag class="hero-chip" type="info" :bordered="false">
              暑假共创 / 公开项目实时更新
            </n-tag>

            <h1>Minecraft 暑假共创项目站</h1>
            <p class="lead">
              集中展示社团项目、收集玩法灵感、处理加入申请。项目状态和制作进度会持续更新。
            </p>

            <div class="tag-row" :aria-label="hotTags.length ? '公开项目标签' : '站点入口'">
              <n-tag
                v-for="tag in heroTags"
                :key="tag"
                type="success"
                size="small"
              >
                {{ tag }}
              </n-tag>
            </div>

            <div class="actions">
              <n-button
                v-for="action in heroActions"
                :key="action.to"
                :type="action.primary ? 'primary' : 'default'"
                size="large"
                @click="navigateTo(action.to)"
              >
                {{ action.label }}
              </n-button>
            </div>

            <div class="stats-grid">
              <n-card v-for="stat in stats" :key="stat.label" class="stat" size="small">
                <n-skeleton v-if="loadingStats" height="28px" width="72px" :sharp="false" />
                <n-statistic v-else :label="stat.label" :value="stat.value" />
              </n-card>
            </div>
          </section>

          <section class="hero-art-wrap">
            <figure class="hero-art">
              <n-image
                preview-disabled
                class="hero-image"
                src="/assets/catgirl-concepts/catgirl-sky-island.webp"
                alt="像素方块风格的猫娘社成员在空岛基地整理项目计划"
                :img-props="{ loading: 'eager', decoding: 'async' }"
              />
              <figcaption>
                空岛基地已开工 · 暑假共创招募中
              </figcaption>
            </figure>

            <div class="mini-grid">
              <n-card class="mini-card" size="small">
                <strong>真实公开数据</strong>
                <span>{{ projectCountHint }}</span>
              </n-card>
              <n-card class="mini-card" size="small">
                <strong>公开规则</strong>
                <span>投稿会先进入后台，处理后会按项目状态和进度公开展示</span>
              </n-card>
            </div>
          </section>
        </div>

        <div class="wide-shell portal-section">
          <section class="portal-grid">
            <NuxtLink
              v-for="entry in portalEntries"
              :key="entry.to"
              :to="entry.to"
              class="portal-card-link"
              no-prefetch
            >
              <n-card class="portal-card" size="small" :content-style="'padding: 0;'">
                <span class="portal-image">
                  <img :src="entry.image" :alt="entry.title" loading="lazy" decoding="async">
                  <n-tag class="portal-kicker" type="warning" size="small">{{ entry.kicker }}</n-tag>
                </span>
                <span class="portal-body">
                  <span class="portal-head">
                    <strong>{{ entry.title }}</strong>
                    <n-tag class="portal-icon" size="small" round>
                      {{ entry.action }}
                    </n-tag>
                  </span>
                  <span class="portal-text">{{ entry.text }}</span>
                  <n-button text type="primary" class="portal-action">{{ entry.action }}</n-button>
                </span>
              </n-card>
            </NuxtLink>
          </section>

          <section class="future-panel">
            <img
              class="future-image"
              src="/assets/catgirl-concepts/catgirl-cave-adventure.webp"
              alt="像素方块风格的猫娘社成员在洞穴中探索矿物和新路线"
              loading="lazy"
              decoding="async"
            >
            <div class="future-overlay" />
            <div class="future-copy">
              <n-tag class="future-chip" type="warning" size="small">
                玩法灵感
              </n-tag>
              <h2>把还没成形的玩法，先写进想法墙</h2>
              <p>
                无论是建筑主题、小游戏机制还是联机活动，都可以先提交想法，等更多成员一起补完并发展成暑假项目。
              </p>
              <n-button class="future-button" size="large" @click="navigateTo('/submit#idea')">
                先提交一个点子
              </n-button>
            </div>
          </section>
        </div>

        <div class="grass-strip" />
      </section>
    </n-config-provider>
  </main>
</template>

<script setup lang="ts">

import type { Project } from "~/types/projectHub";
import { getHttpErrorMessage } from "~/composables/useHttp";

definePageMeta({
  layout: false,
});

// Minecraft 暖色主题（草地绿主色 + 羊皮纸卡片 + 木边输入），见 useMinecraftTheme。
// app.vue 是全局暗色主题，这里用局部 n-config-provider 切回浅色，与 mall / submit 等页一致。
const { themeOverrides } = useMinecraftTheme();

// 首页项目统计与项目广场使用同一份公开项目目录，避免数字与实际卡片范围不一致。
const { loadPublicProjects, loadApprovedIdeaCount } = useProjectHubApi();

// 接口层已按状态过滤，这里保存的就是可直接公开展示的数据
const approvedProjects = ref<Project[]>([]);
// 公开项目 / 想法总数走专用 count 接口，无需拉全量列表只为取 length
const approvedProjectCount = ref(0);
const approvedIdeaCount = ref(0);
const publicDataError = ref("");
// 统计卡加载中标志：避免数据未返回时闪现“暂无公开项目”误导文案。
const loadingStats = ref(true);

// 首页入口按钮：label 与路由集中维护，避免模板里散落多个 navigateTo
const heroActions = [
  { label: "浏览项目", to: "/mall", primary: true },
  { label: "投稿项目", to: "/submit", primary: true },
  { label: "提交想法", to: "/submit#idea", primary: false },
  { label: "查看想法", to: "/ideas", primary: false },
];

const portalEntries = [
  {
    to: "/mall",
    image: "/assets/catgirl-concepts/catgirl-farm-base.webp",
    kicker: "全部公开项目",
    title: "浏览正在招人的项目",
    text: "看项目介绍、招工需求、动态和公开评论，找到合适的项目后直接申请加入。",
    action: "进入项目列表",
  },
  {
    to: "/submit",
    image: "/assets/catgirl-concepts/catgirl-survival-plaza.webp",
    kicker: "项目投稿",
    title: "把你的暑假计划挂出来",
    text: "把项目标题、介绍和招工需求写清楚，后台处理后就会按筹备、招募或制作状态展示。",
    action: "提交项目草案",
  },
  {
    to: "/ideas",
    image: "/assets/catgirl-concepts/catgirl-campfire-planning.webp",
    kicker: "灵感收集",
    title: "围着营火讨论新玩法",
    text: "还没形成项目也没关系，先把玩法点子放到想法墙，等人一起完善。",
    action: "查看想法墙",
  },
];

const loadPublicData = async () => {
  publicDataError.value = "";
  loadingStats.value = true;
  try {
    const [projects, ideaCount] = await Promise.all([
      loadPublicProjects(),
      loadApprovedIdeaCount(),
    ]);
    approvedProjects.value = projects;
    approvedProjectCount.value = projects.length;
    approvedIdeaCount.value = ideaCount;
  } catch (error) {
    approvedProjects.value = [];
    approvedProjectCount.value = 0;
    approvedIdeaCount.value = 0;
    publicDataError.value = getHttpErrorMessage(error, "公开数据加载失败，请稍后重试");
  } finally {
    loadingStats.value = false;
  }
};

onMounted(loadPublicData);

// 招募岗位 = 所有公开项目 recruitmentNeeds.count 之和（由 needMembers.number 映射）
const openPositions = computed(() =>
  approvedProjects.value
    .flatMap((project) => project.recruitmentNeeds ?? [])
    .reduce((total, need) => total + (need.count || 0), 0),
);

// 汇总项目类型 + 标签（skills 由 object-items 的 tags 映射而来），取出现次数最多的 4 个
const hotTags = computed(() => buildHotTags(approvedProjects.value));
const heroTags = computed(() =>
  hotTags.value.length ? hotTags.value : ["项目投稿", "想法收集", "制作中项目", "招募岗位"],
);

const projectCountHint = computed(() =>
  approvedProjectCount.value
      ? `已有 ${approvedProjectCount.value} 个公开项目`
    : "暂无公开项目，投稿后会进入后台处理",
);

// 顶部三张统计卡：标签与取值放在一起，模板直接 v-for 渲染
const stats = computed(() => [
  { label: "公开项目", value: approvedProjectCount.value },
  { label: "公开想法", value: approvedIdeaCount.value },
  { label: "招募岗位", value: openPositions.value },
]);

function buildHotTags(projects: Project[]) {
  const counts = new Map<string, number>();
  for (const project of projects) {
    for (const tag of [project.type, ...(project.skills ?? [])]) {
      const key = tag.trim();
      if (key) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
    .map(([tag]) => tag)
    .slice(0, 4);
}
</script>

<style scoped>
/* 与 mall / submit / ideas 等页一致的浅色网格底：蓝白格子 + 暖色光晕 */
.hub-page {
  min-height: 100dvh;
  padding-bottom: 24px;
  color: #4f3924;
  background:
    radial-gradient(circle at 80% 8%, rgba(255, 215, 101, 0.44), transparent 21%),
    linear-gradient(rgba(97, 153, 202, 0.17) 1px, transparent 1px),
    linear-gradient(90deg, rgba(97, 153, 202, 0.17) 1px, transparent 1px),
    #dff0ff;
  background-size: auto, 26px 26px, 26px 26px, auto;
}

.grid-paper {
  position: relative;
  overflow: hidden;
}

/* 站点头部默认 1180px，首页内容区是 1360px，这里把头部拉到与 .wide-shell 同宽对齐 */
:deep(.mc-header) {
  width: min(1360px, calc(100% - 32px));
}

/* 统一给 Naive UI 卡片加上木边 + 偏移阴影，和 mall / submit 等页保持同一套卡片语言 */
:deep(.n-card) {
  border: 2px solid #5a3a21;
  box-shadow: 0 4px 0 rgba(90, 58, 33, 0.45);
}

.wide-shell {
  width: min(1360px, calc(100% - 32px));
  margin-inline: auto;
}

.hero-shell {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(420px, 1.08fr);
  align-items: center;
  gap: 40px;
  min-height: 520px;
  padding-block: 32px 28px;
}

.hero-copy {
  max-width: 620px;
  padding-block: 16px;
}

.hero-chip {
  margin-bottom: 20px;
}

h1 {
  max-width: 9.6em;
  margin: 0;
  color: #2d2418;
  font-size: clamp(48px, 5.9vw, 86px);
  font-weight: 900;
  line-height: 0.96;
  letter-spacing: 0;
}

.lead {
  max-width: 590px;
  margin: 20px 0 0;
  color: #60462b;
  font-size: clamp(16px, 1.35vw, 19px);
  font-weight: 500;
  line-height: 1.72;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-width: 560px;
  margin-top: 16px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 28px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 28px;
}

.stat {
  min-height: 88px;
}

.hero-art-wrap {
  position: relative;
  justify-self: stretch;
}

.hero-art {
  position: relative;
  overflow: hidden;
  margin: 0;
  border: 2px solid #5a3a21;
  border-radius: 10px;
  background: #fff8df;
  box-shadow: 0 6px 0 rgba(90, 58, 33, 0.5);
}

.hero-image,
.hero-image :deep(img) {
  width: 100%;
  aspect-ratio: 16 / 10;
  display: block;
  object-fit: cover;
  object-position: center;
}

.hero-art figcaption {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 2px solid #5a3a21;
  border-radius: 8px;
  background: rgba(255, 248, 223, 0.94);
  backdrop-filter: blur(8px);
  padding: 9px 12px;
  color: #4f3924;
  font-size: 14px;
  font-weight: 800;
}

.mini-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.mini-card strong {
  display: block;
  color: #2d2418;
  font-size: 14px;
  font-weight: 900;
  line-height: 1.3;
}

.mini-card span {
  display: block;
  margin-top: 6px;
  color: #795b36;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.65;
}

.portal-section {
  padding-bottom: 28px;
}

.portal-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.portal-card-link {
  color: #4f3924;
  text-decoration: none;
}

.portal-card {
  display: grid;
  overflow: hidden;
  color: #4f3924;
  text-decoration: none;
  transition: transform 160ms ease, box-shadow 160ms ease;
}

.portal-card-link:hover .portal-card {
  transform: translateY(-4px);
  box-shadow: 0 8px 0 rgba(90, 58, 33, 0.5);
}

.portal-image {
  position: relative;
  display: block;
  height: clamp(160px, 16vw, 260px);
  overflow: hidden;
  background: #fff8df;
}

.portal-image img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  transition: transform 300ms ease;
}

.portal-card-link:hover .portal-image img {
  transform: scale(1.03);
}

.portal-kicker {
  position: absolute;
  left: 12px;
  top: 12px;
}

.portal-body {
  display: grid;
  gap: 9px;
  padding: 16px;
}

.portal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.portal-head strong {
  color: #2d2418;
  font-size: 20px;
  font-weight: 900;
  line-height: 1.25;
}

.portal-icon {
  flex: 0 0 auto;
}

.portal-text {
  min-height: 56px;
  color: #795b36;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.75;
}

.portal-action {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: fit-content;
  margin-top: 4px;
}

.portal-action::after {
  content: "→";
}

.future-panel {
  position: relative;
  min-height: 320px;
  overflow: hidden;
  margin-top: 20px;
  border: 2px solid #5a3a21;
  border-radius: 10px;
  background: #fff8df;
  box-shadow: 0 6px 0 rgba(90, 58, 33, 0.5);
}

.future-image,
.future-image :deep(img) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  object-position: center 48%;
}

/* 浅色版遮罩：左侧羊皮纸实底托住深色文字，右侧渐隐露出底图 */
.future-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(255, 248, 223, 0.96), rgba(255, 248, 223, 0.74) 48%, rgba(255, 248, 223, 0.12));
}

.future-copy {
  position: relative;
  max-width: 640px;
  padding: 28px;
  color: #4f3924;
}

.future-chip {
  margin: 0 0 14px;
}

.future-copy h2 {
  margin: 0;
  color: #2d2418;
  font-size: clamp(28px, 3vw, 45px);
  font-weight: 900;
  line-height: 1.12;
}

.future-copy p {
  max-width: 560px;
  margin: 14px 0 0;
  color: #60462b;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.75;
}

.future-button {
  margin-top: 18px;
}

/* 底部草地块，呼应 Minecraft 草方块顶面 */
.grass-strip {
  height: 14px;
  margin-top: 8px;
  border-top: 2px solid #2d2418;
  border-bottom: 2px solid #2d2418;
  background: linear-gradient(#76b850, #54903a);
}

@media (width <= 1020px) {
  .hero-shell {
    grid-template-columns: 1fr;
  }

  .hero-copy {
    max-width: none;
  }

  .portal-grid {
    grid-template-columns: 1fr;
  }

}

@media (width <= 720px) {
  .hero-shell {
    min-height: 0;
    padding-block: 24px;
  }

  h1 {
    font-size: clamp(46px, 14vw, 64px);
  }

  .stats-grid,
  .mini-grid {
    grid-template-columns: 1fr;
  }

  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .future-copy {
    padding: 22px;
  }
}
</style>
