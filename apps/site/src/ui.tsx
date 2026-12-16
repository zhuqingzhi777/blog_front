import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AUTH_EVENT, SITE, coverUrl } from '@stacknote/shared';
import type { ArticleListItemVO } from '@stacknote/shared';

/** 兼容 Jackson 的 ISO 字符串与 [y,m,d,...] 数组两种时间序列化 */
export function formatDate(v: unknown): string {
  if (v == null) return '';
  if (Array.isArray(v)) {
    const [y, m, d] = v as number[];
    return `${y}.${String(m ?? 1).padStart(2, '0')}.${String(d ?? 1).padStart(2, '0')}`;
  }
  const s = String(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : s.slice(0, 10);
}

export function Cover({ url, className = '', label = '封面图 16:9 · 必填' }: {
  url?: string | null; className?: string; label?: string;
}) {
  return (
    <div className={`sn-cover ${url ? '' : 'sn-cover--placeholder'} ${className}`}>
      {url
        ? <img src={url} alt="文章封面" loading="lazy" />
        : <span className="sn-cover-label">{label}</span>}
    </div>
  );
}

/** 同域后 localStorage 共享：后台登录/退出触发 AUTH_EVENT，storage/focus 兜底 */
function useLoggedIn() {
  const [v, setV] = useState(() => !!localStorage.getItem('stacknote.token'));
  useEffect(() => {
    const sync = () => setV(!!localStorage.getItem('stacknote.token'));
    window.addEventListener(AUTH_EVENT, sync);
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener(AUTH_EVENT, sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);
  return v;
}

export function SiteHeader({ active }: { active?: 'home' | 'articles' }) {
  const logged = useLoggedIn();
  const [open, setOpen] = useState(false);
  const [floated, setFloated] = useState(false);

  // 滚动后顶栏浮在视口顶部：sticky 常驻，滚动超过阈值再加投影与实底
  useEffect(() => {
    const onScroll = () => setFloated(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const close = () => setOpen(false);
  return (
    <header className={`sn-header${floated ? ' sn-header--floated' : ''}`}>
      <div className="sn-header-inner">
        {/* 顶部 首页/文章 导航折叠进左侧「栈记」品牌，点击展开；页脚保留常驻导航 */}
        <div className="sn-brand-group">
          <button className="sn-menu-toggle" type="button" aria-expanded={open} aria-controls="sn-nav-panel"
            aria-label={open ? '收起导航' : '展开导航'} onClick={() => setOpen((v) => !v)}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none"
              stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M3 5.5h14M3 10h14M3 14.5h14" />
            </svg>
            <span className="sn-menu-caret" aria-hidden="true">⌄</span>
          </button>
          <Link to="/" className="sn-brand" onClick={close}>{SITE.name} {SITE.nameEn}</Link>
        </div>
        {/* 后台是独立 HTML 应用，必须用原生 a 整页导航，不能用 React Router 的 Link */}
        <div className="sn-account">
          <a href={logged ? `${SITE.adminBase}/articles` : `${SITE.adminBase}/login`} className="sn-account-link">
            {logged ? '进入写作台' : '登录'}
          </a>
          <span className={`sn-avatar${logged ? ' sn-avatar--on' : ''}`} aria-hidden="true" />
        </div>
      </div>

      {open && (
        <>
          <button className="sn-nav-backdrop" type="button" aria-label="关闭导航" onClick={close} />
          <nav id="sn-nav-panel" className="sn-nav-panel" aria-label="站点导航">
            <span className="sn-eyebrow">Navigate</span>
            <Link to="/" aria-current={active === 'home' ? 'page' : undefined} onClick={close}>
              <span>首页</span><span className="sn-nav-panel-hint">Home</span>
            </Link>
            <Link to={SITE.articlesBase} aria-current={active === 'articles' ? 'page' : undefined} onClick={close}>
              <span>文章</span><span className="sn-nav-panel-hint">All articles</span>
            </Link>
            <span className="sn-nav-panel-foot">更多导航见页面底部</span>
          </nav>
        </>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="sn-footer">
      <div className="sn-footer-inner">
        <div className="sn-footer-top">
          <div>
            <div className="sn-footer-brand">{SITE.name} {SITE.nameEn}</div>
            <div className="sn-footer-desc">{SITE.description}</div>
          </div>
          <nav className="sn-footer-nav">
            <Link to="/">首页</Link>
            <Link to={SITE.articlesBase}>全部文章</Link>
          </nav>
        </div>
        <div className="sn-footer-copyright">© 2026 StackNote · Vditor + MinIO 驱动</div>
      </div>
    </footer>
  );
}

export function Meta({ article }: { article: ArticleListItemVO }) {
  return (
    <span className="sn-meta">
      {formatDate(article.publishedAt)}
      {article.category?.name ? `   ·   ${article.category.name}` : ''}
    </span>
  );
}

export function ArticleRow({ article }: { article: ArticleListItemVO }) {
  return (
    <Link to={`/articles/${article.slug}`} className="sn-row">
      <div className="sn-row-copy">
        <Meta article={article} />
        <span className="sn-row-title">{article.title}</span>
      </div>
      <Cover url={coverUrl(article.coverKey)} className="sn-thumb" label="无封面" />
    </Link>
  );
}
