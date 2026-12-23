import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import DataTable from "../components/data_table/DataTable";
import { TableField } from "../components/data_table/DataTable.interface";

type Row = {
    id: string;
    name: string;
    city: string;
};

const STORAGE_KEY = "react-turbo-table-persist-page";

const fields: TableField<Row>[] = [
    { key: "name", headerText: "Name", sortable: true, searchable: true },
    { key: "city", headerText: "City", sortable: true, filterable: true, groupable: true },
];

function rows(count: number, cityFor?: (index: number) => string): Row[] {
    return Array.from({ length: count }, (_, index) => ({
        id: String(index + 1),
        name: `Person ${String(index + 1).padStart(2, "0")}`,
        city: cityFor ? cityFor(index) : (index < 20 ? "Austin" : "Boston"),
    }));
}

function readStored(): Record<string, unknown> {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as Record<string, unknown> : {};
}

function visibleNames(): string[] {
    return Array.from(document.querySelectorAll("tbody tr"))
        .map((row) => {
            const cells = Array.from(row.querySelectorAll("td")).map((cell) => cell.textContent ?? "");
            return cells.find((text) => text.startsWith("Person ")) ?? "";
        })
        .filter((name) => name.length > 0);
}

function pageButtons(): HTMLElement[] {
    return Array.from(document.querySelectorAll("div")).filter((node) =>
        node.childElementCount === 0 && /^\d+$/.test(node.textContent ?? "")
    ) as HTMLElement[];
}

function clickPage(label: string) {
    const pageButton = pageButtons().find((node) => node.textContent === label);
    if (!pageButton) throw new Error(`Page button ${label} not found`);
    fireEvent.click(pageButton);
}

async function waitForSavedPage(page: number) {
    await waitFor(() => {
        expect(readStored().page).toBe(page);
    }, { timeout: 1500 });
}

function tableElement(data: Row[], withKey = true, pageSize = 10) {
    return (
        <StrictMode>
            <DataTable<Row>
                data={data}
                fields={fields}
                defaultPageSize={pageSize}
                localStorageKey={withKey ? STORAGE_KEY : undefined}
            />
        </StrictMode>
    );
}

function renderTable(data: Row[], withKey = true, pageSize = 10) {
    return render(tableElement(data, withKey, pageSize));
}

