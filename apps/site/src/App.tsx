import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Archive, Article, Home, NotFound } from './pages';

/** /categories/:slug 归一到归档页的 category 查询参数，避免重复列表实现 */
function CategoryRedirect() {
  const { slug = '' } = useParams();
  return <Navigate to={`/archive?category=${encodeURIComponent(slug)}`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/archive" element={<Archive />} />
      <Route path="/articles" element={<Archive />} />
      <Route path="/categories/:slug" element={<CategoryRedirect />} />
      <Route path="/articles/:slug" element={<Article />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
