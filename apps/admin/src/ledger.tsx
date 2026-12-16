import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { STATUS_TONE, api, type ArticleLedgerVO, type PageVO } from '@stacknote/shared';
import { Hint } from './hint';
import { Modal } from './modal';

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export type LedgerPreset = 'drafts' | 'published' | 'deleted';

const PRESET: Record<LedgerPreset, { title: string; status: string; hint: string }> = {
  drafts: {
    title: '草稿箱', status: 'DRAFT,WITHDRAWN',
    hint: '这里存放尚未发布的文章。可以编辑、发布，或标记为已删除；已发布文章撤回后也会回到这里。',
  },
  published: {
    title: '已发布', status: 'PUBLISHED',
    hint: '已对外公开的文章。可以编辑，撤回后回到草稿箱，删除后进入已删除台账。',
  },
  deleted: {
    title: '已删除', status: 'DELETED',
    hint: '被标记删除的文章。可以恢复到草稿箱，或彻底删除；彻底删除后不可恢复。',
  },
};

const STATUS_OPTIONS: { label: string; value: LedgerPreset }[] = [
  { label: '草稿', value: 'drafts' },
  { label: '已发布', value: 'published' },
  { label: '已删除', value: 'deleted' },
];

const STATUS_LABEL: Record<string, string> = {
  DRAFT: '草稿', PUBLISHED: '已发布', WITHDRAWN: '已撤回', DELETED: '已删除',
};
const PAGE_SIZE = 10;
const fmt = (s?: string | null): string => (s ? s.replace('T', ' ').slice(0, 16) : '—');

