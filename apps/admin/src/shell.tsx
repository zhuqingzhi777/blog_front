import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SITE, emitAuth } from '@stacknote/shared';

export type ModuleKey = 'creation' | 'categories' | 'themes';

const MODULES: { key: ModuleKey; label: string; to: string; hint: string }[] = [
  { key: 'creation', label: '创作管理', to: '/articles', hint: '文章撰写 · 状态流转' },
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

/** 后台外壳：顶部栏 + 可收缩左侧模块导航 + 内容区；写作台从「整个后台」收敛为「创作管理」模块 */
export function AdminShell({ active, children }: { active: ModuleKey; children: ReactNode }) {
  const nav = useNavigate();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(RAIL_KEY) === 'collapsed');
  const current = MODULES.find((m) => m.key === active)!;
  const toggleRail = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(RAIL_KEY, next ? 'collapsed' : 'expanded');
  };
  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    emitAuth();
    nav('/login', { replace: true });
  };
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
          <span className="adm-top-module">{current.label}</span>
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
            <Link key={m.key} to={m.to} title={`${m.label} · ${m.hint}`}
              className={`adm-rail-link${active === m.key ? ' adm-rail-link--on' : ''}`}
              aria-current={active === m.key ? 'page' : undefined}>
              <span className="adm-rail-icon"><ModuleIcon k={m.key} /></span>
              <span className="adm-rail-text">
                <span>{m.label}</span>
                <span className="adm-rail-hint">{m.hint}</span>
              </span>
            </Link>
          ))}
          <span className="adm-rail-foot">单账户模式 · 暂不开放注册</span>
        </nav>
        <main className="adm-content">{children}</main>
      </div>
    </div>
  );
}
