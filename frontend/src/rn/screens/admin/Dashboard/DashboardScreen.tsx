// @ts-nocheck
import React, { useMemo, useState } from 'react';
import {
  View, ScrollView, StyleSheet, Platform, TouchableOpacity, Modal, Pressable,
} from 'react-native';
import { Text, Icon } from 'react-native-paper';
import ScreenLayout from '../../../navigation/admin/ScreenLayout';
import GlobalSearch from '../../../components/GlobalSearch/GlobalSearch';
import { MiniCalendar, SchedulePopup, ScheduleFormModal } from '../../../components/calendar';
import { useMonthSchedules } from '../../../hooks/useSchedules';
import { Schedule } from '../../../services/schedule.service';
import { useDashboard } from '../../../hooks/admin/useDashboard';
import { useAuditLogs } from '../../../hooks/admin/useAuditLogs';
import { useAdminUsers } from '../../../hooks/admin/useAdminUsers';
import { useAuth } from '../../../context/admin/AuthContext';
import { useTheme } from '../../../context/admin/ThemeContext';
import {
  spacing, typography, radius, shadows,
} from '../../../theme';
import { getTodayString } from '../../../utils/dateHelpers';

const CHART_COLORS = {
  primary: 'var(--chart-1)',
  secondary: 'var(--chart-2)',
  accent: 'var(--chart-4)',
  warning: 'var(--warn)',
  muted: 'var(--accent)',
};

const DEPT_ABBR = {
  'Computer Science and Engineering': 'CSE',
  'Computer Science and Engineering - AI': 'CSE-AI',
  'Computer Science and Engineering - Data Science': 'CSE-DS',
  'Computer Science and Engineering - Cyber Security': 'CSE-CY',
  'Information Science and Engineering': 'ISE',
  'Electronics and Communication Engineering': 'ECE',
  'Civil Engineering': 'CIVIL',
  'Mechanical Engineering': 'MECH',
};

const getAbbr = (label) =>
  DEPT_ABBR[label] || label.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 6);


// Only destinations not already one tap away via the sidebar live here —
// Transfer Student, Download Data, Meetings and Settings all duplicate
// sidebar nav items, so they were dropped from this list.
const QUICK_ACTIONS = [
  {
    key: 'AddStudent', label: 'Add Student', icon: 'account-plus-outline', accent: 'blue', screen: 'AddStudent',
  },
];

const StatCard = ({
  icon, label, value, hint, accent = 'blue', onPress,
}) => {
  const { colors } = useTheme();
  const styles = getStyles(colors);
  const palette = colors.accent[accent] || colors.accent.blue;
  const wrapperProps = onPress ? { onPress, activeOpacity: 0.75 } : {};
  const Wrapper = onPress ? TouchableOpacity : View;
  return (
    <Wrapper style={styles.statCard} {...wrapperProps}>
      <View style={styles.statTopRow}>
        <View style={[styles.statIcon, { backgroundColor: palette.bg, borderColor: palette.border }]}>
          <Icon source={icon} size={20} color={palette.icon} />
        </View>
        {onPress && <Icon source="chevron-right" size={18} color={colors.textMuted} />}
      </View>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={[styles.statHint, onPress && styles.statHintLink]}>
        {onPress ? 'View' : hint}
      </Text>
    </Wrapper>
  );
};

const QuickAction = ({
  icon, label, accent, onPress,
}) => {
  const { colors } = useTheme();
  const styles = getStyles(colors);
  const palette = colors.accent[accent] || colors.accent.blue;
  return (
    <TouchableOpacity style={styles.quickAction} onPress={onPress} activeOpacity={0.75}>
      <View style={[styles.quickActionIcon, { backgroundColor: palette.bg, borderColor: palette.border }]}>
        <Icon source={icon} size={20} color={palette.icon} />
      </View>
      <Text style={styles.quickActionLabel}>{label}</Text>
    </TouchableOpacity>
  );
};

