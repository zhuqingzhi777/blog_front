import Vditor from 'vditor';
import 'vditor/dist/index.css';
import { api, SITE, type UploadVO } from '@stacknote/shared';

/**
 * Vditor 上传钩子：默认 upload 期望 { code:0, data:{ succMap } }，
 * 会破坏后端统一响应体 Result<T>，故改用 upload.handler 自定义（见详细设计 §3.5）。
 * I4 迭代把 preview 预览切到 shared 的 renderMarkdown，保证与前台一致（NFR-06）。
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
      accept: 'image/jpeg,image/png,image/webp,image/gif',
      max: 5 * 1024 * 1024,
      // Vditor 的 handler 类型不接受 Promise<string | null> 联合，显式收窄为两个 Promise 分支
      handler(files: File[]): string | null | Promise<string> | Promise<null> {
        const fd = new FormData();
        files.forEach((f) => fd.append('file', f));
        const result = api.post<UploadVO>('/admin/uploads/image', fd)
          .then((r) => r.url)
          .catch((e) => { console.error('[stacknote] 图片上传失败', e); return null; });
        return result as Promise<string> | Promise<null>;
      },
      linkToImgUrl: `${SITE.apiBase}/admin/uploads/image`,
    },
  });
  return instance!;
}
