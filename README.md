# React Turbo Table

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A fast, feature-rich React table component with grouping, sorting, filtering, pagination, optional pinned columns, and an optional sticky header. Built with Material UI for a beautiful, modern interface.

This table is fast, has grouping abilities and can work with up to 10 million rows with grouping.


## Installation

Install the package with a single command. All required dependencies will be installed automatically:

```console
npm install react-turbo-table
```

**Note:** The following dependencies are automatically installed:
- `react` (>=16.8.0)
- `react-dom` (>=16.8.0)
- `@mui/material` (^5.0.0)
- `@mui/icons-material` (^5.0.0)
- `@emotion/react` (^11.0.0)
- `@emotion/styled` (^11.0.0)

## Setup

No additional installation steps needed. All dependencies are installed automatically.

### Step 2: Wrap Your App with ThemeProvider

**Important**: This component requires Material UI's `ThemeProvider`. Make sure to wrap your app with it:

```typescript
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';

const theme = createTheme();

function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* Your app content */}
    </ThemeProvider>
  );
}
```

## Import Options

You can import the component in several ways:

```typescript
// Option 1: Named import (Recommended)
import { DataTable, TableField } from 'react-turbo-table';

// Option 2: Named import (TurboTable alias)
import { TurboTable, TableField } from 'react-turbo-table';

// Option 3: Default import
import DataTable, { TableField } from 'react-turbo-table';
```

## Basic Usage Example

```typescript
import { useCallback, useEffect, useState } from 'react';
import { DataTable, TableField } from 'react-turbo-table';
import './App.css';

interface User {
    id: string;
    name: string;
    username: string;
    email: string;
}

function App() {
    const [users, setUsers] = useState<User[]>();
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    const tableFields: TableField<User>[] = [
        { key: "id", headerText: "ID", sortable: true, groupable: true },
        { key: "name", headerText: "Name", sortable: true, groupable: true },
        { key: "username", headerText: "Username", sortable: true, groupable: true },
        {
            renderComponent: (row: User) => {
                // ✅ Full type safety - TypeScript knows all properties exist
                return (
                    <div>Name: {row.name}. Username: {row.username}</div>
                );
            },
            headerText: "Custom",
            key: "custom",
        },
    ];

    const fetchUserData = useCallback(async () => {
        const res = await fetch("https://jsonplaceholder.typicode.com/users");
        const users: User[] = await res.json();
        setUsers(users);
    }, []);

    useEffect(() => {
        fetchUserData();
    }, [fetchUserData]);

    return (
        <div className="App">
            {users && (
                <DataTable
                    data={users}
                    fields={tableFields}
                    selectable={true}
                    onSelectionChange={(ids) => {
                        setSelectedIds(ids);
                        console.log('Selected IDs:', ids);
                    }}
                />
            )}
            {selectedIds.length > 0 && (
                <p>Selected {selectedIds.length} row(s)</p>
            )}
        </div>
    );
}

export default App;
```

## TypeScript Type Safety

The component provides full TypeScript type safety. When you use `renderComponent`, you get the exact type `T` you provided:

```typescript
import { useState } from 'react';
import { DataTable, TableField } from 'react-turbo-table';

interface Product {
    id: number;
    name: string;
    price: number;
    category: string;
}

const fields: TableField<Product>[] = [
    {
        key: 'name',
        headerText: 'Product Name',
        sortable: true,
        width: 200, // Fixed width in pixels
        renderComponent: (row: Product) => {
            // ✅ TypeScript knows row.name, row.price, etc. all exist
            return <span>{row.name} - ${row.price}</span>;
        }
    },
    {
        key: 'category',
        headerText: 'Category',
        filterable: true,
        // No width specified - column will size to content
    },
    {
        key: 'price',
        headerText: 'Price',
        sortable: true,
        width: 150, // Fixed width in pixels
    },
];

function ProductTable() {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    
    const products: Product[] = [
        { id: 1, name: 'Laptop', price: 999, category: 'Electronics' },
        { id: 2, name: 'Desk', price: 299, category: 'Furniture' },
    ];

    return (
        <>
            <DataTable
                data={products}
                fields={fields}
                selectable={true}
                onSelectionChange={(ids) => setSelectedIds(ids)}
            />
            {selectedIds.length > 0 && (
                <p>Selected {selectedIds.length} product(s)</p>
            )}
        </>
    );
}
```

