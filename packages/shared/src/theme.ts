import { SITE } from './config';

/**
 * 风格市场主题加载器。后端把 Typora 主题 CSS 作用域化为 `.sn-theme-<slug>` 并重写资源 URL，
 * 这里只负责取回并注入 <style>，同时把作用域类挂到容器上。
 * 写作台（Vditor IR 的 .vditor-reset）与前台正文（.sn-prose）共用同一份 CSS。
 */
const STYLE_ID = 'sn-theme-style';
const cssCache = new Map<string, string>();
let styleEl: HTMLStyleElement | null = null;
let seq = 0;

/** 与后端 ThemeCssProcessor.scopeClass 保持一致 */
export const themeClass = (slug: string): string =>
  `sn-theme-${slug.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`;

export function clearTheme(container: HTMLElement | null): void {
  if (!container) return;
  Array.from(container.classList).forEach((c) => {
    if (c.startsWith('sn-theme-')) container.classList.remove(c);
  });
}

/** 彻底回到站点默认：去掉作用域类，并清空已注入的主题 CSS */
export function resetTheme(container: HTMLElement | null = null): void {
  clearTheme(container);
  if (styleEl) styleEl.textContent = '';
}

export async function setTheme(container: HTMLElement | null, slug?: string | null): Promise<void> {
  const ticket = ++seq;
  clearTheme(container);
  if (!slug) { resetTheme(); return; }
  let css = cssCache.get(slug);
  try {
    if (css === undefined) {
      const res = await fetch(`${SITE.apiBase}/themes/${encodeURIComponent(slug)}/css`);
      if (!res.ok) throw new Error(`风格 ${slug} 加载失败（HTTP ${res.status}）`);
      css = await res.text();
      cssCache.set(slug, css);
    }
  } catch (e) {
    // 风格被停用/删除或网络异常：不保留作用域类、也不保留上一次注入的 CSS，回退站点默认
    if (ticket === seq) resetTheme(container);
    throw e;
  }
  if (ticket !== seq) return;   // 已被后续选择取代
  if (container) container.classList.add(themeClass(slug));
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = css;
}

/** 主题被删除/更新后丢弃本地 CSS 缓存 */
export const invalidateTheme = (slug?: string): void => {
  if (slug) cssCache.delete(slug); else cssCache.clear();
};
