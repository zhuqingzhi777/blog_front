import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api, formatBytes, invalidateTheme, renderMarkdown, setTheme, themeClass, uploadWithProgress,
  type ThemeVO,
} from '@stacknote/shared';

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const MAX_ZIP = 20 * 1024 * 1024;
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

/** 风格市场：Typora 主题 zip 上传即上架，暂不设发布审核；创作管理与前台文章页读取 */
export function ThemeMarket() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [edit, setEdit] = useState({ name: '', description: '' });
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const list = useQuery({ queryKey: ['admin-themes'], queryFn: () => api.get<ThemeVO[]>('/admin/themes') });
  const sampleHtml = renderMarkdown(SAMPLE_MD);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-themes'] });
    qc.invalidateQueries({ queryKey: ['themes'] });
  };

  useEffect(() => {
    setTheme(previewRef.current, preview).catch((e) => setMsg(`预览加载失败：${msgOf(e)}`));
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
      setMsg(`「${t.name}」已${t.enabled ? '停用' : '启用'}`);
    } catch (err) { setMsg(`操作失败：${msgOf(err)}`); }
    finally { setBusy(false); }
  };

  const saveEdit = async (t: ThemeVO) => {
    setBusy(true);
    try {
      await api.put(`/admin/themes/${t.id}`, { name: edit.name, description: edit.description });
      setEditId(null); refresh(); setMsg('风格信息已更新');
    } catch (err) { setMsg(`修改失败：${msgOf(err)}`); }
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
          <h1 className="adm-page-title">风格市场</h1>
          <p className="adm-page-desc">
            上传 Typora 风格压缩包（含 .css 与字体/图片资源），上传即上架，暂不设发布审核。
            创作管理中可为文章选择并即时预览，前台文章页同步生效。
          </p>
        </div>
      </div>

      <div className="adm-theme-grid">
        <form className="adm-card adm-create" onSubmit={upload}>
          <span className="adm-label">上架新风格</span>
          <label className="adm-field">风格名称
            <input className="adm-input" value={name} placeholder="如：掘金风格" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="adm-field">slug（决定作用域类名，创建后不可改）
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
          <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={uploading}>
            {uploading ? `上传中 ${progress}%` : '上传并上架'}
          </button>
          <span className="adm-hint">zip 内相对资源会自动搬到 MinIO 并重写 CSS 的 url()；CSS 会被作用域化，不会污染后台界面。</span>
        </form>

        <section className="adm-card adm-preview-card">
          <div className="adm-table-head">
            <span className="adm-label">风格预览</span>
            <span className="adm-hint">{preview ? themeClass(preview) : '站点默认'}</span>
          </div>
          <div className="adm-preview" ref={previewRef}>
            <div className="sn-prose vditor-reset" dangerouslySetInnerHTML={{ __html: sampleHtml }} />
          </div>
          <span className="adm-hint">预览容器与写作台 Vditor、前台正文共用同一份作用域 CSS。</span>
        </section>
      </div>

      <section className="adm-card adm-table">
        <div className="adm-table-head">
          <span className="adm-label">已上架风格</span>
          <span className="adm-hint">共 {list.data?.length ?? 0} 套 · 内置风格不可删除，可停用</span>
        </div>
        {list.isLoading ? <span className="adm-hint">载入中…</span> :
          (list.data ?? []).length === 0 ? <span className="adm-empty">暂无风格</span> :
            <div className="adm-theme-list">
              {(list.data ?? []).map((t) => (
                <article className={`adm-theme-card${preview === t.slug ? ' adm-theme-card--on' : ''}`} key={t.id}>
                  <div className="adm-theme-card-head">
                    <span className="adm-row-name">{t.name}</span>
                    {t.builtin && <span className="adm-tag">内置</span>}
                    {!t.enabled && <span className="adm-tag adm-tag--off">已停用</span>}
                  </div>
                  {editId === t.id ? (
                    <div className="adm-theme-edit">
                      <input className="adm-input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
                      <input className="adm-input" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
                      <div className="adm-row-actions">
                        <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={busy} onClick={() => saveEdit(t)}>保存</button>
                        <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={() => setEditId(null)}>取消</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="adm-hint">/{t.slug}</span>
                      <p className="adm-theme-desc">{t.description || '（暂无简介）'}</p>
                      <span className="adm-hint">
                        {t.assetCount} 个资源 · CSS {formatBytes(t.cssBytes)} · {t.usedByArticles} 篇文章使用
                      </span>
                      <div className="adm-row-actions">
                        <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={() => setPreview(t.slug)}>预览</button>
                        <button className="sn-btn sn-btn-ghost sn-btn-sm"
                          onClick={() => { setEditId(t.id); setEdit({ name: t.name, description: t.description }); }}>编辑</button>
                        <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={() => toggle(t)}>
                          {t.enabled ? '停用' : '启用'}
                        </button>
                        {!t.builtin && <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={() => remove(t)}>删除</button>}
                      </div>
                    </>
                  )}
                </article>
              ))}
            </div>}
        {list.isError && <span className="adm-error">列表载入失败（登录可能已失效）</span>}
      </section>

      <span className="adm-hint">
        在 <Link to="/articles" className="adm-inline-link">创作管理</Link> 的「预览风格」下拉中选择这里的风格并保存文章，前台详情页即按该风格渲染。
      </span>
      {msg && <div className={`adm-toast${msg.includes('失败') || msg.includes('请选择') || msg.includes('请填写') ? ' adm-toast--err' : ''}`}>{msg}</div>}
    </div>
  );
}
