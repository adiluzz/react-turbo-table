import './App.css';
import DataTable from './components/data_table/DataTable';
import { DataTableProps } from './components/data_table/DataTable.interface';


const App = <T,>({ data, fields, selectable, onSelectionChange, localStorageKey, defaultPageSize, stickyHeader, scrollMaxHeight }: DataTableProps<T>) => {
	return (
		<div className="TurboTableApp">
			{data && (
				<DataTable<T>
					data={data}
					fields={fields}
					selectable={selectable}
					onSelectionChange={onSelectionChange}
					localStorageKey={localStorageKey}
					defaultPageSize={defaultPageSize}
					stickyHeader={stickyHeader}
					scrollMaxHeight={scrollMaxHeight}
				/>
			)}
		</div>
	);
}

export default App
