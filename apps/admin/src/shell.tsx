import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SITE, emitAuth } from '@stacknote/shared';

export type ModuleKey = 'creation' | 'categories' | 'themes';

const MODULES: { key: ModuleKey; label: string; to: string; hint: string }[] = [
  { key: 'creation', label: '创作管理', to: '/articles', hint: '文章撰写 · 状态流转' },
  { key: 'categories', label: '分类管理', to: '/categories', hint: '分类 / 标签维护' },
  { key: 'themes', label: '风格市场', to: '/themes', hint: 'Markdown 风格包' },
];

export const TOKEN_KEY = 'stacknote.token';

/** 后台外壳：顶部栏 + 左侧模块导航 + 内容区；写作台从「整个后台」收敛为「创作管理」模块 */
export function AdminShell({ active, children }: { active: ModuleKey; children: ReactNode }) {
  const nav = useNavigate();
  const current = MODULES.find((m) => m.key === active)!;
  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    emitAuth();
    nav('/login', { replace: true });
  };
  return (
    <div className="adm-shell">
      <header className="adm-top">
        <div className="adm-top-brand">
          <span className="adm-top-title">{SITE.name} {SITE.nameEn}</span>
          <span className="adm-rail-divider">/</span>
          <span className="adm-top-module">{current.label}</span>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <a href="/" className="adm-hint">查看站点</a>
          <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={logout}>退出</button>
        </div>
      </header>
      <div className="adm-body">
        <nav className="adm-rail">
          <span className="adm-label">模块</span>
          {MODULES.map((m) => (
            <Link key={m.key} to={m.to}
              className={`adm-rail-link${active === m.key ? ' adm-rail-link--on' : ''}`}>
              <span>{m.label}</span>
              <span className="adm-rail-hint">{m.hint}</span>
            </Link>
          ))}
          <span className="adm-rail-foot">单账户模式 · 暂不开放注册</span>
        </nav>
        <main className="adm-content">{children}</main>
      </div>
    </div>
  );
}
