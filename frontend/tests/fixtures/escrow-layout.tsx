import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import AdminFinancePayoutsPage from '../../src/pages/admin/AdminFinancePayoutsPage';
import '../../src/index.css';
createRoot(document.getElementById('root')!).render(<MemoryRouter><AdminFinancePayoutsPage/></MemoryRouter>);
