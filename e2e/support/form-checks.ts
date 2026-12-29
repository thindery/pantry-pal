import { expect, type Page } from "./fixtures";

export const MIN_CONTROL_HEIGHT_PX = 44;
export const OVERFLOW_CLIP_TOLERANCE_PX = 2;
export const OVERLAP_TOLERANCE_PX = 2;
export const ROW_HEIGHT_TOLERANCE_PX = 2;
export const HORIZONTAL_SCROLL_TOLERANCE_PX = 1;

interface ControlReport {
  url: string;
  scrollWidth: number;
  clientWidth: number;
  heightIssues: string[];
  clipIssues: string[];
  overlapIssues: string[];
  formRowIssues: string[];
}

/**
 * Reusable PP-274 layout and form-control assertions run across public pages
 * and viewports (phone, tablet, desktop).
 *
 * Checks:
 * - No horizontal page overflow (1px tolerance for subpixel rounding).
 * - Every visible input, button, select, textarea has height >= 44px.
 * - No visible control is clipped by an overflow ancestor (2px tolerance).
 * - No two visible controls overlap (intersection > 2px in both axes).
 * - Within each <form>, visible input/select and submit button heights match
 *   within 2px.
 */
export async function assertPageControlsAndLayout(page: Page): Promise<void> {
  const report = await page.evaluate(
    ({
      minControlHeight,
      clipTolerance,
      overlapTolerance,
      rowHeightTolerance,
    }): ControlReport => {
      const url = window.location.href;
      const scrollWidth = document.documentElement.scrollWidth;
      const clientWidth = document.documentElement.clientWidth;

      const isHiddenBySelfOrAncestor = (el: HTMLElement): boolean => {
        if (el.getAttribute("aria-hidden") === "true") return true;
        if (el.closest('[aria-hidden="true"]')) return true;
        if (el.getAttribute("tabindex") === "-1") return true;
        if (
          el instanceof HTMLInputElement &&
          el.type.toLowerCase() === "hidden"
        ) {
          return true;
        }

        let current: HTMLElement | null = el;
        while (current) {
          const style = window.getComputedStyle(current);
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            parseFloat(style.opacity || "1") === 0
          ) {
            return true;
          }
          // Skip classic sr-only clip pattern
          if (
            style.clip === "rect(0px, 0px, 0px, 0px)" ||
            style.clip === "rect(0, 0, 0, 0)"
          ) {
            return true;
          }
          current = current.parentElement;
        }
        return false;
      };

      const describeControl = (el: HTMLElement): string => {
        const tag = el.tagName.toLowerCase();
        const typeAttr = el.getAttribute("type");
        const ariaLabel = el.getAttribute("aria-label")?.trim();
        const id = el.id?.trim();
        const placeholder = el.getAttribute("placeholder")?.trim();
        let labelText = "";
        if (id) {
          const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
          labelText = label?.textContent?.trim() ?? "";
        }
        const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
        const name = ariaLabel || labelText || placeholder || id || text || "<unnamed>";
        const truncated = name.length > 60 ? `${name.slice(0, 57)}...` : name;
        return `<${tag}${typeAttr ? ` type="${typeAttr}"` : ""}${id ? ` id="${id}"` : ""}> "${truncated}"`;
      };

      const isOverflowAxis = (value: string): boolean =>
        value === "hidden" ||
        value === "clip" ||
        value === "scroll" ||
        value === "auto";

      const isStrictClipAxis = (value: string): boolean =>
        value === "hidden" || value === "clip";

      interface VisibleControl {
        el: HTMLElement;
        desc: string;
        rect: DOMRect;
      }

      const rawControls = Array.from(
        document.querySelectorAll<HTMLElement>("input, button, select, textarea")
      );

      const visibleControls: VisibleControl[] = [];
      for (const el of rawControls) {
        if (isHiddenBySelfOrAncestor(el)) continue;
        const rect = el.getBoundingClientRect();
        // Skip zero-sized / 1x1 sr-only and far-offscreen honeypot controls
        if (rect.width <= 1 || rect.height <= 1) continue;
        if (rect.left < -1000 || rect.right < -1000) continue;
        visibleControls.push({ el, desc: describeControl(el), rect });
      }

      const heightIssues: string[] = [];
      const clipIssues: string[] = [];
      const overlapIssues: string[] = [];
      const formRowIssues: string[] = [];

      for (const ctrl of visibleControls) {
        // 1. Minimum touch-target / control height
        if (ctrl.rect.height < minControlHeight) {
          heightIssues.push(
            `${ctrl.desc} height=${ctrl.rect.height.toFixed(1)}px (< ${minControlHeight}px) on ${url}`
          );
        }

        // 2. Not clipped by any ancestor with overflow hidden/clip/scroll/auto
        let anc: HTMLElement | null = ctrl.el.parentElement;
        while (anc && anc !== document.documentElement) {
          const style = window.getComputedStyle(anc);
          const ox = style.overflowX;
          const oy = style.overflowY;
          const checkX = isOverflowAxis(ox);
          const checkY = isOverflowAxis(oy);

          if (checkX || checkY) {
            const ancRect = anc.getBoundingClientRect();
            const isFullViewportScrollY =
              !isStrictClipAxis(oy) &&
              anc.scrollHeight > anc.clientHeight + 1 &&
              (anc === document.body || anc.clientHeight >= window.innerHeight - 2);

            if (
              checkX &&
              (ctrl.rect.left < ancRect.left - clipTolerance ||
                ctrl.rect.right > ancRect.right + clipTolerance)
            ) {
              const clippedBy = Math.max(
                ancRect.left - ctrl.rect.left,
                ctrl.rect.right - ancRect.right
              );
              clipIssues.push(
                `${ctrl.desc} horizontally clipped by ${clippedBy.toFixed(1)}px inside <${anc.tagName.toLowerCase()}> (overflow-x: ${ox}) on ${url}`
              );
              break;
            }

            if (
              checkY &&
              !isFullViewportScrollY &&
              (ctrl.rect.top < ancRect.top - clipTolerance ||
                ctrl.rect.bottom > ancRect.bottom + clipTolerance)
            ) {
              const clippedBy = Math.max(
                ancRect.top - ctrl.rect.top,
                ctrl.rect.bottom - ancRect.bottom
              );
              clipIssues.push(
                `${ctrl.desc} vertically clipped by ${clippedBy.toFixed(1)}px inside <${anc.tagName.toLowerCase()}> (overflow-y: ${oy}) on ${url}`
              );
              break;
            }
          }
          anc = anc.parentElement;
        }
      }

      // 3. No overlap between any two visible controls (skip nested containment)
      for (let i = 0; i < visibleControls.length; i++) {
        for (let j = i + 1; j < visibleControls.length; j++) {
          const a = visibleControls[i];
          const b = visibleControls[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;

          const ix = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
          const iy = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
          if (ix > overlapTolerance && iy > overlapTolerance) {
            overlapIssues.push(
              `${a.desc} overlaps ${b.desc} by ${ix.toFixed(1)}x${iy.toFixed(1)}px on ${url}`
            );
          }
        }
      }

      // 4. Form input/select vs submit button height parity
      const forms = Array.from(document.querySelectorAll<HTMLFormElement>("form"));
      for (const form of forms) {
        const inputs = visibleControls.filter(
          (c) =>
            form.contains(c.el) &&
            (c.el.tagName === "INPUT" || c.el.tagName === "SELECT")
        );
        const submits = visibleControls.filter(
          (c) =>
            form.contains(c.el) &&
            c.el.tagName === "BUTTON" &&
            (c.el.getAttribute("type")?.toLowerCase() === "submit")
        );

        if (inputs.length > 0 && submits.length > 0) {
          const input = inputs[0];
          const submit = submits[0];
          const diff = Math.abs(input.rect.height - submit.rect.height);
          if (diff > rowHeightTolerance) {
            formRowIssues.push(
              `Form control height mismatch: ${input.desc} (${input.rect.height.toFixed(1)}px) vs ${submit.desc} (${submit.rect.height.toFixed(1)}px), diff=${diff.toFixed(1)}px (> ${rowHeightTolerance}px) on ${url}`
            );
          }
        }
      }

      return {
        url,
        scrollWidth,
        clientWidth,
        heightIssues,
        clipIssues,
        overlapIssues,
        formRowIssues,
      };
    },
    {
      minControlHeight: MIN_CONTROL_HEIGHT_PX,
      clipTolerance: OVERFLOW_CLIP_TOLERANCE_PX,
      overlapTolerance: OVERLAP_TOLERANCE_PX,
      rowHeightTolerance: ROW_HEIGHT_TOLERANCE_PX,
    }
  );

  expect(
    report.scrollWidth,
    `Horizontal overflow on ${report.url}: scrollWidth=${report.scrollWidth}px > clientWidth=${report.clientWidth}px`
  ).toBeLessThanOrEqual(report.clientWidth + HORIZONTAL_SCROLL_TOLERANCE_PX);

  expect(report.heightIssues, report.heightIssues.join("\n")).toEqual([]);
  expect(report.clipIssues, report.clipIssues.join("\n")).toEqual([]);
  expect(report.overlapIssues, report.overlapIssues.join("\n")).toEqual([]);
  expect(report.formRowIssues, report.formRowIssues.join("\n")).toEqual([]);
}
