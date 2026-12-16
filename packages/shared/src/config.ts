/** 站点级常量：名称/域名变更只改这里（架构文档 R-A4） */
export const SITE = {
  name: '栈记',
  nameEn: 'StackNote',
  description: '技术资料分享与知识沉淀',
  apiBase: '/api',
  adminBase: '/admin',
  mediaBase: '/media',
} as const;

/** 状态色仅三档 + 删除态，避免色板膨胀 */
export const STATUS_TONE = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  WITHDRAWN: 'danger',
  DELETED: 'muted',
} as const;
