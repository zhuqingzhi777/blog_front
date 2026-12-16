/**
 * 后台站内导航守卫：写作台有未保存修改时，侧栏菜单、退出登录、返回台账都要先弹确认。
 * 用模块级单例而非 Context，是因为 AdminShell 与 CreationWorkbench 是兄弟组件，
 * 且一次只有一个写作台实例；组件卸载时注销，避免误拦截。
 */
let editDirty = false;
let leaveHandler: ((to: string) => void) | null = null;

export const setEditDirty = (v: boolean) => { editDirty = v; };
export const isEditDirty = () => editDirty;
export const setLeaveHandler = (h: ((to: string) => void) | null) => { leaveHandler = h; };

/** 用在 <Link onClick>：无修改时保持默认导航，有修改时阻止并交给写作台弹窗 */
export function guardLinkClick(e: { preventDefault: () => void }, to: string): void {
  if (editDirty && leaveHandler) { e.preventDefault(); leaveHandler(to); }
}

/** 用在非 Link 的动作（退出登录等）：dirty 时把目标地址交给弹窗，否则立即执行 */
export function guardAction(to: string, run: () => void): void {
  if (editDirty && leaveHandler) leaveHandler(to);
  else run();
}
