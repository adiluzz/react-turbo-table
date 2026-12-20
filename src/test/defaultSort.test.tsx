import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import DataTable from "../components/data_table/DataTable";
import { DefaultSort, TableField } from "../components/data_table/DataTable.interface";

type Row = {
    id: string;
    city: string;
    state: string;
    storeNumber: string;
};

const STORAGE_KEY = "react-turbo-table-default-sort";

const fields: TableField<Row>[] = [
    { key: "city", headerText: "City", sortable: true, groupable: true },
    { key: "state", headerText: "State", sortable: true, groupable: true },
    { key: "storeNumber", headerText: "Store", sortable: true },
];

const defaultSort: DefaultSort<Row>[] = [
    { field: "city", direction: "asc" },
    { field: "state", direction: "asc" },
    { field: "storeNumber", direction: "asc" },
];

const rows: Row[] = [
    { id: "1", city: "Boston", state: "MA", storeNumber: "30" },
    { id: "2", city: "Austin", state: "TX", storeNumber: "20" },
    { id: "3", city: "Chicago", state: "IL", storeNumber: "40" },
    { id: "4", city: "Boston", state: "MA", storeNumber: "10" },
    { id: "5", city: "Chicago", state: "IL", storeNumber: "15" },
    { id: "6", city: "Austin", state: "CA", storeNumber: "25" },
    { id: "7", city: "Boston", state: "MA", storeNumber: "05" },
];

function bodyRows(): HTMLElement[] {
    return Array.from(document.querySelectorAll("tbody tr")).filter((row) => {
        return row.querySelectorAll("td").length >= 3;
    }) as HTMLElement[];
}

function cellTexts(row: HTMLElement): string[] {
    return Array.from(row.querySelectorAll("td")).map((cell) => cell.textContent ?? "");
}

function ungroupedOrder(): string[] {
    return bodyRows().map((row) => cellTexts(row).join("|"));
}

function groupLabels(): string[] {
    return Array.from(document.querySelectorAll("tbody tr"))
        .map((row) => row.querySelector("span")?.textContent ?? "")
        .filter((text) => text === "Austin" || text === "Boston" || text === "Chicago");
}

function openGroupStoreNumbers(): string[] {
    const openBody = document.querySelector('[data-group-body][data-open="true"]');
    if (!openBody) return [];
    return Array.from(openBody.querySelectorAll("tbody tr"))
        .filter((row) => row.querySelectorAll("td").length >= 3)
        .map((row) => row.querySelectorAll("td")[2]?.textContent ?? "");
}

describe("defaultSort", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it("orders ungrouped rows, city groups, and rows inside an open group", async () => {
        const ungrouped = render(
            <DataTable<Row>
                data={rows}
                fields={fields}
                defaultSort={defaultSort}
                defaultPageSize={100}
            />
        );
        await waitFor(() => {
            expect(ungroupedOrder()).toEqual([
                "Austin|CA|25",
                "Austin|TX|20",
                "Boston|MA|05",
                "Boston|MA|10",
                "Boston|MA|30",
                "Chicago|IL|15",
                "Chicago|IL|40",
            ]);
        });
        ungrouped.unmount();

        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            tableGroupings: ["city"],
            expandedGroupPaths: ["city=Austin"],
        }));
        render(
            <DataTable<Row>
                data={rows}
                fields={fields}
                defaultSort={defaultSort}
                defaultPageSize={100}
                localStorageKey={STORAGE_KEY}
                persistExpandedGroups
            />
        );
        await waitFor(() => {
            expect(groupLabels()).toEqual(["Austin", "Boston", "Chicago"]);
            expect(openGroupStoreNumbers()).toEqual(["25", "20"]);
        });
    });

    it("lets a saved localStorage sortState win over defaultSort", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            sortState: { field: "storeNumber", direction: "desc" },
        }));
        render(
            <DataTable<Row>
                data={rows}
                fields={fields}
                defaultSort={defaultSort}
                defaultPageSize={100}
                localStorageKey={STORAGE_KEY}
            />
        );
        await waitFor(() => {
            expect(ungroupedOrder().map((row) => row.split("|")[2])).toEqual([
                "40",
                "30",
                "25",
                "20",
                "15",
                "10",
                "05",
            ]);
        });
    });
});
