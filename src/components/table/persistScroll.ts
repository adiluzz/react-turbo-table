import { useEffect, useRef, type RefObject } from "react";
import { TableField } from "../data_table/DataTable.interface";
import {
    getSavedTableScroll,
    loadTableStateFromLocalStorage,
    rememberTableScroll,
    saveTableScrollToLocalStorage,
    type TableScrollPosition,
} from "../data_table/DataTable.utils";

const OPEN_GROUP_MAX_HEIGHT = 9999;

/**
 * Clamp to the scrollport's current range. A saved X from a wider layout
 * must not be applied past the max this container can actually reach.
 */
export function clampScrollPosition(container: HTMLElement, position: TableScrollPosition): TableScrollPosition {
    const maxLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
    return {
        left: Math.min(maxLeft, Math.max(0, position.left)),
        top: Math.min(maxTop, Math.max(0, position.top)),
    };
}

/**
 * Content-sized pinned columns keep data-col-key for their whole life.
 * Readiness is a measured width, not the attribute going away.
 * Only cells in the top-level table count. Nested group tables are ignored.
 */
export function pinnedColumnsMeasured<T>(container: HTMLElement, fields: readonly TableField<T>[]): boolean {
    const table = container.querySelector("table");
    if (!table) return false;
    for (let index = 0; index < fields.length; index++) {
        const field = fields[index];
        if (field.pinned !== "left" && field.pinned !== "right") continue;
        if (field.width != null) continue;
        const key = String(field.key);
        let width = 0;
        const cells = table.querySelectorAll<HTMLElement>("[data-col-key]");
        cells.forEach((cell) => {
            if (cell.closest("table") !== table) return;
            if (cell.getAttribute("data-col-key") !== key) return;
            if (cell.offsetWidth > width) width = cell.offsetWidth;
        });
        if (width <= 0) return false;
    }
    return true;
}

/**
 * Group bodies animate max-height. Restoring while that runs clamps Y
 * against a container that has not finished opening.
 */
export function groupBodyTransitionRunning(container: HTMLElement): boolean {
    const bodies = container.querySelectorAll<HTMLElement>("[data-group-body]");
    for (let index = 0; index < bodies.length; index++) {
        const body = bodies[index];
        const animations = typeof body.getAnimations === "function" ? body.getAnimations() : [];
        for (let animationIndex = 0; animationIndex < animations.length; animationIndex++) {
            const animation = animations[animationIndex];
            if (animation.playState !== "running") continue;
            const transitionProperty = (animation as CSSTransition).transitionProperty;
            if (transitionProperty === "max-height") return true;
        }
        const maxHeight = getComputedStyle(body).maxHeight;
        if (!maxHeight.endsWith("px")) continue;
        const value = parseFloat(maxHeight);
        if (!Number.isFinite(value)) continue;
        if (value > 0 && value < OPEN_GROUP_MAX_HEIGHT) return true;
        if (body.getAttribute("data-open") === "true" && value === 0) return true;
    }
    return false;
}

type PersistScrollArgs<T> = {
    /** Root table only. Nested group tables pass false. */
    enabled: boolean;
    storageKey?: string;
    containerRef: RefObject<HTMLDivElement>;
    fields: readonly TableField<T>[];
};

/**
 * Save and restore the top-level scroll container.
 * Nested tables are not attached. Window scroll is never read or written.
 */
