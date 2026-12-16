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
  return (
    <header className="sn-header">
      <Link to="/" className="sn-brand">{SITE.name} {SITE.nameEn}</Link>
      <nav className="sn-nav">
        <Link to="/" aria-current={active === 'home' ? 'page' : undefined}>首页</Link>
        <Link to={SITE.articlesBase} aria-current={active === 'articles' ? 'page' : undefined}>文章</Link>
      </nav>
      {/* 后台是独立 HTML 应用，必须用原生 a 整页导航，不能用 React Router 的 Link */}
      <div className="sn-account">
        <a href={logged ? `${SITE.adminBase}/articles` : `${SITE.adminBase}/login`} className="sn-account-link">
          {logged ? '进入写作台' : '登录'}
        </a>
        <span className={`sn-avatar${logged ? ' sn-avatar--on' : ''}`} aria-hidden="true" />
      </div>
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
