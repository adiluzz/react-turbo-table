import mockData from '../../tests/MOCK_DATA.json';
import '../App.css';
import DataTable from '../App.tsx';
import { TableField } from '../components/data_table/DataTable.interface';

type MockData = {
	id: string;
	first_name: string;
	last_name: string;
	email: string;
	gender: string;
	ip_address: string;

}

// Inner component to access context
function DataTableWithGrouping() {
	const mockTableFields: TableField<MockData>[] = [
		{ key: "id", headerText: "ID", sortable: true, pinned: "left", width: 80 },
		{ key: "first_name", headerText: "First Name", sortable: true, groupable: true, searchable: true, filterable: true, pinned: "left", width: 140 },
		{ key: "last_name", headerText: "Last Name", sortable: true, groupable: true, searchable: true, filterable: true },
		{ key: "email", headerText: "Email", sortable: true, groupable: true, width: 220 },
		{ key: "gender", headerText: "Gender", sortable: true, groupable: true, filterable: true },
		{ key: "ip_address", headerText: "IP Address", sortable: true, groupable: true, pinned: "right", width: 140 },
	];

	return (
		<DataTable
			data={mockData as unknown as MockData[]}
			fields={mockTableFields}
			selectable={true}
			localStorageKey="react-turbo-table-example"
			defaultPageSize={100}
			stickyHeader
			scrollMaxHeight={480}
			onSelectionChange={(ids) => {
				console.log('Selected IDs:', ids);
			}}
		/>
	);
}

function App() {
	return (
		<div className="App">
			<DataTableWithGrouping />
		</div>
	);
}

export default App;
