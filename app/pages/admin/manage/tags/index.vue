<template>
  <main class="mc-page">
    <MinecraftSiteHeader/>

    <n-config-provider :theme="null" :theme-overrides="themeOverrides">
      <div v-if="loading" class="loading-state">
        <n-spin size="large"/>
      </div>

      <template v-else-if="session && isSuperAdmin">
        <n-card :bordered="false" class="manage-hero">
          <div class="hero-info">
            <p class="eyebrow">Tags · Dictionary</p>
            <h1>标签管理</h1>
            <span>维护全局项目标签字典：父子层级、是否可选、排序与说明，驱动投稿 / 项目墙 Cascader。</span>
          </div>
          <div class="hero-actions">
            <n-button size="large" @click="navigateTo('/admin/manage')">控制台</n-button>
            <n-button :loading="loadingTags" size="large" @click="loadTags">刷新</n-button>
            <n-button size="large" type="primary" @click="openCreate(null)">+ 新增标签</n-button>
            <n-button size="large" @click="handleLogout">退出登录</n-button>
          </div>
        </n-card>

        <n-card :bordered="false" class="toolbar">
          <n-space :size="10" align="center" wrap>
            <n-input
                v-model:value="keyword"
                class="search-input"
                clearable
                placeholder="按标签名搜索"
            />
            <span class="toolbar-count">共 {{ tags.length }} 个标签（含已删除 {{ deletedCount }} 个）</span>
          </n-space>
          <p class="toolbar-hint">
            标签最多分为两级，只有一级标签可以设为分组；删除标签会解除其全部项目关联并软删除，活跃子节点未清空前不可删除。
          </p>
        </n-card>

        <n-card :bordered="false" class="table-panel">
          <n-data-table
              :bordered="false"
              :columns="columns"
              :data="tableData"
              v-model:expanded-row-keys="expandedRowKeys"
              :pagination="false"
              :row-key="(row: TagRow) => row.key"
              :single-line="false"
              size="small"
          >
          </n-data-table>
        </n-card>
      </template>

      <n-empty v-else-if="session && !isSuperAdmin" class="empty-state" description="无权访问标签管理">
        <template #extra>
          <p class="empty-subtext">标签字典属于全局配置，仅总管理（SUPER_ADMIN）可维护。</p>
          <n-button type="primary" @click="navigateTo('/admin/manage')">返回控制台</n-button>
        </template>
      </n-empty>

      <n-empty v-else class="empty-state" description="尚未登录管理员账号">
        <template #extra>
          <n-button type="primary" @click="navigateTo('/admin')">前往登录</n-button>
        </template>
      </n-empty>

      <!-- 新增 / 编辑标签 -->
      <n-modal
          v-model:show="showFormModal"
          :bordered="false"
          :mask-closable="false"
          preset="card"
          style="width: min(560px, calc(100% - 28px))"
          :title="formTitle"
      >
        <n-form
            ref="formRef"
            :model="tagForm"
            :rules="tagRules"
            :show-require-mark="false"
            label-placement="top"
            @submit.prevent="handleSubmit"
        >
          <n-form-item label="标签名" path="name">
            <n-input v-model:value="tagForm.name" :maxlength="32" placeholder="去除首尾空格后全局唯一（忽略大小写）" show-count/>
          </n-form-item>
          <n-form-item label="父标签" path="parentId">
            <n-tree-select
                v-model:value="tagForm.parentId"
                :clearable="true"
                :disabled="parentLocked"
                :options="parentOptions"
                placeholder="留空为一级标签；选择后为二级标签"
            />
          </n-form-item>
          <div class="form-row">
            <n-form-item label="是否可选" path="selectable">
              <n-switch v-model:value="tagForm.selectable" :disabled="selectableLocked">
                <template #checked>可选（项目可关联）</template>
                <template #unchecked>仅分组</template>
              </n-switch>
            </n-form-item>
            <n-form-item label="排序" path="sortOrder">
              <n-input-number v-model:value="tagForm.sortOrder" :show-button="false" placeholder="同级内升序"/>
            </n-form-item>
          </div>
          <n-form-item label="说明" path="description">
            <n-input v-model:value="tagForm.description" :maxlength="255" placeholder="管理端备注（可选）"/>
          </n-form-item>
        </n-form>
        <template #footer>
          <div class="edit-footer">
            <n-button @click="showFormModal = false">取消</n-button>
            <n-button :loading="submitting" type="primary" @click="handleSubmit">
              {{ submitting ? "保存中..." : "保存" }}
            </n-button>
          </div>
        </template>
      </n-modal>
    </n-config-provider>
  </main>
</template>

