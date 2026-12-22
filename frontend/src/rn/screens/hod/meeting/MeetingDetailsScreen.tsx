// @ts-nocheck
/**
 * HOD Portal - Meeting Details Screen
 * Displays the selected meeting and allows HOD approval actions.
 */

import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Platform, Linking } from 'react-native';
import { Icon } from 'react-native-paper';
import ScreenWrapper from '../../../layouts/hod/ScreenWrapper';
import { useMeetingById, useApproveMeeting } from '../../../hooks/useMeetings';
import { useAuth } from '../../../context/hod/AuthContext';
import { useTheme } from '../../../context/hod/ThemeContext';
import { showError } from '../../../utils/confirmDialog';
import Toast from '../../../services/hod/toast';
import { spacing, radius, shadows } from '../../../theme';
import { formatDateShort, formatDateLong, format12Hour } from '../../../utils/dateHelpers';

const STATUS_COLORS = {
  pending_availability: { bg: 'var(--warn-bg)', text: 'var(--hot)' },
  pending_approval: { bg: 'var(--warn-bg)', text: 'var(--warn)' },
  confirmed: { bg: 'var(--ok-bg)', text: 'var(--ok)' },
  rejected: { bg: 'var(--danger-bg)', text: 'var(--danger-text)' },
  in_progress: { bg: 'var(--accent-soft)', text: 'var(--accent-text)' },
  completed: { bg: 'var(--info-bg)', text: 'var(--info)' },
  cancelled: { bg: 'var(--accent-soft)', text: 'var(--muted)' },
};

