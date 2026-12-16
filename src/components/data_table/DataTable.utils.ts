import { FilterOption, FilterResult } from "../filter_panel/FilterPanel.interface";
import { BaseRow, Grouping, GroupingHash, SortDirection, TableField } from "./DataTable.interface";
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
    /** Vertical scroll of the top-level table container. Omitted until persistScroll writes it. */
    tableScrollTop?: number;
};

/** Joins group-path segments. Unit separator so values can contain ordinary punctuation. */
export const GROUP_PATH_SEPARATOR = '\u001f';

let didWarnPersistExpandedGroupsWithoutKey = false;
let didWarnPersistScrollWithoutKey = false;

export type TableScrollPosition = {
    left: number;
    top: number;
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
 */
export function getSavedTableScroll(saved: SavedTableState | null | undefined): TableScrollPosition | null {
    if (!saved) return null;
    const left = saved.tableScrollLeft;
    const top = saved.tableScrollTop;
    const hasLeft = typeof left === 'number' && Number.isFinite(left);
    const hasTop = typeof top === 'number' && Number.isFinite(top);
    if (!hasLeft && !hasTop) return null;
    return {
        left: hasLeft ? left : 0,
        top: hasTop ? top : 0,
    };
}

/**
 * Write scroll onto the existing localStorage object.
 * Groupings and other fields already stored under the key are kept.
 */
export function saveTableScrollToLocalStorage(key: string, position: TableScrollPosition): void {
    rememberTableScroll(key, position);
    const existing = loadTableStateFromLocalStorage(key) ?? {};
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
    const position = getRememberedTableScroll(key) ?? getSavedTableScroll(loadTableStateFromLocalStorage(key));
    if (!position) return state;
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

export function groupData<T>(
    data: BaseRow<T>[], 
    field: Grouping<T>[], 
    groupingCount: number = 0,
    sortField?: keyof T | string,
    sortDirection?: 'asc' | 'desc',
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
    const sortFieldStr = sortField ? String(sortField).trim() : '';
    const isSortingByGroupField = sortFieldStr && sortFieldStr === currentGroupFieldStr;
    
    for (const key in dataByKey) {
        if (Object.prototype.hasOwnProperty.call(dataByKey, key)) {
            const element = dataByKey[key];
            const groupPath = buildGroupPath(parentPath, currentGroupField, key);
            // Recursively group nested levels - this will also sort nested groups
            // The recursive call will sort at the nested level if sortField matches that level's grouping field
            const groupedData: BaseRow<T>[] = groupingCount + 1 < field.length 
                ? groupData(element, field, groupingCount + 1, sortField, sortDirection, groupPath) 
                : element;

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
    
    // Sort groups at this level: if sorting by the current grouped field, sort by group value
    // Otherwise, sort by group size (default behavior)
    // Note: Nested groups are already sorted by the recursive call above
    
    newTableData.sort((a, b) => {
        if (a.groupedData && b.groupedData) {
            if (isSortingByGroupField && sortDirection) {
                // Sort by group value when sorting by this grouping field
                const aValue = a.groupedBy?.value || '';
                const bValue = b.groupedBy?.value || '';
                let ret: number;
                if (aValue < bValue) {
                    ret = -1;
                } else if (aValue > bValue) {
                    ret = 1;
                } else {
                    ret = 0;
                }
                return sortDirection === 'asc' ? ret : -ret;
            } else {
                // Default: sort by group size
                return b.groupedData.length - a.groupedData.length;
            }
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