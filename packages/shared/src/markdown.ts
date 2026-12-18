import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';

/** 前后台唯一渲染管线：Vditor 预览与前台详情必须调用同一函数（NFR-06） */
export const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'video'],
  attributes: {
    ...defaultSchema.attributes,
    img: [...(defaultSchema.attributes?.img ?? []), 'loading', 'class'],
    code: ['className'],
    // 编辑器上传的视频以 <video> 原样存入 Markdown，这里只允许受限属性，
    // 其余 raw HTML 由 rehype-sanitize / rehype-stringify 丢弃或转义，不执行
    video: ['src', 'controls', 'preload', 'poster', 'width', 'height'],
  },
};

type HastNode = {
  type: string; value?: string; tagName?: string;
  properties?: Record<string, unknown>; children?: HastNode[];
};
const RAW_VIDEO = /^<video\s+([^>]*?)\s*\/?>(?:<\/video>)?$/i;
const VIDEO_SRC = /\bsrc\s*=\s*"([^"]+)"/i;

/** 把编辑器插入的 <video> raw 节点还原成受控 hast 元素；不引入 rehype-raw，避免放开全部 HTML */
function rehypeVideo() {
  return (tree: HastNode) => {
    const walk = (node: HastNode): void => {
      if (!Array.isArray(node.children)) return;
      node.children = node.children.map((child) => {
        if (child.type === 'raw' && typeof child.value === 'string') {
          const m = RAW_VIDEO.exec(child.value.trim());
          const src = m && VIDEO_SRC.exec(m[1]);
          if (src) {
            return {
              type: 'element', tagName: 'video',
              properties: { src: src[1], controls: true, preload: 'metadata' }, children: [],
            };
          }
        }
        walk(child);
        return child;
      });
    };
    walk(tree);
  };
}

/**
 * 正文图片默认懒加载：放在 sanitize 之后，避免污染白名单。
 * 背景：轻量云公网出口带宽有限，一次性并发拉全部大图会挤满连接并触发
 * ERR_CONNECTION_RESET / ERR_EMPTY_RESPONSE；懒加载让浏览器只取视口内图片。
 */
function rehypeLazyImages() {
  return (tree: HastNode) => {
    const walk = (node: HastNode): void => {
      if (node.type === 'element' && node.tagName === 'img') {
        node.properties = { ...(node.properties ?? {}), loading: 'lazy', decoding: 'async' };
      }
      if (Array.isArray(node.children)) node.children.forEach(walk);
    };
    walk(tree);
  };
}

export const renderMarkdown = (md: string): string =>
  unified()
    .use(remarkParse).use(remarkGfm).use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeVideo)
    .use(rehypeSlug).use(rehypeHighlight)
    .use(rehypeSanitize, schema).use(rehypeLazyImages).use(rehypeStringify)
    .processSync(md).toString();
