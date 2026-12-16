export type SortDirection = 'asc' | 'desc';

// Public API - users work with T directly
export interface TableField<T = object> {
    key: keyof T | string | number | symbol;
    renderComponent?: (row: T) => JSX.Element;
    headerText: string;
    sortable?: boolean;
    sorted?: SortDirection;
    groupable?: boolean;
    searchable?: boolean;
    filterable?: boolean;
    width?: number; // Optional column width in pixels. If not provided, column width will be based on content.
    /** Pin this column while the table scrolls. Omit it and the column stays in normal flow. */
    pinned?: 'left' | 'right';
}

// Public API - users provide T[] directly
export type DataTableProps<T> = {
    data: T[];
    fields: TableField<T>[];
    selectable?: boolean;
    onSelectionChange?: (selectedIds: string[]) => void;
    localStorageKey?: string; // If provided, table state will be saved to and loaded from localStorage
    /**
     * Remember which group rows are expanded across mounts.
     * Default false: every group starts collapsed, including after remount.
     * Saved only when `localStorageKey` is also set. If this is true and that key
     * is missing, a warning is logged once and expand/collapse stays in memory for this mount.
     */
    persistExpandedGroups?: boolean;
    /**
     * Remember the top-level table scroll position across mounts.
     * Default false. Saved only when `localStorageKey` is also set. If this is true
     * and that key is missing, a warning is logged once and scroll stays in memory
     * for this mount. Stored as `tableScrollLeft` and `tableScrollTop` on the same
     * localStorage object as groupings. Nested group tables do not persist scroll.
     * Window scroll is left to the page.
     */
    persistScroll?: boolean;
    /** Default rows per page. Must be one of the table page size options (e.g. 10, 25, 50, 100). If invalid, a console error is logged and the first option is used. */
    defaultPageSize?: number;
    /** Stick the header row inside the table scroll container. Off unless set. */
    stickyHeader?: boolean;
    /**
     * Max height of the table scroll container.
     * Applied only when `stickyHeader` is true or a column is pinned.
     * A number is pixels. A string is used as a CSS length.
     */
    scrollMaxHeight?: number | string;
};

// Internal types for grouping (not exported in public API)
export type GroupedRow<T> = {
    groupedBy?: {
        groupField: Grouping<T>;
        value: string;
    };
    groupedData?: BaseRow<T>[];
    /**
     * Full path for this group: `${field}=${value}` segments joined by a unit separator.
     * Present on group rows so the same value under different parents stays distinct.
     */
    groupPath?: string;
};

export type NonGroupedRow<T> = {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key in keyof T]?: any;
} & {
    id?: string;
}

// Internal type for rows with grouping support
export type BaseRow<T = Record<string, never>> = NonGroupedRow<T> & GroupedRow<T>;

export type Grouping<T> = keyof T | string | number | symbol;

export type DragHeaderStart<T> = (col: keyof T, ev: React.DragEvent<HTMLTableHeaderCellElement>) => void;
export type SortTableEvent<T> = (col: keyof T, direction: SortDirection) => void;

// Internal type for Table component (uses BaseRow for grouping support)
export type TableProps<T> = {
    data: BaseRow<T>[];
    fields: TableField<T>[];
    renderHeaders?: boolean;
    depth?: number;
    selectable?: boolean;
    selectedIds?: Set<string>;
    onRowSelectionChange?: (rowId: string, selected: boolean) => void;
    onGroupSelectionChange?: (groupRow: BaseRow<T>, selected: boolean) => void;
    onSortChange?: (field: string, direction: SortDirection | undefined) => void;
    /** When provided (by DataTable), page size is controlled and persisted in localStorage */
    pageSize?: number;
    setPageSize?: React.Dispatch<React.SetStateAction<number>>;
    /** Stick the header row. Ignored on nested group tables. */
    stickyHeader?: boolean;
    /** Scroll-container max height. Ignored on nested group tables and when pinning and sticky header are both off. */
    scrollMaxHeight?: number | string;
    /**
     * Persist the root scroll container. Ignored on nested group tables.
     * Requires `localStorageKey` to write storage. Window scroll is not stored.
     */
    persistScroll?: boolean;
    /** Storage key for the root scroll position. Ignored on nested group tables. */
    localStorageKey?: string;
}

export type GroupingHash<T> = {
    [key: string]: BaseRow<T>[];
};
