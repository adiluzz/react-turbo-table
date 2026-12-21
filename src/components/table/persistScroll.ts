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

function pageScroller(): HTMLElement {
    return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

export function readPageScrollY(): number {
    const fromWindow = window.scrollY || window.pageYOffset || 0;
    const scroller = pageScroller();
    const fromScroller = typeof scroller.scrollTop === "number" && Number.isFinite(scroller.scrollTop)
        ? scroller.scrollTop
        : 0;
    const fromBody = typeof document.body?.scrollTop === "number" && Number.isFinite(document.body.scrollTop)
        ? document.body.scrollTop
        : 0;
    return Math.max(fromWindow, fromScroller, fromBody);
}

export function writePageScrollY(top: number): void {
    const scroller = pageScroller();
    scroller.scrollTop = top;
    if (document.body) document.body.scrollTop = top;
    if (typeof window.scrollTo === "function") {
        window.scrollTo(window.scrollX || 0, top);
    }
}

export function pageScrollMaxY(): number {
    const scroller = pageScroller();
    const scrollHeight = Math.max(
        scroller.scrollHeight || 0,
        document.documentElement?.scrollHeight || 0,
        document.body?.scrollHeight || 0,
    );
    const clientHeight = window.innerHeight
        || scroller.clientHeight
        || document.documentElement?.clientHeight
        || 0;
    return Math.max(0, scrollHeight - clientHeight);
}

/**
 * Clamp to the scrollport's current range. A saved X from a wider layout
 * must not be applied past the max this container can actually reach.
 */
export function clampScrollPosition(container: HTMLElement, position: TableScrollPosition): TableScrollPosition {
    const maxLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const maxTop = position.page
        ? pageScrollMaxY()
        : Math.max(0, container.scrollHeight - container.clientHeight);
    return {
        left: Math.min(maxLeft, Math.max(0, position.left)),
        top: Math.min(maxTop, Math.max(0, position.top)),
        page: position.page,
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
    /**
     * True when the table has no inner vertical scroller: stickyHeader is off
     * and no column is pinned. Horizontal scroll stays on the table; Y is the page.
     */
    pageScroll?: boolean;
};

/**
 * Save and restore the top-level table scroll.
 * Nested tables are not attached.
 * Page mode stores table X and window Y. Container mode stores the table's X and Y.
 */
export function usePersistTableScroll<T>({
    enabled,
    storageKey,
    containerRef,
    fields,
    pageScroll = false,
}: PersistScrollArgs<T>): void {
    const fieldsRef = useRef(fields);
    fieldsRef.current = fields;

    useEffect(() => {
        if (!enabled || !storageKey) return;
        const container = containerRef.current;
        if (!container) return;

        const readLive = (): TableScrollPosition => ({
            left: container.scrollLeft,
            top: pageScroll ? readPageScrollY() : container.scrollTop,
            page: pageScroll,
        });

        const layoutSize = () => ({
            width: container.scrollWidth,
            height: pageScroll
                ? Math.max(pageScroller().scrollHeight, document.documentElement.scrollHeight, document.body?.scrollHeight || 0)
                : container.scrollHeight,
        });

        const saved = getSavedTableScroll(loadTableStateFromLocalStorage(storageKey), pageScroll);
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
        const lastKnown: TableScrollPosition = saved ? { ...saved } : { left: 0, top: 0, page: pageScroll };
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
        let restorePending = !!intent;
        let settledSize: { width: number; height: number } | null = null;

        const pageCanReachIntent = () => {
            if (!pageScroll || !intent) return true;
            return pageScrollMaxY() + 1 >= intent.top;
        };

        const writeStored = (position: TableScrollPosition) => {
            saveTableScrollToLocalStorage(storageKey, { ...position, page: pageScroll });
        };

        const rememberUserPosition = (position: TableScrollPosition) => {
            lastKnown.left = position.left;
            lastKnown.top = position.top;
            lastKnown.page = pageScroll;
            intent = { left: position.left, top: position.top, page: pageScroll };
            restorePending = false;
            settledSize = layoutSize();
            writeStored(position);
        };

        const keepIntent = () => {
            if (!intent) return;
            lastKnown.left = intent.left;
            lastKnown.top = intent.top;
            lastKnown.page = pageScroll;
            writeStored(intent);
            restorePending = true;
        };

        const applyClamped = (reasonGeneration: number) => {
            if (!intent || stopped || reasonGeneration !== generation) return;
            const clamped = clampScrollPosition(container, { ...intent, page: pageScroll });
            const pageReady = pageCanReachIntent();
            applying = true;
            container.scrollLeft = clamped.left;
            if (pageScroll) {
                writePageScrollY(pageReady ? clamped.top : intent.top);
            } else {
                container.scrollTop = clamped.top;
            }
            const landed = readLive();
            applying = false;
            settledSize = layoutSize();
            const xLanded = Math.abs(landed.left - clamped.left) <= 2;
            const yTarget = pageScroll && !pageReady ? intent.top : clamped.top;
            const yLanded = !pageScroll || pageReady
                ? Math.abs(landed.top - yTarget) <= 2
                : true;
            // A short first layout cannot reach the saved Y yet. A remount can
            // also report X 0 or a clamped Y before the table and page finish
            // growing. Keep the saved intent until both axes actually land.
            if (!xLanded || !yLanded || (pageScroll && intent.top !== 0 && !pageReady)) {
                keepIntent();
                if (!xLanded || !yLanded) watchUntilIdle();
                return;
            }
            lastKnown.left = landed.left;
            lastKnown.top = landed.top;
            lastKnown.page = pageScroll;
            writeStored(landed);
            restorePending = false;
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
                const size = layoutSize();
                const stable = previous !== null && previous.width === size.width && previous.height === size.height;
                if (!ready || transitioning || !stable) {
                    previous = ready && !transitioning ? size : null;
                    frame = requestAnimationFrame(tick);
                    return;
                }
                waiting = false;
                applyClamped(reasonGeneration);
            };
            frame = requestAnimationFrame(tick);
        };

        const cancelRestoreForUser = () => {
            if (!waiting && !restorePending) return;
            generation += 1;
            waiting = false;
            restorePending = false;
            if (frame) cancelAnimationFrame(frame);
            settledSize = layoutSize();
            rememberUserPosition(readLive());
        };

        const onScroll = () => {
            if (applying || waiting) return;
            const next = readLive();
            // A row link can zero the container after pointerdown and before unmount.
            // Scroll events before the pointer actually moves stay out of storage.
            if (pointerActive && !pointerMoved) return;
            // Remount, clamp, and delayed browser scroll events are not user input.
            // Keep the saved X/Y until restore lands or the user cancels it.
            if (restorePending && intent) return;
            rememberUserPosition(next);
        };

        const onPointerDown = (event: PointerEvent) => {
            if (!container.contains(event.target as Node)) return;
            pointerActive = true;
            pointerMoved = false;
            dragging = true;
            dragOriginX = event.clientX;
            dragOriginY = event.clientY;
            if (restorePending || waiting) return;
            const live = readLive();
            if (live.left === 0 && live.top === 0 && (lastKnown.left !== 0 || lastKnown.top !== 0)) return;
            rememberUserPosition(live);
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
            // touchstart alone is not a user scroll. Cancel only after the page
            // actually moves, so a phone-width Back navigation cannot drop Y.
        };

        const onTouchMove = () => {
            cancelRestoreForUser();
        };

        container.addEventListener("scroll", onScroll);
        container.addEventListener("pointerdown", onPointerDown, true);
        container.addEventListener("pointermove", onPointerMove);
        container.addEventListener("pointerup", onPointerUp);
        container.addEventListener("pointercancel", onPointerUp);
        container.addEventListener("wheel", onWheel, { passive: true });
        container.addEventListener("touchstart", onTouch, { passive: true });
        container.addEventListener("touchmove", onTouchMove, { passive: true });
        if (pageScroll) {
            window.addEventListener("scroll", onScroll);
            window.addEventListener("pointerdown", onPointerDown, true);
            window.addEventListener("pointermove", onPointerMove);
            window.addEventListener("pointerup", onPointerUp);
            window.addEventListener("pointercancel", onPointerUp);
            window.addEventListener("wheel", onWheel, { passive: true });
            window.addEventListener("touchstart", onTouch, { passive: true });
            window.addEventListener("touchmove", onTouchMove, { passive: true });
        }

        if (intent) watchUntilIdle();

        const onLayout = () => {
            observeTable();
            if (stopped || waiting || !intent) return;
            const size = layoutSize();
            if (settledSize && settledSize.width === size.width && settledSize.height === size.height) return;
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
        if (pageScroll) observer?.observe(pageScroller());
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
            container.removeEventListener("touchmove", onTouchMove);
            if (pageScroll) {
                window.removeEventListener("scroll", onScroll);
                window.removeEventListener("pointerdown", onPointerDown, true);
                window.removeEventListener("pointermove", onPointerMove);
                window.removeEventListener("pointerup", onPointerUp);
                window.removeEventListener("pointercancel", onPointerUp);
                window.removeEventListener("wheel", onWheel);
                window.removeEventListener("touchstart", onTouch);
                window.removeEventListener("touchmove", onTouchMove);
            }
            // Write the last position we meant to keep. A row link can zero the live
            // scroll after pointerdown, and a strict-mode remount can unmount before
            // restore runs. Neither of those may replace the stored position with 0
            // or with a Y the short page clamped during restore.
            const kept = restorePending && intent ? intent : lastKnown;
            saveTableScrollToLocalStorage(storageKey, {
                left: kept.left,
                top: kept.top,
                page: pageScroll,
            });
        };
    }, [enabled, storageKey, containerRef, pageScroll]);
}
