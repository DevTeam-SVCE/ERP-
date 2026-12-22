import { useApp } from '../state/AppContext';
import { BudgetModal, ConfirmModal, DepartmentModal, DetailModal, NoticeModal, RegisterModal, ReviewModal } from './Views';
import { DataRequestModal, EditProfileModal, LogoutModal, MeetingModal, ProfileModal, ReminderModal, ReportBuilderModal, ReportPreviewModal, ScheduleModal, ScheduleReportModal, ShareReportModal } from './Forms';

const REGISTRY = {
  notice: NoticeModal,
  detail: DetailModal,
  department: DepartmentModal,
  review: ReviewModal,
  budget: BudgetModal,
  register: RegisterModal,
  confirmDelete: ConfirmModal,
  confirmCancel: ConfirmModal,
  schedule: ScheduleModal,
  meeting: MeetingModal,
  reminder: ReminderModal,
  profile: ProfileModal,
  editProfile: EditProfileModal,
  logout: LogoutModal,
  reportBuilder: ReportBuilderModal,
  reportPreview: ReportPreviewModal,
  dataRequest: DataRequestModal,
  scheduleReport: ScheduleReportModal,
  shareReport: ShareReportModal,
};

// Renders the top-most modal of the stack.
export default function ModalHost() {
  const { modals } = useApp();
  if (modals.length === 0) return null;
  const { type, props } = modals[modals.length - 1];
  const Component = REGISTRY[type];
  return Component ? <Component key={modals.length + type} kind={type} {...props} /> : null;
}
