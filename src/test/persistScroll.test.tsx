import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import DataTable from "../components/data_table/DataTable";
import { TableField } from "../components/data_table/DataTable.interface";
import { GROUP_PATH_SEPARATOR } from "../components/data_table/DataTable.utils";

type Row = {
    id: string;
    name: string;
    email: string;
    city: string;
    dept: string;
    notes: string;
};

const STORAGE_KEY = "react-turbo-table-persist-scroll";
const PARENT_PATH = "city=Austin";
const CHILD_PATH = `city=Austin${GROUP_PATH_SEPARATOR}dept=Eng`;

const fields: TableField<Row>[] = [
    { key: "name", headerText: "Name", pinned: "left", groupable: true },
    { key: "email", headerText: "Email", width: 240, groupable: true },
    { key: "city", headerText: "City", width: 220, groupable: true },
    { key: "dept", headerText: "Dept", width: 220, groupable: true },
    { key: "notes", headerText: "Notes", width: 420 },
];

const unpinnedFields: TableField<Row>[] = fields.map((field) => ({ ...field, pinned: undefined }));

const layout = {
    offsetWidth: 96,
    scrollWidth: 2000,
    clientWidth: 500,
    scrollHeight: 4000,
    clientHeight: 300,
};

function rows(): Row[] {
    const cities = ["Austin", "Boston"];
    const depts = ["Eng", "Sales"];
    return Array.from({ length: 24 }, (_, index) => ({
        id: String(index),
        name: `Person ${index} with a long name`,
        email: `person${index}@example.com`,
        city: cities[index % cities.length],
        dept: depts[index % depts.length],
        notes: `Notes ${index} ${"x".repeat(32)}`,
    }));
}

function installLayout() {
    const metrics: Array<keyof typeof layout> = ["offsetWidth", "scrollWidth", "clientWidth", "scrollHeight", "clientHeight"];
    for (const metric of metrics) {
        Object.defineProperty(HTMLElement.prototype, metric, {
            configurable: true,
            get() {
                return layout[metric];
            },
        });
    }
}

function readStored(): Record<string, unknown> {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as Record<string, unknown> : {};
}

function seedStorage(scrollLeft = 0, scrollTop = 0) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        tableGroupings: ["city", "dept"],
        expandedGroupPaths: [PARENT_PATH, CHILD_PATH],
        tableScrollLeft: scrollLeft,
        tableScrollTop: scrollTop,
    }));
}

function seedPageStorage(scrollLeft = 0, pageScrollY = 0) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        tableGroupings: ["city", "dept"],
        expandedGroupPaths: [PARENT_PATH, CHILD_PATH],
        tableScrollLeft: scrollLeft,
        pageScrollY,
    }));
}

const pageScroll = {
    y: 0,
};

const pageLayout = {
    scrollHeight: 4000,
    clientHeight: 300,
};

function installPageMetrics() {
    for (const element of [document.documentElement, document.body]) {
        Object.defineProperty(element, "scrollHeight", {
            configurable: true,
            get() {
                return pageLayout.scrollHeight;
            },
        });
        Object.defineProperty(element, "clientHeight", {
            configurable: true,
            get() {
                return pageLayout.clientHeight;
            },
        });
    }
    Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: layout.clientWidth,
    });
    Object.defineProperty(window, "innerHeight", {
        configurable: true,
        writable: true,
        value: pageLayout.clientHeight,
    });
}

function installPageScroll() {
    pageScroll.y = 0;
    const scroller = document.documentElement;
    Object.defineProperty(scroller, "scrollTop", {
        configurable: true,
        get() {
            return pageScroll.y;
        },
        set(value: number) {
            const maxY = Math.max(0, pageLayout.scrollHeight - pageLayout.clientHeight);
            pageScroll.y = Math.min(maxY, Math.max(0, value));
            window.dispatchEvent(new Event("scroll"));
            queueMicrotask(() => window.dispatchEvent(new Event("scroll")));
        },
    });
    Object.defineProperty(window, "scrollY", {
        configurable: true,
        get() {
            return pageScroll.y;
        },
    });
    window.scrollTo = ((...args: unknown[]) => {
        const top = typeof args[0] === "object" && args[0] !== null
            ? Number((args[0] as ScrollToOptions).top ?? pageScroll.y)
            : Number(args[1] ?? 0);
        const maxY = Math.max(0, pageLayout.scrollHeight - pageLayout.clientHeight);
        pageScroll.y = Math.min(maxY, Math.max(0, top));
        window.dispatchEvent(new Event("scroll"));
        queueMicrotask(() => window.dispatchEvent(new Event("scroll")));
    }) as typeof window.scrollTo;
}

function scrollContainer(): HTMLElement {
    const container = document.querySelector<HTMLElement>('[data-turbo-scroll="root"]');
    if (!container) throw new Error("missing top-level scroll container");
    return container;
}

