import { Box } from "@mui/material";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ForwardedRef, type ReactElement, type Ref } from "react";
import FilterPanel from "../filter_panel/FilterPanel";
import { Filter, FilterResult } from "../filter_panel/FilterPanel.interface";
import { optionFilter, searchFilter } from "../filter_panel/Filters";
import GroupingPanel from '../grouping/GroupingPanel';
import SearchBar from "../search/SearchBar";
import Table from '../table/Table';
import { BottomPanelWrapper } from "./DataTable.components";
import DataTableContext from './DataTable.context';
import { BaseRow, DataTableHandle, DataTableProps, DefaultSort, Grouping, TableField } from './DataTable.interface';
import { readTableScrollPosition, writeTableScrollPosition } from '../table/tableScrollApi';
import { hasPinnedField } from '../table/columnPinning';
import { defaultPageSizeOptions } from './DataTable.const';
import { clampPage, collectGroupPaths, getAllRowIdsFromGroup, getRememberedTableScroll, getSavedExpandedGroupPaths, getSavedPage, getSavedTableScroll, getUniqueValues, getValidPageSize, groupData, hasFields, loadTableStateFromLocalStorage, pruneExpandedGroupPaths, rememberTableScroll, saveTableStateToLocalStorage, sortRowsByKeys, warnPersistExpandedGroupsWithoutKey, warnPersistScrollWithoutKey, withPreservedTableScroll, type SavedTableState } from './DataTable.utils';

// Create a stable reference for fields by comparing only non-function properties
// This prevents infinite loops when renderComponent functions are new references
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

const applySortMarkers = <T,>(
	source: TableField<T>[],
	singleSort: { field: string; direction: 'asc' | 'desc' } | null,
	keys: DefaultSort<T>[] | undefined,
) => {
	if (singleSort) {
		return source.map(field => {
			if (String(field.key) === singleSort.field) {
				return { ...field, sorted: singleSort.direction };
			}
			return { ...field, sorted: undefined };
		});
	}
	if (keys && keys.length > 0) {
		return source.map(field => {
			const match = keys.find((key) => String(key.field) === String(field.key));
			return { ...field, sorted: match?.direction };
		});
	}
	return source;
};


