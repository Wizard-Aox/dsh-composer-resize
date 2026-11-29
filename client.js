/**
 * dsh-composer-resize —— 浏览器半侧
 *
 * 在输入框卡片的顶边放一条小横杠，按住上下拖就能自由改变输入框的高度；
 * 双击复位成官方默认值。
 *
 * ── 为什么这么做 ────────────────────────────────────────────────────────────
 *
 * 官方没有拖拽把手，它把草稿区高度封在一个 CSS 变量上：
 *
 *   .composerSeat[data-composer-seat] { --dsh-composer-text-max-height: 336px }
 *   .InputBar .scroll                 { max-height: var(--dsh-composer-text-max-height) }
 *
 * 变量声明在 seat 上，所以只要给 seat 写一条 inline 值就能覆盖它，
 * 而且不碰 React 管理的任何属性——React 不会去写这个 inline 变量。
 *
 * ── 把手挂在哪个槽 ──────────────────────────────────────────────────────────
 *
 * `conversation.input.overlay`。官方给它的容器是 .overlayAnchor：
 *
 *   .overlayAnchor { position: absolute; inset: 0 0 auto; height: 0 }
 *
 * 一条压在 InputBar 顶边、零高度的绝对定位带——正是为「卡片内浮层」准备的，
 * 所以把手放这里不用猜布局，也不用碰别人的 DOM。
 *
 * ── 约束 ────────────────────────────────────────────────────────────────────
 *
 *   - 模块 id 必须等于包名
 *   - React 从浏览器模块表取，不额外安装
 *   - 只用 --dsw-alias-* 主题 token
 *   - 工厂函数无副作用；样式作为 React 元素渲染，卸载即消失
 */

