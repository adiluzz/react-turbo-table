import { Box, Checkbox, Paper } from "@mui/material";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { defaultPageSizeOptions } from "../data_table/DataTable.const";
import { BaseRow, TableField, TableProps } from "../data_table/DataTable.interface";
import Pagination from "../pagination/Pagination";
import { buildPinOffsets, hasPinnedField, PinLayout, pinnedFieldsNeedMeasure, resolveScrollMaxHeight, useMeasuredColumnWidths } from "./columnPinning";
import { usePersistTableScroll } from "./persistScroll";
import { useTableScrollApi } from "./tableScrollApi";
import GroupedTableRow from "./GroupedTableRow";
import { TableDetail, TableOverflowContainer, TableRowWrapper } from "./Table.components";
import { getTableContext } from "./Table.context";
import TableConditional from "./TableConditional";

// Create a stable key from field properties (excluding renderComponent)
const getFieldsKey = <T,>(fields: TableField<T>[]): string => {
	return fields.map(field => {
		return JSON.stringify({
			key: String(field.key),
			headerText: field.headerText,
			sortable: field.sortable,
			sorted: field.sorted,
			groupable: field.groupable,
			searchable: field.searchable,
			filterable: field.filterable,
			width: field.width,
			pinned: field.pinned,
		});
	}).join('|');
};


