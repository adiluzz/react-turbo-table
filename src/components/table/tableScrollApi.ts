import { useEffect, useRef, type RefObject } from "react";
import type { DataTableScrollPosition, TableField } from "../data_table/DataTable.interface";
import {
    groupBodyTransitionRunning,
    pinnedColumnsMeasured,
    readPageScrollY,
} from "./persistScroll";

export function readTableScrollPosition(container: HTMLElement, pageScroll: boolean): DataTableScrollPosition {
    return {
        left: container.scrollLeft,
        top: pageScroll ? readPageScrollY() : container.scrollTop,
        page: pageScroll,
    };
}

export function writeTableScrollPosition(
    container: HTMLElement,
    pageScroll: boolean,
    position: { left: number; top?: number },
): void {
    container.scrollLeft = position.left;
    if (pageScroll || position.top == null) return;
    container.scrollTop = position.top;
}

function layoutSize(container: HTMLElement, pageScroll: boolean) {
    return {
        width: container.scrollWidth,
        height: pageScroll
            ? Math.max(
                document.documentElement?.scrollHeight || 0,
                document.body?.scrollHeight || 0,
                container.scrollHeight,
            )
            : container.scrollHeight,
    };
}

function rowsRendered(container: HTMLElement): boolean {
    return !!container.querySelector("table");
}

type TableScrollApiArgs<T> = {
    enabled: boolean;
    containerRef: RefObject<HTMLDivElement>;
    fields: readonly TableField<T>[];
    pageScroll: boolean;
    onScroll?: (position: DataTableScrollPosition) => void;
    onLayoutReady?: () => void;
};

/**
 * Root-table scroll events and layout-ready signaling for the host app.
 * Nested group tables do not attach.
 */
export function useTableScrollApi<T>({
    enabled,
    containerRef,
    fields,
    pageScroll,
    onScroll,
    onLayoutReady,
}: TableScrollApiArgs<T>): void {
    const fieldsRef = useRef(fields);
    fieldsRef.current = fields;
    const onScrollRef = useRef(onScroll);
    onScrollRef.current = onScroll;
    const onLayoutReadyRef = useRef(onLayoutReady);
    onLayoutReadyRef.current = onLayoutReady;

    useEffect(() => {
        if (!enabled) return;
        const container = containerRef.current;
        if (!container) return;

        const emitScroll = () => {
            onScrollRef.current?.(readTableScrollPosition(container, pageScroll));
        };

        container.addEventListener("scroll", emitScroll);
        if (pageScroll) window.addEventListener("scroll", emitScroll);

        return () => {
            container.removeEventListener("scroll", emitScroll);
            if (pageScroll) window.removeEventListener("scroll", emitScroll);
        };
    }, [enabled, containerRef, pageScroll]);

    useEffect(() => {
        if (!enabled) return;
        const container = containerRef.current;
        if (!container) return;

        let stopped = false;
        let frame = 0;
        let ready = false;
        let lastSize: { width: number; height: number } | null = null;

        const idle = () => {
            if (!rowsRendered(container)) return false;
            if (!pinnedColumnsMeasured(container, fieldsRef.current)) return false;
            if (groupBodyTransitionRunning(container)) return false;
            return true;
        };

        const notifyIfReady = () => {
            if (stopped || !idle()) return false;
            const size = layoutSize(container, pageScroll);
            if (ready && lastSize && lastSize.width === size.width && lastSize.height === size.height) {
                return true;
            }
            lastSize = size;
            ready = true;
            onLayoutReadyRef.current?.();
            return true;
        };

        const watchUntilIdle = () => {
            if (frame) cancelAnimationFrame(frame);
            let previous: { width: number; height: number } | null = null;
            const tick = () => {
                if (stopped) return;
                if (!idle()) {
                    previous = null;
                    frame = requestAnimationFrame(tick);
                    return;
                }
                const size = layoutSize(container, pageScroll);
                const stable = previous !== null && previous.width === size.width && previous.height === size.height;
                if (!stable) {
                    previous = size;
                    frame = requestAnimationFrame(tick);
                    return;
                }
                notifyIfReady();
            };
            frame = requestAnimationFrame(tick);
        };

        watchUntilIdle();

        const onLayout = () => {
            if (stopped) return;
            const size = layoutSize(container, pageScroll);
            if (ready && lastSize && lastSize.width === size.width && lastSize.height === size.height && idle()) {
                return;
            }
            watchUntilIdle();
        };

        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
            onLayout();
        });
        observer?.observe(container);
        if (pageScroll) {
            observer?.observe(document.documentElement);
            if (document.body) observer?.observe(document.body);
        }
        const mutations = new MutationObserver(() => {
            onLayout();
        });
        mutations.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-open", "style"] });

        return () => {
            stopped = true;
            if (frame) cancelAnimationFrame(frame);
            observer?.disconnect();
            mutations.disconnect();
        };
    }, [enabled, containerRef, pageScroll]);
}
