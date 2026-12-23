// @ts-nocheck
import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Icon } from 'react-native-paper';
import * as DocumentPicker from 'expo-document-picker';
import { useQueryClient } from '@tanstack/react-query';
import CustomModal from '../Modal/CustomModal';
import CustomButton from '../Button/CustomButton';
import { IMPORT_TEMPLATES, templateCsv, importFile } from '../../services/admin/importService';
import { downloadBlob } from '../../utils/admin/downloadBlob';
import { useTheme } from '../../context/admin/ThemeContext';
import {
  spacing, typography, radius,
} from '../../theme';

// Bulk import (students or faculty) through the backend's import endpoint:
// readable codes (departmentCode ECE, section A) instead of database ids,
// CSV or Excel, every row checked first, then all rows written or none.
const LABELS = { students: 'Students', faculty: 'Faculty' };
const LIST_KEYS = { students: ['students'], faculty: ['faculty'] };

const rowErrors = (err) => {
  const list = err?.details?.errors || err?.details?.warnings;
  return Array.isArray(list) ? list : [];
};

const CsvImportModal = ({ visible, onDismiss, onComplete, kind = 'students' }) => {
  const { colors } = useTheme();
  const styles = getStyles(colors);
  const queryClient = useQueryClient();
  const tpl = IMPORT_TEMPLATES[kind];
  const label = LABELS[kind] || kind;
  const [file, setFile] = useState(null);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [check, setCheck] = useState(null);     // { rows } when the file is valid
  const [errors, setErrors] = useState([]);     // [{ row, field, message }]
  const [message, setMessage] = useState('');   // a general error
  const [done, setDone] = useState(null);       // { created }

  const reset = () => {
    setFile(null); setChecking(false); setImporting(false);
    setCheck(null); setErrors([]); setMessage(''); setDone(null);
  };
  const handleClose = () => { reset(); onDismiss(); };

  const downloadTemplate = () => downloadBlob(
    new Blob([templateCsv(kind)], { type: 'text/csv' }), `${kind}-import-template.csv`,
  );

  const runCheck = async (f) => {
    setChecking(true); setCheck(null); setErrors([]); setMessage(''); setDone(null);
    try {
      const res = await importFile(kind, f, { dryRun: true });
      const data = res?.data || {};
      if (data.errors) setErrors(data.errorList || []);
      else setCheck({ rows: data.rows });
    } catch (err) {
      setErrors(rowErrors(err));
      setMessage(err?.message || 'Could not check that file.');
    } finally {
      setChecking(false);
    }
  };

  const handlePickFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['.csv', 'text/csv', '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    const f = asset.file || new File([await (await fetch(asset.uri)).blob()], asset.name);
    setFile(f);
    runCheck(f);
  };

  const handleImport = async () => {
    setImporting(true); setMessage('');
    try {
      const res = await importFile(kind, file, { dryRun: false });
      setDone({ created: res?.data?.created ?? res?.data?.rows ?? 0 });
      LIST_KEYS[kind]?.forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'stats'] });
      onComplete?.();
    } catch (err) {
      setErrors(rowErrors(err));
      setMessage(err?.message || 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <CustomModal visible={visible} onDismiss={handleClose} title={`Import ${label} (CSV or Excel)`}>
      <Text style={styles.hint}>
        Columns: {tpl.columns.join(', ')}.{'\n'}
        Required: {tpl.required.join(', ')}.{'\n'}
        {tpl.notes}
      </Text>

      <View style={styles.buttonRow}>
        <CustomButton label="Download template" variant="text" onPress={downloadTemplate} />
        <CustomButton
          label={file ? `Change file (${file.name})` : 'Choose CSV / Excel file'}
          variant="outline"
          onPress={handlePickFile}
          disabled={checking || importing}
        />
      </View>

      {checking && <Text style={styles.progressText}>Checking the file…</Text>}

      {!!message && (
        <View style={styles.errorRow}>
          <Icon source="alert-circle-outline" size={16} color={colors.danger} />
          <Text style={styles.errorText}>{message}</Text>
        </View>
      )}

      {errors.length > 0 && (
        <View style={styles.resultsBox}>
          <Text style={styles.resultsFailedTitle}>
            Fix these {errors.length} problem(s) and choose the file again — nothing was imported:
          </Text>
          {errors.slice(0, 12).map((e, i) => (
            <Text key={`${e.row}-${e.field}-${i}`} style={styles.resultsFailedRow}>
              Row {e.row}{e.field ? ` · ${e.field}` : ''}: {e.message}
            </Text>
          ))}
          {errors.length > 12 && (
            <Text style={styles.resultsFailedRow}>…and {errors.length - 12} more</Text>
          )}
        </View>
      )}

      {check && !done && (
        <View style={styles.previewBox}>
          <Text style={styles.previewText}>{check.rows} row(s) checked — no problems. Ready to import.</Text>
        </View>
      )}

      {done && (
        <View style={styles.resultsBox}>
          <Text style={styles.resultsSuccess}>{done.created} {label.toLowerCase()} imported.</Text>
        </View>
      )}

      {check && !done && (
        <CustomButton
          label={`Import ${check.rows} ${label}`}
          onPress={handleImport}
          loading={importing}
          style={styles.importBtn}
        />
      )}

      {done && <CustomButton label="Done" onPress={handleClose} style={styles.importBtn} />}
    </CustomModal>
  );
};

const getStyles = (colors) => StyleSheet.create({
  hint: {
    ...typography.caption, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 17,
  },
  buttonRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm,
  },
  errorRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, marginBottom: spacing.sm,
  },
  errorText: { ...typography.caption, color: colors.danger, flex: 1 },
  previewBox: {
    backgroundColor: colors.primarySoft, borderRadius: radius.sm, padding: spacing.md, marginBottom: spacing.md,
  },
  previewText: { ...typography.bodyBold, color: colors.primary },
  progressText: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.md },
  resultsBox: { marginBottom: spacing.md, gap: 4 },
  resultsSuccess: { ...typography.bodyBold, color: colors.success },
  resultsFailedTitle: { ...typography.bodyBold, color: colors.danger, marginTop: spacing.sm },
  resultsFailedRow: { ...typography.caption, color: colors.textSecondary },
  importBtn: { marginTop: spacing.sm },
});

export default CsvImportModal;
