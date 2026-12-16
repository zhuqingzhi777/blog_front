import { useId, type ReactNode } from 'react';

/** 标题 / 字段名后的问号悬浮提示，替代常驻的说明文字；鼠标悬停或键盘聚焦均可查看 */
export function Hint({ text }: { text: ReactNode }) {
  const id = useId();
  return (
    <span className="adm-hint-q" tabIndex={0} aria-describedby={id}>
      <span aria-hidden="true">?</span>
      <span className="adm-tip" id={id} role="tooltip">{text}</span>
    </span>
  );
}
