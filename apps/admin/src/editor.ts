import Vditor from 'vditor';
import 'vditor/dist/index.css';
import { api, MAX_UPLOAD_BYTES, SITE, type UploadVO } from '@stacknote/shared';
import { prepareImage, trackUpload } from './media';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|ogv|ogg)$/i;
const ACCEPT = [...IMAGE_TYPES, ...VIDEO_TYPES];
const MAX_LABEL = `${(MAX_UPLOAD_BYTES / 1024 / 1024).toFixed(0)}MB`;
const escapeHtml = (s: string): string => s.replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
/** 文件名会进 Markdown 的 alt 与 tip 文本，去掉会破坏语法或注入 HTML 的字符 */
const safeAlt = (name: string): string =>
  name.replace(/[\[\]()\\\r\n<>]/g, '').trim().slice(0, 60) || 'image';

type Placeholder = { local: string; file: File; isVideo: boolean };

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 上传完成后在 Markdown 层把 blob: 占位替换为 /media/ 远端地址。
 * 直接改 DOM 的 img.src 会被 Vditor 后续的 IR 渲染覆盖（DOM 会被重建成 MD 里的旧地址），
 * 因此用官方 setValue 整体重渲染；setValue 走 enableInput:false，不会误触发原生 input。
 * 失败的占位整段移除，避免把本地地址写进文章。
 */
function applyUploadResults(instance: Vditor, results: Map<string, string | null>): void {
  let md = instance.getValue();
  let changed = false;
  results.forEach((remote, local) => {
    if (!md.includes(local)) return;
    changed = true;
    if (remote) { md = md.split(local).join(remote); return; }
    const esc = escapeRegex(local);
    md = md.replace(new RegExp(`!\\[[^\\]]*\\]\\(${esc}\\)\\n?`, 'g'), '')
      .replace(new RegExp(`<video[^>]*src="${esc}"[^>]*><\\/video>\\n?`, 'g'), '');
  });
  if (changed) instance.setValue(md);
}

/**
 * Vditor 上传钩子：后端统一响应体 Result<UploadVO> 与 Vditor 默认上传期望的
 * { code:0, data:{ succMap } } 不兼容，故保留 upload.handler 自定义（见详细设计 §3.5）。
 *
 * 注意 Vditor 3.11 的 handler 语义：它是「自定义上传实现」钩子，返回值只在错误时
 * 作为 tip 显示；默认上传分支的 genUploadedLabel 才负责把图片插回编辑器，
 * handler 分支不会调用，所以必须自己上传并用公开 API insertMD 插入内容。
 *
 * 上传链路（避免慢接口导致重复上传）：
 * 1. 预校验通过后立即 insertMD 插入 blob: 本地占位图/视频，用户马上能看到内容；
 * 2. 后台压缩大图并上传到 /admin/uploads/media（任务登记到 media.ts 队列）；
 * 3. 成功用 setValue 在 Markdown 层把占位换成远端 URL，失败移除占位并返回错误 tip；
 * 4. 保存按钮会 waitForMediaUploads()，保证入库的 MD 不含 blob: 地址。
 */
export function createEditor(
  element: HTMLElement,
  onReady?: (v: Vditor) => void,
  onInput?: (md: string) => void,
  onNotice?: (msg: string) => void,
): Vditor {
  let instance: Vditor | undefined;
  instance = new Vditor(element, {
    height: 640,
    mode: 'ir',
    cache: { enable: false },
    // Vditor 异步初始化，setValue 必须等 after；闭包捕获已赋值的实例。
    // options.input 在 IR 模式正常打字时不保证触发（inputEvent 只在特定分支调用），
    // 因此在容器上监听原生 input 事件作为脏数据源；setValue 走 enableInput:false 不会触发它。
    after: () => {
      if (!instance) return;
      element.addEventListener('input', () => onInput?.(instance!.getValue()));
      onReady?.(instance);
    },
    input: (md: string) => onInput?.(md),
    preview: { markdown: { toc: true } },
    upload: {
      accept: ACCEPT.join(','),
      max: MAX_UPLOAD_BYTES,
      // Vditor 的 handler 类型不接受 Promise<string | null> 联合，显式收窄为两个 Promise 分支
      handler(files: File[]): Promise<string> | Promise<null> {
        const task: Promise<string | null> = trackUpload((async () => {
          const placeholders: Placeholder[] = [];
          const errs: string[] = [];
          files.filter((f): f is File => f instanceof File).forEach((file) => {
            const isVideo = VIDEO_TYPES.includes(file.type) || VIDEO_EXT.test(file.name);
            const allowed = isVideo ? VIDEO_TYPES : IMAGE_TYPES;
            if (!allowed.includes(file.type) || file.size > MAX_UPLOAD_BYTES) {
              errs.push(escapeHtml(`${safeAlt(file.name)}：仅支持 JPG/PNG/WebP/GIF 图片与 MP4/WebM/OGG/MOV 视频，且不超过 ${MAX_LABEL}`));
              return;
            }
            // 本地缩略图：blob: URL 立即可渲染，上传完成后再换成远端地址
            const local = URL.createObjectURL(file);
            placeholders.push({ local, file, isVideo });
          });
          if (placeholders.length && instance) {
            instance.insertMD(placeholders.map((p) => p.isVideo
              ? `<video controls preload="metadata" src="${escapeHtml(p.local)}"></video>\n`
              : `![${safeAlt(p.file.name)}](${p.local})\n`).join(''));
            onInput?.(instance.getValue());
          }
          if (!placeholders.length) return errs.length ? errs.map((e) => `<div>${e}</div>`).join('') : null;

          const results = await Promise.allSettled(placeholders.map(async (p) => {
            const prepared = p.isVideo ? { file: p.file, note: undefined } : await prepareImage(p.file);
            const fd = new FormData();
            fd.append('file', prepared.file);
            const r = await api.post<UploadVO>('/admin/uploads/media', fd);
            return { url: r.url, note: prepared.note };
          }));
          const swapped = new Map<string, string | null>();
          results.forEach((res, i) => {
            const local = placeholders[i].local;
            if (res.status === 'fulfilled') {
              swapped.set(local, res.value.url);
              if (res.value.note) onNotice?.(res.value.note);
            } else {
              swapped.set(local, null);
              errs.push(escapeHtml(res.reason instanceof Error ? res.reason.message : String(res.reason)));
            }
            URL.revokeObjectURL(local);
          });
          if (instance && swapped.size) applyUploadResults(instance, swapped);
          if (instance) onInput?.(instance.getValue());
          return errs.length ? errs.map((e) => `<div>${e}</div>`).join('') : null;
        })());
        return task as Promise<string> | Promise<null>;
      },
      linkToImgUrl: `${SITE.apiBase}/admin/uploads/media`,
    },
  });
  return instance!;
}
