/**
 * dsh-composer-resize —— Host 半侧
 *
 * 这个插件没有 Host 逻辑，全部功能在 client.js 里。
 * 保留这半侧只是为了让 Loader 有一行可挂：
 * dsh-client-modules 只把浏览器半侧挂在「说明符恰为裸包名」的行上。
 */

/** Loader 诊断里显示的插件名。 */
const name = 'dsh-composer-resize'

/** 挂载入口：什么都不做。 */
function apply() {}

export { apply, name }
