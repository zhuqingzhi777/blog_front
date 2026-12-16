import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Login, Workbench } from './pages';

function Guard({ children }: { children: ReactNode }) {
  return localStorage.getItem('stacknote.token') ? <>{children}</> : <Navigate to="/admin/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/admin/login" element={<Login />} />
      <Route path="/admin/articles" element={<Guard><Workbench /></Guard>} />
      <Route path="/admin/editor/:id" element={<Guard><Workbench /></Guard>} />
      <Route path="*" element={<Navigate to="/admin/articles" replace />} />
    </Routes>
  );
}