function mountTable() {
    return render(
        <DataTable<Row>
            data={rows()}
            fields={fields}
            localStorageKey={STORAGE_KEY}
            persistExpandedGroups
            persistScroll
            defaultPageSize={100}
            stickyHeader
            scrollMaxHeight={240}
        />
    );
}

function mountPageTable() {
    return render(
        <DataTable<Row>
            data={rows()}
            fields={unpinnedFields}
            localStorageKey={STORAGE_KEY}
            persistExpandedGroups
            persistScroll
            defaultPageSize={100}
        />
    );
}

function mountStickyTable() {
    return render(
        <DataTable<Row>
            data={rows()}
            fields={unpinnedFields}
            localStorageKey={STORAGE_KEY}
            persistExpandedGroups
            persistScroll
            defaultPageSize={100}
            stickyHeader
            scrollMaxHeight={240}
        />
    );
}

async function frames(count: number) {
    for (let index = 0; index < count; index++) {
        await act(async () => {
            await new Promise<void>((resolve) => {
                requestAnimationFrame(() => resolve());
            });
        });
    }
}

describe("persistScroll", () => {
    beforeEach(() => {
        localStorage.clear();
        layout.offsetWidth = 96;
        layout.scrollWidth = 2000;
        layout.clientWidth = 500;
        layout.scrollHeight = 4000;
        layout.clientHeight = 300;
        pageLayout.scrollHeight = 4000;
        pageLayout.clientHeight = 300;
        installLayout();
        installPageScroll();
        installPageMetrics();
    });

    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it("restores scroll while a content-sized pinned column still has data-col-key", async () => {
        seedStorage();
        const first = mountTable();
        await waitFor(() => {
            expect(scrollContainer()).toBeTruthy();
        });
        const container = scrollContainer();
        container.scrollLeft = 180;
        container.scrollTop = 240;
        expect(readStored().tableGroupings).toEqual(["city", "dept"]);
        first.unmount();

        mountTable();
        await frames(4);
        await waitFor(() => {
            const restored = scrollContainer();
            expect(Math.abs(restored.scrollLeft - 180)).toBeLessThanOrEqual(2);
            expect(Math.abs(restored.scrollTop - 240)).toBeLessThanOrEqual(2);
        });
        expect(document.querySelector("[data-col-key]")).not.toBeNull();
        expect(readStored().tableGroupings).toEqual(["city", "dept"]);
    });

    it("clamps an unreachable X to the current max and stores the clamped value", async () => {
        seedStorage(50000, 40);
        mountTable();
        await frames(4);
        await waitFor(() => {
            const container = scrollContainer();
            const maxLeft = container.scrollWidth - container.clientWidth;
            expect(Math.abs(container.scrollLeft - maxLeft)).toBeLessThanOrEqual(2);
            expect(readStored().tableScrollLeft).toBe(maxLeft);
        });
        expect(readStored().tableScrollLeft).not.toBe(50000);
        expect(readStored().tableGroupings).toEqual(["city", "dept"]);
    });

    it("saves a later scroll after restore has settled", async () => {
        seedStorage(180, 240);
        const first = mountTable();
        await frames(4);
        await waitFor(() => {
            const container = scrollContainer();
            expect(Math.abs(container.scrollLeft - 180)).toBeLessThanOrEqual(2);
            expect(Math.abs(container.scrollTop - 240)).toBeLessThanOrEqual(2);
        });

        const container = scrollContainer();
        container.scrollLeft = 420;
        container.scrollTop = 90;
        await waitFor(() => {
            expect(readStored().tableScrollLeft).toBe(420);
            expect(readStored().tableScrollTop).toBe(90);
        });
        first.unmount();

        mountTable();
        await frames(4);
        await waitFor(() => {
            const restored = scrollContainer();
            expect(Math.abs(restored.scrollLeft - 420)).toBeLessThanOrEqual(2);
            expect(Math.abs(restored.scrollTop - 90)).toBeLessThanOrEqual(2);
        });
    });

    it("keeps the pre-pointerdown position when scroll is zeroed before unmount", async () => {
        seedStorage();
        const view = mountTable();
        await waitFor(() => {
            expect(scrollContainer()).toBeTruthy();
        });
        const container = scrollContainer();
        container.scrollLeft = 150;
        container.scrollTop = 60;
        container.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 4, clientY: 4 }));
        container.scrollLeft = 0;
        container.scrollTop = 0;
        view.unmount();

        expect(readStored().tableScrollLeft).toBe(150);
        expect(readStored().tableScrollTop).toBe(60);
    });

    it("restores table X and window Y when stickyHeader is off and no column is pinned", async () => {
        seedPageStorage();
        const first = mountPageTable();
        await waitFor(() => {
            expect(scrollContainer()).toBeTruthy();
        });
        const container = scrollContainer();
        container.scrollLeft = 180;
        document.documentElement.scrollTop = 240;
        first.unmount();

        pageScroll.y = 0;
        mountPageTable();
        await frames(4);
        await waitFor(() => {
            const restored = scrollContainer();
            expect(Math.abs(restored.scrollLeft - 180)).toBeLessThanOrEqual(2);
            expect(Math.abs(pageScroll.y - 240)).toBeLessThanOrEqual(2);
        });
        expect(readStored().tableScrollLeft).toBe(180);
        expect(readStored().pageScrollY).toBe(240);
    });

    it("restores container X/Y when stickyHeader is on", async () => {
        seedStorage();
        const first = mountStickyTable();
        await waitFor(() => {
            expect(scrollContainer()).toBeTruthy();
        });
        const container = scrollContainer();
        container.scrollLeft = 180;
        container.scrollTop = 240;
        first.unmount();

        mountStickyTable();
        await frames(4);
        await waitFor(() => {
            const restored = scrollContainer();
            expect(Math.abs(restored.scrollLeft - 180)).toBeLessThanOrEqual(2);
            expect(Math.abs(restored.scrollTop - 240)).toBeLessThanOrEqual(2);
        });
        expect(readStored().tableScrollTop).toBe(240);
        expect(readStored().pageScrollY).toBeUndefined();
    });

    it("restores table X and page Y at a 390px viewport", async () => {
        layout.clientWidth = 390;
        pageLayout.clientHeight = 844;
        pageLayout.scrollHeight = 5000;
        installPageMetrics();
        seedPageStorage(280, 420);
        pageScroll.y = 0;
        mountPageTable();
        await frames(4);
        await waitFor(() => {
            const restored = scrollContainer();
            expect(Math.abs(restored.scrollLeft - 280)).toBeLessThanOrEqual(2);
            expect(Math.abs(pageScroll.y - 420)).toBeLessThanOrEqual(2);
        });
        expect(readStored().tableScrollLeft).toBe(280);
        expect(readStored().pageScrollY).toBe(420);
    });

    it("restores page Y at 390px after the page grows from a short first layout", async () => {
        layout.clientWidth = 390;
        pageLayout.clientHeight = 844;
        pageLayout.scrollHeight = 844;
        installPageMetrics();
        seedPageStorage(280, 420);
        pageScroll.y = 0;
        mountPageTable();
        await frames(6);
        await act(async () => {
            await Promise.resolve();
        });
        window.dispatchEvent(new Event("scroll"));
        expect(readStored().tableScrollLeft).toBe(280);
        expect(readStored().pageScrollY).toBe(420);

        pageLayout.scrollHeight = 5000;
        scrollContainer().appendChild(document.createElement("div"));
        await frames(6);
        await waitFor(() => {
            const restored = scrollContainer();
            expect(Math.abs(restored.scrollLeft - 280)).toBeLessThanOrEqual(2);
            expect(Math.abs(pageScroll.y - 420)).toBeLessThanOrEqual(2);
        });
        expect(readStored().pageScrollY).toBe(420);
    });

    it("restores table X and page Y at a 1440px viewport", async () => {
        layout.clientWidth = 1440;
        pageLayout.clientHeight = 900;
        pageLayout.scrollHeight = 5069;
        installPageMetrics();
        seedPageStorage(380, 650);
        pageScroll.y = 0;
        mountPageTable();
        await frames(4);
        await waitFor(() => {
            const restored = scrollContainer();
            expect(Math.abs(restored.scrollLeft - 380)).toBeLessThanOrEqual(2);
            expect(Math.abs(pageScroll.y - 650)).toBeLessThanOrEqual(2);
        });
        expect(readStored().tableScrollLeft).toBe(380);
        expect(readStored().pageScrollY).toBe(650);
    });

    it("keeps saved X/Y at 1440px while the page is short, then restores after it grows", async () => {
        layout.clientWidth = 1440;
        pageLayout.clientHeight = 900;
        pageLayout.scrollHeight = 1533;
        installPageMetrics();
        seedPageStorage(380, 650);
        pageScroll.y = 0;
        mountPageTable();
        await waitFor(() => {
            expect(Math.abs(scrollContainer().scrollLeft - 380)).toBeLessThanOrEqual(2);
            expect(pageScroll.y).toBe(633);
        });
        await act(async () => {
            await Promise.resolve();
        });
        window.dispatchEvent(new Event("scroll"));
        expect(readStored().pageScrollY).toBe(650);
        scrollContainer().scrollLeft = 0;
        scrollContainer().dispatchEvent(new Event("scroll"));
        expect(readStored().tableScrollLeft).toBe(380);
        expect(readStored().pageScrollY).toBe(650);

        pageLayout.scrollHeight = 5069;
        scrollContainer().appendChild(document.createElement("div"));
        await frames(6);
        await waitFor(() => {
            const restored = scrollContainer();
            expect(Math.abs(restored.scrollLeft - 380)).toBeLessThanOrEqual(2);
            expect(Math.abs(pageScroll.y - 650)).toBeLessThanOrEqual(2);
        });
        expect(readStored().tableScrollLeft).toBe(380);
        expect(readStored().pageScrollY).toBe(650);
    });
});