describe("persist page", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it("restores page 2 after unmount when localStorageKey is set", async () => {
        const data = rows(25);
        const first = renderTable(data);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });
        clickPage("2");
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
        });
        await waitForSavedPage(1);
        first.unmount();

        renderTable(data);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
            expect(visibleNames()).toHaveLength(10);
        });
        expect(readStored().page).toBe(1);
    });

    it("opens older saves without page on the first page", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            searchTerm: "",
            tableScrollLeft: 12,
        }));
        renderTable(rows(25));
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });
        expect(visibleNames()).toHaveLength(10);
    });

    it("clamps a saved page that is past the last page of the remounted rows", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            page: 2,
            searchTerm: "Person",
            tableScrollLeft: 18,
            tableScrollTop: 40,
        }));
        renderTable(rows(15));
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
            expect(visibleNames()).toHaveLength(5);
        });
        await waitForSavedPage(1);
        expect(readStored().searchTerm).toBe("Person");
        expect(readStored().tableScrollLeft).toBe(18);
        expect(readStored().tableScrollTop).toBe(40);
    });

    it("restores the saved page after mounting with an empty array", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ page: 1 }));
        const view = renderTable([]);
        await waitFor(() => {
            expect(visibleNames()).toEqual([]);
        });
        await new Promise((resolve) => setTimeout(resolve, 400));
        expect(readStored().page).toBe(1);

        view.rerender(tableElement(rows(250)));
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
            expect(visibleNames()).toHaveLength(10);
        });
        expect(readStored().page).toBe(1);
    });

    it("restores saved page 1 when mounting with 250 rows", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ page: 1 }));
        renderTable(rows(250));
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
            expect(visibleNames()).toHaveLength(10);
        });
        expect(readStored().page).toBe(1);
    });

    it("clamps saved page 1 when 50 loaded rows cannot support that page", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ page: 1 }));
        renderTable(rows(50), true, 100);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
            expect(visibleNames()).toHaveLength(50);
        });
        await waitForSavedPage(0);
    });

    it("keeps the saved page when the first mount stays empty", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ page: 2 }));
        renderTable([]);
        await waitFor(() => {
            expect(visibleNames()).toEqual([]);
        });
        await new Promise((resolve) => setTimeout(resolve, 400));
        expect(readStored().page).toBe(2);
    });

    it("returns to page 1 when a loaded dataset is replaced with no rows", async () => {
        const view = renderTable(rows(25));
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });
        clickPage("2");
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
        });
        await waitForSavedPage(1);

        view.rerender(tableElement([]));
        await waitFor(() => {
            expect(visibleNames()).toEqual([]);
        });
        await waitForSavedPage(0);
    });

    it("returns to page 1 when search, filters, sort, or page size change", async () => {
        const data = rows(25);
        renderTable(data);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });

        clickPage("2");
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
        });

        const search = document.querySelector('input[placeholder="Search..."]') as HTMLInputElement;
        fireEvent.change(search, { target: { value: "Person 2" } });
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 20");
            expect(visibleNames().every((name) => name.startsWith("Person 2"))).toBe(true);
        }, { timeout: 2000 });
        await waitForSavedPage(0);

        fireEvent.click(document.querySelector('[data-testid="ClearIcon"]')?.closest("button") as HTMLElement);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        }, { timeout: 2000 });

        clickPage("2");
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
        });

        fireEvent.click(document.querySelector('[placeholder="Add Filters..."]') as HTMLElement);
        await waitFor(() => {
            expect(document.querySelector('[data-filter-option]')).toBeTruthy();
        });
        const austin = Array.from(document.querySelectorAll("[data-filter-option]")).find((option) =>
            option.textContent?.includes("Austin")
        );
        fireEvent.click(austin as HTMLElement);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
            expect(visibleNames()).toHaveLength(10);
        });
        await waitForSavedPage(0);

        const deleteFilter = document.querySelector(".MuiChip-deleteIcon") as HTMLElement;
        fireEvent.click(deleteFilter);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });

        clickPage("2");
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
        });

        const sortIcon = document.querySelector('[data-testid="SortIcon"]') as HTMLElement
            ?? document.querySelector("thead svg") as HTMLElement;
        fireEvent.click(sortIcon);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });
        await waitForSavedPage(0);

        clickPage("2");
        await waitFor(() => {
            expect(visibleNames()[0]).not.toBe("Person 01");
        });

        const pageSize = document.querySelector("select") as HTMLSelectElement;
        fireEvent.change(pageSize, { target: { value: "25" } });
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
            expect(visibleNames()).toHaveLength(25);
        });
        await waitForSavedPage(0);
    });

    it("returns to page 1 when groupings change", async () => {
        const data = rows(24, (index) => `City ${String(index + 1).padStart(2, "0")}`);
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            tableGroupings: ["city"],
            page: 1,
        }));
        renderTable(data);
        await waitFor(() => {
            expect(document.body.textContent).toContain("City 11");
        });
        const deleteGroup = document.querySelector(".MuiChip-deleteIcon") as HTMLElement;
        fireEvent.click(deleteGroup);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });
        await waitForSavedPage(0);
    });

    it("keeps page in memory only when localStorageKey is missing", async () => {
        const data = rows(25);
        const first = renderTable(data, false);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });
        clickPage("2");
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 11");
        });
        first.unmount();

        renderTable(data, false);
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it("does not drop other saved fields when page is written", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            searchTerm: "Person",
            selectedIds: ["1"],
            sortState: { field: "name", direction: "asc" },
            tableScrollLeft: 22,
            pageScrollY: 90,
        }));
        render(
            <DataTable<Row>
                data={rows(25)}
                fields={fields}
                defaultPageSize={10}
                localStorageKey={STORAGE_KEY}
                persistScroll
            />
        );
        await waitFor(() => {
            expect(visibleNames()[0]).toBe("Person 01");
        });
        clickPage("2");
        await waitForSavedPage(1);
        expect(readStored().searchTerm).toBe("Person");
        expect(readStored().selectedIds).toEqual(["1"]);
        expect(readStored().sortState).toEqual({ field: "name", direction: "asc" });
        expect(readStored().tableScrollLeft).toBe(22);
        expect(readStored().pageScrollY).toBe(90);
    });
});
