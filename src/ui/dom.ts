// A very small helper for building DOM by hand. No framework: the UI is a few
// panels that are rebuilt from the game state whenever it changes.

import { REGION_UI, themeVariables } from '../game'
import { letterSegments, type RegionCode } from '../levels'

type Child = Node | string | null | undefined | false

type Props<K extends keyof HTMLElementTagNameMap> = Partial<
  Omit<HTMLElementTagNameMap[K], 'style'>
> & {
  class?: string
  /** Extra attributes (aria-*, data-*, role...). */
  attrs?: Record<string, string>
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props<K> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (props) {
    const { class: className, attrs, ...rest } = props
    Object.assign(element, rest)
    if (className) element.className = className
    for (const [name, value] of Object.entries(attrs ?? {})) element.setAttribute(name, value)
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    element.append(child)
  }
  return element
}

export type Option<T extends string> = { value: T; label: string }

/** A labelled dropdown. `focusKey` lets the screen restore keyboard focus after a redraw. */
/**
 * The value a dropdown really holds. A remembered choice that is no longer among the
 * options (a removed security group, the admin's old address after it changed) cannot
 * be shown, and a browser then shows the first option instead: the dropdown must hold
 * that first option too, or "Add" would use a choice the player cannot see.
 */
export function resolveChoice<T extends string>(
  options: Option<T>[],
  value: T,
): { value: T; stale: boolean } {
  if (options.some((option) => option.value === value)) return { value, stale: false }
  const first = options[0]
  return first ? { value: first.value, stale: true } : { value, stale: false }
}

export function dropdown<T extends string>(
  label: string,
  options: Option<T>[],
  value: T,
  onChange: (value: T) => void,
  focusKey: string,
  disabled = false,
): HTMLLabelElement {
  const select = h('select', { disabled, attrs: { 'data-focus-key': focusKey } })
  const choice = resolveChoice(options, value)
  for (const option of options) {
    select.append(
      h('option', {
        value: option.value,
        textContent: option.label,
        selected: option.value === choice.value,
      }),
    )
  }
  // What is shown is what is held: a stale choice is replaced by the one on screen.
  if (choice.stale) onChange(choice.value)
  select.onchange = () => onChange(select.value as T)
  return h('label', { class: 'field' }, h('span', { textContent: label }), select)
}

export function button(
  text: string,
  onClick: () => void,
  focusKey: string,
  className = '',
  disabled = false,
): HTMLButtonElement {
  return h('button', {
    type: 'button',
    textContent: text,
    onclick: onClick,
    class: className,
    disabled,
    attrs: { 'data-focus-key': focusKey },
  })
}

/**
 * Dresses an element and everything in it in a region's colours (ADR 0038): its fill,
 * halftone and pop, as the CSS custom properties the stylesheet reads. Without this, the
 * neutral theme of the start screen and the main menu applies.
 */
export function wearRegion<T extends HTMLElement>(element: T, region: RegionCode): T {
  element.dataset.region = region
  for (const [name, value] of Object.entries(themeVariables(REGION_UI[region])))
    element.style.setProperty(name, value)
  return element
}

/** Replaces an element's children, keeping keyboard focus on the control with the same focus key. */
export function redraw(container: HTMLElement, ...children: Child[]): void {
  const active = document.activeElement
  const focusKey =
    active instanceof HTMLElement && container.contains(active)
      ? active.dataset.focusKey
      : undefined
  container.replaceChildren(...children.filter((child): child is Node | string => Boolean(child)))
  if (focusKey)
    container.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus()
}

/**
 * Draws every zone and subnet letter in the interface in bold ("AZ **a**", "Private
 * subnet **A**": `letterSegments`), however the text got there: built by `h`, appended
 * as a string, or set later. Installed once on the page; it watches for new text.
 * Text in dropdown options, form fields and SVG is left alone: it cannot hold bold.
 */
export function installPlaceLetters(root: HTMLElement): void {
  const embolden = (text: Text) => {
    const parent = text.parentElement
    if (!parent || parent.closest('option, select, textarea, script, style, svg, .place-text'))
      return
    const segments = letterSegments(text.data)
    if (!segments.some((segment) => segment.bold)) return
    // One wrapper, so a flex or grid parent still sees one piece of text, not several.
    text.replaceWith(
      h(
        'span',
        { class: 'place-text' },
        ...segments.map((segment) =>
          segment.bold
            ? h('strong', { class: 'place-letter', textContent: segment.text })
            : segment.text,
        ),
      ),
    )
  }
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      embolden(node as Text)
      return
    }
    if (!(node instanceof Element)) return
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    const texts: Text[] = []
    while (walker.nextNode()) texts.push(walker.currentNode as Text)
    texts.forEach(embolden)
  }
  visit(root)
  // Our own replacements arrive here too; their pieces no longer match, so this settles.
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') visit(record.target)
      else record.addedNodes.forEach(visit)
    }
  }).observe(root, { childList: true, subtree: true, characterData: true })
}
