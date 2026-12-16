import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api, formatBytes, invalidateTheme, renderMarkdown, resetTheme, setTheme, themeClass, uploadWithProgress,
  type ThemeVO,
} from '@stacknote/shared';
import { Hint } from './hint';
import { Modal } from './modal';

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const MAX_ZIP = 20 * 1024 * 1024;
const PAGE_SIZE = 6;
const SAMPLE_MD = `## 先定位到真正的瓶颈

排查从一次 Profiler 记录开始：列表滚动时 **commit 阶段**耗时异常，但组件树里并没有新增渲染。

\`\`\`js
const next = useMemo(() => items.filter(visible), [items]);
// 比较成本 O(n)，渲染成本被误判为主因
\`\`\`

> 先证明瓶颈在哪，再决定要不要加缓存。

| 阶段 | 观察值 |
| --- | --- |
| render | 正常 |
| commit | 异常 |

- 空间与复杂度常被忽略
- 优化动作本身可能成为新开销`;

/** 风格市场：已上架风格分块分页展示，上架与预览均为按钮弹窗 */
export function ThemeMarket() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const list = useQuery({ queryKey: ['admin-themes'], queryFn: () => api.get<ThemeVO[]>('/admin/themes') });
  const sampleHtml = renderMarkdown(SAMPLE_MD);

  const all = list.data ?? [];
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const curPage = Math.min(page, totalPages);
  const paged = all.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-themes'] });
    qc.invalidateQueries({ queryKey: ['themes'] });
  };

  // 预览弹窗挂载后注入该风格 CSS；关闭时清空，避免残留影响其他页面
  useEffect(() => {
    if (!preview) return;
    setTheme(previewRef.current, preview).catch((e) => setMsg(`预览加载失败：${msgOf(e)}`));
    return () => { resetTheme(); };
  }, [preview]);

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.name.toLowerCase().endsWith('.zip')) { setMsg('请选择 .zip 压缩包'); setFile(null); return; }
    if (f.size > MAX_ZIP) { setMsg(`压缩包 ${formatBytes(f.size)} 超过 20 MB 上限`); setFile(null); return; }
    setFile(f);
    setMsg(`已选择 ${f.name}（${formatBytes(f.size)}）`);
    if (!slug) setSlug(f.name.replace(/\.zip$/i, '').toLowerCase().replace(/[^a-z0-9_-]/g, '-'));
    if (!name) setName(f.name.replace(/\.zip$/i, ''));
  };

  const closeUpload = () => {
    setUploadOpen(false);
    setMsg('');
  };

  const upload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) { setMsg('请先选择 Typora 风格压缩包'); return; }
    if (!name.trim() || !slug.trim()) { setMsg('请填写风格名称与 slug'); return; }
    setUploading(true); setProgress(0);
    setMsg(`正在上传 ${file.name}（${formatBytes(file.size)}）…`);
    try {
      const r = await uploadWithProgress<ThemeVO>('/admin/themes', file,
        (pct) => setProgress(pct),
        { name: name.trim(), slug: slug.trim(), description: description.trim() });
      invalidateTheme();
      refresh();
      setName(''); setSlug(''); setDescription(''); setFile(null);
      setUploadOpen(false);
      setMsg(`「${r.name}」已上架（${r.assetCount} 个资源，CSS ${formatBytes(r.cssBytes)}）`);
      setPreview(r.slug);
    } catch (err) { setMsg(`上架失败：${msgOf(err)}`); }
    finally { setUploading(false); }
  };

  const toggle = async (t: ThemeVO) => {
    setBusy(true);
    try {
      await api.put(`/admin/themes/${t.id}`, { enabled: !t.enabled });
      invalidateTheme(t.slug); refresh();
      if (t.enabled && preview === t.slug) setPreview(null);
      setMsg(`「${t.name}」已${t.enabled ? '停用' : '启用'}${t.enabled ? '，引用它的文章已回退站点默认风格' : ''}`);
    } catch (err) { setMsg(`操作失败：${msgOf(err)}`); }
    finally { setBusy(false); }
  };

  const remove = async (t: ThemeVO) => {
    if (!window.confirm(`确认删除风格「${t.name}」？引用它的 ${t.usedByArticles} 篇文章将回退到站点默认样式。`)) return;
    setBusy(true);
    try {
      await api.del(`/admin/themes/${t.id}`);
      invalidateTheme(t.slug);
      if (preview === t.slug) setPreview(null);
      refresh(); setMsg(`已删除「${t.name}」`);
    } catch (err) { setMsg(`删除失败：${msgOf(err)}`); }
    finally { setBusy(false); }
  };

  return (
    <div className="adm-page">
      <div className="adm-page-head">
        <div>
          <span className="adm-label">Style Market</span>
          <h1 className="adm-page-title adm-title-line">
            风格市场
            <Hint text="上传 Typora 风格压缩包即可上架，可预览、停用、启用或删除；停用后引用它的文章回到站点默认风格。在创作管理的「预览风格」中选择并保存文章，前台详情页即按该风格呈现。" />
          </h1>
        </div>
        <button className="sn-btn sn-btn-primary sn-btn-sm" onClick={() => setUploadOpen(true)}>＋ 上架新风格</button>
      </div>

      <section className="adm-card adm-table adm-theme-block">
        <div className="adm-table-head">
          <span className="adm-label adm-title-line">
            已上架风格
            <Hint text="内置风格不可删除，但可以停用；停用后引用它的文章回到站点默认风格。每页展示 6 套，分页在下方。" />
          </span>
          <span className="adm-hint">共 {all.length} 套 · 第 {curPage} / {totalPages} 页</span>
        </div>
        {list.isLoading ? <span className="adm-hint">载入中…</span> :
          all.length === 0 ? <span className="adm-empty">暂无风格，点右上角「上架新风格」上传</span> :
            <>
              <div className="adm-theme-list">
                {paged.map((t) => (
                  <article className="adm-theme-card" key={t.id}>
                    <div className="adm-theme-card-head">
                      <span className="adm-row-name">{t.name}</span>
                      {t.builtin && <span className="adm-tag">内置</span>}
                      {!t.enabled && <span className="adm-tag adm-tag--off">已停用</span>}
                    </div>
                    <span className="adm-hint">/{t.slug}</span>
                    <p className="adm-theme-desc">{t.description || '（暂无简介）'}</p>
                    <span className="adm-hint">
                      {t.assetCount} 个资源 · 样式 {formatBytes(t.cssBytes)} · {t.usedByArticles} 篇文章使用
                    </span>
                    <div className="adm-row-actions adm-theme-card-actions">
                      <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={!t.enabled}
                        title={t.enabled ? '打开风格预览' : '停用中的风格不可预览'}
                        onClick={() => setPreview(t.slug)}>预览</button>
                      <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={() => toggle(t)}>
                        {t.enabled ? '停用' : '启用'}
                      </button>
                      {!t.builtin && <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={() => remove(t)}>删除</button>}
                    </div>
                  </article>
                ))}
              </div>
              <div className="adm-pager">
                <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={curPage <= 1} onClick={() => setPage(curPage - 1)}>上一页</button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                  <button key={n} className="adm-page-num" aria-current={n === curPage} onClick={() => setPage(n)}>{n}</button>
                ))}
                <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={curPage >= totalPages} onClick={() => setPage(curPage + 1)}>下一页</button>
              </div>
            </>}
        {list.isError && <span className="adm-error">列表载入失败（登录可能已失效）</span>}
      </section>

      {uploadOpen && (
        <Modal title="上架新风格" onClose={closeUpload}
          hint="上传 Typora 风格压缩包即可上架，暂不设发布审核；上架后可在已上架风格中预览、停用或删除。"
          footer={<>
            <button className="sn-btn sn-btn-ghost sn-btn-sm" type="button" onClick={closeUpload}>取消</button>
            <button className="sn-btn sn-btn-primary sn-btn-sm" type="submit" form="theme-upload-form" disabled={uploading}>
              {uploading ? `上传中 ${progress}%` : '上传并上架'}
            </button>
          </>}>
          <form id="theme-upload-form" className="adm-modal-col" onSubmit={upload}>
            <label className="adm-field">风格名称
              <input className="adm-input" value={name} placeholder="如：掘金风格" onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="adm-field">
              <span className="adm-field-label adm-title-line">
                slug
                <Hint text="风格的唯一标识，创建后不可修改；建议使用小写英文与连字符，留空时按压缩包名自动生成。" />
              </span>
              <input className="adm-input" value={slug} placeholder="如 juejin-ext" onChange={(e) => setSlug(e.target.value)} />
            </label>
            <label className="adm-field">简介
              <input className="adm-input" value={description} placeholder="一句话说明风格特点" onChange={(e) => setDescription(e.target.value)} />
            </label>
            <label className="adm-zip">
              <span className="adm-zip-title">{file ? file.name : '选择 Typora 风格 .zip'}</span>
              <span className="adm-hint">必含 1 个 .css；可带字体与图片 · ≤20 MB</span>
              <input type="file" accept=".zip,application/zip" hidden disabled={uploading} onChange={onFile} />
            </label>
            {uploading && (
              <div className="adm-upload">
                <div className="adm-upload-row"><span className="adm-hint">上传中 {progress}%</span></div>
                <div className="adm-progress"><div className="adm-progress-fill" style={{ width: `${progress}%` }} /></div>
              </div>
            )}
            {msg && <span className={msg.includes('失败') || msg.includes('请') ? 'adm-error' : 'adm-hint'}>{msg}</span>}
          </form>
        </Modal>
      )}

      {preview && (
        <Modal title="风格预览" size="wide" onClose={() => setPreview(null)}
          hint="用一段示例文章展示这套风格在正文中的实际呈现；关闭预览即回到后台默认样式。"
          footer={<>
            <span className="adm-hint">{themeClass(preview)}</span>
            <button className="sn-btn sn-btn-primary sn-btn-sm" onClick={() => setPreview(null)}>关闭</button>
          </>}>
          <div className="adm-preview adm-preview--modal" ref={previewRef}>
            <div className="sn-prose vditor-reset" dangerouslySetInnerHTML={{ __html: sampleHtml }} />
          </div>
        </Modal>
      )}

      {!uploadOpen && msg && (
        <div className={`adm-toast${msg.includes('失败') || msg.includes('请选择') || msg.includes('请填写') ? ' adm-toast--err' : ''}`}>{msg}</div>
      )}
    </div>
  );
}