const DataTableInner = <T,>({ data, fields, selectable = false, onSelectionChange, localStorageKey, persistExpandedGroups = false, persistScroll = false, defaultPageSize, stickyHeader = false, scrollMaxHeight, defaultSort, onScroll, onLayoutReady }: DataTableProps<T>, ref: ForwardedRef<DataTableHandle>) => {
	const scrollContainerRef = useRef<HTMLDivElement>(null);
	const pageScroll = !stickyHeader && !hasPinnedField(fields);
	// Load initial state from localStorage if key is provided
	const savedState = useMemo(() => {
		if (localStorageKey) {
			return loadTableStateFromLocalStorage(localStorageKey);
		}
		return null;
	}, [localStorageKey]);

	// Initialize state from localStorage or defaults
	const [tableData, setTableData] = useState<BaseRow<T>[]>();
	const [tableGroupings, setTableGroupings] = useState<Grouping<T>[] | undefined>(
		savedState?.tableGroupings as Grouping<T>[] | undefined
	);
	const [searchTerm, setSearchTerm] = useState<string>(savedState?.searchTerm || '');
	const [filterPanelState, setFilterPanelState] = useState<Filter[]>();
	const [selectedFilters, setSelectedFilters] = useState<FilterResult[] | undefined>(
		savedState?.selectedFilters
	);
	const [selectedIds, setSelectedIds] = useState<Set<string>>(
		new Set(savedState?.selectedIds || [])
	);
	// Paths stay in memory for this mount even when persistence is off, so toggling works.
	// Only a saved list is restored when the caller opts in and a storage key exists.
	const [expandedGroupPaths, setExpandedGroupPaths] = useState<Set<string>>(() => {
		if (!persistExpandedGroups || !localStorageKey) return new Set();
		return new Set(getSavedExpandedGroupPaths(savedState));
	});
	const seededScrollKey = useRef<string | null>(null);
	if (persistScroll && localStorageKey && seededScrollKey.current !== localStorageKey) {
		seededScrollKey.current = localStorageKey;
		if (!getRememberedTableScroll(localStorageKey)) {
			const pageMode = !stickyHeader && !fields.some((field) => field.pinned === "left" || field.pinned === "right");
			const scroll = getSavedTableScroll(savedState, pageMode);
			if (scroll) rememberTableScroll(localStorageKey, scroll);
		}
	}

	const [pageSize, setPageSize] = useState<number>(() =>
		getValidPageSize(defaultPageSize, defaultPageSizeOptions, defaultPageSizeOptions[0])
	);
	const [page, setPage] = useState<number>(() => getSavedPage(savedState));
	
	// Use refs to store the latest fields and a stable key to detect actual changes
	const fieldsRef = useRef<TableField<T>[]>(fields);
	const fieldsKeyRef = useRef<string>('');
	const currentFieldsKey = getFieldsKey(fields);
	
	// Always store the latest fields (for renderComponent functions)
	fieldsRef.current = fields;
	
	// Track if the key changed (structure changed, not just function references)
	if (currentFieldsKey !== fieldsKeyRef.current) {
		fieldsKeyRef.current = currentFieldsKey;
	}
	
	const defaultSortRef = useRef<DefaultSort<T>[] | undefined>(defaultSort);
	defaultSortRef.current = defaultSort;
	const defaultSortKey = defaultSort?.map((key) => `${String(key.field)}:${key.direction}`).join('|') ?? '';

	// Store columns in state, but only update when structure changes (not when function references change)
	// Apply saved sort state on initial load. Saved sortState wins over defaultSort.
	const hasAppliedInitialSort = useRef(false);
	const initialColumns = useMemo(() => {
		if (!hasAppliedInitialSort.current) {
			hasAppliedInitialSort.current = true;
			if (savedState?.sortState) {
				return applySortMarkers(fields, savedState.sortState, undefined);
			}
			if (defaultSort && defaultSort.length > 0) {
				return applySortMarkers(fields, null, defaultSort);
			}
		}
		return fields;
	}, [savedState, fields, defaultSort]);

	const [columnsState, setColumnsState] = useState<TableField<T>[]>(initialColumns);

	// Track current sort state - use ref for preserving across structure changes, state for triggering saves
	const sortStateRef = useRef<{ field: string; direction: 'asc' | 'desc' } | null>(
		savedState?.sortState || null
	);
	const [sortState, setSortState] = useState<{ field: string; direction: 'asc' | 'desc' } | null>(
		savedState?.sortState || null
	);
	
	// Handle sort changes from Table component. A header click is always single-column.
	const handleSortChange = useCallback((field: string, direction: 'asc' | 'desc' | undefined) => {
		const newSortState = direction ? { field, direction } : null;
		sortStateRef.current = newSortState;
		setSortState(newSortState);
		
		// Update columnsState to reflect the sort change
		setColumnsState(prev => prev.map(col => {
			if (String(col.key) === field) {
				return { ...col, sorted: direction };
			}
			return { ...col, sorted: undefined };
		}));
	}, []);

	// Update columns state only when structure changes, but preserve sort state if the sorted field still exists
	useEffect(() => {
		setColumnsState(applySortMarkers(fieldsRef.current, sortStateRef.current, sortStateRef.current ? undefined : defaultSortRef.current));
	}, [currentFieldsKey, defaultSortKey]); // Only update when structure changes
	
	// Merge latest renderComponent functions into columns
	// Use useMemo to prevent creating new array on every render, but always use latest renderComponent
	// The key insight: columnsState only changes when structure changes, but we always merge latest renderComponent
	// We access fieldsRef.current inside the memo (not in deps) so it always gets the latest renderComponent
	const columns = useMemo(() => {
		// Access fieldsRef.current inside the memo to get latest renderComponent functions
		const latestFields = fieldsRef.current;
		return columnsState.map((col, index) => {
			const latestField = latestFields[index];
			if (latestField && String(latestField.key) === String(col.key)) {
				return {
					...col,
					renderComponent: latestField.renderComponent, // Always use latest renderComponent
				};
			}
			return col;
		});
	}, [columnsState]); // Only recalculate when structure changes - fieldsRef.current is accessed inside, always latest
	
	// Use fieldsRef.current directly to avoid dependency issues - it's always the latest
	const tableHasGroupableFields = useMemo(() => {
		void currentFieldsKey;
		return hasFields('groupable', fieldsRef.current);
	}, [currentFieldsKey]);
	const tableHasSearchableFields = useMemo(() => {
		void currentFieldsKey;
		return hasFields('searchable', fieldsRef.current);
	}, [currentFieldsKey]);
	const tableHasFilterableFields = useMemo(() => {
		void currentFieldsKey;
		return hasFields('filterable', fieldsRef.current);
	}, [currentFieldsKey]);

	// Convert T[] to BaseRow<T>[] internally for grouping support
	const convertToBaseRow = useCallback((data: T[]): BaseRow<T>[] => {
		return data.map((row, index) => ({
			...row,
			id: (row as { id?: string }).id || String(index),
		} as BaseRow<T>));
	}, []);

	const groupTableData = useCallback((data: BaseRow<T>[]) => {
		let tableRawData = [...data];
		const filtersData: Filter[] = [];
		// Use fieldsRef.current (always has latest) instead of columns to avoid dependency issues
		void currentFieldsKey;
		const currentColumns = fieldsRef.current;
		if (searchTerm && currentColumns) {
			tableRawData = searchFilter(tableRawData, currentColumns as TableField<unknown>[], searchTerm);
		}
		if (selectedFilters) {
			for (let i = 0; i < selectedFilters.length; i++) {
				tableRawData = optionFilter(selectedFilters[i].property, selectedFilters[i].value, tableRawData)
			}
		}
		if (tableHasFilterableFields) {
			// Use fieldsRef.current directly (always has latest) for iteration
			for (let i = 0; i < fieldsRef.current.length; i++) {
				const field = fieldsRef.current[i];
				if (field.filterable) {
					filtersData.push({
						property: field.key as string,
						values: getUniqueValues(tableRawData as never[], field.key as string)
					});
				}
			}
		}
		setFilterPanelState(filtersData);

		// Saved or clicked sort is a single column. Otherwise apply defaultSort.
		const activeSortKeys: DefaultSort<T>[] = sortState
			? [{ field: sortState.field, direction: sortState.direction }]
			: (defaultSortRef.current ?? []);
		void defaultSortKey;
		
		if (tableGroupings && tableGroupings.length > 0) {
			setTableData(groupData(tableRawData, tableGroupings, 0, activeSortKeys));
		} else {
			setTableData(sortRowsByKeys(tableRawData, activeSortKeys));
		}
	}, [searchTerm, selectedFilters, tableHasFilterableFields, tableGroupings, currentFieldsKey, sortState, defaultSortKey]);

	const getHeader = (property: string): TableField<T> | undefined => {
		return columns?.find(col => col.key === property);
	}

	useEffect(() => {
		if (persistExpandedGroups && !localStorageKey) {
			warnPersistExpandedGroupsWithoutKey();
		}
	}, [persistExpandedGroups, localStorageKey]);

	useEffect(() => {
		if (persistScroll && !localStorageKey) {
			warnPersistScrollWithoutKey();
		}
	}, [persistScroll, localStorageKey]);

	const toggleExpandedGroup = useCallback((groupPath: string) => {
		setExpandedGroupPaths(prev => {
			const next = new Set(prev);
			if (next.has(groupPath)) {
				next.delete(groupPath);
			} else {
				next.add(groupPath);
			}
			return next;
		});
	}, []);

	// Group paths include the grouping columns, so a new grouping makes every saved path meaningless.
	const groupingsIdentity = tableGroupings?.map(group => String(group)).join('\u001f') ?? '';
	const groupingsIdentityRef = useRef<string | null>(null);
	useEffect(() => {
		if (groupingsIdentityRef.current === null) {
			groupingsIdentityRef.current = groupingsIdentity;
			return;
		}
		if (groupingsIdentityRef.current === groupingsIdentity) return;
		groupingsIdentityRef.current = groupingsIdentity;
		setExpandedGroupPaths(prev => (prev.size === 0 ? prev : new Set()));
	}, [groupingsIdentity]);

	// Restore the saved page on mount. Later search, filter, sort, grouping, or page-size
	// changes go back to the first page. Compare the previous query so a Strict Mode
	// remount does not treat the restored page as a user change.
	const selectedFiltersKey = selectedFilters
		? JSON.stringify(selectedFilters.map((filter) => `${filter.property}=${filter.value}`).sort())
		: '';
	const sortStateKey = sortState ? `${sortState.field}:${sortState.direction}` : '';
	const pageResetKey = `${searchTerm}\u001f${selectedFiltersKey}\u001f${sortStateKey}\u001f${groupingsIdentity}\u001f${pageSize}`;
	const pageResetKeyRef = useRef<string | null>(null);
	useEffect(() => {
		if (pageResetKeyRef.current === null || pageResetKeyRef.current === pageResetKey) {
			pageResetKeyRef.current = pageResetKey;
			return;
		}
		pageResetKeyRef.current = pageResetKey;
		setPage(0);
	}, [pageResetKey]);

	// Host apps often mount with data=[] while a fetch is in flight. Do not clamp
	// against an empty processed list: tableData can still be [] for one render
	// after the real rows arrive. Clamp only once there are rows to page through.
	const seenHostRowsRef = useRef(data.length > 0);
	useEffect(() => {
		if (data.length > 0) {
			seenHostRowsRef.current = true;
			return;
		}
		if (seenHostRowsRef.current) setPage(0);
	}, [data.length]);

	useEffect(() => {
		if (!tableData || tableData.length === 0) return;
		const nextPage = clampPage(page, tableData.length, pageSize);
		if (nextPage !== page) setPage(nextPage);
	}, [tableData, page, pageSize]);

	const visiblePage = tableData && tableData.length > 0
		? clampPage(page, tableData.length, pageSize)
		: page;

	// Handle row selection change
	const handleRowSelectionChange = useCallback((rowId: string, selected: boolean) => {
		setSelectedIds(prev => {
			const newSet = new Set(prev);
			if (selected) {
				newSet.add(rowId);
			} else {
				newSet.delete(rowId);
			}
			return newSet;
		});
	}, []);

	// Handle group selection change (select/deselect all rows in group)
	const handleGroupSelectionChange = useCallback((groupRow: BaseRow<T>, selected: boolean) => {
		const allIds = getAllRowIdsFromGroup(groupRow);
		setSelectedIds(prev => {
			const newSet = new Set(prev);
			if (selected) {
				allIds.forEach(id => newSet.add(id));
			} else {
				allIds.forEach(id => newSet.delete(id));
			}
			return newSet;
		});
	}, []);

	// Notify parent of selection changes
	useEffect(() => {
		if (onSelectionChange) {
			onSelectionChange(Array.from(selectedIds));
		}
	}, [selectedIds, onSelectionChange]);

	// Clean up selected IDs when data changes - remove IDs that no longer exist in the data
	// Optimized: Build hash map of valid IDs, then filter selectedIds in single pass
	useEffect(() => {
		if (!selectable) return;
		
		const baseRowData = convertToBaseRow(data);
		// Build hash map of valid IDs for O(1) lookup
		const validIds = new Set<string>();
		
		// Single pass to build valid IDs hash map
		for (let i = 0; i < baseRowData.length; i++) {
			const row = baseRowData[i];
			if (row.id) {
				validIds.add(row.id);
			}
		}
		
		// Single pass to filter selected IDs using hash map lookup
		setSelectedIds(prev => {
			// If no selected IDs, return early
			if (prev.size === 0) return prev;
			
			const newSet = new Set<string>();
			prev.forEach(id => {
				if (validIds.has(id)) {
					newSet.add(id);
				}
			});
			return newSet;
		});
	}, [data, selectable, convertToBaseRow]);

	
	// Separate effect for data processing - re-run when data, fields, groupings or selected filters change
	useEffect(() => {
		const baseRowData = convertToBaseRow(data);
		groupTableData(baseRowData);
	}, [data, currentFieldsKey, groupTableData, tableGroupings, convertToBaseRow, selectedFilters]);

	// Debounced save to localStorage - only save once after all changes settle
	const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
	const prevStateRef = useRef<string>('');
	const tableDataRef = useRef(tableData);
	tableDataRef.current = tableData;
	const expandedGroupPathsRef = useRef(expandedGroupPaths);
	expandedGroupPathsRef.current = expandedGroupPaths;
	// Empty when persistence is off so toggling a group does not rewrite localStorage.
	const expandedGroupPathsKey = persistExpandedGroups
		? JSON.stringify(Array.from(expandedGroupPaths).sort())
		: '';
	
	useEffect(() => {
		if (!localStorageKey) return;

		const buildStateSignature = (expandedKey: string) => JSON.stringify({
			tableGroupings: tableGroupings ? tableGroupings.map(g => String(g)).sort().join(',') : '',
			searchTerm: searchTerm || '',
			selectedFilters: selectedFilters ? JSON.stringify(selectedFilters.sort((a, b) => a.property.localeCompare(b.property) || a.value.localeCompare(b.value))) : '',
			selectedIds: selectedIds.size > 0 ? Array.from(selectedIds).sort().join(',') : '',
			sortState: sortState ? `${sortState.field}:${sortState.direction}` : '',
			expandedGroupPaths: expandedKey,
			page: visiblePage,
		});

		// Serialize current state for comparison
		const currentStateStr = buildStateSignature(expandedGroupPathsKey);

		// Only save if state actually changed
		if (currentStateStr === prevStateRef.current) {
			return;
		}

		prevStateRef.current = currentStateStr;

		// Clear any pending save
		if (saveTimeoutRef.current) {
			clearTimeout(saveTimeoutRef.current);
		}

		// Debounce the save by 300ms to batch multiple rapid changes
		saveTimeoutRef.current = setTimeout(() => {
			let expandedKeyForSignature = expandedGroupPathsKey;
			const stateToSave: SavedTableState = {
				tableGroupings: tableGroupings ? tableGroupings.map(g => String(g)) : undefined,
				searchTerm: searchTerm || undefined,
				selectedFilters: selectedFilters || undefined,
				selectedIds: selectedIds.size > 0 ? Array.from(selectedIds) : undefined,
				sortState: sortState || undefined,
				page: visiblePage,
			};

			// Read the latest groups. Filters and search may have landed after this save was scheduled.
			// Drop paths that are no longer in the tree so the next mount does not restore them.
			// Skip pruning when the tree has no groups yet (undefined/empty data while the parent is
			// still loading) — an empty path set would otherwise wipe restored open groups.
			if (persistExpandedGroups) {
				const latestData = tableDataRef.current;
				const existingPaths = latestData ? collectGroupPaths(latestData) : null;
				const canPrune = !!existingPaths && existingPaths.size > 0;
				const pathsToSave = canPrune
					? pruneExpandedGroupPaths(expandedGroupPathsRef.current, existingPaths)
					: Array.from(expandedGroupPathsRef.current).sort();
				stateToSave.expandedGroupPaths = pathsToSave;
				expandedKeyForSignature = JSON.stringify(pathsToSave);
				if (canPrune) {
					setExpandedGroupPaths(prev => {
						let changed = false;
						prev.forEach(path => {
							if (!existingPaths.has(path)) changed = true;
						});
						if (!changed) return prev;
						const next = new Set<string>();
						prev.forEach(path => {
							if (existingPaths.has(path)) next.add(path);
						});
						return next;
					});
				}
			}

			prevStateRef.current = buildStateSignature(expandedKeyForSignature);
			saveTableStateToLocalStorage(localStorageKey, withPreservedTableScroll(localStorageKey, stateToSave));
		}, 300);

		// Cleanup timeout on unmount
		return () => {
			if (saveTimeoutRef.current) {
				clearTimeout(saveTimeoutRef.current);
			}
		};
	}, [localStorageKey, persistExpandedGroups, tableGroupings, searchTerm, selectedFilters, selectedIds, sortState, expandedGroupPathsKey, visiblePage]);

	useImperativeHandle(ref, () => ({
		getScrollElement: () => scrollContainerRef.current,
		getScrollPosition: () => {
			const container = scrollContainerRef.current;
			if (!container) return { left: 0, top: 0, page: pageScroll };
			return readTableScrollPosition(container, pageScroll);
		},
		setScrollPosition: (position) => {
			const container = scrollContainerRef.current;
			if (!container) return;
			writeTableScrollPosition(container, pageScroll, position);
		},
	}), [pageScroll]);

	return (
		<DataTableContext.Provider
			value={{
				tableData: tableData as BaseRow<unknown>[] | undefined,
				setTableData: setTableData as React.Dispatch<React.SetStateAction<BaseRow<unknown>[] | undefined>> | undefined,
				tableGroupings: tableGroupings as Grouping<unknown>[] | undefined,
				setTableGroupings: setTableGroupings as React.Dispatch<React.SetStateAction<Grouping<unknown>[] | undefined>> | undefined,
				columns: columns as TableField<unknown>[] | undefined,
				setColumns: undefined, // Columns are now derived, not state
				searchTerm,
				setSearchTerm,
				filterPanelState,
				setFilterPanelState,
				selectedFilters,
				setSelectedFilters,
				getHeader: getHeader as (property: string) => TableField<unknown> | undefined,
				expandedGroupPaths,
				toggleExpandedGroup,
			}}
		>
			{
				tableHasFilterableFields &&
				<FilterPanel />
			}
			{
				(tableHasGroupableFields || tableHasSearchableFields) &&
				<BottomPanelWrapper>
					{tableHasGroupableFields ? <GroupingPanel /> : <Box />}
					{
						tableHasSearchableFields &&
						<SearchBar
							value={searchTerm}
							onChange={(val) => {
								setSearchTerm(val);
							}}
							debounceTime={1000}
						/>
					}
				</BottomPanelWrapper>
			}
			{
				tableData && columns &&
				<Table<T>
					data={tableData}
					fields={columns}
					renderHeaders={true}
					selectable={selectable}
					selectedIds={selectedIds}
					onRowSelectionChange={selectable ? handleRowSelectionChange : undefined}
					onGroupSelectionChange={selectable ? handleGroupSelectionChange : undefined}
					onSortChange={handleSortChange}
					pageSize={pageSize}
					setPageSize={setPageSize}
					page={visiblePage}
					setPage={setPage}
					stickyHeader={stickyHeader}
					scrollMaxHeight={scrollMaxHeight}
					persistScroll={persistScroll}
					localStorageKey={localStorageKey}
					onScroll={onScroll}
					onLayoutReady={onLayoutReady}
					scrollContainerRef={scrollContainerRef}
				/>
			}
		</DataTableContext.Provider>
	);
};

const DataTable = forwardRef(DataTableInner) as <T>(
	props: DataTableProps<T> & { ref?: Ref<DataTableHandle> },
) => ReactElement | null;

export default DataTable;
