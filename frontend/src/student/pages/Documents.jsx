import { Files, FileText, Award, FileUser, FileBadge, Download, Clock, FilePlus, Send } from 'lucide-react'
import { useState } from 'react'
import { Page, Tabs, Card, Btn, Table, useApp } from '../components/ui.jsx'

// Only the Academic tab is in the design; the other two are placeholders.
const groups = {
  academic: [['Marks Card (1st – 5th Sem)', FileBadge], ['Study Certificate', Award], ['Bonafide Certificate', Award], ['TC / SC Certificate', FileUser]],
  certificates: [['Study Certificate', Award], ['Bonafide Certificate', Award]],
  others: [['Fee Receipts', FileText], ['Hall Ticket', FileText]],
}
const recent = [['Marks Card (5th Sem)', '15 Nov 2026, 10:24 AM'], ['Study Certificate', '10 Nov 2026, 04:15 PM'], ['Bonafide Certificate', '05 Nov 2026, 11:30 AM']]

export default function Documents({ tab = 'academic' }) {
  const { demo } = useApp()
  const [type, setType] = useState('')
  const download = (name) => (
    <button className="link" onClick={() => demo(`Download ${name}`)}><Download size={15} /> Download</button>
  )

  return (
    <Page eyebrow="DOCUMENTS & CERTIFICATES" title="Documents & Certificates" icon={Files}>
      <Tabs base="documents" active={tab} tabs={[['academic', 'Academic'], ['certificates', 'Certificates'], ['others', 'Others']]} />
      <Card className="grid cols-4">
        {(groups[tab] ?? groups.academic).map(([name, Icon]) => (
          <div className="doc" key={name}>
            <Icon size={46} strokeWidth={1.6} className="accent" />
            <h3>{name}</h3>
            <Btn variant="soft" className="wide" onClick={() => demo(`Download ${name}`)}><Download size={17} /> Download</Btn>
          </div>
        ))}
      </Card>
      <div className="grid split-docs">
        <Card>
          <h2 className="with-icon"><Clock className="accent" /> Recent Downloads</h2>
          <Table head={['Document', 'Downloaded On', 'Action']} rows={recent.map(([n, d]) => [n, d, download(n)])} />
        </Card>
        <Card>
          <h2 className="with-icon"><FilePlus className="accent" /> Request a Document</h2>
          <form onSubmit={(e) => { e.preventDefault(); demo(`Request for ${type}`); setType('') }}>
            <select value={type} onChange={(e) => setType(e.target.value)} required aria-label="Document type">
              <option value="">Select Document Type</option>
              {groups.academic.map(([n]) => <option key={n}>{n}</option>)}
            </select>
            <button className="btn primary wide"><Send size={18} /> Request Document</button>
          </form>
        </Card>
      </div>
    </Page>
  )
}
