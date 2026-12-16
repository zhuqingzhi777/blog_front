import { useEffect, type ReactNode } from 'react';
import { Hint } from './hint';

/** 后台通用弹窗：遮罩点击与 Esc 关闭，头部标题后可带问号提示，底部为操作区 */
export function Modal({ title, hint, size = 'md', onClose, footer, children, className }: {
  title: string;
  hint?: string;
  size?: 'md' | 'wide';
  className?: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="adm-modal-backdrop" onMouseDown={onClose}>
      <div className={`adm-modal adm-modal--${size}${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}>
        <div className="adm-modal-head">
          <span className="adm-modal-title adm-title-line">
            {title}
            {hint && <Hint text={hint} />}
          </span>
          <button className="adm-modal-close" type="button" aria-label="关闭" onClick={onClose}>×</button>
        </div>
        <div className="adm-modal-body">{children}</div>
        {footer && <div className="adm-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
