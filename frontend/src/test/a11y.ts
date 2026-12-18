import axe from "axe-core";

/**
 * Run axe over a rendered subtree. jsdom has no layout engine, so rules that
 * need real boxes (colour contrast, target size) are switched off here — the
 * design-token pair checker covers contrast separately. Everything that is a
 * DOM/ARIA contract (labels, roles, names, heading order, duplicate ids) stays
 * on.
 */
export async function axeViolations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, {
    rules: {
      "color-contrast": { enabled: false },
      "target-size": { enabled: false },
    },
  });
  return results.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.description} — ${v.nodes.length} node(s)`,
  );
}
