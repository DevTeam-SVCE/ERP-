import { BookOpen, FlaskConical, Trophy, Shield, BedDouble, Bus } from 'lucide-react'
import { Page, Tabs, Card, Btn, Status, go, useApp } from '../components/ui.jsx'

const facilities = [
  ['library', 'Library', 'Book resources, e-books', BookOpen],
  ['labs', 'Laboratories', 'Lab slots & equipment', FlaskConical],
  ['sports', 'Sports', 'Facilities & events', Trophy],
  ['community', 'Community Club', 'Student groups', Shield],
]

export default function Facilities({ tab = 'overview' }) {
  const { demo } = useApp()
  const selected = facilities.find(([id]) => id === tab)
  const fees = (
    <div className="grid cols-2">
      <Card className="fee-card">
        <span className="round"><BedDouble /></span>
        <div>
          <h2>Hostel Fees</h2><h3>₹80,000 / Semester</h3><Status value="Paid" />
          <p>Hostel : Girls Hostel – Block B<br />Room No : B – 214</p>
          <button className="link big-link" onClick={() => demo('Hostel receipt')}>View Receipt</button>
        </div>
      </Card>
      <Card className="fee-card">
        <span className="round"><Bus /></span>
        <div>
          <h2>Van Fees</h2><h3>₹18,000 / Semester</h3><Status value="Due" />
          <p>Route : Yelahanka – SVCE<br />Pick-up : 7:40 AM</p>
          <Btn onClick={() => demo('Pay van fees')}>Pay Now</Btn>
        </div>
      </Card>
    </div>
  )

  return (
    <Page eyebrow="FACILITIES" title="Facilities" icon={BookOpen}>
      <Tabs base="facilities" active={tab} tabs={[['overview', 'Overview'], ['library', 'Library'], ['labs', 'Labs'], ['sports', 'Sports'], ['community', 'Community'], ['hostel', 'Hostel & Van']]} />
      {tab === 'hostel' ? fees : selected ? (
        <Card>
          <h2>{selected[1]}</h2><p>{selected[2]}</p>
          <Btn onClick={() => demo(`Book ${selected[1]}`)}>{tab === 'library' ? 'Book Library Slot' : 'Request Access'}</Btn>
        </Card>
      ) : (
        <>
          <div className="grid cols-4">
            {facilities.map(([id, title, text, Icon]) => (
              <button key={id} className="card center facility" onClick={() => go(`facilities/${id}`)}>
                <Icon size={32} className="accent" /><h3>{title}</h3><span className="muted">{text}</span>
              </button>
            ))}
          </div>
          {fees}
        </>
      )}
    </Page>
  )
}
