import { PageHeader } from './ui';
import { useApp } from '../state/AppContext';
import { useApi } from '../../api/live';

// Page header wired to global state (department filter + back navigation).
// Department codes and the academic year come from GET /principal/departments.
export default function Head({ title, subtitle, back = false }) {
  const { deptFilter, setDeptFilter, setPage } = useApp();
  const q = useApi('/principal/departments', undefined, { maxAge: 60000 });
  const options = ['All departments', ...(q.data?.departments || []).map((d) => d.code)];
  const info = {
    dateLabel: new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    year: q.data ? `AY ${q.data.academicYear}` : '',
  };
  return (
    <PageHeader
      title={title}
      subtitle={subtitle}
      back={back}
      onBack={() => setPage('more')}
      deptFilter={deptFilter}
      setDeptFilter={setDeptFilter}
      deptOptions={options}
      info={info}
    />
  );
}
