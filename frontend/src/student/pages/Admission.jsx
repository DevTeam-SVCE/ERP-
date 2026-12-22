import { User, Check, FileText } from 'lucide-react'
import { Page, Tabs, Card, Status } from '../components/ui.jsx'
import { student as s } from '../data.js'

const Details = ({ title, rows }) => (
  <Card>
    <h2>{title}</h2>
    <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </Card>
)

export default function Admission({ tab = 'profile' }) {
  const personal = <Details title="Personal Details" rows={[['Name', s.name], ['DOB', s.dob], ['Email', s.email], ['Phone', s.phone]]} />
  const parents = <Details title="Parent Details" rows={[['Father’s Name', s.father], ['Mother’s Name', s.mother], ['Phone', s.parentPhone]]} />
  const steps = (
    <Card>
      <h2>Admission & USN</h2>
      <ol className="steps">
        {['Application Submitted', 'Documents Verified', 'Admission Approved', `USN Generated ${s.usn}`].map((step) => (
          <li key={step}><i><Check size={16} /></i>{step}</li>
        ))}
      </ol>
    </Card>
  )
  const docs = (
    <Card>
      <h2>Document Upload (Checked)</h2>
      {['10th Mark Card', '12th Mark Card', 'Transfer Certificate', 'Caste / Income Certificate'].map((d) => (
        <div className="list-row" key={d}><FileText size={18} /><span className="grow">{d}</span><i className="tick"><Check size={14} /></i></div>
      ))}
    </Card>
  )

  return (
    <Page eyebrow="ADMISSION & PROFILE" title="Admission & Profile" icon={User}>
      <Tabs base="admission" active={tab} tabs={[['profile', 'Profile'], ['details', 'Admission Details'], ['documents', 'Documents'], ['verification', 'Verification']]} />
      {tab === 'details' ? <div className="stack">{steps}{personal}</div>
        : tab === 'documents' ? docs
        : tab === 'verification' ? <div className="stack">{steps}{docs}</div>
        : (
          <>
            <div className="grid profile-grid">
              <Card className="center">
                <span className="avatar big">{s.initial}</span>
                <h2>{s.name}</h2>
                <p>{s.branch} | 5th Sem<br />USN: {s.usn}</p>
                <Status value="Verified" />
              </Card>
              {personal}{parents}
            </div>
            <div className="grid cols-2">{steps}{docs}</div>
          </>
        )}
    </Page>
  )
}