There are more examples in the src/examples directory.


## Props

This table currently has 13 props:

1. <code>data</code> - your data.
2. <code>fields</code> - your fields. This where most of the configuration is made.
3. <code>selectable</code> - `boolean` (optional) - Enables row selection. When `true`, adds a checkbox column as the first column.
4. <code>onSelectionChange</code> - `(selectedIds: string[]) => void` (optional) - Callback function that is called whenever the selection changes. Receives an array of selected row IDs.
5. <code>localStorageKey</code> - `string` (optional) - If provided, table state (groupings, search, filters, selection, sort, the top-level pager, expanded groups when `persistExpandedGroups` is set, and scroll when `persistScroll` is set) is saved to and restored from localStorage under this key. A saved `sortState` wins over `defaultSort`. The pager is stored as `page`, a 0-based index that matches internal page state. Older saves without `page` open on the first page. Mounting with `data=[]` while rows are still loading keeps the saved page. After rows arrive, a saved page past the last page clamps to the last valid page. Changing search, filters, sort, groupings, or page size returns to the first page and saves that reset. Nested group tables keep their own pager in memory for the mount; only the top-level pager is persisted. Host apps do not restore the page themselves.
6. <code>persistExpandedGroups</code> - `boolean` (optional, default `false`) - Remembers which group rows are expanded. Off unless set, so every group still starts collapsed on each mount. Persists only when `localStorageKey` is also set. If the flag is true and that key is missing, the table warns once and keeps expand/collapse in memory for the mount. Stored as `expandedGroupPaths` on the same localStorage object. A path is `field=value` segments joined by a unit separator, so the same value under different parents stays distinct. Older saves without this field stay fully collapsed. Changing the grouping columns clears the saved paths.
7. <code>persistScroll</code> - `boolean` (optional, default `false`) - Remembers the top-level table scroll across mounts. Off unless set. Persists only when `localStorageKey` is also set. If the flag is true and that key is missing, the table warns once and keeps scroll in memory for the mount. Nested group tables are not stored. Restore waits until layout is idle, then clamps to the current max. User wheel, touch, or drag cancels restore. When `stickyHeader` is `false` and no column is pinned, the table still scrolls horizontally and the page scrolls vertically: the saved values are `tableScrollLeft` and `pageScrollY`. When `stickyHeader` is `true` or a column is pinned, the table container stores `tableScrollLeft` and `tableScrollTop`.
8. <code>defaultPageSize</code> - `number` (optional) - Default rows per page. Must be one of the table page size options (10, 25, 50, 100). If the value is not in this list, a console error is logged and the first option (10) is used; the table still renders.
9. <code>stickyHeader</code> - `boolean` (optional, default `false`) - Keeps the header row visible while the table body scrolls inside the table. Off unless you set it.
10. <code>scrollMaxHeight</code> - `number | string` (optional) - Max height of that scroll container. A number is pixels (`480` → `480px`). A string is used as CSS (`"50vh"`, `"calc(100vh - 240px)"`). Applied only when `stickyHeader` is `true` or a column is pinned. If you omit it in that mode, the table uses `calc(100vh - 240px)`.
11. <code>defaultSort</code> - `{ field, direction }[]` (optional) - Ordered sort applied on first mount when localStorage has no `sortState`. A saved `sortState` wins. Ungrouped rows use the full key list. When grouped, groups at each level sort by the keys that match that grouping field, and leaf rows inside the deepest group use the full key list. A later header click switches to single-column sort. The multi-key list is not written to localStorage.
12. <code>onScroll</code> - `(position: { left, top, page }) => void` (optional) - Fires when the top-level table scrolls. In page layout, `left` is table X, `top` is window/page Y, and `page` is `true`. Nested group tables do not emit this event.
13. <code>onLayoutReady</code> - `() => void` (optional) - Fires after the current rows are rendered and expanded groups have finished opening, including groups restored by `persistExpandedGroups`. Fires again if the layout grows later.

### Row Selection

When `selectable` is set to `true`, the table will display a checkbox column as the first column. Users can:

