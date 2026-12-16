import { Link, Route, Routes } from 'react-router-dom';
import { SITE } from '@stacknote/shared';

function Placeholder({ title }: { title: string }) {
  return <main style={{ padding: 'var(--space-4)' }}><h1>{title}</h1><p>页面骨架，I3 迭代实现。</p></main>;
}

export default function App() {
  return (
    <>
      <header style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--color-border)' }}>
        <strong>{SITE.name}</strong>{' '}
        <Link to="/">首页</Link>{' '}
        <Link to="/articles">文章</Link>{' '}
        <Link to="/categories">分类</Link>
      </header>
      <Routes>
        <Route path="/" element={<Placeholder title="首页 · 分类文章卡片" />} />
        <Route path="/articles" element={<Placeholder title="文章列表" />} />
        <Route path="/categories/:slug" element={<Placeholder title="分类文章列表" />} />
        <Route path="/articles/:slug" element={<Placeholder title="文章详情（MD 渲染）" />} />
        <Route path="*" element={<Placeholder title="404" />} />
      </Routes>
    </>
  );
}
