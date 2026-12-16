import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  SITE, api, coverUrl, renderMarkdown, setTheme,
  type ArticleDetailVO, type ArticleListItemVO, type CategoryVO,
  type PageVO, type TagVO,
} from '@stacknote/shared';
import { ArticleRow, Cover, Meta, SiteFooter, SiteHeader, formatDate } from './ui';

type ListQuery = { key: string; url: string };

function useArticles(q: ListQuery) {
  return useQuery({
    queryKey: ['articles', q.key],
    queryFn: () => api.get<PageVO<ArticleListItemVO>>(q.url),
  });
}

function useTags() {
  return useQuery({ queryKey: ['tags'], queryFn: () => api.get<TagVO[]>('/tags') });
}

function useCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: () => api.get<CategoryVO[]>('/categories') });
}

function Loading({ text = '正在载入…' }: { text?: string }) {
  return <div className="sn-empty">{text}</div>;
}

/** 前台首页：Hero → FEATURED WRITING → chips → 置顶大卡 → 紧凑列表 → Footer */
export function Home() {
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const q: ListQuery = activeTag
    ? { key: `tag:${activeTag}`, url: `/articles?tag=${encodeURIComponent(activeTag)}&page=1&size=10` }
    : { key: 'all', url: '/articles?page=1&size=10' };
  const { data, isLoading, isError } = useArticles(q);
  const tags = useTags();
  const categories = useCategories();

  const list = data?.list ?? [];
  const featured = list[0];
  const rest = list.slice(1);
  const total = data?.total ?? 0;

  return (
    <>
      <SiteHeader active="home" />
      <main className="sn-main">
        <section className="sn-hero">
          <div className="sn-hero-copy">
            <span className="sn-eyebrow">Frontend / Writing / Systems</span>
            <h1 className="sn-hero-title">{'把踩过的坑，\n写成可以复用的答案。'}</h1>
            <p className="sn-hero-sub">
              {'这里存放可以反复查阅的笔记，而不是转瞬即逝的结论。\n从渲染流程、工程化设计体系，到每一次真实排查记录。'}
            </p>
            <div className="sn-cta-row">
              <Link to={featured ? `/articles/${featured.slug}` : SITE.articlesBase} className="sn-btn sn-btn-primary">阅读最新文章</Link>
              <Link to={SITE.articlesBase} className="sn-btn sn-btn-ghost">查看全部</Link>
            </div>
            <span className="sn-hero-meta">
              {total} 篇文章 &nbsp;·&nbsp; {categories.data?.length ?? 0} 个专栏 &nbsp;·&nbsp; 持续更新
            </span>
          </div>
          <Cover url={coverUrl(featured?.coverKey)} label="封面图 16:9 · 每篇文章必填" />
        </section>

        <section className="sn-section">
          <div className="sn-section-head">
            <div className="sn-section-title-group">
              <span className="sn-eyebrow">Featured Writing</span>
              <h2 className="sn-section-title">最近写作</h2>
            </div>
            <Link to={SITE.articlesBase} className="sn-text-link">查看全部</Link>
          </div>

          <div className="sn-chips">
            <button className="sn-chip" aria-pressed={activeTag === null} onClick={() => setActiveTag(null)}>全部</button>
            {(tags.data ?? []).map((t) => (
              <button key={t.id} className="sn-chip" aria-pressed={activeTag === t.slug}
                onClick={() => setActiveTag(activeTag === t.slug ? null : t.slug)}>{t.name}</button>
            ))}
          </div>

          {isLoading ? <Loading /> : isError ? <Loading text="文章载入失败，请稍后重试" /> : (
            <>
              {featured && (
                <Link to={`/articles/${featured.slug}`} className="sn-featured">
                  <Cover url={coverUrl(featured.coverKey)} className="sn-featured-cover" label="无封面" />
                  <div className="sn-featured-body">
                    <span className="sn-badge">置顶</span>
                    <Meta article={featured} />
                    <h3 className="sn-featured-title">{featured.title}</h3>
                    <p className="sn-featured-summary">{featured.summary || '（暂无摘要）'}</p>
                    <div className="sn-author">
                      <span className="sn-author-avatar" />
                      <span>{SITE.name} · {formatDate(featured.publishedAt)}</span>
                    </div>
                  </div>
                </Link>
              )}
              {rest.length > 0
                ? <div className="sn-list">{rest.map((a) => <ArticleRow key={a.id} article={a} />)}</div>
                : !featured && <div className="sn-empty">这个标签下还没有已发布的文章</div>}
            </>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/** 全部文章：分页 / 标签 / 分类筛选页（已合并原「归档」栏目） */
export function AllArticles() {
  const [params, setParams] = useSearchParams();
  const tag = params.get('tag') ?? '';
  const category = params.get('category') ?? '';
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const url = `/articles?page=${page}&size=10`
    + (tag ? `&tag=${encodeURIComponent(tag)}` : '')
    + (category ? `&category=${encodeURIComponent(category)}` : '');
  const { data, isLoading, isError } = useArticles({ key: url, url });
  const tags = useTags();

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    next.delete('page');
    setParams(next);
  };

  return (
    <>
      <SiteHeader active="articles" />
      <main className="sn-main">
        <div className="sn-archive-head">
          <span className="sn-eyebrow">All Articles</span>
          <h1 className="sn-archive-title">{tag ? `标签：${tag}` : category ? `专栏：${category}` : '全部文章'}</h1>
          <span className="sn-meta">共 {data?.total ?? 0} 篇 · 按发布时间倒序</span>
        </div>
        <section className="sn-section" style={{ paddingTop: 0 }}>
          <div className="sn-chips">
            <button className="sn-chip" aria-pressed={!tag} onClick={() => setParam('tag', null)}>全部</button>
            {(tags.data ?? []).map((t) => (
              <button key={t.id} className="sn-chip" aria-pressed={tag === t.slug}
                onClick={() => setParam('tag', tag === t.slug ? null : t.slug)}>{t.name}</button>
            ))}
          </div>
          {isLoading ? <Loading /> : isError ? <Loading text="文章列表载入失败" /> : (
            <div className="sn-list">
              {(data?.list ?? []).map((a) => <ArticleRow key={a.id} article={a} />)}
              {(!data || data.list.length === 0) && <div className="sn-empty">暂无已发布的文章</div>}
            </div>
          )}
          {data && data.total > data.size && (
            <div className="sn-pager">
              <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={page <= 1}
                onClick={() => setParams(new URLSearchParams({ ...Object.fromEntries(params), page: String(page - 1) }))}>上一页</button>
              <span className="sn-meta">第 {page} / {Math.ceil(data.total / data.size)} 页</span>
              <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={page * data.size >= data.total}
                onClick={() => setParams(new URLSearchParams({ ...Object.fromEntries(params), page: String(page + 1) }))}>下一页</button>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/** 文章详情：统一渲染管线 + rehypeSlug 锚点生成 TOC */
export function Article() {
  const { slug = '' } = useParams();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['article', slug],
    queryFn: () => api.get<ArticleDetailVO>(`/articles/${encodeURIComponent(slug)}`),
    retry: false,
  });

  const themeWrap = useRef<HTMLDivElement | null>(null);
  // 文章绑定的风格市场主题：与写作台共用后端作用域化后的同一份 CSS
  useEffect(() => {
    setTheme(themeWrap.current, data?.themeSlug ?? null).catch(() => { /* 风格失效时退化为站点默认 */ });
  }, [data?.themeSlug]);

  const html = useMemo(() => (data ? renderMarkdown(data.contentMd ?? '') : ''), [data]);
  const toc = useMemo(() => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(doc.querySelectorAll('h2[id], h3[id]'))
      .map((h) => ({ id: h.id, text: h.textContent ?? '', level: h.tagName.toLowerCase() }));
  }, [html]);
  const minutes = useMemo(() => Math.max(1, Math.ceil((data?.contentMd?.length ?? 0) / 300)), [data]);

  return (
    <>
      <SiteHeader active="articles" />
      <main className="sn-main">
        {isLoading ? <Loading /> : isError || !data ? (
          <div className="sn-archive-head"><h1 className="sn-archive-title">文章不存在</h1>
            <Link to={SITE.articlesBase} className="sn-text-link" style={{ alignSelf: 'flex-start' }}>返回全部文章</Link></div>
        ) : (
          <>
            <div className="sn-article-head">
              <span className="sn-meta">
                {data.category?.name ? `${data.category.name}   ·   ` : ''}{formatDate(data.publishedAt)}   ·   {minutes} 分钟阅读
              </span>
              <h1 className="sn-article-title">{data.title}</h1>
              {data.summary && <p className="sn-article-summary">{data.summary}</p>}
              <Cover url={coverUrl(data.coverKey)} className="sn-article-cover" label="封面图 16:9 · 必填" />
            </div>
            <div className="sn-article-layout">
              <div className="sn-article-body" ref={themeWrap}>
                <article className="sn-prose" dangerouslySetInnerHTML={{ __html: html }} />
              </div>
              <aside className="sn-toc">
                <span className="sn-eyebrow">On this page</span>
                {toc.length === 0
                  ? <span className="sn-toc-hint">本文暂无二级标题</span>
                  : toc.map((t) => <a key={t.id} href={`#${t.id}`} style={{ paddingLeft: t.level === 'h3' ? 12 : 0 }}>{t.text}</a>)}
                <span className="sn-toc-hint">由 rehypeSlug 锚点生成</span>
              </aside>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

export function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="sn-main">
        <div className="sn-archive-head">
          <span className="sn-eyebrow">404</span>
          <h1 className="sn-archive-title">这里什么都没有</h1>
          <Link to="/" className="sn-text-link" style={{ alignSelf: 'flex-start' }}>回到首页</Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