const STATUS_LABELS = {
  pending_availability: 'Pending Availability',
  pending_approval: 'Pending Approval',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export default function MeetingDetailsScreen({ route, navigation }: { route: any; navigation: any }) {
  const { meetingId } = route.params;
  const { colors } = useTheme();
  const { user } = useAuth();
  const { data: meeting, isLoading, error } = useMeetingById(meetingId);
  const { mutateAsync: approveMeeting } = useApproveMeeting();

  const handleApprove = async (action: 'approve' | 'reject') => {
    try {
      await approveMeeting({ id: meetingId, action });
      Toast.show({ type: 'success', text1: `Meeting ${action === 'approve' ? 'approved' : 'rejected'} successfully` });
    } catch (error: any) {
      showError('Error', error.message || `Failed to ${action} meeting`);
    }
  };

  const handleOpenMeetingLink = () => {
    const url = meeting?.effective_meeting_url || meeting?.meeting_url;
    if (!url) return;
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url);
    }
  };

  if (isLoading) {
    return (
      <ScreenWrapper title="Meeting Details" scrollable={false}>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>Loading meeting...</Text>
        </View>
      </ScreenWrapper>
    );
  }

  if (error || !meeting) {
    return (
      <ScreenWrapper title="Meeting Details" scrollable={false}>
        <View style={styles.centerContent}>
          <Text style={[styles.errorText, { color: colors.error }]}>Unable to load meeting details</Text>
        </View>
      </ScreenWrapper>
    );
  }

  const statusColors = STATUS_COLORS[meeting.status] || { bg: 'var(--accent-soft)', text: 'var(--muted)' };
  const canApprove = meeting.status === 'pending_approval' && meeting.approvals?.some(
    (approval: any) => String(approval.approver_employee_id ?? '') === String(user?.id ?? '')
  );
  const isCreator = String(meeting.created_by_employee_id ?? meeting.created_by ?? '') === String(user?.id ?? '');
  const effectiveUrl = meeting.effective_meeting_url || meeting.meeting_url;
  const canEdit = isCreator && !['completed', 'cancelled'].includes(meeting.status);

  return (
    <ScreenWrapper title="Meeting Details" scrollable={false}>
      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <TouchableOpacity onPress={navigation.goBack} style={styles.backButton}>
            <Icon source="arrow-left" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{meeting.title}</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, ...shadows.sm }]}>
          <View style={styles.cardHeader}>
            <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
              <Text style={[styles.statusText, { color: statusColors.text }]}>{STATUS_LABELS[meeting.status] || meeting.status}</Text>
            </View>
          </View>

          <View style={styles.infoBlock}>
            <View style={styles.infoRow}>
              <Icon source={meeting.meeting_type === 'offline' ? 'map-marker' : 'video'} size={18} color={colors.textMuted} />
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>{meeting.meeting_type === 'offline' ? 'Offline meeting' : 'Online meeting'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Icon source="calendar" size={18} color={colors.textMuted} />
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>{formatDateLong(meeting.scheduled_date)}</Text>
            </View>
            {meeting.duration_minutes ? <View style={styles.infoRow}>
              <Icon source="clock-outline" size={18} color={colors.textMuted} />
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>{format12Hour(meeting.start_time)} • {meeting.duration_minutes} minutes</Text>
            </View> : <View style={styles.infoRow}><Icon source="clock-outline" size={18} color={colors.textMuted} /><Text style={[styles.infoText, { color: colors.textSecondary }]}>{format12Hour(meeting.start_time)}</Text></View>}
            {meeting.location ? (
              <View style={styles.infoRow}>
                <Icon source="map-marker" size={18} color={colors.textMuted} />
                <Text style={[styles.infoText, { color: colors.textSecondary }]}>{meeting.location}</Text>
              </View>
            ) : null}
            <View style={styles.infoRow}>
              <Icon source="account-tie" size={18} color={colors.textMuted} />
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>Created by {meeting.created_by_name || 'Creator unavailable'}</Text>
            </View>
            {meeting.meeting_type !== 'offline' && effectiveUrl ? (
              <View style={styles.infoRow}>
                <Icon source="video" size={18} color={colors.textMuted} />
                <TouchableOpacity onPress={handleOpenMeetingLink}>
                  <Text style={[styles.infoText, styles.linkText, { color: colors.primary }]}>Open meeting link</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          {meeting.description ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Description</Text>
              <Text style={[styles.description, { color: colors.textSecondary }]}>{meeting.description}</Text>
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Participants</Text>
            {meeting.participants && meeting.participants.length > 0 ? (
              meeting.participants.map((participant: any) => (
                <View key={participant.participant_id || participant.id} style={styles.participantRow}>
                  <View style={styles.participantInfo}>
                    <Text style={[styles.participantName, { color: colors.textPrimary }]}>{participant.name || participant.participant_name}</Text>
                    <Text style={[styles.participantMeta, { color: colors.textSecondary }]}>{participant.designation || 'Faculty'} • {participant.availability_status || 'pending'}</Text>
                  </View>
                </View>
              ))
            ) : (
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>No participants added yet.</Text>
            )}
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Summary</Text>
            <View style={styles.infoRow}>
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>Invited: {meeting.participants?.length || 0}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoText, { color: colors.textMuted, fontStyle: 'italic' }]}>Attendance not recorded</Text>
            </View>
          </View>

          {canEdit && (
            <TouchableOpacity
              style={[styles.editButton, { borderColor: colors.primary }]}
              onPress={() => navigation.navigate('EditMeeting', { meetingId })}
            >
              <Icon source="pencil" size={18} color={colors.primary} />
              <Text style={[styles.buttonText, { color: colors.primary }]}>Edit Meeting</Text>
            </TouchableOpacity>
          )}

          {canApprove && (
            <View style={styles.approvalSection}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Approval</Text>
              <View style={styles.approvalButtons}>
                <TouchableOpacity style={[styles.approveButton, { backgroundColor: 'var(--ok-bg)' }]} onPress={() => handleApprove('approve')}>
                  <Icon source="check" size={16} color="var(--ok)" />
                  <Text style={[styles.buttonText, { color: 'var(--ok)' }]}>Approve</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.rejectButton, { backgroundColor: 'var(--danger-bg)' }]} onPress={() => handleApprove('reject')}>
                  <Icon source="close" size={16} color="var(--danger-text)" />
                  <Text style={[styles.buttonText, { color: 'var(--danger-text)' }]}>Reject</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: spacing.md, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  backButton: { padding: 4 },
  title: { fontSize: 24, fontWeight: '700', flexShrink: 1 },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg },
  cardHeader: { marginBottom: spacing.md },
  statusBadge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  statusText: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  infoBlock: { gap: spacing.sm },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  infoText: { fontSize: 14, flexShrink: 1 },
  linkText: { textDecorationLine: 'underline', fontWeight: '600' },
  section: { marginTop: spacing.lg },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: spacing.sm },
  description: { fontSize: 14, lineHeight: 20 },
  participantRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xs },
  participantInfo: { flex: 1 },
  participantName: { fontSize: 14, fontWeight: '600' },
  participantMeta: { fontSize: 12, marginTop: 2 },
  emptyText: { fontSize: 14 },
  editButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, marginTop: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1 },
  approvalSection: { marginTop: spacing.lg },
  approvalButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  approveButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, flex: 1, paddingVertical: spacing.sm, borderRadius: radius.md },
  rejectButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, flex: 1, paddingVertical: spacing.sm, borderRadius: radius.md },
  buttonText: { fontSize: 14, fontWeight: '600' },
  centerContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  loadingText: { fontSize: 14, marginTop: spacing.sm },
  errorText: { fontSize: 14, fontWeight: '600' },
});