// Bar chart showing students per dept, with year breakdown as stacked tooltip
const BarChart = ({ data, deptByYear }) => {
  const { colors } = useTheme();
  const styles = getStyles(colors);
  const max = Math.max(...data.map(d => d.value), 1);
  const [hoveredIndex, setHoveredIndex] = React.useState(null);

  return (
    <View style={styles.barChart}>
      <View style={styles.barPlot}>
        {data.map((item, index) => {
          const yearData = deptByYear?.[item.label] || {};
          const yearEntries = Object.entries(yearData).sort();
          return (
            <View key={item.label} style={styles.barColumn}>
              <Text style={styles.barValue}>{item.value}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.bar, { height: `${Math.max((item.value / max) * 100, item.value ? 8 : 0)}%` }]} />
              </View>
              <View style={styles.barLabelWrap}>
                <Text style={styles.barLabel} numberOfLines={1}>{getAbbr(item.label)}</Text>
                <View
                  style={styles.tooltipTrigger}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                >
                  <Text style={styles.tooltipIcon}>▲</Text>
                  {hoveredIndex === index && (
                    <View style={styles.tooltip}>
                      <Text style={styles.tooltipDeptName}>{item.label}</Text>
                      {yearEntries.length > 0 && (
                        <View style={styles.tooltipYears}>
                          {yearEntries.map(([year, count]) => (
                            <Text key={year} style={styles.tooltipYearRow}>
                              {year}: {count} students
                            </Text>
                          ))}
                        </View>
                      )}
                      <Text style={styles.tooltipTotal}>Total: {item.value}</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const PieChart = ({ transferred, active }) => {
  const { colors } = useTheme();
  const styles = getStyles(colors);
  const total = transferred + active;
  const transferredPercent = total ? Math.round((transferred / total) * 100) : 0;
  const activePercent = 100 - transferredPercent;
  const pieStyle = Platform.OS === 'web'
    ? { background: `conic-gradient(${CHART_COLORS.accent} 0% ${transferredPercent}%, ${CHART_COLORS.secondary} ${transferredPercent}% 100%)` }
    : {};

  return (
    <View style={styles.pieWrap}>
      <View style={[styles.pie, pieStyle]}>
        <View style={styles.pieCenter}>
          <Text style={styles.pieCenterValue}>{total}</Text>
          <Text style={styles.pieCenterLabel}>Students</Text>
        </View>
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: CHART_COLORS.secondary }]} />
          <Text style={styles.legendLabel}>Active</Text>
          <Text style={styles.legendValue}>{active} ({activePercent}%)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: CHART_COLORS.accent }]} />
          <Text style={styles.legendLabel}>Transferred</Text>
          <Text style={styles.legendValue}>{transferred} ({transferredPercent}%)</Text>
        </View>
      </View>
    </View>
  );
};

