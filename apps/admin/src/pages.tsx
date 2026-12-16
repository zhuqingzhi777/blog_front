import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MAX_UPLOAD_BYTES, SITE, STATUS_TONE, api, coverUrl, emitAuth, formatBytes, setTheme,
  uploadWithProgress,
  type ArticleAdminVO, type ArticleDetailVO, type ArticleSaveReq, type ArticleStatus,
  type CategoryVO, type LoginVO, type PageVO, type TagAdminVO, type ThemeVO, type UploadVO,
} from '@stacknote/shared';
import { TOKEN_KEY } from './shell';
import { createEditor } from './editor';
import { Hint } from './hint';

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

const STATUS_LABEL: Record<string, string> = {
  '': '全部', DRAFT: '草稿', PUBLISHED: '已发布', WITHDRAWN: '已撤回', DELETED: '已删除',
};
const FILTERS = ['', 'DRAFT', 'PUBLISHED', 'WITHDRAWN', 'DELETED'];

/** 前端复刻 ArticleStateMachine 的可用事件，仅用于按钮显隐，真正的校验在后端 */
const EVENTS: Record<ArticleStatus, { event: string; label: string; path: string }[]> = {
  DRAFT: [{ event: 'publish', label: '发布文章', path: '/publish' }, { event: 'deleteArticle', label: '删除', path: '' }],
  PUBLISHED: [{ event: 'withdraw', label: '撤回', path: '/withdraw' }, { event: 'revertDraft', label: '回退草稿', path: '/revert-draft' }],
  WITHDRAWN: [
    { event: 'publish', label: '重新发布', path: '/publish' },
    { event: 'revertDraft', label: '回退草稿', path: '/revert-draft' },
    { event: 'deleteArticle', label: '删除', path: '' },
  ],
  DELETED: [],
};

export function Login() {
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await api.post<LoginVO>('/admin/login', { username, password });
      localStorage.setItem(TOKEN_KEY, r.token);
      emitAuth();
      nav('/articles', { replace: true });
    } catch (e) { setErr(msgOf(e)); }
    finally { setBusy(false); }
  };

  return (
    <form className="adm-login" onSubmit={submit}>
      <span className="adm-top-title">{SITE.name} · 后台登录</span>
      <label className="adm-field">用户名
        <input className="adm-input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
      </label>
      <label className="adm-field">密码
        <input className="adm-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </label>
      {err && <span className="adm-error">{err}</span>}
      <button className="sn-btn sn-btn-primary" disabled={busy}>{busy ? '登录中…' : '登录'}</button>
      <a href="/" className="adm-hint" style={{ textAlign: 'center' }}>← 返回站点</a>
    </form>
  );
}

type Form = {
  title: string; summary: string; categoryId: string; tagIds: number[];
  coverKey: string; themeSlug: string;
};
const EMPTY_FORM: Form = { title: '', summary: '', categoryId: '', tagIds: [], coverKey: '', themeSlug: '' };
type Progress = { pct: number; loaded: number; total: number };

