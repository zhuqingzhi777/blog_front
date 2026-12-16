import { Link, Route, Routes } from 'react-router-dom';
import { SITE } from '@stacknote/shared';

function Placeholder({ title }: { title: string }) {
  return <main style={{ padding: 'var(--space-4)' }}><h1>{title}</h1><p>页面骨架，I4 迭代实现。</p></main>;
}

export default function App() {
  return (
    <>
      <header style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--color-border)' }}>
        <strong>{SITE.name} · 后台</strong>{' '}
        <Link to="/admin/articles">文章管理</Link>
      </header>
      <Routes>
        <Route path="/admin/login" element={<Placeholder title="登录" />} />
        <Route path="/admin/articles" element={<Placeholder title="文章列表与状态筛选" />} />
        <Route path="/admin/editor/:id" element={<Placeholder title="Vditor MD 编辑器" />} />
        <Route path="*" element={<Placeholder title="404" />} />
      </Routes>
    </>
  );
}
