import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MAX_UPLOAD_BYTES, SITE, STATUS_TONE, api, coverUrl, emitAuth, formatBytes, uploadWithProgress,
  type ArticleAdminVO, type ArticleDetailVO, type ArticleSaveReq, type ArticleStatus,
  type CategoryVO, type LoginVO, type PageVO, type TagVO, type UploadVO,
} from '@stacknote/shared';
import { createEditor } from './editor';

const TOKEN_KEY = 'stacknote.token';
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
      <span className="adm-top-title">{SITE.name} · 写作台登录</span>
      <span className="adm-hint">单账户模式，用户表保留但不开放注册</span>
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

type Form = { title: string; summary: string; categoryId: string; tagIds: number[]; coverKey: string };
const EMPTY_FORM: Form = { title: '', summary: '', categoryId: '', tagIds: [], coverKey: '' };
type Progress = { pct: number; loaded: number; total: number };

/** 三栏写作台：状态筛选 / Vditor 主区 / 发布设置（对应 Ardot 后台写作台设计稿） */
export function Workbench() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [detail, setDetail] = useState<ArticleDetailVO | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [newCat, setNewCat] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<Progress>({ pct: 0, loaded: 0, total: 0 });

  const holder = useRef<HTMLDivElement>(null);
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
  const tagQuery = useQuery({ queryKey: ['tags'], queryFn: () => api.get<TagVO[]>('/tags') });

  // 编辑器只创建一次；内容随文章切换通过 setValue 注入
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
    if (!form.categoryId) { setMsg('请先选择或新建分类'); return null; }
    const md = vd.current?.getValue() ?? '';
    if (!md.trim()) { setMsg('正文不能为空'); return null; }
    return {
      title: form.title.trim(), summary: form.summary,
      contentMd: md, coverKey: form.coverKey || undefined,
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

  const addCategory = async () => {
    const name = newCat.trim(); if (!name) return;
    try {
      const c = await api.post<CategoryVO>('/admin/categories', {
        name, slug: name.toLowerCase().replace(/\s+/g, '-'), sort: 0,
      });
      qc.invalidateQueries({ queryKey: ['admin-categories'] });
      patch({ categoryId: String(c.id) });
      setNewCat('');
    } catch (e) { setMsg(`新增分类失败：${msgOf(e)}`); }
  };

  const toggleTag = (tid: number) =>
    patch({ tagIds: form.tagIds.includes(tid) ? form.tagIds.filter((x) => x !== tid) : [...form.tagIds, tid] });

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    emitAuth();
    nav('/login', { replace: true });
  };
  const status = detail?.status as ArticleStatus | undefined;

  return (
    <>
      <div className="adm-top">
        <span className="adm-top-title">{SITE.name} · 写作台</span>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {status && <span className="adm-status" data-tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</span>}
          <a href="/" className="adm-hint">查看站点</a>
          <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={logout}>退出</button>
        </div>
      </div>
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

        <section className="adm-col adm-col--editor">
          <span className="adm-label">Vditor · Markdown</span>
          <input className="adm-edit-title" style={{ background: 'transparent', border: 'none', outline: 'none', width: '100%' }}
            value={form.title} placeholder="输入文章标题" onChange={(e) => patch({ title: e.target.value })} />
          <div ref={holder} />
          <span className="adm-hint">正文插图经 Vditor upload.handler → /admin/uploads/image → MinIO</span>
          {msg && <span className={msg.includes('失败') ? 'adm-error' : 'adm-hint'}>{msg}</span>}
        </section>

        <aside className="adm-col">
          <span className="adm-label">发布设置</span>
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
          {form.coverKey
            ? <span className="adm-hint">已选：{form.coverKey}（保存后生效）</span>
            : !uploading && <span className="adm-hint">未上传封面无法发布（42201），草稿可先保存</span>}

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
            <div className="adm-field">
              <span>还没有分类，快速新增一个</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="adm-input" value={newCat} placeholder="分类名" onChange={(e) => setNewCat(e.target.value)} />
                <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={addCategory}>新增</button>
              </div>
            </div>
          )}
          <div className="adm-field">
            <span>标签</span>
            <div className="adm-chips">
              {(tagQuery.data ?? []).map((t) => (
                <button key={t.id} className="adm-chip" aria-pressed={form.tagIds.includes(t.id)} onClick={() => toggleTag(t.id)}>
                  {t.name}
                </button>
              ))}
              {(tagQuery.data ?? []).length === 0 && <span className="adm-hint">暂无标签</span>}
            </div>
          </div>

          <div className="adm-actions">
            <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={busy} onClick={save}>保存内容</button>
            {status && EVENTS[status].map((ev) => (
              <button key={ev.event} className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={() => transition(ev)}>
                {ev.label}
              </button>
            ))}
          </div>
          <span className="adm-note">{'publish / withdraw / revertDraft\n非法迁移返回 40900\n发布前未传封面返回 42201'}</span>
        </aside>
      </div>
    </>
  );
}
