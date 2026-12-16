import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import DataTable from "../components/data_table/DataTable";
import { TableField } from "../components/data_table/DataTable.interface";

type Row = {
    id: string;
    name: string;
    city: string;
};

const STORAGE_KEY = "react-turbo-table-group-label-sticky";

const rows: Row[] = [
    { id: "1", name: "Ada", city: "Austin" },
    { id: "2", name: "Bea", city: "Boston" },
];

function fields(pinned: boolean): TableField<Row>[] {
    return [
        { key: "name", headerText: "Name", pinned: pinned ? "left" : undefined, groupable: true, width: 160 },
        { key: "city", headerText: "City", groupable: true, width: 160 },
    ];
}

function groupLabel(text: string): HTMLElement {
    const span = Array.from(document.querySelectorAll("span")).find((node) => node.textContent === text);
    const label = span?.parentElement?.parentElement;
    if (!label) throw new Error(`missing group label for ${text}`);
    return label;
}

function mount(pinned: boolean) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ tableGroupings: ["city"] }));
    return render(
        <DataTable<Row>
            data={rows}
            fields={fields(pinned)}
            localStorageKey={STORAGE_KEY}
            defaultPageSize={100}
        />
    );
}

describe("group label stickiness", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it("does not stick the group label when a column is pinned", async () => {
        mount(true);
        await waitFor(() => {
            expect(groupLabel("Austin")).toBeTruthy();
        });
        const style = getComputedStyle(groupLabel("Austin"));
        expect(style.position).not.toBe("sticky");
    });

    it("sticks the group label at the left edge when no column is pinned", async () => {
        mount(false);
        await waitFor(() => {
            expect(groupLabel("Austin")).toBeTruthy();
        });
        const style = getComputedStyle(groupLabel("Austin"));
        expect(style.position).toBe("sticky");
        expect(style.left).toBe("0px");
    });
});