<script lang="ts" setup>
import type {DataTableColumns, DataTableRowKey, FormInst, FormRules, TreeSelectOption} from "naive-ui";
import type {AdminSession} from "~/composables/useAdminAuth";
import type {TagAdminItem, TagSavePayload} from "~/types/projectHub";
import {h} from "vue";
import {NButton, NPopconfirm, NSpace, NTag} from "naive-ui";

definePageMeta({layout: false});

// n-data-table 通过 children 识别树形行并提供原生展开 / 收起控件。
interface TagRow extends TagAdminItem {
  key: number | string;
  children?: TagRow[];
}

const message = useMessage();
const {themeOverrides} = useMinecraftTheme();
const {read, clear} = useAdminAuth();
const {listTagsAdmin, createTagAdmin, updateTagAdmin, deleteTagAdmin, adminLogout} = useProjectHubApi();

const loading = ref(true);
const session = ref<AdminSession | null>(null);
const isSuperAdmin = computed(() => session.value?.role === "SUPER_ADMIN");

const tags = ref<TagAdminItem[]>([]);
const loadingTags = ref(false);
const keyword = ref("");
const expandedRowKeys = ref<DataTableRowKey[]>([]);

onMounted(async () => {
  session.value = read();
  loading.value = false;
  if (!session.value) {
    navigateTo("/admin");
    return;
  }
  if (isSuperAdmin.value) {
    await loadTags();
  }
});

const loadTags = async () => {
  loadingTags.value = true;
  try {
    const nextTags = await listTagsAdmin();
    tags.value = nextTags;
    const parentIds = new Set(nextTags.map((tag) => tag.parentId).filter((id) => id != null));
    expandedRowKeys.value = nextTags.filter((tag) => parentIds.has(tag.id)).map((tag) => tag.id);
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "加载标签列表失败");
    tags.value = [];
  } finally {
    loadingTags.value = false;
  }
};

const handleLogout = async () => {
  try {
    await adminLogout();
  } catch {
    // 忽略：token 可能已过期
  }
  clear();
  session.value = null;
  message.success("已退出管理员控制台");
  await navigateTo("/admin");
};

const deletedCount = computed(() => tags.value.filter((t) => t.deleted).length);

// 平铺列表 → n-data-table 树形行：根节点 parentId=null，子节点按 (sortOrder, id) 升序。
const buildTreeRows = (items: TagAdminItem[]): TagRow[] => {
  const byParent = new Map<number | string | null, TagAdminItem[]>();
  for (const it of items) {
    const key = it.parentId ?? null;
    const arr = byParent.get(key) ?? [];
    arr.push(it);
    byParent.set(key, arr);
  }
  const sortFn = (a: TagAdminItem, b: TagAdminItem) =>
      (a.sortOrder - b.sortOrder) || (Number(a.id) - Number(b.id));
  const build = (parentId: number | string | null): TagRow[] =>
      (byParent.get(parentId) ?? []).slice().sort(sortFn).map((tag) => {
        const children = build(tag.id);
        return {
          ...tag,
          key: tag.id,
          ...(children.length ? {children} : {}),
        };
      });
  return build(null);
};

// 搜索：按名称命中（忽略大小写）时退化为扁平列表，避免匹配项的父链丢失导致缩进错乱
const tableData = computed<TagRow[]>(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) {
    return buildTreeRows(tags.value);
  }
  return tags.value
      .filter((t) => (t.name ?? "").toLowerCase().includes(kw))
      .map((t) => ({...t, key: t.id}));
});

// n-data-table 的单元格只认 column.render，不识别 #{key} 插槽（naive-ui 2.44 无此能力），
// 故各列都用 render 函数复刻原 slot 模板的渲染。
const renderTagNameCell = (row: TagRow) => {
    const isChild = row.parentId != null;
    const nameChildren: ReturnType<typeof h>[] = [];
    nameChildren.push(h("strong", {
        class: ["tag-label", isChild ? "tag-label--child" : "tag-label--root", row.deleted ? "is-deleted" : undefined],
    }, row.name));
    if (row.deleted) {
        nameChildren.push(h(NTag, {bordered: false, round: true, size: "tiny", type: "error"}, {default: () => "已删除"}));
    }
    if (!row.selectable) {
        nameChildren.push(h(NTag, {bordered: false, round: true, size: "tiny", type: "warning"}, {default: () => "分组"}));
    }
    const cell = [h("span", {class: ["tag-name", isChild ? "tag-name--child" : undefined]}, nameChildren)];
    if (row.description) {
        cell.push(h("p", {class: ["tag-desc", isChild ? "tag-desc--child" : undefined]}, row.description));
    }
    return cell;
};

