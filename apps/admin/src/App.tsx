import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminShell, TOKEN_KEY, type ModuleKey } from './shell';
import { CreationWorkbench, Login } from './pages';
import { CategoryManage } from './categories';
import { ThemeMarket } from './themes';
import { ArticleLedger } from './ledger';

function Guard({ children }: { children: ReactNode }) {
  return localStorage.getItem(TOKEN_KEY) ? <>{children}</> : <Navigate to="/login" replace />;
}

function Module({ active, children }: { active: ModuleKey; children: ReactNode }) {
  return <Guard><AdminShell active={active}>{children}</AdminShell></Guard>;
}

/** basename=/admin，故这里的路径均为去掉前缀后的站内路由 */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/articles" element={<Navigate to="/articles/drafts" replace />} />
      <Route path="/articles/new" element={<Module active="creation"><CreationWorkbench /></Module>} />
      <Route path="/articles/drafts" element={<Module active="creation"><ArticleLedger preset="drafts" /></Module>} />
      <Route path="/articles/published" element={<Module active="creation"><ArticleLedger preset="published" /></Module>} />
      <Route path="/articles/deleted" element={<Module active="creation"><ArticleLedger preset="deleted" /></Module>} />
      <Route path="/editor/new" element={<Navigate to="/articles/new" replace />} />
      <Route path="/editor/:id" element={<Module active="creation"><CreationWorkbench /></Module>} />
      <Route path="/categories" element={<Module active="categories"><CategoryManage /></Module>} />
      <Route path="/themes" element={<Module active="themes"><ThemeMarket /></Module>} />
      <Route path="*" element={<Navigate to="/articles/drafts" replace />} />
    </Routes>
  );
}