export function usePersistTableScroll<T>({ enabled, storageKey, containerRef, fields }: PersistScrollArgs<T>): void {
    const fieldsRef = useRef(fields);
    fieldsRef.current = fields;

    useEffect(() => {
        if (!enabled || !storageKey) return;
        const container = containerRef.current;
        if (!container) return;

        const saved = getSavedTableScroll(loadTableStateFromLocalStorage(storageKey));
        const savedNeedsRestore = !!saved && (saved.left !== 0 || saved.top !== 0);
        // intent is reapplied when layout changes. Clamp writes storage, but a later
        // larger scrollport in this mount still starts from the position we meant to keep.
        let intent: TableScrollPosition | null = savedNeedsRestore && saved ? { ...saved } : null;
        if (saved) {
            // Drop a remembered position from an older mount of this key.
            rememberTableScroll(storageKey, saved);
        }
        // lastKnown is what pointerdown and unmount write. A link may zero the live
        // scroll before unmount; lastKnown stays at the pre-zero position.
        const lastKnown: TableScrollPosition = saved ? { ...saved } : { left: 0, top: 0 };
        let pointerActive = false;
        let pointerMoved = false;
        let dragging = false;
        let dragOriginX = 0;
        let dragOriginY = 0;
        let applying = false;
        let waiting = false;
        let generation = 0;
        let frame = 0;
        let stopped = false;
        let settledSize: { width: number; height: number } | null = null;

        const writeStored = (position: TableScrollPosition) => {
            saveTableScrollToLocalStorage(storageKey, position);
        };

        const rememberUserPosition = (position: TableScrollPosition) => {
            lastKnown.left = position.left;
            lastKnown.top = position.top;
            intent = { left: position.left, top: position.top };
            settledSize = { width: container.scrollWidth, height: container.scrollHeight };
            writeStored(position);
        };

        const applyClamped = (reasonGeneration: number) => {
            if (!intent || stopped || reasonGeneration !== generation) return;
            const clamped = clampScrollPosition(container, intent);
            applying = true;
            container.scrollLeft = clamped.left;
            container.scrollTop = clamped.top;
            const landed: TableScrollPosition = {
                left: container.scrollLeft,
                top: container.scrollTop,
            };
            applying = false;
            lastKnown.left = landed.left;
            lastKnown.top = landed.top;
            writeStored(landed);
            settledSize = { width: container.scrollWidth, height: container.scrollHeight };
        };

        const watchUntilIdle = () => {
            if (waiting || !intent) return;
            waiting = true;
            const reasonGeneration = ++generation;
            let previous: { width: number; height: number } | null = null;
            const tick = () => {
                if (stopped || reasonGeneration !== generation) {
                    waiting = false;
                    return;
                }
                const ready = pinnedColumnsMeasured(container, fieldsRef.current);
                const transitioning = groupBodyTransitionRunning(container);
                const width = container.scrollWidth;
                const height = container.scrollHeight;
                const stable = previous !== null && previous.width === width && previous.height === height;
                if (!ready || transitioning || !stable) {
                    previous = ready && !transitioning ? { width, height } : null;
                    frame = requestAnimationFrame(tick);
                    return;
                }
                waiting = false;
                applyClamped(reasonGeneration);
            };
            frame = requestAnimationFrame(tick);
        };

        const cancelRestoreForUser = () => {
            if (!waiting) return;
            generation += 1;
            waiting = false;
            if (frame) cancelAnimationFrame(frame);
            settledSize = { width: container.scrollWidth, height: container.scrollHeight };
            rememberUserPosition({ left: container.scrollLeft, top: container.scrollTop });
        };

        const onScroll = () => {
            if (applying || waiting) return;
            const next: TableScrollPosition = {
                left: container.scrollLeft,
                top: container.scrollTop,
            };
            // A row link can zero the container after pointerdown and before unmount.
            // Scroll events before the pointer actually moves stay out of storage.
            if (pointerActive && !pointerMoved) return;
            rememberUserPosition(next);
        };

        const onPointerDown = (event: PointerEvent) => {
            if (!container.contains(event.target as Node)) return;
            pointerActive = true;
            pointerMoved = false;
            dragging = true;
            dragOriginX = event.clientX;
            dragOriginY = event.clientY;
            const liveLeft = container.scrollLeft;
            const liveTop = container.scrollTop;
            if (liveLeft === 0 && liveTop === 0 && (lastKnown.left !== 0 || lastKnown.top !== 0)) return;
            rememberUserPosition({ left: liveLeft, top: liveTop });
        };

        const onPointerMove = (event: PointerEvent) => {
            if (!dragging) return;
            if (event.buttons === 0) return;
            const distance = Math.abs(event.clientX - dragOriginX) + Math.abs(event.clientY - dragOriginY);
            if (distance < 3) return;
            pointerMoved = true;
            cancelRestoreForUser();
            dragging = false;
        };

        const onPointerUp = () => {
            pointerActive = false;
            pointerMoved = false;
            dragging = false;
        };

        const onWheel = () => {
            cancelRestoreForUser();
        };

        const onTouch = () => {
            cancelRestoreForUser();
        };

        container.addEventListener("scroll", onScroll);
        container.addEventListener("pointerdown", onPointerDown, true);
        container.addEventListener("pointermove", onPointerMove);
        container.addEventListener("pointerup", onPointerUp);
        container.addEventListener("pointercancel", onPointerUp);
        container.addEventListener("wheel", onWheel, { passive: true });
        container.addEventListener("touchstart", onTouch, { passive: true });

        if (intent) watchUntilIdle();

        const onLayout = () => {
            observeTable();
            if (stopped || waiting || !intent) return;
            const width = container.scrollWidth;
            const height = container.scrollHeight;
            if (settledSize && settledSize.width === width && settledSize.height === height) return;
            watchUntilIdle();
        };

        let observedTable: Element | null = null;
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
            onLayout();
        });
        const observeTable = () => {
            const table = container.querySelector("table");
            if (!observer || table === observedTable) return;
            if (observedTable) observer.unobserve(observedTable);
            observedTable = table;
            if (table) observer.observe(table);
        };
        observeTable();
        observer?.observe(container);
        const mutations = new MutationObserver(() => {
            onLayout();
        });
        mutations.observe(container, { childList: true, subtree: true });

        return () => {
            stopped = true;
            generation += 1;
            waiting = false;
            if (frame) cancelAnimationFrame(frame);
            observer?.disconnect();
            mutations.disconnect();
            container.removeEventListener("scroll", onScroll);
            container.removeEventListener("pointerdown", onPointerDown, true);
            container.removeEventListener("pointermove", onPointerMove);
            container.removeEventListener("pointerup", onPointerUp);
            container.removeEventListener("pointercancel", onPointerUp);
            container.removeEventListener("wheel", onWheel);
            container.removeEventListener("touchstart", onTouch);
            // Write the last position we meant to keep. A row link can zero the live
            // scroll after pointerdown, and a strict-mode remount can unmount before
            // restore runs. Neither of those may replace the stored position with 0.
            saveTableScrollToLocalStorage(storageKey, { left: lastKnown.left, top: lastKnown.top });
        };
    }, [enabled, storageKey, containerRef]);
}
