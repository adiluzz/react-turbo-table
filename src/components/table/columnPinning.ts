import { useLayoutEffect, useState, type RefObject } from "react";
import { TableField } from "../data_table/DataTable.interface";

/** Checkbox column width used when it joins the left pin stack. */
export const PIN_CHECKBOX_WIDTH = 50;

const DEFAULT_SCROLL_MAX_HEIGHT = "calc(100vh - 240px)";

export type PinSide = "left" | "right";

export type PinOffset = {
    side: PinSide;
    offset: number;
};

export type PinLayout = {
    /** Stick unpinned header cells to the top of the scroll container. */
    stickyHeader: boolean;
    /** Pin the selectable checkbox column at the far left. */
    pinCheckbox: boolean;
    /** Content-sized pinned columns need DOM measurement. */
    measure: boolean;
    offsets: Record<string, PinOffset>;
};

export function isPinSide(value: unknown): value is PinSide {
    return value === "left" || value === "right";
}

export function hasPinnedField<T>(fields: TableField<T>[]): boolean {
    return fields.some((field) => isPinSide(field.pinned));
}

export function pinnedFieldsNeedMeasure<T>(fields: TableField<T>[]): boolean {
    return fields.some((field) => isPinSide(field.pinned) && field.width == null);
}

/**
 * Max-height for the opt-in scroll container.
 * Numbers are pixel values. Strings are used as CSS. Omitted values use the viewport default.
 */
export function resolveScrollMaxHeight(scrollMaxHeight: number | string | undefined): string {
    if (typeof scrollMaxHeight === "number" && Number.isFinite(scrollMaxHeight)) {
        return `${scrollMaxHeight}px`;
    }
    if (typeof scrollMaxHeight === "string" && scrollMaxHeight.length > 0) {
        return scrollMaxHeight;
    }
    return DEFAULT_SCROLL_MAX_HEIGHT;
}

function resolvedPinnedWidth<T>(field: TableField<T>, measured: Record<string, number>): number {
    if (typeof field.width === "number" && Number.isFinite(field.width)) {
        return field.width;
    }
    return measured[String(field.key)] ?? 0;
}

/**
 * Left pins stack from the left edge in field order.
 * Right pins stack from the right edge, preserving field order
 * (the last right-pinned field sits on the right edge).
 */
export function buildPinOffsets<T>(
    fields: TableField<T>[],
    measured: Record<string, number>,
    pinCheckbox: boolean,
): Record<string, PinOffset> {
    const offsets: Record<string, PinOffset> = {};
    let left = pinCheckbox ? PIN_CHECKBOX_WIDTH : 0;
    for (let index = 0; index < fields.length; index++) {
        const field = fields[index];
        if (field.pinned !== "left") continue;
        offsets[String(field.key)] = { side: "left", offset: left };
        left += resolvedPinnedWidth(field, measured);
    }
    let right = 0;
    for (let index = fields.length - 1; index >= 0; index--) {
        const field = fields[index];
        if (field.pinned !== "right") continue;
        offsets[String(field.key)] = { side: "right", offset: right };
        right += resolvedPinnedWidth(field, measured);
    }
    return offsets;
}

function sameWidths(a: Record<string, number>, b: Record<string, number>): boolean {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    for (let index = 0; index < aKeys.length; index++) {
        const key = aKeys[index];
        if (a[key] !== b[key]) return false;
    }
    return true;
}

/**
 * Measure content-sized pinned cells and cache their border-box widths.
 * Re-runs when `remeasureKey` changes (fields or the current data page)
 * and when the scroll container's width changes.
 */
export function useMeasuredColumnWidths(
    enabled: boolean,
    containerRef: RefObject<HTMLElement>,
    remeasureKey: string,
): Record<string, number> {
    const [widths, setWidths] = useState<Record<string, number>>({});

    useLayoutEffect(() => {
        if (!enabled) {
            setWidths((prev) => (Object.keys(prev).length === 0 ? prev : {}));
            return;
        }

        const measure = () => {
            const root = containerRef.current;
            if (!root) return;
            const rootTable = root.querySelector("table");
            const next: Record<string, number> = {};
            root.querySelectorAll<HTMLElement>("[data-col-key]").forEach((cell) => {
                if (rootTable && cell.closest("table") !== rootTable) return;
                const key = cell.getAttribute("data-col-key");
                if (!key) return;
                const width = cell.offsetWidth;
                if (width > 0 && width > (next[key] ?? 0)) {
                    next[key] = width;
                }
            });
            setWidths((prev) => (sameWidths(prev, next) ? prev : next));
        };

        measure();

        const root = containerRef.current;
        if (!root || typeof ResizeObserver === "undefined") {
            return;
        }
        const observer = new ResizeObserver(() => {
            measure();
        });
        observer.observe(root);
        return () => observer.disconnect();
    }, [enabled, remeasureKey, containerRef]);

    return widths;
}