- Select individual rows by clicking their checkboxes
- Select all rows using the checkbox in the header
- Select entire groups (when grouping is enabled) - selecting a group row will select all rows within that group, including nested groups

**Example with Selection:**

```typescript
import { useState } from 'react';
import { DataTable, TableField } from 'react-turbo-table';

interface User {
    id: string;
    name: string;
    email: string;
}

function App() {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    
    const fields: TableField<User>[] = [
        { key: 'id', headerText: 'ID' },
        { key: 'name', headerText: 'Name' },
        { key: 'email', headerText: 'Email' },
    ];

    const users: User[] = [
        { id: '1', name: 'John Doe', email: 'john@example.com' },
        { id: '2', name: 'Jane Smith', email: 'jane@example.com' },
    ];

    return (
        <div>
            <DataTable
                data={users}
                fields={fields}
                selectable={true}
                onSelectionChange={(ids) => {
                    setSelectedIds(ids);
                    console.log('Selected IDs:', ids);
                }}
            />
            <p>Selected: {selectedIds.length} rows</p>
        </div>
    );
}
```

**Important Notes:**
- Each row must have a unique `id` property. If your data doesn't have an `id`, the component will automatically generate one based on the row index.
- When a grouped row is selected, all rows within that group (including nested groups) are automatically selected.
- The `onSelectionChange` callback receives an array of all selected row IDs, regardless of whether they were selected individually or as part of a group.

### Fields parameters

- <code>key</code> - `keyof T | string | number | symbol` - A unique key for this column. Can be a property of your data type or a custom string.
- <code>headerText</code> - `string` - The text shown in the table header.
- <code>sortable</code> - `boolean` (optional) - Indicates if this column can be sorted. Click the header to sort.
- <code>groupable</code> - `boolean` (optional) - Indicates if this column can be grouped. Drag the header to the grouping area to group by this column.
- <code>searchable</code> - `boolean` (optional) - Indicates if this column can be searched using the search bar.
- <code>filterable</code> - `boolean` (optional) - Indicates if this column can be filtered using the filter panel.
- <code>renderComponent</code> - `(row: T) => JSX.Element` (optional) - A function that receives the row data (type `T`) and returns a React element. Provides full TypeScript type safety. If not provided, the value of `row[key]` will be displayed.
- <code>width</code> - `number` (optional) - Column width in pixels. If not provided, the column width will be automatically determined based on its content. When the column is pinned, this value is used for its sticky offset.
- <code>pinned</code> - `'left' | 'right'` (optional) - Pins the column to that edge while the table scrolls. Omit it and the column stays in normal flow.
- <code>sorted</code> - `'asc' | 'desc'` (optional, internal) - Current sort direction. Managed internally by the component.

### Scroll API

The host app can read and restore scroll itself. `persistScroll` is optional and stays off unless set.

Pass a ref to `DataTable` to get the top-level scroll handle. Nested group tables are not returned.

```typescript
import { useRef } from 'react';
import { DataTable, DataTableHandle, TableField } from 'react-turbo-table';

function ShiftsTable({ shifts }: { shifts: Shift[] }) {
    const tableRef = useRef<DataTableHandle>(null);

    return (
        <DataTable
            ref={tableRef}
            data={shifts}
            fields={fields}
            persistExpandedGroups
            onLayoutReady={() => {
                const savedX = Number(sessionStorage.getItem('shifts-x') || 0);
                const savedY = Number(sessionStorage.getItem('shifts-y') || 0);
                tableRef.current?.setScrollPosition({ left: savedX });
                window.scrollTo(0, savedY);
            }}
            onScroll={({ left, top }) => {
                sessionStorage.setItem('shifts-x', String(left));
                sessionStorage.setItem('shifts-y', String(top));
            }}
        />
    );
}
```

Handle methods:

- <code>getScrollElement()</code> - the root horizontal scroll container. Its `scrollLeft` is table X.
- <code>getScrollPosition()</code> - `{ left, top, page }`. In page layout, `top` is `window.scrollY` and `page` is `true`. In sticky/pin layout, `top` is the container Y and `page` is `false`.
- <code>setScrollPosition({ left, top? })</code> - sets table X. In sticky/pin layout, `top` sets the container Y. In page layout the host restores page Y with `window.scrollTo`.

