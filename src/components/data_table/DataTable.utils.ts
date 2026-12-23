import { FilterOption, FilterResult } from "../filter_panel/FilterPanel.interface";
import { BaseRow, DefaultSort, Grouping, GroupingHash, SortDirection, TableField } from "./DataTable.interface";
import { defaultPageSizeOptions } from "./DataTable.const";

// Type for saved table state in localStorage
export type SavedTableState = {
    tableGroupings?: string[]; // Grouping fields as strings
    searchTerm?: string;
    selectedFilters?: FilterResult[];
    selectedIds?: string[]; // Array of selected row IDs
    sortState?: {
        field: string;
        direction: SortDirection;
    };
    /**
     * Expanded group paths. Each path is `${field}=${value}` segments joined by a unit separator.
     * Omitted on older saves, which means every group is collapsed.
     */
    expandedGroupPaths?: string[];
    /** Horizontal scroll of the top-level table container. Omitted until persistScroll writes it. */
    tableScrollLeft?: number;
    /** Vertical scroll of the top-level table container. Omitted until persistScroll writes it in container mode. */
    tableScrollTop?: number;
    /** Vertical scroll of the window/page. Omitted until persistScroll writes it in page mode. */
    pageScrollY?: number;
    /**
     * Top-level pager index, 0-based. Matches internal page state.
     * Omitted on older saves, which open on the first page.
     * Nested group pagers are not stored.
     */
    page?: number;
};

/** Joins group-path segments. Unit separator so values can contain ordinary punctuation. */
export const GROUP_PATH_SEPARATOR = '\u001f';

let didWarnPersistExpandedGroupsWithoutKey = false;
let didWarnPersistScrollWithoutKey = false;

export type TableScrollPosition = {
    left: number;
    top: number;
    /** True when `top` is window/page Y rather than the table container. */
    page?: boolean;
};

const rememberedScroll = new Map<string, TableScrollPosition>();

/**
 * Warn once per page when expanded groups were asked to persist without a storage key.
 */
export function warnPersistExpandedGroupsWithoutKey(): void {
    if (didWarnPersistExpandedGroupsWithoutKey) return;
    didWarnPersistExpandedGroupsWithoutKey = true;
    console.warn(
        '[react-turbo-table] persistExpandedGroups is true but localStorageKey is not set. Expanded groups will not be persisted.'
    );
}

/**
 * Warn once per page when scroll was asked to persist without a storage key.
 */
export function warnPersistScrollWithoutKey(): void {
    if (didWarnPersistScrollWithoutKey) return;
    didWarnPersistScrollWithoutKey = true;
    console.warn(
        '[react-turbo-table] persistScroll is true but localStorageKey is not set. Scroll position will not be persisted.'
    );
}

export function rememberTableScroll(key: string, position: TableScrollPosition): void {
    rememberedScroll.set(key, position);
}

export function getRememberedTableScroll(key: string): TableScrollPosition | undefined {
    return rememberedScroll.get(key);
}

/**
 * Scroll saved beside groupings. Missing values mean there is nothing to restore.
 * Page mode reads `pageScrollY`; container mode reads `tableScrollTop`.
 */
export function getSavedTableScroll(
    saved: SavedTableState | null | undefined,
    pageMode = false,
): TableScrollPosition | null {
    if (!saved) return null;
    const left = saved.tableScrollLeft;
    const top = pageMode ? saved.pageScrollY : saved.tableScrollTop;
    const hasLeft = typeof left === 'number' && Number.isFinite(left);
    const hasTop = typeof top === 'number' && Number.isFinite(top);
    if (!hasLeft && !hasTop) return null;
    return {
        left: hasLeft ? left : 0,
        top: hasTop ? top : 0,
        page: pageMode,
    };
}

/**
 * Write scroll onto the existing localStorage object.
 * Groupings and other fields already stored under the key are kept.
 */
export function saveTableScrollToLocalStorage(key: string, position: TableScrollPosition): void {
    rememberTableScroll(key, position);
    const existing = loadTableStateFromLocalStorage(key) ?? {};
    if (position.page) {
        saveTableStateToLocalStorage(key, {
            ...existing,
            tableScrollLeft: position.left,
            pageScrollY: position.top,
        });
        return;
    }
    saveTableStateToLocalStorage(key, {
        ...existing,
        tableScrollLeft: position.left,
        tableScrollTop: position.top,
    });
}

/**
 * Copy the latest scroll onto a full-state save so that save cannot drop it.
 */
