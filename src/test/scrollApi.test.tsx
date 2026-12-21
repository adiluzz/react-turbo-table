import { act, cleanup, render, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DataTable from "../components/data_table/DataTable";
import { DataTableHandle, DefaultSort, TableField } from "../components/data_table/DataTable.interface";
import { GROUP_PATH_SEPARATOR } from "../components/data_table/DataTable.utils";

type Row = {
    id: string;
    name: string;
    city: string;
    state: string;
    storeNumber: string;
    notes: string;
};

const STORAGE_KEY = "react-turbo-table-scroll-api";
const PARENT_PATH = "city=Austin";
const CHILD_PATH = `city=Austin${GROUP_PATH_SEPARATOR}state=TX`;

const fields: TableField<Row>[] = [
    { key: "name", headerText: "Name", width: 220, groupable: true },
    { key: "city", headerText: "City", width: 180, groupable: true, sortable: true },
    { key: "state", headerText: "State", width: 160, groupable: true, sortable: true },
    { key: "storeNumber", headerText: "Store", width: 140, sortable: true },
    { key: "notes", headerText: "Notes", width: 420 },
];

const defaultSort: DefaultSort<Row>[] = [
    { field: "city", direction: "asc" },
    { field: "state", direction: "asc" },
    { field: "storeNumber", direction: "asc" },
];

const layout = {
    offsetWidth: 96,
    scrollWidth: 2000,
    clientWidth: 500,
    scrollHeight: 4000,
    clientHeight: 300,
};

const pageScroll = { y: 0 };
const pageLayout = { scrollHeight: 4000, clientHeight: 300 };

function rows(): Row[] {
    return [
        { id: "1", name: "Ada Lovelace", city: "Austin", state: "TX", storeNumber: "20", notes: "n1" },
        { id: "2", name: "Alan Turing", city: "Austin", state: "TX", storeNumber: "10", notes: "n2" },
        { id: "3", name: "Grace Hopper", city: "Boston", state: "MA", storeNumber: "30", notes: "n3" },
        { id: "4", name: "Katherine Johnson", city: "Boston", state: "MA", storeNumber: "05", notes: "n4" },
        { id: "5", name: "Margaret Hamilton", city: "Austin", state: "CA", storeNumber: "25", notes: "n5" },
        { id: "6", name: "Dorothy Vaughan", city: "Chicago", state: "IL", storeNumber: "40", notes: "n6" },
    ];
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

function installPageScroll() {
    pageScroll.y = 0;
    Object.defineProperty(document.documentElement, "scrollTop", {
        configurable: true,
        get() {
            return pageScroll.y;
        },
        set(value: number) {
            pageScroll.y = value;
            window.dispatchEvent(new Event("scroll"));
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
        pageScroll.y = top;
        window.dispatchEvent(new Event("scroll"));
    }) as typeof window.scrollTo;
}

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
}

function scrollContainer(): HTMLElement {
    const container = document.querySelector<HTMLElement>('[data-turbo-scroll="root"]');
    if (!container) throw new Error("missing top-level scroll container");
    return container;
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

function mountPageTable(options?: {
    handle?: React.RefObject<DataTableHandle>;
    onScroll?: (position: { left: number; top: number; page: boolean }) => void;
    onLayoutReady?: () => void;
    persistExpandedGroups?: boolean;
    persistScroll?: boolean;
    defaultSort?: DefaultSort<Row>[];
}) {
    return render(
        <DataTable<Row>
            ref={options?.handle}
            data={rows()}
            fields={fields}
            localStorageKey={STORAGE_KEY}
            persistExpandedGroups={options?.persistExpandedGroups}
            persistScroll={options?.persistScroll}
            defaultSort={options?.defaultSort}
            defaultPageSize={100}
            onScroll={options?.onScroll}
            onLayoutReady={options?.onLayoutReady}
        />
    );
}

describe("scroll API", () => {
    beforeEach(() => {
        localStorage.clear();
        layout.scrollWidth = 2000;
        layout.clientWidth = 500;
        pageLayout.scrollHeight = 4000;
        pageLayout.clientHeight = 300;
        installLayout();
        installPageScroll();
        installPageMetrics();
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            tableGroupings: ["city", "state"],
            expandedGroupPaths: [PARENT_PATH, CHILD_PATH],
        }));
    });

    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it("lets the host read and set table scrollLeft on the exposed container", async () => {
        const handle = createRef<DataTableHandle>();
        mountPageTable({ handle, persistExpandedGroups: true });
        await waitFor(() => {
            expect(handle.current?.getScrollElement()).toBeTruthy();
        });

        const container = handle.current?.getScrollElement();
        expect(container).toBe(scrollContainer());
        expect(container?.getAttribute("data-turbo-scroll")).toBe("root");
        expect(document.querySelectorAll('[data-turbo-scroll="root"]')).toHaveLength(1);

        container!.scrollLeft = 180;
        expect(handle.current?.getScrollPosition().left).toBe(180);
        expect(container?.scrollLeft).toBe(180);

        handle.current?.setScrollPosition({ left: 240 });
        expect(container?.scrollLeft).toBe(240);
        expect(handle.current?.getScrollPosition()).toEqual({
            left: 240,
            top: 0,
            page: true,
        });
    });

    it("fires onScroll when the table scrolls horizontally and reports page Y", async () => {
        const onScroll = vi.fn();
        mountPageTable({ onScroll, persistExpandedGroups: true });
        await waitFor(() => {
            expect(scrollContainer()).toBeTruthy();
        });

        const container = scrollContainer();
        container.scrollLeft = 160;
        await waitFor(() => {
            expect(onScroll).toHaveBeenCalled();
        });
        expect(onScroll.mock.calls.at(-1)?.[0]).toMatchObject({
            left: 160,
            page: true,
        });

        document.documentElement.scrollTop = 90;
        await waitFor(() => {
            expect(onScroll.mock.calls.at(-1)?.[0]).toMatchObject({
                left: 160,
                top: 90,
                page: true,
            });
        });
        expect(window.scrollY).toBe(90);
    });

    it("fires onLayoutReady after restored expanded groups are in the DOM", async () => {
        const onLayoutReady = vi.fn();
        mountPageTable({ onLayoutReady, persistExpandedGroups: true });
        await frames(6);
        await waitFor(() => {
            expect(onLayoutReady).toHaveBeenCalled();
            expect(document.querySelector(`[data-group-body][data-open="true"]`)).not.toBeNull();
            expect(document.body.textContent).toContain("Ada Lovelace");
        });
        const openBodies = document.querySelectorAll('[data-group-body][data-open="true"]');
        expect(openBodies.length).toBeGreaterThan(0);
        expect(document.querySelector(`[data-group-body][data-open="false"]`)).not.toBeNull();
    });

    it("still restores expanded and collapsed groups when persistExpandedGroups is on", async () => {
        mountPageTable({ persistExpandedGroups: true });
        await waitFor(() => {
            const bodies = Array.from(document.querySelectorAll<HTMLElement>("[data-group-body]"));
            expect(bodies.some((body) => body.getAttribute("data-open") === "true")).toBe(true);
            expect(bodies.some((body) => body.getAttribute("data-open") === "false")).toBe(true);
            const austinBody = bodies.find((body) => body.textContent?.includes("Ada Lovelace"));
            const bostonBody = bodies.find((body) => body.textContent?.includes("Grace Hopper"));
            expect(austinBody?.getAttribute("data-open")).toBe("true");
            expect(bostonBody?.getAttribute("data-open")).toBe("false");
        });
    });

    it("still applies defaultSort for city, state, and store when no sortState is saved", async () => {
        localStorage.removeItem(STORAGE_KEY);
        const handle = createRef<DataTableHandle>();
        render(
            <DataTable<Row>
                ref={handle}
                data={rows()}
                fields={fields}
                defaultSort={defaultSort}
                defaultPageSize={100}
            />
        );
        await waitFor(() => {
            const bodyRows = Array.from(document.querySelectorAll("tbody tr")).filter((row) => row.querySelectorAll("td").length >= 4);
            const order = bodyRows.map((row) => Array.from(row.querySelectorAll("td")).map((cell) => cell.textContent).slice(1, 4).join("|"));
            expect(order).toEqual([
                "Austin|CA|25",
                "Austin|TX|10",
                "Austin|TX|20",
                "Boston|MA|05",
                "Boston|MA|30",
                "Chicago|IL|40",
            ]);
        });
    });

    it("sets container Y through the handle when stickyHeader is on", async () => {
        const handle = createRef<DataTableHandle>();
        render(
            <DataTable<Row>
                ref={handle}
                data={rows()}
                fields={fields}
                defaultPageSize={100}
                stickyHeader
                scrollMaxHeight={240}
            />
        );
        await waitFor(() => {
            expect(handle.current?.getScrollElement()).toBeTruthy();
        });
        handle.current?.setScrollPosition({ left: 120, top: 80 });
        expect(handle.current?.getScrollPosition()).toEqual({
            left: 120,
            top: 80,
            page: false,
        });
    });
});