`onLayoutReady` is the signal to restore after Back or reload, once grouped rows and restored expanded groups are in the DOM.

### Persist page

When `localStorageKey` is set, the top-level pager is saved on the same localStorage object as `page` (0-based) and restored on the next mount. No extra flag is required. Older saves without `page` open on the first page. Host apps may mount with `data=[]` while a fetch is in flight; that empty array does not clamp or overwrite the saved page. After rows arrive, the table restores the saved page and clamps only if that loaded length cannot support it. If the host later replaces a loaded dataset with an empty result, the pager returns to the first page. Search, filters, sort, groupings, and page size still return the pager to the first page, and that reset is saved. Nested group tables paginate on their own and keep that page in memory for the mount. `DataTableHandle` stays scroll-only; host apps do not restore the page themselves.

### Persist scroll

Set `persistScroll` with a `localStorageKey` to restore the last scroll position after remount. Nested group tables do not persist scroll. Host apps that restore scroll themselves can leave `persistScroll` off and use the scroll API above.

**Page layout** (no `stickyHeader`, no `pinned` columns). The table still scrolls horizontally. Vertical scroll is the window or page. Both positions restore on remount. If the page is still short on the first layout, restore keeps the saved `tableScrollLeft` and `pageScrollY` and applies them after the page grows. A clamped Y or a remount X of 0 is not written over those saved values.

```typescript
import { DataTable, TableField } from 'react-turbo-table';

interface Shift {
    id: string;
    storeNumber: string;
    city: string;
    state: string;
}

const fields: TableField<Shift>[] = [
    { key: 'storeNumber', headerText: 'Store', sortable: true, width: 120 },
    { key: 'city', headerText: 'City', sortable: true, groupable: true, width: 160 },
    { key: 'state', headerText: 'State', sortable: true, groupable: true, width: 120 },
];

export function ShiftsTable({ shifts }: { shifts: Shift[] }) {
    return (
        <DataTable
            data={shifts}
            fields={fields}
            localStorageKey="shifts-table"
            persistScroll
        />
    );
}
```

**Inner scroller** (`stickyHeader` and/or a `pinned` column). The table body scrolls inside one container on both axes. `persistScroll` stores that container's X and Y, not window scroll.

```typescript
<DataTable
    data={shifts}
    fields={fields}
    localStorageKey="shifts-table"
    persistScroll
    stickyHeader
    scrollMaxHeight={480}
/>
```

### Default sort

`defaultSort` is an ordered list of `{ field, direction }`. Earlier keys win when values compare equal. It runs on first mount only when localStorage has no `sortState`. If that key already has a saved `sortState`, the saved single-column sort is used instead. `defaultSort` itself is not written back as a multi-key list.

```typescript
import { DataTable, DefaultSort, TableField } from 'react-turbo-table';

interface Shift {
    id: string;
    storeNumber: string;
    city: string;
    state: string;
}

const fields: TableField<Shift>[] = [
    { key: 'city', headerText: 'City', sortable: true, groupable: true },
    { key: 'state', headerText: 'State', sortable: true, groupable: true },
    { key: 'storeNumber', headerText: 'Store', sortable: true },
];

const defaultSort: DefaultSort<Shift>[] = [
    { field: 'city', direction: 'asc' },
    { field: 'state', direction: 'asc' },
    { field: 'storeNumber', direction: 'asc' },
];

export function ShiftsTable({ shifts }: { shifts: Shift[] }) {
    return (
        <DataTable
            data={shifts}
            fields={fields}
            defaultSort={defaultSort}
        />
    );
}
```

Ungrouped rows sort by city, then state, then store number.

When the table is grouped by city, city groups follow the `city` key, and rows inside an open city group follow the full key list (city, then state, then store number). A grouping field that is not in `defaultSort` keeps the usual group-size order.

A header click replaces the multi-key default with the same single-column sort as today. That click is what gets saved as `sortState` when `localStorageKey` is set.

### Pinned columns and sticky header

Both features are off unless you opt in. Existing tables that do not set `pinned`, `stickyHeader`, or `scrollMaxHeight` keep the current layout and scroll with the page.

