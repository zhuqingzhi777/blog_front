import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MAX_UPLOAD_BYTES, SITE, STATUS_TONE, api, coverUrl, emitAuth, formatBytes, setTheme,
  uploadWithProgress,
  type ArticleDetailVO, type ArticleSaveReq, type ArticleStatus,
  type CategoryVO, type LoginVO, type TagAdminVO, type ThemeVO, type UploadVO,
} from '@stacknote/shared';
import { TOKEN_KEY } from './shell';
import { createEditor } from './editor';
import { guardLinkClick, setEditDirty, setLeaveHandler } from './guard';
import { uploadsInFlight, waitForMediaUploads } from './media';
import { Hint } from './hint';
import { Modal } from './modal';

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

const STATUS_LABEL: Record<string, string> = {
  '': '全部', DRAFT: '草稿', PUBLISHED: '已发布', WITHDRAWN: '已撤回', DELETED: '已删除',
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
      nav('/articles/drafts', { replace: true });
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
const formOf = (d: ArticleDetailVO): Form => ({
  title: d.title, summary: d.summary,
  categoryId: String(d.category?.id ?? ''),
  tagIds: (d.tags ?? []).map((t) => t.id), coverKey: d.coverKey ?? '',
  themeSlug: d.themeSlug ?? '',
});
const sameForm = (a: Form | undefined, b: Form | undefined) => JSON.stringify(a) === JSON.stringify(b);

/** 创作管理 · 新的创作 / 编辑文章：全宽正文编辑器，列表已抽离为文章台账 */
export function CreationWorkbench() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [detail, setDetail] = useState<ArticleDetailVO | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<Progress>({ pct: 0, loaded: 0, total: 0 });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [mdDirty, setMdDirty] = useState(false);
  /** 上次保存/载入的表单快照：用 state 保证首屏就能算出 dirty=false（保存按钮初始禁用） */
  const [savedForm, setSavedForm] = useState<Form>(EMPTY_FORM);
  const baselineMd = useRef('');

  const holder = useRef<HTMLDivElement>(null);
  const editorCol = useRef<HTMLElement | null>(null);
  const vd = useRef<ReturnType<typeof createEditor> | null>(null);
  const saving = useRef(false);
  const ready = useRef(false);
  const pendingMd = useRef('');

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
    }, (md) => setMdDirty(md !== baselineMd.current), setMsg);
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

  useEffect(() => {
    let cancelled = false;
    if (!id || id === 'new') {
      setDetail(null); setForm(EMPTY_FORM); setMsg('');
      setSavedForm(EMPTY_FORM); baselineMd.current = '';
      setMdDirty(false);
      return;
    }
    api.get<ArticleDetailVO>(`/admin/articles/${id}`)
      .then((d) => {
        if (cancelled) return;
        const nextForm = formOf(d);
        setDetail(d);
        setForm(nextForm);
        setSavedForm(nextForm); baselineMd.current = d.contentMd;
        setMdDirty(false);
        setMsg('');
      })
      .catch((e) => { if (!cancelled) setMsg(`载入失败：${msgOf(e)}`); });
    return () => { cancelled = true; };
  }, [id]);

  const patch = (p: Partial<Form>) => setForm((s) => ({ ...s, ...p }));
  /** 保存 / 状态流转后让文章台账自动刷新（列表已不在本页） */
  const refreshLedger = () => qc.invalidateQueries({ queryKey: ['admin-ledger'] });

  const dirty = mdDirty || !sameForm(form, savedForm);
  const status = detail?.status as ArticleStatus | undefined;

  /** 站内导航守卫：侧栏菜单、退出登录、返回台账在有未保存修改时统一弹确认 */
  useEffect(() => { setEditDirty(dirty); }, [dirty]);
  useEffect(() => {
    setLeaveHandler((to) => { setLeaveTarget(to); setLeaveOpen(true); });
    return () => { setLeaveHandler(null); setEditDirty(false); };
  }, []);

  /** 离开或关闭页面时兜底提醒，避免误丢未保存内容 */
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const buildReq = (): ArticleSaveReq | null => {
    if (!form.title.trim()) { setMsg('标题不能为空'); return null; }
    // 分类选择器在发布设置弹窗内，用户直接点「保存」时不能因未选分类而卡住不发请求：
    // 后端 categoryId 非空，故未选时采用第一个分类并回显到表单
    const categoryId = form.categoryId || String(catQuery.data?.[0]?.id ?? '');
    if (!categoryId) { setMsg('请先到「分类管理」新建分类'); return null; }
    if (!form.categoryId) patch({ categoryId });
    const md = vd.current?.getValue() ?? '';
    if (!md.trim()) { setMsg('正文不能为空'); return null; }
    return {
      title: form.title.trim(), summary: form.summary,
      contentMd: md, coverKey: form.coverKey || undefined,
      themeSlug: form.themeSlug || undefined,
      categoryId: Number(categoryId), tagIds: form.tagIds,
      version: detail?.version,
    };
  };

  /**
   * 手动保存：只改内容，不改状态（后端 update 保持原 status）。
   * 新建/草稿落到草稿，已发布文章保存后仍在已发布。
   */
  const save = async (redirectNew = true): Promise<ArticleDetailVO | null> => {
    if (saving.current) return null;
    saving.current = true;
    setBusy(true);
    try {
      // 先等本地占位图上传完成并替换成 /media/ 远端地址，避免 blob: 写进文章或重复上传
      if (uploadsInFlight()) setMsg('正在等待图片上传完成…');
      await waitForMediaUploads();
      const req = buildReq(); if (!req) return null;
      if (id === 'new' || !id) {
        const d = await api.post<ArticleDetailVO>('/admin/articles', req);
        refreshLedger();
        const saved = formOf(d);
        setForm(saved); setSavedForm(saved); baselineMd.current = d.contentMd;
        setMdDirty(false);
        if (redirectNew) nav(`/editor/${d.id}`);
        setMsg('草稿已保存');
        return d;
      }
      const d = await api.put<ArticleDetailVO>(`/admin/articles/${id}`, req);
      const nextForm = formOf(d);
      setDetail(d); setForm(nextForm);
      setSavedForm(nextForm); baselineMd.current = d.contentMd;
      setMdDirty(false);
      refreshLedger(); setMsg('已保存');
      return d;
    } catch (e) { setMsg(`保存失败：${msgOf(e)}`); return null; }
    finally { setBusy(false); saving.current = false; }
  };

  /** 发布设置内的「发布 / 撤回」：先落盘设置与正文，再做状态迁移 */
  const publishOrWithdraw = async () => {
    if (!id || id === 'new') { setMsg('请先保存草稿'); return; }
    if (!(await save())) return;
    setBusy(true);
    try {
      const path = status === 'PUBLISHED' ? '/withdraw' : '/publish';
      const d = await api.post<ArticleDetailVO>(`/admin/articles/${id}${path}`);
      setDetail(d); refreshLedger(); setMsg('状态已更新');
      setSettingsOpen(false);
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

  /** 返回台账与侧栏菜单切换共用同一守卫弹窗，最终按目标地址离开 */
  const goLedger = (e: ReactMouseEvent) => guardLinkClick(e, '/articles/drafts');
  const leave = (to: string | null) => {
    setLeaveOpen(false); setLeaveTarget(null);
    nav(to || '/articles/drafts');
  };
  const saveAndLeave = async () => {
    const d = await save(false);
    if (d) leave(leaveTarget);
  };

  return (
    <div className="adm-main adm-main--solo">
      <section className="adm-col adm-col--editor" ref={editorCol}>
        <div className="adm-editor-bar">
          <div className="adm-editor-bar-left">
            <Link to="/articles/drafts" className="adm-hint adm-back-link" onClick={goLedger}>← 返回台账</Link>
            <span className="adm-label">正文</span>
          </div>
          <div className="adm-editor-bar-actions">
            {status && <span className="adm-status" data-tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</span>}
            <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={!dirty || busy} onClick={() => save()}>
              {busy ? '保存中…' : '保存'}
            </button>
            <button className="sn-btn sn-btn-primary sn-btn-sm" onClick={() => setSettingsOpen(true)}>发布设置</button>
          </div>
        </div>
        <input className="adm-edit-title" style={{ background: 'transparent', border: 'none', outline: 'none', width: '100%' }}
          value={form.title} placeholder="输入文章标题" onChange={(e) => patch({ title: e.target.value })} />
        <div className="adm-editor-holder" ref={holder} />
        <div className="adm-editor-foot">
          <span className={msg.includes('失败') ? 'adm-error' : 'adm-hint'}>{msg || '就绪'}</span>
          <span className={dirty ? 'adm-error' : 'adm-hint'}>
            {dirty ? '有未保存的修改' : status ? `当前状态：${STATUS_LABEL[status]}` : '草稿未保存'}
          </span>
        </div>
      </section>

      {settingsOpen && (
        <Modal title="发布设置" className="adm-modal--settings" onClose={() => setSettingsOpen(false)}
          hint="设置封面、摘要、分类、标签与文章风格。发布前需要先上传封面；草稿可以先保存，停用中的风格会自动回到站点默认。"
          footer={<>
            <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={() => setSettingsOpen(false)}>取消</button>
            <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={publishOrWithdraw}>
              {status === 'PUBLISHED' ? '撤回' : '发布'}
            </button>
            <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={busy} onClick={() => save()}>保存设置</button>
          </>}>
          <div className="adm-modal-col">
            <label className={`adm-cover-box${uploading ? ' adm-cover-box--busy' : ''}`}>
              {form.coverKey
                ? <img src={coverUrl(form.coverKey) ?? ''} alt="封面预览" />
                : <>
                    <span style={{ fontSize: 13, color: 'var(--color-fg)' }}>{uploading ? '正在上传…' : '上传封面图'}</span>
                    <span className="adm-hint">必填 · 16:9 · JPG/PNG/WebP/GIF · ≤{(MAX_UPLOAD_BYTES / 1024 / 1024).toFixed(0)}MB</span>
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
        </Modal>
      )}

      {leaveOpen && (
        <Modal title="未保存的修改" onClose={() => { setLeaveOpen(false); setLeaveTarget(null); }}
          footer={<>
            <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy}
              onClick={() => { setLeaveOpen(false); setLeaveTarget(null); }}>取消</button>
            <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy}
              onClick={() => leave(leaveTarget)}>不保存</button>
            <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={busy} onClick={saveAndLeave}>
              {status === 'PUBLISHED' ? '保存并离开' : '保存为草稿'}
            </button>
          </>}>
          <span className="adm-hint">
            {status === 'PUBLISHED'
              ? '有未保存的修改，是否保存后离开当前页面？'
              : '有未保存的修改，是否保存为草稿后离开？'}
          </span>
        </Modal>
      )}
    </div>
  );
}
