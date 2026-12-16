import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type CategoryVO, type TagAdminVO, type TaxonomySaveReq } from '@stacknote/shared';
import { Hint } from './hint';

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 中文名直接保留为中文 slug（URL 中会 encodeURIComponent），英文名转 kebab-case */
const toSlug = (name: string): string => {
  const s = name.trim().toLowerCase().replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u4e00-\u9fff_-]/g, '').replace(/^-+|-+$/g, '');
  return s || `t-${Date.now().toString(36)}`;
};

type Draft = { name: string; slug: string; sort: string };

/** 分类管理模块：分类与标签的增删改查；创作管理只读取这里维护的数据 */
export function CategoryManage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'cat' | 'tag'>('cat');
  const [draft, setDraft] = useState<Draft>({ name: '', slug: '', sort: '0' });
  const [editId, setEditId] = useState<number | null>(null);
  const [edit, setEdit] = useState<Draft>({ name: '', slug: '', sort: '0' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const cats = useQuery({ queryKey: ['admin-categories'], queryFn: () => api.get<CategoryVO[]>('/admin/categories') });
  const tags = useQuery({ queryKey: ['admin-tags'], queryFn: () => api.get<TagAdminVO[]>('/admin/tags') });
  const isCat = tab === 'cat';
  const endpoint = isCat ? '/admin/categories' : '/admin/tags';
  const rows: { id: number; name: string; slug: string; extra: string }[] = isCat
    ? (cats.data ?? []).map((c) => ({ id: c.id, name: c.name, slug: c.slug, extra: `排序 ${c.sort} · ${c.articleCount ?? 0} 篇已发布` }))
    : (tags.data ?? []).map((t) => ({ id: t.id, name: t.name, slug: t.slug, extra: `关联 ${t.articleCount} 篇文章` }));

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-categories'] });
    qc.invalidateQueries({ queryKey: ['admin-tags'] });
    qc.invalidateQueries({ queryKey: ['categories'] });
    qc.invalidateQueries({ queryKey: ['tags'] });
  };

  const bodyOf = (d: Draft): TaxonomySaveReq => ({
    name: d.name.trim(), slug: d.slug.trim(),
    ...(isCat ? { sort: Number(d.sort) || 0 } : {}),
  });

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) { setMsg('名称不能为空'); return; }
    setBusy(true);
    try {
      await api.post(endpoint, bodyOf({ ...draft, slug: draft.slug || toSlug(draft.name) }));
      setDraft({ name: '', slug: '', sort: '0' });
      refresh(); setMsg(`已新增${isCat ? '分类' : '标签'}`);
    } catch (err) { setMsg(`新增失败：${msgOf(err)}`); }
    finally { setBusy(false); }
  };

  const startEdit = (r: typeof rows[number], sort: number) => {
    setEditId(r.id);
    setEdit({ name: r.name, slug: r.slug, sort: String(sort) });
    setMsg('');
  };

  const saveEdit = async (id: number) => {
    setBusy(true);
    try {
      await api.put(`${endpoint}/${id}`, bodyOf(edit));
      setEditId(null); refresh(); setMsg('已保存修改');
    } catch (err) { setMsg(`修改失败：${msgOf(err)}`); }
    finally { setBusy(false); }
  };

  const remove = async (r: typeof rows[number]) => {
    if (!window.confirm(`确认删除「${r.name}」？${isCat ? '该分类下有文章时不可删除。' : '文章不会被删除，仅摘除该标签关联。'}`)) return;
    setBusy(true);
    try {
      await api.del(`${endpoint}/${r.id}`);
      if (editId === r.id) setEditId(null);
      refresh(); setMsg(`已删除「${r.name}」`);
    } catch (err) { setMsg(`删除失败：${msgOf(err)}`); }
    finally { setBusy(false); }
  };

  return (
    <div className="adm-page">
      <div className="adm-page-head">
        <div>
          <span className="adm-label">Taxonomy</span>
          <h1 className="adm-page-title adm-title-line">
            分类管理
            <Hint text="维护分类与标签的增删改查；创作管理中的分类下拉与标签选项直接读取这里的数据。分类下已有文章时不可删除。" />
          </h1>
        </div>
        <div className="adm-tabs">
          <button className="adm-tab" aria-pressed={isCat} onClick={() => { setTab('cat'); setEditId(null); setMsg(''); }}>分类</button>
          <button className="adm-tab" aria-pressed={!isCat} onClick={() => { setTab('tag'); setEditId(null); setMsg(''); }}>标签</button>
        </div>
      </div>

      <form className="adm-card adm-create" onSubmit={create}>
        <span className="adm-label adm-title-line">
          新增{isCat ? '分类' : '标签'}
          <Hint text="名称与 slug 均需唯一；slug 留空时根据名称自动生成，创建后仍可修改。" />
        </span>
        <div className="adm-create-row">
          <input className="adm-input" placeholder="名称" value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value, slug: draft.slug ? draft.slug : '' })} />
          <input className="adm-input" placeholder="slug（留空自动生成）" value={draft.slug}
            onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
          {isCat && <input className="adm-input adm-input--sm" placeholder="排序" type="number" value={draft.sort}
            onChange={(e) => setDraft({ ...draft, sort: e.target.value })} />}
          <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={busy}>新增</button>
        </div>
      </form>

      <section className="adm-card adm-table">
        <div className="adm-table-head">
          <span className="adm-label">{isCat ? '分类列表' : '标签列表'}</span>
          <span className="adm-hint">共 {rows.length} 项</span>
        </div>
        {(cats.isLoading && isCat) || (tags.isLoading && !isCat) ? <span className="adm-hint">载入中…</span> :
          rows.length === 0 ? <span className="adm-empty">暂无数据，先在上面新增一项</span> :
            rows.map((r) => (
              <div className="adm-table-row" key={r.id}>
                {editId === r.id ? (
                  <>
                    <div className="adm-create-row adm-create-row--grow">
                      <input className="adm-input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
                      <input className="adm-input" value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} />
                      {isCat && <input className="adm-input adm-input--sm" type="number" value={edit.sort}
                        onChange={(e) => setEdit({ ...edit, sort: e.target.value })} />}
                    </div>
                    <div className="adm-row-actions">
                      <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={busy} onClick={() => saveEdit(r.id)}>保存</button>
                      <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={() => setEditId(null)}>取消</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="adm-row-main">
                      <span className="adm-row-name">{r.name}</span>
                      <span className="adm-hint">/{r.slug}</span>
                    </div>
                    <span className="adm-hint adm-row-extra">{r.extra}</span>
                    <div className="adm-row-actions">
                      <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={() => startEdit(r, isCat ? (cats.data?.find((c) => c.id === r.id)?.sort ?? 0) : 0)}>编辑</button>
                      <button className="sn-btn sn-btn-ghost sn-btn-sm" disabled={busy} onClick={() => remove(r)}>删除</button>
                    </div>
                  </>
                )}
              </div>
            ))}
        {(cats.isError && isCat || tags.isError && !isCat) && <span className="adm-error">列表载入失败（登录可能已失效）</span>}
      </section>

      {msg && <div className={`adm-toast${msg.includes('失败') ? ' adm-toast--err' : ''}`}>{msg}</div>}
    </div>
  );
}