export function withPreservedTableScroll(key: string, state: SavedTableState): SavedTableState {
    const remembered = getRememberedTableScroll(key);
    const saved = loadTableStateFromLocalStorage(key);
    const pageMode = remembered?.page ?? (typeof saved?.pageScrollY === 'number' && typeof saved?.tableScrollTop !== 'number');
    const position = remembered ?? getSavedTableScroll(saved, pageMode);
    if (!position) return state;
    if (position.page) {
        return {
            ...state,
            tableScrollLeft: position.left,
            pageScrollY: position.top,
        };
    }
    return {
        ...state,
        tableScrollLeft: position.left,
        tableScrollTop: position.top,
    };
}

export function buildGroupPath(parentPath: string | undefined, groupField: unknown, value: string): string {
    const segment = `${String(groupField)}=${value}`;
    return parentPath ? `${parentPath}${GROUP_PATH_SEPARATOR}${segment}` : segment;
}

/**
 * Paths saved in localStorage. Missing or invalid data means no groups are expanded.
 */
export function getSavedExpandedGroupPaths(saved: SavedTableState | null | undefined): string[] {
    const value = saved?.expandedGroupPaths;
    if (!Array.isArray(value)) return [];
    return value.filter((path): path is string => typeof path === 'string');
}

/**
 * Saved top-level page. Missing or invalid values open on the first page.
 */
export function getSavedPage(saved: SavedTableState | null | undefined): number {
    const value = saved?.page;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return 0;
    return value;
}

/**
 * Last valid 0-based page for the current rows. Callers skip this while the host is still loading an empty array.
 */
export function clampPage(page: number, rowCount: number, pageSize: number): number {
    if (!Number.isInteger(page) || page < 0) return 0;
    if (rowCount <= 0 || pageSize <= 0) return 0;
    const lastPage = Math.max(0, Math.ceil(rowCount / pageSize) - 1);
    return Math.min(page, lastPage);
}

/**
 * Every group path in the current grouped tree, including groups hidden by collapse.
 */
export function collectGroupPaths<T>(rows: readonly BaseRow<T>[] | undefined): Set<string> {
    const paths = new Set<string>();
    if (!rows) return paths;
    const walk = (list: readonly BaseRow<T>[]) => {
        for (let i = 0; i < list.length; i++) {
            const row = list[i];
            if (row.groupedBy && row.groupPath) {
                paths.add(row.groupPath);
            }
            if (row.groupedData && row.groupedData.length > 0) {
                walk(row.groupedData);
            }
        }
    };
    walk(rows);
    return paths;
}

/**
 * Keep expanded paths that still match a group in the current tree.
 * Returned list is sorted so the saved payload stays stable.
 */
export function pruneExpandedGroupPaths(expanded: Iterable<string>, existing: ReadonlySet<string>): string[] {
    const kept: string[] = [];
    for (const path of expanded) {
        if (existing.has(path)) kept.push(path);
    }
    kept.sort();
    return kept;
}

/**
 * Returns a valid page size. If the value is not in the allowed options, logs a console error and returns the fallback.
 */
export function getValidPageSize(
    value: number | undefined,
    options: number[] = defaultPageSizeOptions,
    fallback: number = defaultPageSizeOptions[0]
): number {
    if (value == null) return fallback;
    if (options.includes(value)) return value;
    console.error(
        `[react-turbo-table] defaultPageSize ${value} is not in the table page size options [${options.join(', ')}]. Using ${fallback}.`
    );
    return fallback;
}

export function hasFields<T>(input: keyof TableField<T>, fields: TableField<T>[]): boolean {
    return !!fields?.find(field => field[input]);
}

// Helper function to convert any value to a string for grouping
function getGroupKey(value: unknown): string {
    if (value === null || value === undefined) {
        return String(value);
    }
    if (typeof value === 'object') {
        // For objects, try JSON.stringify, but handle circular references
        try {
            return JSON.stringify(value);
        } catch (e) {
            // Fallback for circular references or other issues
            return String(value);
        }
    }
    return String(value);
}

function compareSortValues(aValue: unknown, bValue: unknown, direction: SortDirection): number {
    let ret: number;
    if (aValue && bValue) {
        ret = aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
    } else {
        ret = aValue ? 1 : bValue ? -1 : 0;
    }
    return direction === 'asc' ? ret : -ret;
}

/** Compare two rows by an ordered key list. The first unequal key decides the order. */
export function compareBySortKeys<T>(a: BaseRow<T>, b: BaseRow<T>, sortKeys: readonly DefaultSort<T>[]): number {
    for (let index = 0; index < sortKeys.length; index++) {
        const key = sortKeys[index];
        const ret = compareSortValues(a[key.field as keyof BaseRow<T>], b[key.field as keyof BaseRow<T>], key.direction);
        if (ret !== 0) return ret;
    }
    return 0;
}

