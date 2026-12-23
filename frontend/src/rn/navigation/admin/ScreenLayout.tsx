// @ts-nocheck
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { useTheme } from '../../context/admin/ThemeContext';
import { useAuth } from '../../context/admin/AuthContext';
import { spacing } from '../../theme';

// Title and short subtitle of each screen: the MD page layout (accent line,
// title, subtitle), drawn here once for every Admin screen.
const SCREEN_TITLES = {
  Dashboard: ['Dashboard', null],
  Registry: ['Registry', 'Students, faculty and non-teaching staff on record.'],
  MeetingManagement: ['Meetings', 'Create, schedule and follow up meetings.'],
  TransferStudent: ['Transfer Student', 'Initiate department or section transfers for registered students.'],
  Fee: ['Fee Management', 'Fee structures, demands, payments and collection.'],
  Analytics: ['Analytics', 'A read-only view across the registry, faculty, staff and meeting records.'],
  MyProfile: ['My Profile', 'Your account details.'],
  ActivityLog: ['Activity Log', 'Who changed what, and when, across the registry, transfers and meetings.'],
  AdminUsers: ['Admin Users', 'Accounts with access to the Admin portal.'],
  Settings: ['Settings', 'Academic year, departments and admin users.'],
  MySchedules: ['My Schedules', 'Your calendar, schedules and meetings.'],
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const today = () => new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Wraps every Admin screen: its page title, then its content. The menu and the
// header come from the shared layout (src/ui/AppLayout).
const ScreenLayout = ({ navigation, activeScreen, children }) => {
  const { colors } = useTheme();
  const { user } = useAuth();
  const styles = getStyles(colors);
  const [title, sub] = SCREEN_TITLES[activeScreen] || [activeScreen, null];
  const who = (user?.fullName || user?.username || 'Administrator').split(' ')[0];
  const subtitle = activeScreen === 'Dashboard' ? `${greeting()}, ${who} · ${today()}` : sub;

  return (
    <View style={styles.main}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header" aria-level={1}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <View style={styles.content}>{children}</View>
    </View>
  );
};

const getStyles = (colors) => StyleSheet.create({
  main: {
    flex: 1,
    flexDirection: 'column',
    backgroundColor: colors.background,
  },
  head: {
    marginTop: 8,
    marginBottom: 4,
    marginHorizontal: spacing.xl,
    paddingLeft: 14,
    borderLeftWidth: 3,
    borderLeftColor: 'var(--accent)',
  },
  title: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: colors.textPrimary,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  content: {
    flex: 1,
  },
});

export default ScreenLayout;
