import './App.css';
import DataTable from './components/data_table/DataTable';
import { DataTableProps } from './components/data_table/DataTable.interface';


const App = <T,>({ data, fields, selectable, onSelectionChange, localStorageKey, persistExpandedGroups, persistScroll, defaultPageSize, stickyHeader, scrollMaxHeight, defaultSort }: DataTableProps<T>) => {
	return (
		<div className="TurboTableApp">
			{data && (
				<DataTable<T>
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
				/>
			)}
		</div>
	);
}

export default App
