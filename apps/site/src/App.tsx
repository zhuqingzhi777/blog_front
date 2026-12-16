import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { SITE } from '@stacknote/shared';
import { AllArticles, Article, Home, NotFound } from './pages';

/** /categories/:slug 归一到全部文章页的 category 查询参数，避免重复列表实现 */
function CategoryRedirect() {
  const { slug = '' } = useParams();
  return <Navigate to={`${SITE.articlesBase}?category=${encodeURIComponent(slug)}`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path={SITE.articlesBase} element={<AllArticles />} />
      {/* 旧「归档」栏目已移除，保留重定向兼容外部旧链接 */}
      <Route path="/archive" element={<Navigate to={SITE.articlesBase} replace />} />
      <Route path="/categories/:slug" element={<CategoryRedirect />} />
      <Route path="/articles/:slug" element={<Article />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
