export type ArticleStatus = 'DRAFT' | 'PUBLISHED' | 'WITHDRAWN' | 'DELETED';
export interface CategoryVO { id: number; name: string; slug: string; sort: number; articleCount?: number }
export interface TagVO { id: number; name: string; slug: string }
export interface ArticleListItemVO {
  id: number; title: string; slug: string; summary: string;
  coverKey?: string; category: CategoryVO; tags: TagVO[];
  publishedAt: string; updatedAt: string;
}
export interface ArticleDetailVO extends ArticleListItemVO {
  contentMd: string; status: ArticleStatus; version: number;
}
export interface ArticleSaveReq {
  title: string; slug?: string; summary: string; contentMd: string;
  coverKey?: string; categoryId: number; tagIds: number[]; version?: number;
}
export interface ArticleAdminVO {
  id: number; title: string; slug: string; status: ArticleStatus;
  version: number; categoryId: number; publishedAt: string; updatedAt: string;
}
export interface PageVO<T> { list: T[]; total: number; page: number; size: number }
export interface UploadVO { url: string; objectKey: string }
export interface LoginVO { token: string; expiresIn: number; nickname: string }
export interface Result<T> { code: number; message: string; data: T; traceId?: string }
