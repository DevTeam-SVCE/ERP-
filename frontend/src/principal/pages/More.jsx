import { useApp } from '../state/AppContext';
import Head from '../components/Head';
import { Icon } from '../components/ui';

const ITEMS = [
  ['Fee Details', 'fees'],
  ['Escalated Requests', 'escalations'],
  ['Approvals', 'approvals'],
  ['Institutional Reports', 'reports'],
  ['Reminders', 'reminders'],
];

export default function More() {
  const { setPage } = useApp();
  return (
    <>
      <Head title="More" subtitle="Finance, escalations, approvals, reports and reminders." />
      <div className="more-list">
        {ITEMS.map(([label, page]) => (
          <button type="button" key={page} onClick={() => setPage(page)}>
            {label} <Icon name="right" size={16} />
          </button>
        ))}
      </div>
    </>
  );
}