const Table = <T,>({ data, fields, renderHeaders, depth = 0, selectable = false, selectedIds, onRowSelectionChange, onGroupSelectionChange, onSortChange, pageSize: pageSizeProp, setPageSize: setPageSizeProp, page: pageProp, setPage: setPageProp, stickyHeader = false, scrollMaxHeight, persistScroll = false, localStorageKey, onScroll, onLayoutReady, scrollContainerRef }: TableProps<T>) => {
    const TableContext = getTableContext<T>();
    const [tableData, setTableData] = useState<BaseRow<T>[]>(data);
    const [curData, setCurData] = useState<BaseRow<T>[]>();
    const [columnsState, setColumnsState] = useState<TableField<T>[]>(fields);
    const isNestedTable = depth > 0;

    // Use refs to track latest fields and stable key
    const fieldsRef = useRef<TableField<T>[]>(fields);
    const fieldsKeyRef = useRef<string>('');
    fieldsRef.current = fields; // Always store latest
    const currentFieldsKey = getFieldsKey(fields);
    
    // Update columnsState only when structure changes
    useEffect(() => {
        if (currentFieldsKey !== fieldsKeyRef.current) {
            fieldsKeyRef.current = currentFieldsKey;
            setColumnsState(fieldsRef.current);
        }
    }, [currentFieldsKey]);
    
    // Merge latest renderComponent functions into columns
    const columns = useMemo(() => {
        return columnsState.map((col, index) => {
            const latestField = fieldsRef.current[index];
            if (latestField && String(latestField.key) === String(col.key)) {
                return {
                    ...col,
                    renderComponent: latestField.renderComponent, // Always use latest renderComponent
                };
            }
            return col;
        });
    }, [columnsState]); // Only recalculate when structure changes

    const [pageLocal, setPageLocal] = useState<number>(0);
    const page = pageProp ?? pageLocal;
    const setPage = setPageProp ?? setPageLocal;
    const [pageSizeLocal, setPageSizeLocal] = useState<number>(defaultPageSizeOptions[0]);
    const pageSize = pageSizeProp ?? pageSizeLocal;
    const setPageSize = setPageSizeProp ?? setPageSizeLocal;
    const pageSizeResetRef = useRef<number | null>(null);

    useEffect(() => {
        if (pageSizeResetRef.current === null || pageSizeResetRef.current === pageSize) {
            pageSizeResetRef.current = pageSize;
            return;
        }
        pageSizeResetRef.current = pageSize;
        // Nested pagers keep their own page. A shared page-size change still returns them to the first page.
        if (pageProp === undefined) setPageLocal(0);
    }, [pageSize, pageProp]);

    useEffect(() => {
        // An empty root table may still be waiting on the host fetch. Keep the
        // restored page until rows exist; DataTable clamps after that load.
        if (tableData.length === 0) {
            if (pageProp !== undefined) return;
            if (page > 0) setPage(0);
            return;
        }
        const lastPage = Math.max(0, Math.ceil(tableData.length / pageSize) - 1);
        if (page > lastPage) setPage(lastPage);
    }, [tableData.length, page, pageSize, setPage, pageProp]);

    const setTableDataAction = useCallback((rows: BaseRow<T>[]) => {
        setTableData(rows);
        const start = page * pageSize;
        const end = start + pageSize;
        const paginatedData = rows.slice(start, end);
        setCurData(paginatedData);
    }, [page, pageSize]);

    useEffect(() => {
        setTableDataAction(data);
    }, [data, setTableDataAction])

    // Only the root table owns the scroll container. Nested group tables keep overflow
    // visible so they reuse that scrollport — but they still get pin offsets so sticky
    // columns stay pinned while scrolling inside an expanded group.
    const internalScrollRef = useRef<HTMLDivElement>(null);
    const scrollRef = scrollContainerRef ?? internalScrollRef;
    const hasPinning = hasPinnedField(fields);
    const rootSticky = !isNestedTable && stickyHeader;
    const useScrollContainer = !isNestedTable && (hasPinning || rootSticky);
    const needsMeasure = hasPinning && pinnedFieldsNeedMeasure(fields);
    const pinCheckbox = hasPinning && selectable && fields.some((field) => field.pinned === 'left');
    const pinMeasureKey = useMemo(() => {
        if (!needsMeasure) return '';
        const fieldPart = fields.map((field) => `${String(field.key)}:${field.pinned ?? ''}:${field.width ?? ''}`).join('|');
        const rowPart = `${page}:${(curData ?? []).map((row) => String(row.id ?? '')).join(',')}`;
        return `${fieldPart}#${rowPart}`;
    }, [needsMeasure, fields, curData, page]);
    const measuredWidths = useMeasuredColumnWidths(needsMeasure, scrollRef, pinMeasureKey);
    usePersistTableScroll({
        enabled: persistScroll && !isNestedTable,
        storageKey: localStorageKey,
        containerRef: scrollRef,
        fields,
        pageScroll: !useScrollContainer,
    });
    useTableScrollApi({
        enabled: !isNestedTable,
        containerRef: scrollRef,
        fields,
        pageScroll: !useScrollContainer,
        onScroll,
        onLayoutReady,
    });
    const pinLayout = useMemo<PinLayout | undefined>(() => {
        if (!hasPinning && !rootSticky) return undefined;
        return {
            stickyHeader: rootSticky,
            pinCheckbox,
            measure: needsMeasure,
            offsets: hasPinning ? buildPinOffsets(fields, measuredWidths, pinCheckbox) : {},
        };
    }, [hasPinning, rootSticky, pinCheckbox, needsMeasure, fields, measuredWidths]);

    return <TableContext.Provider
        value={{
            tableData,
            setTableData: setTableDataAction,
            columns,
            setColumns: setColumnsState, // Use setColumnsState to update columns
            page,
            setPage,
            pageSize,
            setPageSize
        }}
    >
        <Box
            component={isNestedTable ? 'div' : Paper}
            elevation={isNestedTable ? undefined : 0}
            sx={{
                width: '100%',
                overflow: isNestedTable ? 'visible' : 'hidden',
                borderRadius: isNestedTable ? 0 : 2,
                boxShadow: 'none !important',
                backgroundColor: 'transparent',
                '&.MuiPaper-root': {
                    boxShadow: 'none !important',
                },
            }}
        >
            <TableOverflowContainer
                ref={scrollRef}
                data-turbo-scroll={isNestedTable ? undefined : "root"}
                $isNested={isNestedTable}
                sx={isNestedTable
                    ? { overflow: 'visible', width: '100%', margin: 0, padding: 0 }
                    : useScrollContainer
                        ? {
                            maxHeight: resolveScrollMaxHeight(scrollMaxHeight),
                            overflowX: 'auto',
                            overflowY: 'auto',
                        }
                        : undefined}
            >
                <TableConditional
                    renderHeaders={!!renderHeaders}
                    selectable={selectable}
                    selectedIds={selectedIds}
                    onRowSelectionChange={onRowSelectionChange}
                    onGroupSelectionChange={onGroupSelectionChange}
                    onSortChange={onSortChange}
                    pinLayout={pinLayout}
                >
                    {curData && curData.map((row) => {
                        // Format the grouped value for display
                        let displayValue = row.groupedBy?.value || '';
                        
                        // If the value is a JSON string (from object grouping), try to parse and extract a meaningful value
                        if (typeof displayValue === 'string') {
                            // Check if it's a JSON object or array
                            if ((displayValue.startsWith('{') || displayValue.startsWith('[')) && displayValue !== '[object Object]') {
                                try {
                                    const parsed = JSON.parse(displayValue);
                                    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
                                        // Try common display properties first (in order of preference)
                                        const displayProps = ['name', 'title', 'label', 'displayName', 'display', 'id', 'value', 'text', 'description'];
                                        for (const prop of displayProps) {
                                            if (parsed[prop] !== undefined && parsed[prop] !== null) {
                                                displayValue = String(parsed[prop]);
                                                break;
                                            }
                                        }
                                        
                                        // If no common property found, try to find the first meaningful string property
                                        if (displayValue === row.groupedBy?.value) {
                                            const stringProps = Object.entries(parsed).find(([, v]) => 
                                                typeof v === 'string' && v.length > 0 && v.length < 100
                                            );
                                            if (stringProps && typeof stringProps[1] === 'string') {
                                                displayValue = stringProps[1];
                                            } else {
                                                // Last resort: use the first property value that's not an object
                                                const firstProp = Object.values(parsed).find(v => 
                                                    v !== null && v !== undefined && typeof v !== 'object'
                                                );
                                                if (firstProp !== undefined) {
                                                    displayValue = String(firstProp);
                                                }
                                            }
                                        }
                                    } else if (Array.isArray(parsed) && parsed.length > 0) {
                                        // For arrays, show the first element or length
                                        displayValue = parsed.length === 1 ? String(parsed[0]) : `Array(${parsed.length})`;
                                    }
                                } catch (e) {
                                    // If parsing fails, keep the original value
                                    // This shouldn't happen, but if it does, we'll show the raw string
                                }
                            } else if (displayValue === '[object Object]') {
                                // This shouldn't happen if getGroupKey works correctly, but handle it anyway
                                displayValue = 'Object';
                            }
                        }
                        
                        return row.groupedData ? (
                            <GroupedTableRow
                                value={String(displayValue)}
                                depth={depth}
                                row={row}
                                fields={[...fields]}
                                key={row.groupPath || row.id}
                                selectable={selectable}
                                selectedIds={selectedIds}
                                onRowSelectionChange={onRowSelectionChange}
                                onGroupSelectionChange={onGroupSelectionChange}
                                pageSize={pageSize}
                                setPageSize={setPageSize}
                                pinCheckbox={pinLayout?.pinCheckbox}
                                hasPinning={hasPinning}
                            />
                        ) : (
                            <TableRowWrapper
                                key={row.id}
                                hover
                                sx={{
                                    '&:last-child td, &:last-child th': { border: 0 },
                                    '&:hover': {
                                        backgroundColor: 'action.hover',
                                    },
                                    backgroundColor: 'transparent',
                                    transition: 'background-color 0.15s ease-in-out',
                                }}
                            >
                                {selectable && (
                                    <TableDetail 
                                        key="__select" 
                                        $width={50} 
                                        $isCheckbox={true}
                                        className="checkbox-cell"
                                        $pin={pinLayout?.pinCheckbox ? 'left' : undefined}
                                        $pinOffset={pinLayout?.pinCheckbox ? 0 : undefined}
                                    >
                                        <Checkbox
                                            checked={row.id ? selectedIds?.has(row.id) || false : false}
                                            onChange={(e) => {
                                                if (row.id && onRowSelectionChange) {
                                                    onRowSelectionChange(row.id, e.target.checked);
                                                }
                                            }}
                                            onClick={(e) => e.stopPropagation()}
                                        />
                                    </TableDetail>
                                )}
                                {fields.map((field, index) => {
                                    const fieldKey = String(field.key);
                                    const pin = pinLayout?.offsets[fieldKey];
                                    const measureCell = !!pinLayout?.measure && field.width == null && !!pin;
                                    return (
                                    <TableDetail 
                                        key={fieldKey} 
                                        $width={field.width}
                                        $pin={pin?.side}
                                        $pinOffset={pin?.offset}
                                        data-col-key={measureCell ? fieldKey : undefined}
                                        sx={selectable && index === 0 ? { paddingLeft: '0 !important' } : undefined}
                                    >
                                        {field.renderComponent
                                            ? field.renderComponent(row as T)
                                            : row[field.key as never]}
                                    </TableDetail>
                                    );
                                })}
                            </TableRowWrapper>
                        );
                    })}

                </TableConditional>
            </TableOverflowContainer>
        </Box>
        <Pagination<T> />
    </TableContext.Provider >
};


export default Table;