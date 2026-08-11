const MIN_PROJECT_CONTROL_PASSWORD_LENGTH = 6;
const MAX_PROJECT_CONTROL_PASSWORD_BYTES = 72;

export const validateProjectControlPassword = (value: string, emptyMessage = "项目控制密码不能为空") => {
  const normalized = value.trim();
  if (!normalized) {
    return new Error(emptyMessage);
  }
  if (normalized.length < MIN_PROJECT_CONTROL_PASSWORD_LENGTH) {
    return new Error(`项目控制密码至少需要 ${MIN_PROJECT_CONTROL_PASSWORD_LENGTH} 位`);
  }
  if (new TextEncoder().encode(normalized).length > MAX_PROJECT_CONTROL_PASSWORD_BYTES) {
    return new Error(`项目控制密码的 UTF-8 长度不能超过 ${MAX_PROJECT_CONTROL_PASSWORD_BYTES} 字节`);
  }
  return null;
};
