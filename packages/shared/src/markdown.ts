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
  attributes: {
    ...defaultSchema.attributes,
    img: [...(defaultSchema.attributes?.img ?? []), 'loading', 'class'],
    code: ['className'],
  },
};

export const renderMarkdown = (md: string): string =>
  unified()
    .use(remarkParse).use(remarkGfm).use(remarkRehype)
    .use(rehypeSlug).use(rehypeHighlight)
    .use(rehypeSanitize, schema).use(rehypeStringify)
    .processSync(md).toString();
