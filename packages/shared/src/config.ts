/** 站点级常量：名称/域名变更只改这里（架构文档 R-A4） */
export const SITE = {
  name: '栈记',
  nameEn: 'StackNote',
  description: '技术资料分享与知识沉淀',
  apiBase: '/api',
  /** 前后台同域：后台挂在 /admin/ 下，localStorage 共享，无需再改 hosts 访问 admin.stacknote.local */
  adminBase: '/admin',
  /** 全部文章列表页；已移除「归档」栏目（评估见 docs/06 第 10 章） */
  articlesBase: '/articles',
  mediaBase: '/media',
  /** nginx /media/ 反代到 minio 根，故完整 URL = /media/<bucket>/<cover_key> */
  mediaBucket: 'blog-media',
} as const;

/** cover_key 存的是 MinIO object key；缺封面返回 null，由调用方决定是否占位 */
export const coverUrl = (key?: string | null): string | null =>
  key ? `${SITE.mediaBase}/${SITE.mediaBucket}/${key}` : null;

/** 状态色仅三档 + 删除态，避免色板膨胀 */
export const STATUS_TONE = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  WITHDRAWN: 'danger',
  DELETED: 'muted',
} as const;
