import { PageHeader } from './ui';
import { useApp } from '../state/AppContext';
import { departments, INSTITUTION } from '../data';

const OPTIONS = ['All departments', ...departments.map((d) => d.short)];

// Page header wired to global state (department filter + back navigation).
export default function Head({ title, subtitle, back = false }) {
  const { deptFilter, setDeptFilter, setPage } = useApp();
  return (
    <PageHeader
      title={title}
      subtitle={subtitle}
      back={back}
      onBack={() => setPage('more')}
      deptFilter={deptFilter}
      setDeptFilter={setDeptFilter}
      deptOptions={OPTIONS}
      info={INSTITUTION}
    />
  );
}
