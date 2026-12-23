export type SortDirection = 'asc' | 'desc';

/** One key in an ordered default sort. Earlier keys win when values compare equal. */
export type DefaultSort<T = object> = {
    field: keyof T | string;
    direction: SortDirection;
};

/** Top-level table scroll. `page` is true when `top` is window/page Y. */
export type DataTableScrollPosition = {
    left: number;
    top: number;
    page: boolean;
};

/** Host-owned scroll controls for the top-level table. Nested group tables are not included. */
export type DataTableHandle = {
    /** The root horizontal scroll container. Nested group tables are not returned. */
    getScrollElement: () => HTMLElement | null;
    getScrollPosition: () => DataTableScrollPosition;
    /**
     * Set table X. In sticky/pin layout, `top` sets the container Y.
     * In page layout the host restores page Y with `window.scrollTo`; `top` is ignored.
     */
    setScrollPosition: (position: { left: number; top?: number }) => void;
};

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
    /**
     * If provided, table state is saved to and restored from localStorage under this key.
     * Saved fields include groupings, search, filters, selection, sort, and the top-level
     * pager (`page`, 0-based). Expanded groups persist when `persistExpandedGroups` is set.
     * Scroll persists when `persistScroll` is set. Nested group pagers stay in memory.
     * Older saves without `page` open on the first page.
     * An initial `data=[]` while the host is still loading does not clear the saved page.
     */
    localStorageKey?: string;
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
     * for this mount. Nested group tables do not persist scroll. Restore waits until
     * layout is idle. User wheel, touch, or drag cancels restore.
     * When `stickyHeader` is false and no column is pinned, the table still scrolls
     * horizontally and the page scrolls vertically. That layout stores `tableScrollLeft`
     * and `pageScrollY`. When `stickyHeader` is true or a column is pinned, the table
     * container stores `tableScrollLeft` and `tableScrollTop`.
     * If the page is short on the first layout, the saved page values stay until
     * restore can land.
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
    /**
     * Ordered sort applied on first mount when localStorage has no `sortState`.
     * A saved `sortState` wins over this list. Ungrouped rows use the full key list.
     * When grouped, groups at each level sort by the keys that match that grouping
     * field, and leaf rows inside the deepest group use the full key list.
     * A later header click switches to single-column sort. The multi-key list is
     * not written to localStorage.
     */
    defaultSort?: DefaultSort<T>[];
    /**
     * Fires when the top-level table or, in page layout, the window scrolls.
     * Nested group tables do not emit this event.
     */
    onScroll?: (position: DataTableScrollPosition) => void;
    /**
     * Fires after the current rows are rendered and expanded groups have finished opening,
     * including groups restored by `persistExpandedGroups`. Fires again if the layout grows later.
     */
    onLayoutReady?: () => void;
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
    /** When provided (by DataTable), page size is controlled by the parent table. */
    pageSize?: number;
    setPageSize?: React.Dispatch<React.SetStateAction<number>>;
    /** When provided (by DataTable), the top-level pager is controlled and can be restored. Nested tables omit this. */
    page?: number;
    setPage?: React.Dispatch<React.SetStateAction<number>>;
    /** Stick the header row. Ignored on nested group tables. */
    stickyHeader?: boolean;
    /** Scroll-container max height. Ignored on nested group tables and when pinning and sticky header are both off. */
    scrollMaxHeight?: number | string;
    /**
     * Persist the root table scroll. Ignored on nested group tables.
     * Requires `localStorageKey` to write storage.
     * Without stickyHeader and pinning, Y is the page. Otherwise Y is the table container.
     */
    persistScroll?: boolean;
    /** Storage key for the root scroll position. Ignored on nested group tables. */
    localStorageKey?: string;
    onScroll?: (position: DataTableScrollPosition) => void;
    onLayoutReady?: () => void;
    /** Root table only. Nested tables ignore this. */
    scrollContainerRef?: React.RefObject<HTMLDivElement>;
}

export type GroupingHash<T> = {
    [key: string]: BaseRow<T>[];
};