export function sortRowsByKeys<T>(rows: BaseRow<T>[], sortKeys: readonly DefaultSort<T>[]): BaseRow<T>[] {
    if (!sortKeys.length) return rows;
    return [...rows].sort((a, b) => compareBySortKeys(a, b, sortKeys));
}

export function groupData<T>(
    data: BaseRow<T>[], 
    field: Grouping<T>[], 
    groupingCount: number = 0,
    sortKeys?: readonly DefaultSort<T>[],
    parentPath?: string,
): BaseRow<T>[] {
    const dataByKey = data.reduce((prev, cur) => {
        const curField = cur[field[groupingCount] as keyof BaseRow<T>];
        if (curField !== null && curField !== undefined) {
            const groupKey = getGroupKey(curField);
            if (prev[groupKey]) {
                prev[groupKey].push(cur);
            } else {
                prev[groupKey] = [cur];
            }
        }
        return prev;
    }, {} as GroupingHash<T>);

    const newTableData: BaseRow<T>[] = [];
    const currentGroupField = field[groupingCount];
    // Normalize both fields for comparison - handle both string and keyof T types
    const currentGroupFieldStr = String(currentGroupField).trim();
    const applyingKeys = (sortKeys ?? []).filter((key) => String(key.field).trim() === currentGroupFieldStr);
    const leafSortKeys = sortKeys ?? [];
    
    for (const key in dataByKey) {
        if (Object.prototype.hasOwnProperty.call(dataByKey, key)) {
            const element = dataByKey[key];
            const groupPath = buildGroupPath(parentPath, currentGroupField, key);
            // Recursively group nested levels. Leaf rows in the deepest group
            // are sorted by the full key list.
            const groupedData: BaseRow<T>[] = groupingCount + 1 < field.length 
                ? groupData(element, field, groupingCount + 1, sortKeys, groupPath) 
                : sortRowsByKeys(element, leafSortKeys);

            newTableData.push({
                groupedBy: {
                    groupField: field[groupingCount],
                    value: key,
                },
                groupedData,
                groupPath,
                id: key
            } as unknown as BaseRow<T>);
        }
    }
    
    // Sort groups at this level by the sort keys that match this grouping field.
    // If none apply, keep the previous default of sorting by group size.
    
    newTableData.sort((a, b) => {
        if (a.groupedData && b.groupedData) {
            if (applyingKeys.length > 0) {
                const aValue = a.groupedBy?.value || '';
                const bValue = b.groupedBy?.value || '';
                return compareSortValues(aValue, bValue, applyingKeys[0].direction);
            }
            // Default: sort by group size
            return b.groupedData.length - a.groupedData.length;
        }
        return 0;
    });
    return newTableData;

}

export function numberWithCommas(x: number) {
    return x.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}



export const debounce = <F extends (...args: Parameters<F>) => ReturnType<F>>(
    func: F,
    waitFor: number,
) => {
    let timeout: NodeJS.Timeout;

    const debounced = (...args: Parameters<F>) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => func(...args), waitFor);
    }

    (debounced as typeof debounced & { cancel: () => void }).cancel = () => {
        clearTimeout(timeout);
    };

    return debounced as typeof debounced & { cancel: () => void };
};

export const getUniqueValues = (data: never[], key: string): FilterOption[] => {
    const values: { [key: string]: number } = {};
    for (let i = 0; i < data.length; i++) {
        const rowValue = data[i][key];
        if (values[rowValue]) {
            values[rowValue]++;
        } else {
            values[rowValue] = 1;
        }
    }
    return Object.keys(values).map(val => {
        return {
            value: val,
            count: values[val]
        }
    }).sort((a, b) => b.count - a.count);
}

/**
 * Recursively get all row IDs from a group (including nested groups)
 */
export function getAllRowIdsFromGroup<T>(groupRow: BaseRow<T>): string[] {
    const ids: string[] = [];
    
    if (groupRow.groupedData) {
        for (const row of groupRow.groupedData) {
            if (row.groupedData) {
                // This is a nested group, recurse
                ids.push(...getAllRowIdsFromGroup(row));
            } else if (row.id) {
                // This is a regular row
                ids.push(row.id);
            }
        }
    }
    
    return ids;
}

/**
 * Save table state to localStorage
 */
export function saveTableStateToLocalStorage(key: string, state: SavedTableState): void {
    try {
        localStorage.setItem(key, JSON.stringify(state));
    } catch (error) {
        console.warn('Failed to save table state to localStorage:', error);
    }
}

/**
 * Load table state from localStorage
 */
export function loadTableStateFromLocalStorage(key: string): SavedTableState | null {
    try {
        const saved = localStorage.getItem(key);
        if (saved) {
            return JSON.parse(saved) as SavedTableState;
        }
    } catch (error) {
        console.warn('Failed to load table state from localStorage:', error);
    }
    return null;
}