// 操作列：加子标签 / 编辑 / 删除（删除走 popconfirm 二次确认）。
const renderTagActions = (row: TagRow) =>
    h(
        NSpace,
        {size: 6, align: "center"},
        {
            default: () => [
                row.parentId == null ? h(
                    NButton,
                    {disabled: row.deleted, size: "tiny", onClick: () => openCreate(row.id)},
                    {default: () => "加子标签"},
                ) : null,
                h(
                    NButton,
                    {disabled: row.deleted, size: "tiny", type: "primary", ghost: true, onClick: () => openEdit(row)},
                    {default: () => "编辑"},
                ),
                h(
                    NPopconfirm,
                    {onPositiveClick: () => handleDelete(row)},
                    {
                        trigger: () =>
                            h(
                                NButton,
                                {disabled: row.deleted, ghost: true, size: "tiny", type: "error"},
                                {default: () => "删除"},
                            ),
                        default: () => deleteConfirmText(row),
                    },
                ),
            ],
        },
    );

const columns: DataTableColumns<TagRow> = [
    {title: "标签名", key: "name", render: renderTagNameCell},
    {
        title: "是否可选", key: "selectable", width: 110,
        render: (row) => h(NTag, {bordered: false, type: row.selectable ? "success" : "default", round: true, size: "small"}, {default: () => (row.selectable ? "可选" : "分组")}),
    },
    {title: "排序", key: "sortOrder", width: 80, render: (row) => row.sortOrder},
    {
        title: "关联项目", key: "projectCount", width: 110,
        render: (row) => h(NTag, {bordered: false, round: true, size: "small"}, {default: () => `${row.projectCount} 个`}),
    },
    {
        title: "状态", key: "deleted", width: 100,
        render: (row) => h(NTag, {bordered: false, type: row.deleted ? "error" : "success", round: true, size: "small"}, {default: () => (row.deleted ? "已删除" : "活跃")}),
    },
    {title: "操作", key: "actions", width: 230, render: renderTagActions},
];

// 只有活跃一级标签能作为父标签，从选择入口阻止创建第三级。
const buildParentOptions = (items: TagAdminItem[]): TreeSelectOption[] => {
  const sortFn = (a: TagAdminItem, b: TagAdminItem) =>
      (a.sortOrder - b.sortOrder) || (Number(a.id) - Number(b.id));
  return items
      .filter((it) => it.parentId == null)
      .slice()
      .sort(sortFn)
      .map((it) => ({
        label: it.name + (it.selectable ? "" : "（分组）"),
        key: it.id,
      }));
};

const parentOptions = computed(() =>
    buildParentOptions(tags.value.filter((t) => !t.deleted && t.id !== tagForm.id)),
);

/* ---------- 新增 / 编辑表单 ---------- */
const formRef = ref<FormInst | null>(null);
const showFormModal = ref(false);
const submitting = ref(false);

const tagForm = reactive({
  id: null as number | string | null,
  name: "",
  parentId: null as number | string | null,
  selectable: true,
  sortOrder: 0,
  description: "",
});

const tagRules: FormRules = {
  name: {required: true, message: "请填写标签名", trigger: ["blur", "input"]},
};

const formTitle = computed(() => (tagForm.id == null ? "新增标签" : "编辑标签"));
const editingTag = computed(() => tags.value.find((tag) => tag.id === tagForm.id));
const parentLocked = computed(() =>
    Boolean(editingTag.value && tags.value.some((tag) => !tag.deleted && tag.parentId === editingTag.value?.id)),
);
const selectableLocked = computed(() =>
    tagForm.parentId != null || Boolean(editingTag.value?.selectable && editingTag.value.projectCount > 0),
);

watch(() => tagForm.parentId, (parentId) => {
  if (parentId != null) {
    tagForm.selectable = true;
  }
});

const resetForm = () => {
  Object.assign(tagForm, {
    id: null,
    name: "",
    parentId: null,
    selectable: true,
    sortOrder: 0,
    description: "",
  });
};

const openCreate = (presetParentId: number | string | null) => {
  if (presetParentId != null) {
    const parent = tags.value.find((tag) => tag.id === presetParentId);
    if (!parent || parent.deleted || parent.parentId != null) {
      message.warning("只有活跃的一级标签可以添加子标签");
      return;
    }
  }
  resetForm();
  tagForm.parentId = presetParentId;
  showFormModal.value = true;
};

const openEdit = (row: TagRow) => {
  if (row.deleted) {
    return;
  }
  Object.assign(tagForm, {
    id: row.id,
    name: row.name ?? "",
    parentId: row.parentId ?? null,
    selectable: row.selectable,
    sortOrder: row.sortOrder,
    description: row.description ?? "",
  });
  showFormModal.value = true;
};

