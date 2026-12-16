export type ArticleStatus = 'DRAFT' | 'PUBLISHED' | 'WITHDRAWN' | 'DELETED';
export interface CategoryVO { id: number; name: string; slug: string; sort: number; articleCount?: number }
export interface TagVO { id: number; name: string; slug: string }
export interface ArticleListItemVO {
  id: number; title: string; slug: string; summary: string;
  coverKey?: string; category: CategoryVO; tags: TagVO[];
  publishedAt: string; updatedAt: string;
}
export interface ArticleDetailVO extends ArticleListItemVO {
  contentMd: string; status: ArticleStatus; version: number; themeSlug?: string | null;
}
export interface ArticleSaveReq {
  title: string; slug?: string; summary: string; contentMd: string;
  coverKey?: string; themeSlug?: string; categoryId: number; tagIds: number[]; version?: number;
}
export interface ArticleAdminVO {
  id: number; title: string; slug: string; status: ArticleStatus;
  version: number; categoryId: number; publishedAt: string; updatedAt: string;
}
/** 文章台账行：给后台列表展示标题、分类、标签与操作栏 */
export interface ArticleLedgerVO {
  id: number; title: string; slug: string; status: ArticleStatus; version: number;
  category: CategoryVO | null; tags: TagVO[];
  publishedAt: string; createdAt: string; updatedAt: string;
}
export interface PageVO<T> { list: T[]; total: number; page: number; size: number }
export interface UploadVO { url: string; objectKey: string }
export interface LoginVO { token: string; expiresIn: number; nickname: string }
export interface Result<T> { code: number; message: string; data: T; traceId?: string }

/** 风格市场（Typora 主题压缩包上传，上传即上架，暂无发布审核） */
export interface ThemeVO {
  id: number; slug: string; name: string; description: string;
  builtin: boolean; enabled: boolean; assetCount: number;
  cssBytes: number; usedByArticles: number; createdAt: string;
}
export interface ThemeUpdateReq { name?: string; description?: string; enabled?: boolean }
export interface TagAdminVO { id: number; name: string; slug: string; articleCount: number }
export interface TaxonomySaveReq { name: string; slug: string; sort?: number }