window.__ModuleLoader__.load({
  id: 'dsh-composer-resize',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef } = React

    /** 官方声明高度的 CSS 变量名。 */
    const CSS_VAR = '--dsh-composer-text-max-height'
    /** 草稿滚动容器的稳定标记（DraftEditor.tsx 上的 data-input-scroll）。 */
    const SCROLL_SELECTOR = '[data-input-scroll]'
    /** localStorage 键：记住用户拖出来的高度。 */
    const STORE_KEY = 'dsh-composer-resize:max-height'
    /** 与 composerSeat 的默认值保持一致，读不到时用它。 */
    const FALLBACK = 336
    /**
     * 最矮能拖到多少。
     *
     * 这里必须**小于单行草稿的自然高度**（约 24px）。设成 72 那种"看着合理"的值会
     * 让第一次拖动就把盒子撑到 72——因为拖动起点是盒子实测高度，clamp 一托就跳，
     * 而且 min-height 随即写成 72，再也拖不回原来的大小。
     */
    const MIN = 24
    /** 最高不超过视口的这个比例，避免把对话区全挤没。 */
    const MAX_RATIO = 0.8

    /** 夹到合法区间。 */
    function clamp(px) {
      const max = Math.max(MIN, Math.round(window.innerHeight * MAX_RATIO))
      return Math.min(Math.max(Math.round(px), MIN), max)
    }

    /** 从把手往上找承载变量的那个 seat。 */
    function seatOf(element) {
      if (element === null || typeof element.closest !== 'function') return null
      return element.closest('[data-composer-seat]')
    }

    /** seat 里的草稿滚动容器。 */
    function scrollOf(seat) {
      return seat === null ? null : seat.querySelector(SCROLL_SELECTOR)
    }

    /** 读取官方变量当前的值（可能是官方默认的 336）。 */
    function currentHeight(seat) {
      const raw = window.getComputedStyle(seat).getPropertyValue(CSS_VAR).trim()
      const px = Number.parseFloat(raw)
      return Number.isFinite(px) ? px : FALLBACK
    }

    /**
     * 拖动起点用「盒子当前真实高度」，而不是那个变量。
     *
     * 草稿只有一行时盒子是矮的，而变量仍是默认的 336——直接拿变量当起点，
     * 第一次拖动会从 336 开始跳一下。用实测高度就没有这个跳变。
     */
    function currentBoxHeight(seat) {
      const scroll = scrollOf(seat)
      if (scroll !== null) {
        const box = scroll.getBoundingClientRect().height
        if (Number.isFinite(box) && box > 0) return Math.round(box)
      }
      return currentHeight(seat)
    }

    /**
     * 应用高度。
     *
     * 两处都要写，缺一不可：
     *   · seat 上的变量 —— 官方用它封顶，内容变长后停在这个高度并滚动
     *   · 滚动容器的 min-height —— 内容很短时也能撑到指定高度
     *
     * 只写变量的话，草稿没超过上限时拖动毫无反应（第一版就是这么错的）。
     *
     * px 为 null 表示恢复官方默认（把两处覆盖都撤掉）。
     */
    function applyHeight(seat, px) {
      const scroll = scrollOf(seat)
      if (px === null || px === undefined) {
        seat.style.removeProperty(CSS_VAR)
        if (scroll !== null) scroll.style.removeProperty('min-height')
        return
      }
      const value = `${clamp(px)}px`
      seat.style.setProperty(CSS_VAR, value)
      if (scroll !== null) scroll.style.setProperty('min-height', value)
    }

    function readStored() {
      try {
        const raw = window.localStorage.getItem(STORE_KEY)
        const px = Number.parseFloat(raw ?? '')
        return Number.isFinite(px) ? px : null
      } catch {
        return null
      }
    }

    function writeStored(px) {
      try {
        window.localStorage.setItem(STORE_KEY, String(px))
      } catch {
        // 隐私模式下写不进去就算了，本次运行仍然有效。
      }
    }

    function clearStored() {
      try {
        window.localStorage.removeItem(STORE_KEY)
      } catch {
        // 同上。
      }
    }

    /**
     * seat 可能还没渲染出来（composer 是 session-maybe 作用域），
     * 所以用 rAF 轮询一小段时间。
     */
    function whenSeat(element, run) {
      let frames = 0
      let cancelled = false
      const tick = () => {
        if (cancelled) return
        const seat = seatOf(element)
        if (seat !== null) {
          run(seat)
          return
        }
        if (frames >= 120) return
        frames += 1
        window.requestAnimationFrame(tick)
      }
      tick()
      return () => {
        cancelled = true
      }
    }

    const BAR_CLASS = 'dsh-composer-resize-bar'

    const STYLE_TEXT = [
      `.${BAR_CLASS}{`,
      '  position:absolute; top:3px; left:50%; transform:translateX(-50%);',
      '  width:34px; height:5px; border-radius:3px; z-index:3;',
      '  background:var(--dsw-alias-border-l2);',
      '  cursor:ns-resize; touch-action:none;',
      '  opacity:.45; transition:opacity .12s ease, background .12s ease;',
      '}',
      `.${BAR_CLASS}:hover, .${BAR_CLASS}[data-dragging]{`,
      '  opacity:1; background:var(--dsw-alias-brand-primary);',
      '}',
    ].join('\n')

    function ComposerResizeHandle() {
      const ref = useRef(null)

      // 挂载时把上次的高度恢复出来。
      useEffect(() => {
        const element = ref.current
        if (element === null) return undefined
        const stored = readStored()
        if (stored === null) return undefined
        return whenSeat(element, (seat) => applyHeight(seat, stored))
      }, [])

      const onPointerDown = useCallback((event) => {
        const bar = event.currentTarget
        const seat = seatOf(bar)
        if (seat === null) return
        // 只处理主键/单指，别拦掉右键与多指手势。
        if (event.button !== 0) return
        event.preventDefault()

        const startY = event.clientY
        const startHeight = currentBoxHeight(seat)
        bar.setPointerCapture?.(event.pointerId)
        bar.dataset.dragging = '1'

        const onMove = (moveEvent) => {
          // 往上拖 = 变高，所以用 startY - 当前 Y。
          applyHeight(seat, startHeight + (startY - moveEvent.clientY))
        }
        const finish = (upEvent) => {
          bar.releasePointerCapture?.(upEvent.pointerId)
          delete bar.dataset.dragging
          bar.removeEventListener('pointermove', onMove)
          bar.removeEventListener('pointerup', finish)
          bar.removeEventListener('pointercancel', finish)
          writeStored(currentBoxHeight(seat))
        }

        bar.addEventListener('pointermove', onMove)
        bar.addEventListener('pointerup', finish)
        bar.addEventListener('pointercancel', finish)
      }, [])

      const onDoubleClick = useCallback((event) => {
        const seat = seatOf(event.currentTarget)
        if (seat === null) return
        applyHeight(seat, null)
        clearStored()
      }, [])

      const onKeyDown = useCallback((event) => {
        const seat = seatOf(event.currentTarget)
        if (seat === null) return
        // 键盘也能调：上下键 ±24px，Home 复位。
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault()
          const delta = event.key === 'ArrowUp' ? 24 : -24
          applyHeight(seat, currentBoxHeight(seat) + delta)
          writeStored(currentBoxHeight(seat))
        } else if (event.key === 'Home') {
          event.preventDefault()
          applyHeight(seat, null)
          clearStored()
        }
      }, [])

      return h(
        React.Fragment,
        null,
        h('style', { key: 'style' }, STYLE_TEXT),
        h('div', {
          key: 'bar',
          ref,
          className: BAR_CLASS,
          role: 'separator',
          tabIndex: 0,
          'aria-orientation': 'horizontal',
          'aria-label': '调整输入框高度',
          title: '拖动调整输入框高度，双击复位',
          onPointerDown,
          onDoubleClick,
          onKeyDown,
        }),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.input.overlay', () =>
          ctx.slots.register(
            { name: 'conversation.input.overlay', id: 'composer-resize', order: 0 },
            ComposerResizeHandle,
          ),
        )
      },
    }
  },
})