const handleSubmit = async () => {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  if (selectableLocked.value && !tagForm.selectable) {
    message.warning(tagForm.parentId != null ? "二级标签必须可选" : "有关联项目的标签不能改为仅分组");
    tagForm.selectable = true;
    return;
  }
  const payload: TagSavePayload = {
    name: tagForm.name.trim(),
    parentId: tagForm.parentId,
    selectable: tagForm.selectable,
    sortOrder: Number(tagForm.sortOrder) || 0,
    description: tagForm.description.trim() || null,
  };
  try {
    submitting.value = true;
    if (tagForm.id == null) {
      await createTagAdmin(payload);
      message.success(`标签「${payload.name}」已新增`);
    } else {
      await updateTagAdmin(tagForm.id, payload);
      message.success(`标签「${payload.name}」已更新`);
    }
    showFormModal.value = false;
    await loadTags();
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "保存失败，请稍后再试");
  } finally {
    submitting.value = false;
  }
};

const deleteConfirmText = (row: TagRow) =>
    row.projectCount > 0
        ? `该标签当前关联 ${row.projectCount} 个项目，删除将解除这些关联，且不可在前端恢复。确定删除「${row.name}」吗？`
        : `确定删除标签「${row.name}」吗？`;

const handleDelete = async (row: TagRow) => {
  try {
    const res = await deleteTagAdmin(row.id);
    message.success(`已删除标签「${row.name}」，解除 ${res.affectedProjects} 个项目关联`);
    await loadTags();
  } catch (error) {
    message.error(error instanceof Error && error.message ? error.message : "删除失败，请稍后再试");
  }
};
</script>

<style scoped>
.mc-page {
  min-height: 100dvh;
  padding-bottom: 42px;
  color: #2d2418;
  background: radial-gradient(circle at 80% 8%, rgba(255, 215, 101, 0.44), transparent 21%),
  linear-gradient(rgba(97, 153, 202, 0.17) 1px, transparent 1px),
  linear-gradient(90deg, rgba(97, 153, 202, 0.17) 1px, transparent 1px),
  #dff0ff;
  background-size: auto, 26px 26px, 26px 26px, auto;
}

.manage-hero,
.toolbar,
.table-panel,
.empty-state,
.loading-state {
  width: min(1080px, calc(100% - 28px));
  margin: 22px auto 0;
}

.loading-state {
  display: grid;
  place-items: center;
  padding: 80px 0;
}

:deep(.n-card) {
  border: 2px solid #5a3a21;
  box-shadow: 0 6px 0 #5a3a21;
}

.manage-hero :deep(.n-card__content) {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.hero-info {
  min-width: 0;
}

.eyebrow {
  margin: 0;
  color: #6b8f32;
  font-weight: 900;
  font-size: 13px;
  letter-spacing: 0.12em;
}

.hero-info h1 {
  margin: 6px 0 0;
  font-size: clamp(26px, 3.4vw, 40px);
  line-height: 1.08;
  color: #2d2418;
}

.hero-info span {
  display: block;
  margin-top: 8px;
  color: #60462b;
  font-weight: 700;
}

.hero-actions {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.search-input {
  width: 240px;
}

.toolbar-count {
  color: #795b36;
  font-weight: 700;
  font-size: 14px;
}

.toolbar-hint {
  margin: 10px 0 0;
  color: #795b36;
  font-size: 13px;
  line-height: 1.7;
}

/* 表格内的标签名单元格：树形缩进由 n-data-table 负责。 */
.tag-name {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
}

.tag-name--child,
.tag-desc--child {
  margin-left: 12px;
}

.tag-name--child {
  max-width: calc(100% - 12px);
}

.tag-label {
  display: inline-block;
  max-width: 100%;
  padding: 3px 8px;
  border: 1px solid;
  border-radius: 4px;
  font-weight: 900;
  line-height: 1.4;
  overflow-wrap: anywhere;
  box-shadow: 2px 2px 0 rgba(90, 58, 33, 0.2);
}

.tag-label--root {
  color: #5a3a21;
  background: #fff0b8;
  border-color: #a46d24;
}

.tag-label--child {
  color: #31551f;
  background: #e7f5d7;
  border-color: #6b8f32;
}

.tag-label.is-deleted {
  color: #a14a3b;
  background: #f9e1dc;
  border-color: #b85b4a;
  text-decoration: line-through;
  box-shadow: none;
}

.tag-desc {
  margin: 4px 0 0;
  color: #795b36;
  font-size: 12px;
  line-height: 1.5;
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.form-row :deep(.n-form-item) {
  margin-bottom: 0;
}

.edit-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.empty-state {
  width: min(560px, calc(100% - 28px));
  margin: 80px auto 0;
}

.empty-subtext {
  margin: 8px 0 16px;
  color: #60462b;
  line-height: 1.7;
}

@media (width <= 720px) {
  .manage-hero :deep(.n-card__content) {
    flex-direction: column;
    align-items: flex-start;
  }

  .form-row {
    grid-template-columns: 1fr;
  }
}
</style>
