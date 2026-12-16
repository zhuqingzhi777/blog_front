import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SITE, emitAuth } from '@stacknote/shared';
import { guardAction, guardLinkClick } from './guard';

export type ModuleKey = 'creation' | 'categories' | 'themes';
export type SubKey = 'new' | 'drafts' | 'published' | 'deleted';

type Sub = { key: SubKey; label: string; to: string };
type Module = { key: ModuleKey; label: string; to: string; hint: string; subs?: Sub[] };

const SUBS: Sub[] = [
  { key: 'drafts', label: '草稿箱', to: '/articles/drafts' },
  { key: 'published', label: '已发布', to: '/articles/published' },
  { key: 'deleted', label: '已删除', to: '/articles/deleted' },
];

const MODULES: Module[] = [
  { key: 'creation', label: '创作管理', to: '/articles/drafts', hint: '文章撰写 · 状态流转', subs: SUBS },
  { key: 'categories', label: '分类管理', to: '/categories', hint: '分类 / 标签维护' },
  { key: 'themes', label: '风格市场', to: '/themes', hint: 'Markdown 风格包' },
];

export const TOKEN_KEY = 'stacknote.token';
const RAIL_KEY = 'stacknote.admin.rail';

/** 折叠态仍可辨识模块：线性图标，stroke 随 currentColor */
function ModuleIcon({ k }: { k: ModuleKey }) {
  const common = { viewBox: '0 0 20 20', width: 18, height: 18, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (k === 'creation') return (
    <svg {...common} aria-hidden="true"><path d="M5 2.8h7l3 3v11.4H5z" /><path d="M12 2.8v3h3M8 9.5h4M8 12.5h4" /></svg>
  );
  if (k === 'categories') return (
    <svg {...common} aria-hidden="true"><path d="M3 5.5h5l1.4 1.8H17v9H3z" /><path d="M3 5.5V3.6h5l1.4 1.9" /></svg>
  );
  return (
    <svg {...common} aria-hidden="true"><path d="M10 2.6a7.4 7.4 0 1 0 0 14.8c1.1 0 1.8-.8 1.8-1.6 0-1.1-.9-1.5-.9-2.3 0-.7.5-1.2 1.3-1.2h1.5A3.7 3.7 0 0 0 17.4 8.6c0-3.4-3.3-6-7.4-6z" /><circle cx="6.6" cy="9.2" r=".9" fill="currentColor" stroke="none" /><circle cx="8.6" cy="6.4" r=".9" fill="currentColor" stroke="none" /><circle cx="12.4" cy="6.4" r=".9" fill="currentColor" stroke="none" /></svg>
  );
}

/** 后台外壳：顶部栏 + 可收缩左侧模块导航（创作管理含子菜单）+ 内容区 */
export function AdminShell({ active, children }: { active: ModuleKey; children: ReactNode }) {
  const nav = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(RAIL_KEY) === 'collapsed');
  const [groupOpen, setGroupOpen] = useState(true);
  const current = MODULES.find((m) => m.key === active)!;
  const sub = SUBS.find((s) => location.pathname === s.to);
  const subLabel = sub?.label
    || (location.pathname === '/articles/new' ? '新的创作' : '')
    || (location.pathname.startsWith('/editor/') ? '编辑文章' : '')
    || '';

  useEffect(() => { if (active === 'creation') setGroupOpen(true); }, [active]);

  const toggleRail = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(RAIL_KEY, next ? 'collapsed' : 'expanded');
  };
  const logout = () => guardAction('/login', () => {
    localStorage.removeItem(TOKEN_KEY);
    emitAuth();
    nav('/login', { replace: true });
  });
  return (
    <div className="adm-shell">
      <header className="adm-top">
        <div className="adm-top-brand">
          <button className="adm-collapse-btn" type="button" onClick={toggleRail}
            aria-label={collapsed ? '展开侧边菜单' : '收起侧边菜单'} title={collapsed ? '展开侧边菜单' : '收起侧边菜单'}>
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M3 4.5h14M3 10h9M3 15.5h14" />
            </svg>
          </button>
          <span className="adm-top-title">{SITE.name} {SITE.nameEn}</span>
          <span className="adm-rail-divider">/</span>
          <span className="adm-top-module">{current.label}{subLabel ? ` / ${subLabel}` : ''}</span>
        </div>
        <div className="adm-top-actions">
          <a href="/" className="adm-hint">查看站点</a>
          <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={logout}>退出</button>
        </div>
      </header>
      <div className={`adm-body${collapsed ? ' adm-body--collapsed' : ''}`}>
        <nav className="adm-rail" aria-label="后台模块导航">
          {!collapsed && <span className="adm-label">模块</span>}
          {MODULES.map((m) => (
            <div className="adm-rail-group" key={m.key}>
              {m.subs ? (
                <>
                  <button type="button" title={`${m.label} · ${m.hint}`}
                    className={`adm-rail-link adm-rail-parent${active === m.key ? ' adm-rail-parent--active' : ''}`}
                    aria-expanded={!collapsed && groupOpen && active === m.key}
                    onClick={() => {
                      // 从其它模块点「创作管理」应直接进入该模块并展开子菜单；
                      // 已在本模块时只切换子菜单折叠状态
                      if (collapsed) { toggleRail(); guardAction(m.to, () => nav(m.to)); return; }
                      if (active === m.key) setGroupOpen((v) => !v);
                      else guardAction(m.to, () => { setGroupOpen(true); nav(m.to); });
                    }}>
                    <span className="adm-rail-icon"><ModuleIcon k={m.key} /></span>
                    <span className="adm-rail-text">
                      <span>{m.label}</span>
                      <span className="adm-rail-hint">{m.hint}</span>
                    </span>
                    {!collapsed && <span className="adm-rail-caret" aria-hidden="true">
                      {groupOpen && active === m.key ? '⌃' : '⌄'}
                    </span>}
                  </button>
                  {!collapsed && groupOpen && active === m.key && m.subs.map((s) => (
                    <Link key={s.key} to={s.to} className={`adm-rail-sub${sub?.key === s.key ? ' adm-rail-sub--on' : ''}`}
                      onClick={(e) => guardLinkClick(e, s.to)}
                      aria-current={sub?.key === s.key ? 'page' : undefined}>
                      {s.label}
                    </Link>
                  ))}
                </>
              ) : (
                <Link to={m.to} title={`${m.label} · ${m.hint}`}
                  onClick={(e) => guardLinkClick(e, m.to)}
                  className={`adm-rail-link${active === m.key ? ' adm-rail-link--on' : ''}`}
                  aria-current={active === m.key ? 'page' : undefined}>
                  <span className="adm-rail-icon"><ModuleIcon k={m.key} /></span>
                  <span className="adm-rail-text">
                    <span>{m.label}</span>
                    <span className="adm-rail-hint">{m.hint}</span>
                  </span>
                </Link>
              )}
            </div>
          ))}
        </nav>
        <main className="adm-content">{children}</main>
      </div>
    </div>
  );
}
