import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Login, Workbench } from './pages';

function Guard({ children }: { children: ReactNode }) {
  return localStorage.getItem('stacknote.token') ? <>{children}</> : <Navigate to="/login" replace />;
}

/** basename=/admin，故这里的路径均为去掉前缀后的站内路由 */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/articles" element={<Guard><Workbench /></Guard>} />
      <Route path="/editor/:id" element={<Guard><Workbench /></Guard>} />
      <Route path="*" element={<Navigate to="/articles" replace />} />
    </Routes>
  );
}