/** 文章台账：把原写作台的状态筛选与列表抽成独立列表页，支持关键词、时间范围、状态过滤与状态流转 */
export function ArticleLedger({ preset }: { preset: LedgerPreset }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const cfg = PRESET[preset];
  const [draftKeyword, setDraftKeyword] = useState('');
  const [draftFrom, setDraftFrom] = useState('');
  const [draftTo, setDraftTo] = useState('');
  const [query, setQuery] = useState({ keyword: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [purgeRow, setPurgeRow] = useState<ArticleLedgerVO | null>(null);

  const list = useQuery({
    queryKey: ['admin-ledger', preset, query, page],
    queryFn: () => api.get<PageVO<ArticleLedgerVO>>(
      `/admin/ledger?status=${encodeURIComponent(cfg.status)}&page=${page}&size=${PAGE_SIZE}` +
      `${query.keyword ? `&keyword=${encodeURIComponent(query.keyword)}` : ''}` +
      `${query.from ? `&from=${query.from}` : ''}${query.to ? `&to=${query.to}` : ''}`),
  });

  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(''), 4000);
    return () => window.clearTimeout(t);
  }, [msg]);

  const reset = () => {
    setDraftKeyword(''); setDraftFrom(''); setDraftTo('');
    setQuery({ keyword: '', from: '', to: '' }); setPage(1); setMsg('');
  };
  const apply = (e?: FormEvent) => {
    e?.preventDefault();
    if (draftFrom && draftTo && draftFrom > draftTo) { setMsg('起始日期不能晚于结束日期'); return; }
    setQuery({ keyword: draftKeyword.trim(), from: draftFrom, to: draftTo });
    setPage(1); setMsg('');
  };
  /** 状态过滤与侧栏子菜单保持一致：切换状态时导航到对应台账并重置本页筛选 */
  const switchStatus = (p: LedgerPreset) => {
    if (p === preset) return;
    reset();
    nav(`/articles/${p}`);
  };

  const run = async (method: 'POST' | 'DELETE', path: string, ok: string) => {
    setBusy(true);
    try {
      if (method === 'DELETE') await api.del(path); else await api.post(path);
      await qc.invalidateQueries({ queryKey: ['admin-ledger'] });
      setMsg(ok);
    } catch (e) { setMsg(`操作失败：${msgOf(e)}`); }
    finally { setBusy(false); }
  };
  const doPurge = async () => {
    if (!purgeRow) return;
    setBusy(true);
    try {
      await api.del(`/admin/articles/${purgeRow.id}/purge`);
      await qc.invalidateQueries({ queryKey: ['admin-ledger'] });
      setPurgeRow(null); setMsg('已彻底删除');
    } catch (e) { setMsg(`操作失败：${msgOf(e)}`); }
    finally { setBusy(false); }
  };

  const rows = list.data?.list ?? [];
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const actions = (r: ArticleLedgerVO) => {
    const editable = r.status === 'DRAFT' || r.status === 'WITHDRAWN' || r.status === 'PUBLISHED';
    const ghost = 'sn-btn sn-btn-ghost sn-btn-sm';
    const primary = 'sn-btn sn-btn-primary sn-btn-sm';
    return (
      <div className="adm-row-actions">
        {editable && <button className={ghost} disabled={busy} onClick={() => nav(`/editor/${r.id}`)}>编辑</button>}
        {(r.status === 'DRAFT' || r.status === 'WITHDRAWN') &&
          <button className={primary} disabled={busy}
            onClick={() => run('POST', `/admin/articles/${r.id}/publish`, '已发布')}>发布</button>}
        {r.status === 'PUBLISHED' &&
          <button className={ghost} disabled={busy}
            onClick={() => run('POST', `/admin/articles/${r.id}/withdraw`, '已撤回为草稿')}>撤回</button>}
        {r.status !== 'DELETED' &&
          <button className={ghost} disabled={busy}
            onClick={() => run('DELETE', `/admin/articles/${r.id}`, '已标记为已删除')}>删除</button>}
        {r.status === 'DELETED' && <>
          <button className={primary} disabled={busy}
            onClick={() => run('POST', `/admin/articles/${r.id}/restore`, '已恢复到草稿箱')}>恢复</button>
          <button className={ghost} disabled={busy} onClick={() => setPurgeRow(r)}>删除</button>
        </>}
      </div>
    );
  };

  return (
    <div className="adm-page">
      <div className="adm-page-head">
        <div>
          <span className="adm-label">Article Ledger</span>
          <h1 className="adm-page-title adm-title-line">{cfg.title}<Hint text={cfg.hint} /></h1>
        </div>
        <button className="sn-btn sn-btn-primary" onClick={() => nav('/articles/new')}>＋ 新的创作</button>
      </div>

      <form className="adm-card adm-ledger-filter" onSubmit={apply}>
        <label className="adm-field adm-field--grow">标题关键词
          <input className="adm-input" value={draftKeyword} placeholder="输入标题关键词"
            onChange={(e) => setDraftKeyword(e.target.value)} />
        </label>
        <label className="adm-field">起始日期
          <input className="adm-input" type="date" value={draftFrom} onChange={(e) => setDraftFrom(e.target.value)} />
        </label>
        <label className="adm-field">结束日期
          <input className="adm-input" type="date" value={draftTo} onChange={(e) => setDraftTo(e.target.value)} />
        </label>
        <label className="adm-field">状态
          <select className="adm-select" value={preset} onChange={(e) => switchStatus(e.target.value as LedgerPreset)}>
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <div className="adm-ledger-actions">
          <button className="sn-btn sn-btn-primary sn-btn-sm" type="submit">查询</button>
          <button className="sn-btn sn-btn-ghost sn-btn-sm" type="button" onClick={reset}>重置</button>
        </div>
      </form>

      <div className="adm-card">
        <div className="adm-table-head">
          <span className="adm-label">文章台账</span>
          <span className="adm-hint">共 {total} 篇 · 第 {Math.min(page, pages)}/{pages} 页</span>
        </div>
        <div className="adm-ledger">
          <div className="adm-ledger-head">
            <span>文章标题</span><span>分类</span><span>标签</span><span>更新时间</span><span>操作栏</span>
          </div>
          {list.isLoading && <div className="adm-empty">载入中…</div>}
          {list.isError && <div className="adm-empty">列表载入失败（登录可能已失效）</div>}
          {!list.isLoading && !list.isError && rows.length === 0 && <div className="adm-empty">暂无符合条件的文章</div>}
          {rows.map((r) => (
            <div className="adm-ledger-row" key={r.id}>
              <div className="adm-ledger-title">
                <span className="adm-ledger-name">{r.title}</span>
                <span className="adm-status" data-tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status] ?? r.status}</span>
              </div>
              <div>{r.category?.name ?? '—'}</div>
              <div className="adm-ledger-tags">
                {(r.tags ?? []).length === 0
                  ? <span className="adm-hint">—</span>
                  : r.tags.map((t) => <span className="adm-tag" key={t.id}>{t.name}</span>)}
              </div>
              <div className="adm-hint">{fmt(r.updatedAt)}</div>
              {actions(r)}
            </div>
          ))}
        </div>
        {pages > 1 && (
          <div className="adm-pager">
            <button className="adm-page-num" disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button key={n} className="adm-page-num" aria-current={n === page} onClick={() => setPage(n)}>{n}</button>
            ))}
            <button className="adm-page-num" disabled={page >= pages} onClick={() => setPage(page + 1)}>下一页</button>
          </div>
        )}
      </div>

      {msg && <div className={`adm-toast${msg.includes('失败') ? ' adm-toast--err' : ''}`}>{msg}</div>}
      {purgeRow && (
        <Modal title="彻底删除" onClose={() => setPurgeRow(null)}
          hint="彻底删除后记录将永久移除，无法恢复；若只是想移出当前列表，请使用恢复按钮。"
          footer={<>
            <button className="sn-btn sn-btn-ghost sn-btn-sm" onClick={() => setPurgeRow(null)}>取消</button>
            <button className="sn-btn sn-btn-primary sn-btn-sm" disabled={busy} onClick={doPurge}>确认删除</button>
          </>}>
          <p>「{purgeRow.title}」将被永久删除，无法恢复。</p>
        </Modal>
      )}
    </div>
  );
}