When `stickyHeader` is `true`, or any column has `pinned`, the table body scrolls inside one container on both axes. The container's max height comes from `scrollMaxHeight`.

```typescript
import { DataTable, TableField } from 'react-turbo-table';

interface User {
    id: string;
    name: string;
    email: string;
    role: string;
}

const fields: TableField<User>[] = [
    { key: 'name', headerText: 'Name', pinned: 'left', width: 180 },
    { key: 'email', headerText: 'Email', width: 260 },
    { key: 'role', headerText: 'Role' }, // content-sized; width is measured
    { key: 'id', headerText: 'ID', pinned: 'right', width: 120 },
];

export function UserTable({ users }: { users: User[] }) {
    return (
        <DataTable
            data={users}
            fields={fields}
            selectable
            stickyHeader
            scrollMaxHeight={480}
        />
    );
}
```

**How pinning works**

- Left-pinned columns stick to the left edge, in field order. Right-pinned columns stick to the right edge, in field order. The last right-pinned field sits on the right edge.
- Set `width` when you want a fixed column. If you omit `width`, the table measures the header and body cells and uses that width for the sticky offset. Widths are cached and recomputed when the fields, the current page, or the container width change.
- With `selectable` and at least one left-pinned column, the checkbox column is also pinned at the far left (50px). A right pin alone does not pin the checkbox.
- Pinned body cells stay opaque so scrolling cells do not show through. Pinned header cells stick vertically and horizontally. Other header cells stick to the top only when `stickyHeader` is `true`.
- Grouped tables use one scroll container on the root table only (no second scrollbar in nested groups). Pinned columns keep their sticky offsets in nested group tables, so they stay visible while you scroll an expanded group. Group rows stay full width. The group label sticks horizontally only when no column is pinned; with a pinned column it scrolls with the row.

Sorting, filtering, grouping, selection, pagination, and the `localStorage` payload are unchanged.

## Troubleshooting

### Error: "Cannot read properties of undefined (reading 'ReactCurrentDispatcher')"

This error occurs when React is not properly available. Make sure:

1. **React is installed** in your project:
   ```console
   npm install react react-dom
   ```

2. **React is not bundled** - The package expects React to be provided by your application, not bundled internally.

3. **Check React version compatibility** - The package supports React >=16.8.0, including React 19.

4. **Verify Material UI is installed**:
   ```console
   npm install @mui/material @mui/icons-material @emotion/react @emotion/styled
   ```

### Import Errors

If you get import errors, make sure you're using one of the supported import styles:

```typescript
// ✅ Correct - Default import
import DataTable, { TableField } from 'react-turbo-table';

// ✅ Correct - Named import
import { DataTable, TableField } from 'react-turbo-table';

// ✅ Correct - TurboTable alias
import { TurboTable, TableField } from 'react-turbo-table';
```

### TypeScript Type Errors

If you're getting type errors with `renderComponent`, make sure you're using the type `T` directly:

```typescript
// ✅ Correct - Full type safety
renderComponent: (row: User) => {
    return <span>{row.name}</span>; // TypeScript knows 'name' exists
}

// ❌ Incorrect - Don't use 'any'
renderComponent: (row: any) => {
    return <span>{row.name}</span>; // Loses type safety
}
```

## Complete Example

Here's a complete working example:

```typescript
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { DataTable, TableField } from 'react-turbo-table';
import { useState } from 'react';

interface User {
    id: string;
    name: string;
    email: string;
}

const theme = createTheme();

function App() {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    
    const users: User[] = [
        { id: '1', name: 'John Doe', email: 'john@example.com' },
        { id: '2', name: 'Jane Smith', email: 'jane@example.com' },
    ];

    const fields: TableField<User>[] = [
        { key: 'id', headerText: 'ID', sortable: true },
        { key: 'name', headerText: 'Name', sortable: true, groupable: true },
        { key: 'email', headerText: 'Email', sortable: true },
    ];

    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <DataTable
                data={users}
                fields={fields}
                selectable={true}
                onSelectionChange={(ids) => setSelectedIds(ids)}
            />
            {selectedIds.length > 0 && (
                <p>Selected {selectedIds.length} row(s)</p>
            )}
        </ThemeProvider>
    );
}

export default App;
```

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.