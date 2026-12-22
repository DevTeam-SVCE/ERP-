// Request screens as portal pages (used by the HOD, Faculty and Student portals).
import { MyRequests, RequestInbox } from "./shared";
import { Toast, useToast } from "../ui/components";

export function InboxPage(props) {
  const [msg, toast] = useToast(2600);
  return <div className="ui-page-pad"><RequestInbox toast={toast} {...props} /><Toast message={msg} /></div>;
}

export function MinePage(props) {
  const [msg, toast] = useToast(2600);
  return <div className="ui-page-pad"><MyRequests toast={toast} {...props} /><Toast message={msg} /></div>;
}
