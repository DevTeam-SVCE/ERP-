import { User, Check, FileText } from 'lucide-react'
import { Page, Tabs, Card } from '../components/ui.jsx'
import { Live, SampleTag, ordinal, useApi } from '../live.jsx'

const Details = ({ title, rows, tag }) => (
  <Card>
    <h2>{title}{tag && <SampleTag />}</h2>
    <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '–'}</dd></div>)}</dl>
  </Card>
)

const initials = (name) => (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

// Profile, details and guardians: GET /student/profile. The admission steps
// and the document checklist have no endpoint yet and stay sample data.
export default function Admission({ tab = 'profile' }) {
  const q = useApi('/student/profile')
  const steps = (usn) => (
    <Card>
      <h2>Admission & USN<SampleTag /></h2>
      <ol className="steps">
        {['Application Submitted', 'Documents Verified', 'Admission Approved', usn ? `USN Generated ${usn}` : 'USN not issued yet'].map((step) => (
          <li key={step}><i><Check size={16} /></i>{step}</li>
        ))}
      </ol>
    </Card>
  )
  const docs = (
    <Card>
      <h2>Document Upload<SampleTag /></h2>
      <p className="muted">Documents are not connected to the backend yet. This list is an example.</p>
      {['10th Mark Card', '12th Mark Card', 'Transfer Certificate', 'Caste / Income Certificate'].map((d) => (
        <div className="list-row" key={d}><FileText size={18} /><span className="grow">{d}</span></div>
      ))}
    </Card>
  )

  return (
    <Page eyebrow="ADMISSION & PROFILE" title="Admission & Profile" icon={User}>
      <Tabs base="admission" active={tab} tabs={[['profile', 'Profile'], ['details', 'Admission Details'], ['documents', 'Documents'], ['verification', 'Verification']]} />
      <Live q={q} what="Loading profile">
        {(s) => {
          const personal = <Details title="Personal Details" rows={[['Name', s.name], ['Library ID', s.libraryId], ['USN', s.usn], ['Email', s.email], ['Phone', s.phone], ['Gender', s.gender]]} />
          const academic = <Details title="Academic Details" rows={[['Program', s.program], ['Department', s.departmentName], ['Semester', s.semester && `${ordinal(s.semester)} semester`], ['Section', s.section], ['Admission year', s.admissionYear], ['Status', s.status]]} />
          const guardians = (
            <Card>
              <h2>Parent / Guardian Details</h2>
              {s.guardians?.length ? (
                <dl>{s.guardians.map((g, i) => <div key={i}><dt>{g.relationship || 'Guardian'}{g.isPrimary ? ' (primary)' : ''}</dt><dd>{g.name || '–'}</dd></div>)}</dl>
              ) : <p className="muted">No guardian details recorded. Ask the office to add them.</p>}
            </Card>
          )
          if (tab === 'details') return <div className="stack">{steps(s.usn)}{personal}{academic}</div>
          if (tab === 'documents') return docs
          if (tab === 'verification') return <div className="stack">{steps(s.usn)}{docs}</div>
          return (
            <>
              <div className="grid profile-grid">
                <Card className="center">
                  <span className="avatar big">{initials(s.name)}</span>
                  <h2>{s.name}</h2>
                  <p>{s.department}{s.semester ? ` | ${ordinal(s.semester)} Sem` : ''}<br />{s.usn ? `USN: ${s.usn}` : `Library ID: ${s.libraryId}`}</p>
                  <span className="status ok">{s.status}</span>
                </Card>
                {personal}{guardians}
              </div>
              <div className="grid cols-2">{academic}{steps(s.usn)}</div>
            </>
          )
        }}
      </Live>
    </Page>
  )
}
