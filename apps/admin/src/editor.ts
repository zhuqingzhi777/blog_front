import Vditor from 'vditor';
import 'vditor/dist/index.css';
import { api, MAX_UPLOAD_BYTES, SITE, type UploadVO } from '@stacknote/shared';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_LABEL = `${(MAX_UPLOAD_BYTES / 1024 / 1024).toFixed(0)}MB`;
const escapeHtml = (s: string): string => s.replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
/** 文件名会进 Markdown 的 alt 与 tip 文本，去掉会破坏语法或注入 HTML 的字符 */
const safeAlt = (name: string): string =>
  name.replace(/[\[\]()\\\r\n<>]/g, '').trim().slice(0, 60) || 'image';

/**
 * Vditor 上传钩子：后端统一响应体 Result<UploadVO> 与 Vditor 默认上传期望的
 * { code:0, data:{ succMap } } 不兼容，故保留 upload.handler 自定义（见详细设计 §3.5）。
 *
 * 注意 Vditor 3.11 的 handler 语义：它是「自定义上传实现」钩子，返回值只在错误时
 * 作为 tip 显示（types/index.d.ts: "自定义上传，当发生错误时返回错误信息"）；
 * 默认上传分支的 genUploadedLabel 才负责把图片插回编辑器，handler 分支不会调用。
 * 所以必须自己上传并用公开 API insertMD 插入 Markdown 图片语法，否则会出现
 * 「对象存储里上传成功、编辑器里却不显示」的现象。
 */
export function createEditor(element: HTMLElement, onReady?: (v: Vditor) => void): Vditor {
  let instance: Vditor | undefined;
  instance = new Vditor(element, {
    height: 640,
    mode: 'ir',
    cache: { enable: false },
    // Vditor 异步初始化，setValue 必须等 after；闭包捕获已赋值的实例
    after: () => { if (instance) onReady?.(instance); },
    preview: { markdown: { toc: true } },
    upload: {
      accept: ACCEPT.join(','),
      max: MAX_UPLOAD_BYTES,
      // Vditor 的 handler 类型不接受 Promise<string | null> 联合，显式收窄为两个 Promise 分支
      handler(files: File[]): Promise<string> | Promise<null> {
        const task: Promise<string | null> = (async () => {
          const valid = files.filter((f): f is File => f instanceof File);
          // 后端接口一次只接一个 file，这里逐个并发上传，支持一次粘贴/选择多张图
          const results = await Promise.allSettled(valid.map(async (file) => {
            if (!ACCEPT.includes(file.type) || file.size > MAX_UPLOAD_BYTES) {
              throw new Error(`${safeAlt(file.name)}：仅支持 JPG/PNG/WebP/GIF 且不超过 ${MAX_LABEL}`);
            }
            const fd = new FormData();
            fd.append('file', file);
            const r = await api.post<UploadVO>('/admin/uploads/image', fd);
            return `![${safeAlt(file.name)}](${r.url})`;
          }));
          const md: string[] = [];
          const errs: string[] = [];
          results.forEach((res) => {
            if (res.status === 'fulfilled') md.push(res.value);
            else errs.push(escapeHtml(res.reason instanceof Error ? res.reason.message : String(res.reason)));
          });
          // insertMD 会按当前模式把 Markdown 转成 IR DOM 插到焦点处，并触发后续渲染
          if (md.length && instance) instance.insertMD(md.join('\n') + '\n');
          return errs.length ? errs.map((e) => `<div>${e}</div>`).join('') : null;
        })();
        return task as Promise<string> | Promise<null>;
      },
      linkToImgUrl: `${SITE.apiBase}/admin/uploads/image`,
    },
  });
  return instance!;
}
