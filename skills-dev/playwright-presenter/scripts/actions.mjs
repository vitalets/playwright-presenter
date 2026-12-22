/** Read a completed rehearsal from page.presenter.getActions() for viewport sizing and scroll planning. */
import { json } from 'node:stream/consumers';

export async function readActions() {
  if (process.stdin.isTTY) throw new Error('Pipe getActions() JSON into the script');
  const actions = await json(process.stdin);
  if (!Array.isArray(actions) || !actions.length) throw new Error('Expected a nonempty array of measured actions');
  for (const { container, area, scrollY } of actions) {
    for (const box of [container, area]) {
      if (!box || ![box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width < 0 || box.height < 0)
        throw new Error('Each action needs container and area rectangles');
    }
    if (
      !Number.isInteger(container.id) ||
      !['viewport', 'element', 'frame', 'fixed'].includes(container.kind) ||
      ![
        container.scrollLeft,
        container.scrollTop,
        container.scrollHeight,
        container.maxScrollTop,
        container.insetTop,
        container.insetLeft,
        scrollY,
      ].every(Number.isFinite)
    )
      throw new Error('Missing container identity or scroll measurements');
  }
  return actions;
}