/** 创作管理模块：文章列表 + 正文编辑器，发布设置收进按钮弹窗 */
export function CreationWorkbench() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [detail, setDetail] = useState<ArticleDetailVO | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<Progress>({ pct: 0, loaded: 0, total: 0 });
  const [settingsOpen, setSettingsOpen] = useState(false);

  const holder = useRef<HTMLDivElement>(null);
  const editorCol = useRef<HTMLElement | null>(null);
  const vd = useRef<ReturnType<typeof createEditor> | null>(null);
  const ready = useRef(false);
  const pendingMd = useRef('');

  const listQuery = useQuery({
    queryKey: ['admin-articles', filter],
    queryFn: () => api.get<PageVO<ArticleAdminVO>>(
      `/admin/articles?page=1&size=50${filter ? `&status=${filter}` : ''}`),
  });
  const catQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => api.get<CategoryVO[]>('/admin/categories'),
  });
  /** 分类管理维护标签，创作管理只读 */
  const tagQuery = useQuery({ queryKey: ['admin-tags'], queryFn: () => api.get<TagAdminVO[]>('/admin/tags') });
  /** 风格市场维护主题，创作管理只读取启用列表并应用 */
  const themeQuery = useQuery({ queryKey: ['themes'], queryFn: () => api.get<ThemeVO[]>('/themes') });

  useEffect(() => {
    if (!holder.current || vd.current) return;
    vd.current = createEditor(holder.current, (v) => {
      ready.current = true;
      if (pendingMd.current) v.setValue(pendingMd.current);
    });
    return () => { ready.current = false; vd.current = null; };
  }, []);

  useEffect(() => {
    const md = detail?.contentMd ?? '';
    pendingMd.current = md;
    if (ready.current && vd.current) vd.current.setValue(md);
  }, [detail?.contentMd, id]);

  // 主题 CSS 由后端作用域化后注入 <style>，容器挂 sn-theme-<slug> 类
  useEffect(() => {
    setTheme(editorCol.current, form.themeSlug || null)
      .catch((e) => setMsg(`风格加载失败，已回退站点默认：${msgOf(e)}`));
  }, [form.themeSlug]);

  // 风格市场停用/删除主题后，写作台已选风格自动回退默认，避免保存时被后端拒绝
  useEffect(() => {
    if (!themeQuery.data || !form.themeSlug) return;
    if (!themeQuery.data.some((t) => t.slug === form.themeSlug)) {
      patch({ themeSlug: '' });
      setMsg('所选风格已停用或删除，已回退站点默认风格');
    }
  }, [themeQuery.data, form.themeSlug]);

  // 弹窗支持 Esc 关闭
  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSettingsOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen]);

  useEffect(() => {
    let cancelled = false;
    if (!id || id === 'new') {
      setDetail(null); setForm(EMPTY_FORM); setMsg('');
      return;
    }
    api.get<ArticleDetailVO>(`/admin/articles/${id}`)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        setForm({
          title: d.title, summary: d.summary,
          categoryId: String(d.category?.id ?? ''),
          tagIds: (d.tags ?? []).map((t) => t.id), coverKey: d.coverKey ?? '',
          themeSlug: d.themeSlug ?? '',
        });
        setMsg('');
      })
      .catch((e) => { if (!cancelled) setMsg(`载入失败：${msgOf(e)}`); });
    return () => { cancelled = true; };
  }, [id]);

  const patch = (p: Partial<Form>) => setForm((s) => ({ ...s, ...p }));
  const refreshList = () => qc.invalidateQueries({ queryKey: ['admin-articles', filter] });

  const buildReq = (): ArticleSaveReq | null => {
    if (!form.title.trim()) { setMsg('标题不能为空'); return null; }
    if (!form.categoryId) { setMsg('请先到「分类管理」新建分类'); return null; }
    const md = vd.current?.getValue() ?? '';
    if (!md.trim()) { setMsg('正文不能为空'); return null; }
    return {
      title: form.title.trim(), summary: form.summary,
      contentMd: md, coverKey: form.coverKey || undefined,
      themeSlug: form.themeSlug || undefined,
      categoryId: Number(form.categoryId), tagIds: form.tagIds,
      version: detail?.version,
    };
  };

  const save = async () => {
    const req = buildReq(); if (!req) return;
    setBusy(true);
    try {
      if (id === 'new' || !id) {
        const d = await api.post<ArticleDetailVO>('/admin/articles', req);
        refreshList();
        nav(`/editor/${d.id}`);
        setMsg('草稿已创建');
      } else {
        const d = await api.put<ArticleDetailVO>(`/admin/articles/${id}`, req);
        setDetail(d); refreshList(); setMsg('已保存');
      }
    } catch (e) { setMsg(`保存失败：${msgOf(e)}`); }
    finally { setBusy(false); }
  };

  const transition = async (ev: { event: string; path: string }) => {
    if (!id || id === 'new') { setMsg('请先保存草稿'); return; }
    setBusy(true);
    try {
      const d = ev.event === 'deleteArticle'
        ? await api.del<ArticleDetailVO>(`/admin/articles/${id}`)
        : await api.post<ArticleDetailVO>(`/admin/articles/${id}${ev.path}`);
      setDetail(d); refreshList(); setMsg('状态已更新');
    } catch (e) { setMsg(`操作失败：${msgOf(e)}`); }
    finally { setBusy(false); }
  };

  /** 上传前预检大小与类型，再用 XHR 拿进度；失败信息由 api.ts 统一给出可读口径 */
  const onCover = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!/\.(jpe?g|png|webp|gif)$/i.test(f.name)) {
      setMsg('封面上传失败：仅支持 JPG / PNG / WebP / GIF');
      return;
    }
    if (f.size > MAX_UPLOAD_BYTES) {
      setMsg(`封面上传失败：图片 ${formatBytes(f.size)} 超过 ${formatBytes(MAX_UPLOAD_BYTES)} 上限，请压缩后再试`);
      return;
    }
    setUploading(true);
    setProgress({ pct: 0, loaded: 0, total: f.size });
    setMsg(`正在上传封面（${formatBytes(f.size)}）…`);
    try {
      const r = await uploadWithProgress<UploadVO>('/admin/uploads/image', f,
        (pct, loaded, total) => setProgress({ pct, loaded, total }));
      patch({ coverKey: r.objectKey });      // cover_key 存 object key，不是 url
      setMsg(`封面已上传（${formatBytes(f.size)}），保存文章后生效`);
    } catch (err) { setMsg(`封面上传失败：${msgOf(err)}`); }
    finally { setUploading(false); }
  };

  const toggleTag = (tid: number) =>
    patch({ tagIds: form.tagIds.includes(tid) ? form.tagIds.filter((x) => x !== tid) : [...form.tagIds, tid] });

  const status = detail?.status as ArticleStatus | undefined;

  return (
    <div className="adm-main">
      <aside className="adm-col">
        <span className="adm-label">文章 / 状态筛选</span>
        <div className="adm-chips">
          {FILTERS.map((s) => (
            <button key={s || 'all'} className="adm-chip" aria-pressed={filter === s} onClick={() => setFilter(s)}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <button className="sn-btn sn-btn-primary sn-btn-sm" onClick={() => nav('/editor/new')}>＋ 新建文章</button>
        {listQuery.isLoading ? <span className="adm-hint">载入中…</span> :
          (listQuery.data?.list ?? []).map((a) => (
            <button key={a.id} className="adm-item" aria-current={id === String(a.id)}
              onClick={() => nav(`/editor/${a.id}`)}>
              {a.title}
              <span className="adm-hint" style={{ display: 'block' }}>{STATUS_LABEL[a.status]}</span>
            </button>
          ))}
        {listQuery.isError && <span className="adm-error">列表载入失败（登录可能已失效）</span>}
      </aside>

      <section className="adm-col adm-col--editor" ref={editorCol}>
        <div className="adm-editor-bar">
          <span className="adm-label">正文</span>
          <div className="adm-editor-bar-actions">
            {status && <span className="adm-status" data-tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</span>}
            <button className="sn-btn sn-btn-primary sn-btn-sm" onClick={() => setSettingsOpen(true)}>发布设置</button>
          </div>
        </div>
        <input className="adm-edit-title" style={{ background: 'transparent', border: 'none', outline: 'none', width: '100%' }}
          value={form.title} placeholder="输入文章标题" onChange={(e) => patch({ title: e.target.value })} />
        <div ref={holder} />
        {msg && <span className={msg.includes('失败') ? 'adm-error' : 'adm-hint'}>{msg}</span>}
      </section>

      {settingsOpen && (
        <div className="adm-modal-backdrop" onMouseDown={() => setSettingsOpen(false)}>
          <div className="adm-modal" role="dialog" aria-modal="true" aria-label="发布设置"
            onMouseDown={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <span className="adm-modal-title adm-title-line">
                发布设置
                <Hint text="在这里设置封面、摘要、分类、标签与文章风格并保存。发布前需要先上传封面，草稿可以先保存；已发布文章可撤回或回退草稿，停用中的风格会自动回到站点默认。" />
              </span>
              <button className="adm-modal-close" type="button" aria-label="关闭" onClick={() => setSettingsOpen(false)}>×</button>
            </div>

            <div className="adm-modal-body">
              <label className={`adm-cover-box${uploading ? ' adm-cover-box--busy' : ''}`}>
                {form.coverKey
                  ? <img src={coverUrl(form.coverKey) ?? ''} alt="封面预览" />
                  : <>
                      <span style={{ fontSize: 13, color: 'var(--color-fg)' }}>{uploading ? '正在上传…' : '上传封面图'}</span>
                      <span className="adm-hint">必填 · 16:9 · JPG/PNG/WebP/GIF · ≤{formatBytes(MAX_UPLOAD_BYTES)}</span>
                    </>}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden disabled={uploading} onChange={onCover} />
              </label>
              {uploading && (
                <div className="adm-upload">
                  <div className="adm-upload-row">
                    <span className="adm-hint">上传中 {progress.pct}%</span>
                    <span className="adm-hint">{formatBytes(progress.loaded)} / {formatBytes(progress.total)}</span>
                  </div>
                  <div className="adm-progress"><div className="adm-progress-fill" style={{ width: `${progress.pct}%` }} /></div>
                </div>
              )}
              <span className="adm-hint">
                {form.coverKey ? '封面已上传，保存文章后生效' : uploading ? '' : '未上传封面无法发布，草稿可先保存'}
              </span>

              <label className="adm-field">摘要
                <textarea className="adm-textarea" value={form.summary} onChange={(e) => patch({ summary: e.target.value })} />
              </label>
              <label className="adm-field">分类
                <select className="adm-select" value={form.categoryId} onChange={(e) => patch({ categoryId: e.target.value })}>
                  <option value="">选择分类</option>
                  {(catQuery.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              {(catQuery.data ?? []).length === 0 && (
                <span className="adm-hint">还没有分类，去 <Link to="/categories" className="adm-inline-link">分类管理</Link> 新增</span>
              )}
              <div className="adm-field">
                <span>标签</span>
                <div className="adm-chips">
                  {(tagQuery.data ?? []).map((t) => (
                    <button key={t.id} className="adm-chip" aria-pressed={form.tagIds.includes(t.id)} onClick={() => toggleTag(t.id)}>
                      {t.name}
                    </button>
                  ))}
                  {(tagQuery.data ?? []).length === 0 && <span className="adm-hint">暂无标签，去分类管理新增</span>}
                </div>
              </div>
              <label className="adm-field">
                <span className="adm-field-label adm-title-line">
                  预览风格
                  <Hint text="可为这篇文章选择一套风格，选择后编辑器即时预览，保存后前台文章页同步生效。风格在「风格市场」中维护；风格停用或删除后，文章会自动回到站点默认风格。" />
                </span>
                <select className="adm-select" value={form.themeSlug} onChange={(e) => patch({ themeSlug: e.target.value })}>
                  <option value="">站点默认</option>
                  {(themeQuery.data ?? []).map((t) => <option key={t.id} value={t.slug}>{t.name}{t.builtin ? ' · 内置' : ''}</option>)}
                </select>
              </label>
            </div>

            <div className="adm-modal-foot">
              <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={busy} onClick={save}>保存内容</button>
              {status && EVENTS[status].map((ev) => (
                <button key={ev.event} className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={() => transition(ev)}>
                  {ev.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
