import { useCallback, useLayoutEffect, type RefObject } from 'react'
import { evenColumnChoicesBlock } from '@/services/lego_blocks/units/evenColumnsBlock'

/** Under this many px a cell's words are broken into too many lines. */
const LEAST_CELL = 104

/**
 * Lays the cells of a grid in even lines, as many beside each other as leave
 * each figure (`[data-figure]`) whole. Measured from the page as it is and
 * written on the grid: nothing is drawn again. Where two stand beside each
 * other and one would be left over, the first is as wide as both.
 */
export function useEvenColumnsBlock(grid: RefObject<HTMLElement | null>, count: number): void {
  const fit = useCallback(() => {
    const element = grid.current
    if (!element) return
    const choices = evenColumnChoicesBlock(count)
    const width = element.clientWidth
    let columns = choices[0]
    // Not laid out: nothing is known, and the most stand beside each other.
    if (width > 0) {
      const needs = [...element.children].map((cell) => {
        const figure = cell.querySelector<HTMLElement>('[data-figure]')
        const { paddingLeft, paddingRight } = getComputedStyle(cell)
        return Math.max(LEAST_CELL, Math.ceil(figure?.scrollWidth ?? 0) + parseFloat(paddingLeft) + parseFloat(paddingRight) + 1)
      })
      const fits = (choice: number) => needs.every((need, at) => need <= (width / choice) * (at === 0 && choice === 2 && count % 2 === 1 ? 2 : 1))
      columns = choices.find(fits) ?? 1
    }
    element.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`
    element.toggleAttribute('data-first-wide', columns === 2 && count % 2 === 1)
    // Alone on its line, what is still too long may break.
    element.toggleAttribute('data-stacked', columns === 1)
  }, [grid, count])
  useLayoutEffect(fit)
  useLayoutEffect(() => {
    const element = grid.current
    if (!element || typeof ResizeObserver === 'undefined') return
    let was = element.clientWidth
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === was) return
      was = element.clientWidth
      fit()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [grid, fit])
}
