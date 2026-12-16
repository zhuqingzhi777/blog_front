import { MAX_UPLOAD_BYTES, formatBytes } from '@stacknote/shared';

/**
 * 编辑器媒体上传编排：本地占位、图片自动压缩、进行中任务队列。
 *
 * 轻量云公网出口约 2Mbps，一张 36MiB 的未压缩 PNG 上传要十几秒、二次加载要 149s。
 * 因此上传前先在编辑器插入 blob: 本地占位（立即可见），再在后台压缩大图并上传，
 * 成功后把 DOM 的 src 换成远端 URL；保存时通过 waitForMediaUploads() 等待队列清空，
 * 保证写进 contentMd 的一定是 /media/ 远端地址，且等待期间不会重复触发上传。
 */

const COMPRESS_THRESHOLD = 1024 * 1024;   // 1MiB 以下原样上传
const MAX_EDGE = 2560;                    // 最长边上限
const WEBP_QUALITY = 0.82;

export type Prepared = { file: File; note?: string };

/** 大图在浏览器本地缩放并转 WebP（保留透明通道）；GIF 动图、解码失败一律原样上传 */
export async function prepareImage(file: File): Promise<Prepared> {
  if (file.size <= COMPRESS_THRESHOLD || file.type === 'image/gif') return { file };
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) { bitmap.close(); return { file }; }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY));
    // 压缩收益不明显（如已是压缩过的图）时不改变用户原图
    if (!blob || blob.size >= file.size * 0.9 || blob.size > MAX_UPLOAD_BYTES) return { file };
    const name = file.name.replace(/\.[^.]+$/, '') + '.webp';
    return {
      file: new File([blob], name, { type: 'image/webp' }),
      note: `${file.name} 已自动压缩 ${formatBytes(file.size)} → ${formatBytes(blob.size)}`,
    };
  } catch {
    return { file };
  }
}

/** 进行中的媒体上传任务；保存前必须等待，避免 blob: 占位地址被写进文章 */
const pending = new Set<Promise<unknown>>();

export function trackUpload<T>(p: Promise<T>): Promise<T> {
  let wrapped!: Promise<T>;
  wrapped = p.finally(() => pending.delete(wrapped));
  pending.add(wrapped);
  return wrapped;
}

export function uploadsInFlight(): number { return pending.size; }

export async function waitForMediaUploads(): Promise<void> {
  while (pending.size) await Promise.allSettled([...pending]);
}
