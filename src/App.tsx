import './App.css';
import { forwardRef, type ReactElement, type Ref } from 'react';
import DataTable from './components/data_table/DataTable';
import { DataTableHandle, DataTableProps } from './components/data_table/DataTable.interface';


const AppInner = <T,>({ data, fields, selectable, onSelectionChange, localStorageKey, persistExpandedGroups, persistScroll, defaultPageSize, stickyHeader, scrollMaxHeight, defaultSort, onScroll, onLayoutReady }: DataTableProps<T>, ref: Ref<DataTableHandle>) => {
	return (
		<div className="TurboTableApp">
			{data && (
				<DataTable<T>
					ref={ref}
					data={data}
					fields={fields}
					selectable={selectable}
					onSelectionChange={onSelectionChange}
					localStorageKey={localStorageKey}
					persistExpandedGroups={persistExpandedGroups}
					persistScroll={persistScroll}
					defaultPageSize={defaultPageSize}
					stickyHeader={stickyHeader}
					scrollMaxHeight={scrollMaxHeight}
					defaultSort={defaultSort}
					onScroll={onScroll}
					onLayoutReady={onLayoutReady}
				/>
			)}
		</div>
	);
}

const App = forwardRef(AppInner) as <T>(
	props: DataTableProps<T> & { ref?: Ref<DataTableHandle> },
) => ReactElement | null;

export default App