const DashboardScreen = ({ navigation }) => {
  const { colors } = useTheme();
  const styles = getStyles(colors);
  const { user } = useAuth();

  // Calendar popover state
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [popupVisible, setPopupVisible] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [formDate, setFormDate] = useState<string | undefined>(undefined);

  // Fetch schedules for current month
  const currentDate = new Date();
  const { schedules: monthSchedules } = useMonthSchedules(currentDate.getFullYear(), currentDate.getMonth() + 1);

  const handleDatePress = (dateString: string) => {
    setSelectedDate(dateString);
    setCalendarVisible(false);
    setPopupVisible(true);
  };

  const handleAddNew = (date?: string) => {
    setFormDate(date || selectedDate || undefined);
    setEditingSchedule(null);
    setPopupVisible(false);
    setFormVisible(true);
  };

  const handleEdit = (schedule: Schedule) => {
    setEditingSchedule(schedule);
    setPopupVisible(false);
    setFormVisible(true);
  };

  const { data, isLoading, isError, error } = useDashboard();
  const { data: recentActivity, isLoading: loadingActivity } = useAuditLogs({ page: 1, pageSize: 5 });
  const { data: adminUsers } = useAdminUsers();
  const dashboard = data || {};
  const totalStudents = Number(dashboard.totalStudents || 0);

  const today = useMemo(() => new Date().toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }), []);

  const departmentData = useMemo(() => {
    const counts = dashboard.departmentCounts;
    if (!Array.isArray(counts) || counts.length === 0) return [];
    return counts
      .map(item => ({ label: String(item.label || 'Unassigned'), value: Number(item.value || 0) }))
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [dashboard.departmentCounts]);

  const facultyDepartmentData = useMemo(() => {
    const counts = dashboard.facultyDepartmentCounts;
    if (!Array.isArray(counts) || counts.length === 0) return [];
    return counts
      .map(item => ({ label: String(item.label || 'Unassigned'), value: Number(item.value || 0) }))
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [dashboard.facultyDepartmentCounts]);

  const staffDepartmentData = useMemo(() => {
    const counts = dashboard.staffDepartmentCounts;
    if (!Array.isArray(counts) || counts.length === 0) return [];
    return counts
      .map(item => ({ label: String(item.label || 'Unassigned'), value: Number(item.value || 0) }))
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [dashboard.staffDepartmentCounts]);

  const transferred = Number(dashboard.transferredStudents || 0);
  const transferData = useMemo(
    () => ({ transferred, active: Math.max(totalStudents - transferred, 0) }),
    [totalStudents, transferred],
  );

  const activityRows = recentActivity?.data || [];

  return (
    <ScreenLayout navigation={navigation} activeScreen="Dashboard">
      <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.statsGrid}>
          <StatCard accent="blue" icon="account-group-outline" label="Registered Students" value={isLoading ? '—' : totalStudents} hint="Current registry" />
          <StatCard
            accent="violet"
            icon="swap-horizontal"
            label="Transferred Students"
            value={isLoading ? '—' : transferData.transferred}
            onPress={() => navigation.navigate('TransferredStudents')}
          />
          <StatCard accent="teal" icon="domain" label="Departments" value={isLoading ? '—' : departmentData.length} hint="Departments represented" />
          <StatCard
            accent="amber"
            icon="shield-account-outline"
            label="Admin Users"
            value={adminUsers ? adminUsers.length : '—'}
            onPress={() => navigation.navigate('AdminUsers')}
          />
        </View>

        <View style={styles.searchRow}>
          <GlobalSearch />
        </View>

        <View style={styles.quickActionsCard}>
          <Text style={styles.sectionLabel}>Quick Actions</Text>
          <View style={styles.quickActionsRow}>
            {QUICK_ACTIONS.map((action) => (
              <QuickAction
                key={action.key}
                icon={action.icon}
                label={action.label}
                accent={action.accent}
                onPress={() => navigation.navigate(action.screen)}
              />
            ))}
          </View>
        </View>

        <View style={styles.chartGrid}>
          {/* Bar Chart */}
          <View style={styles.chartCard}>
            <View style={styles.chartHeader}>
              <View>
                <Text style={styles.chartTitle}>Student Registry</Text>
                <Text style={styles.chartSubtitle}>Students by department · hover ▲ for year breakdown</Text>
              </View>
              <Icon source="chart-bar" size={22} color={colors.textMuted} />
            </View>
            {departmentData.length
              ? <BarChart data={departmentData} deptByYear={dashboard.departmentByYear} />
              : <Text style={styles.emptyChart}>{isError ? (error?.message || 'Unable to load data.') : 'No student registry data available.'}</Text>}
          </View>

          {/* Donut Chart */}
          <View style={styles.chartCard}>
            <View style={styles.chartHeader}>
              <View>
                <Text style={styles.chartTitle}>Student Transfer</Text>
                <Text style={styles.chartSubtitle}>Active vs transferred distribution</Text>
              </View>
              <Icon source="chart-donut" size={22} color={colors.textMuted} />
            </View>
            <PieChart transferred={transferData.transferred} active={transferData.active} />
          </View>

          {/* Faculty Bar Chart */}
          <View style={styles.chartCard}>
            <View style={styles.chartHeader}>
              <View>
                <Text style={styles.chartTitle}>Faculty Registry</Text>
                <Text style={styles.chartSubtitle}>Active faculty by department</Text>
              </View>
              <Icon source="chart-bar" size={22} color={colors.textMuted} />
            </View>
            {facultyDepartmentData.length
              ? <BarChart data={facultyDepartmentData} />
              : <Text style={styles.emptyChart}>{isError ? (error?.message || 'Unable to load data.') : 'No faculty registry data available.'}</Text>}
          </View>

          {/* Non-Teaching Staff Bar Chart */}
          <View style={styles.chartCard}>
            <View style={styles.chartHeader}>
              <View>
                <Text style={styles.chartTitle}>Non-Teaching Staff</Text>
                <Text style={styles.chartSubtitle}>Active staff by department</Text>
              </View>
              <Icon source="chart-bar" size={22} color={colors.textMuted} />
            </View>
            {staffDepartmentData.length
              ? <BarChart data={staffDepartmentData} />
              : <Text style={styles.emptyChart}>{isError ? (error?.message || 'Unable to load data.') : 'No non-teaching staff data available.'}</Text>}
          </View>
        </View>
      </ScrollView>

      {/* Schedule Popup */}
      <SchedulePopup
        visible={popupVisible}
        date={selectedDate || getTodayString()}
        schedules={monthSchedules || []}
        onClose={() => setPopupVisible(false)}
        onAddNew={handleAddNew}
        onEdit={handleEdit}
        theme={colors}
      />

      {/* Schedule Form Modal */}
      <ScheduleFormModal
        visible={formVisible}
        schedule={editingSchedule || undefined}
        initialDate={formDate}
        onClose={() => {
          setFormVisible(false);
          setEditingSchedule(null);
          setFormDate(undefined);
        }}
        theme={colors}
      />
    </ScreenLayout>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xxl },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.xl,
    ...shadows.raised,
    overflow: 'visible' as any,
  },
  title: { ...typography.h1, color: colors.white },
  subtitle: { ...typography.body, color: 'var(--on-accent)', marginTop: spacing.xs },
  headerIcons: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
  },
  headerIconWrap: {
    width: 52, height: 52, borderRadius: radius.md, backgroundColor: 'var(--overlay-light)',
    alignItems: 'center', justifyContent: 'center',
  },
  profileAvatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: 'var(--overlay-light)',
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'var(--border)',
  },
  profileAvatarText: {
    ...typography.bodyBold, color: colors.white, fontSize: 15,
  },
  pageTitle: { ...typography.h3, color: colors.textPrimary, marginBottom: spacing.md },
  searchRow: { marginBottom: spacing.lg },
  calendarPopover: {
    position: 'absolute' as any,
    top: 140,
    right: spacing.xl,
    zIndex: 999,
    ...shadows.raised,
  },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.lg },
  // Same stat card as the shared .ui-stat (src/ui/ui.css): height, padding, sizes.
  statCard: {
    flexGrow: 1, flexBasis: 200, minWidth: 150, minHeight: 108, // two per row on a phone
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, paddingVertical: spacing.lg, paddingHorizontal: 20,
    ...shadows.soft,
  },
  statTopRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm,
  },
  statIcon: {
    width: 34, height: 34, borderRadius: radius.sm, borderWidth: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  statLabel: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  statValue: { fontSize: 26, lineHeight: 32, fontWeight: '600', color: colors.textPrimary, marginTop: 2 },
  statHint: { fontSize: 12, lineHeight: 16, color: colors.textMuted, marginTop: 2 },
  statHintLink: { color: 'var(--accent-text)', fontWeight: '600' },
  sectionLabel: {
    ...typography.label, color: colors.textSecondary, marginBottom: spacing.md, letterSpacing: 0.6,
  },
  quickActionsCard: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg,
    ...shadows.soft,
  },
  quickActionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  quickAction: {
    flexGrow: 1, minWidth: 140, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  quickActionIcon: {
    width: 36, height: 36, borderRadius: radius.sm, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  quickActionLabel: { ...typography.bodyBold, color: colors.textPrimary, fontSize: 13, flexShrink: 1 },
  chartGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginBottom: spacing.lg },
  chartCard: {
    flex: 1, minWidth: 360, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing.lg, minHeight: 360,
    ...shadows.soft,
  },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.lg },
  chartTitle: { ...typography.h3, color: colors.textPrimary },
  chartSubtitle: { ...typography.caption, color: colors.textSecondary, marginTop: 3 },
  barChart: { flex: 1, minHeight: 270, justifyContent: 'flex-end' },
  barPlot: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', borderBottomWidth: 1, borderBottomColor: colors.border, paddingTop: spacing.lg },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', minWidth: 38, height: '100%' },
  barValue: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.xs },
  barTrack: { width: '55%', maxWidth: 42, height: '72%', justifyContent: 'flex-end', backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, overflow: 'hidden' },
  bar: { width: '100%', backgroundColor: CHART_COLORS.primary, borderRadius: radius.sm },
  barLabelWrap: { alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  barLabel: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.sm, maxWidth: 72, textAlign: 'center' },
  tooltipTrigger: { position: 'relative', alignItems: 'center' },
  tooltipIcon: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  tooltip: { position: 'absolute', bottom: 18, backgroundColor: 'var(--accent-soft)', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, zIndex: 99, minWidth: 180, maxWidth: 240 },
  tooltipDeptName: { color: 'var(--on-accent)', fontSize: 12, fontWeight: '700', marginBottom: 4 },
  tooltipYears: { gap: 2 },
  tooltipYearRow: { color: 'var(--muted)', fontSize: 12 },
  tooltipTotal: { color: 'var(--accent-text)', fontSize: 12, fontWeight: '600', marginTop: 4, borderTopWidth: 1, borderTopColor: 'var(--accent)', paddingTop: 4 },
  pieWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.md },
  pie: { width: 190, height: 190, borderRadius: 95, alignItems: 'center', justifyContent: 'center', backgroundColor: CHART_COLORS.muted },
  pieCenter: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pieCenterValue: { ...typography.h2, color: colors.textPrimary },
  pieCenterLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  legend: { width: '100%', maxWidth: 270, marginTop: spacing.lg, gap: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
  legendDot: { width: 9, height: 9, borderRadius: 5, marginRight: spacing.sm },
  legendLabel: { ...typography.body, color: colors.textSecondary, flex: 1 },
  legendValue: { ...typography.bodyBold, color: colors.textPrimary },
  emptyChart: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.xxl },
});

// Popover styles — module-level (no theme dependency for positioning)
const adminCalPopoverStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  popover: {
    position: 'absolute' as any,
    top: 72,
    right: 16,
    shadowColor: 'var(--shadow-color)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 12,
  },
});

export default DashboardScreen;
