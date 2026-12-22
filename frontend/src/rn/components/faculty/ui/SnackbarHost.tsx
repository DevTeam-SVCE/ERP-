import React, { useCallback, useEffect, useState } from 'react';
import { Snackbar } from 'react-native-paper';
import { Text } from 'react-native';
import { _registerToastListener, ToastOptions } from '../../../services/faculty/toast';

const COLORS: Record<string, string> = {
  success: 'var(--ok)',
  error:   'var(--danger-text)',
  info:    'var(--info)',
};

export default function SnackbarHost() {
  const [opts, setOpts]       = useState<ToastOptions | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    _registerToastListener((next) => {
      if (next) { setOpts(next); setVisible(true); }
      else      { setVisible(false); }
    });
    return () => _registerToastListener(null);
  }, []);

  const onDismiss = useCallback(() => setVisible(false), []);

  if (!opts) return null;

  return (
    <Snackbar
      visible={visible}
      onDismiss={onDismiss}
      duration={opts.visibilityTime ?? 4000}
      style={{ backgroundColor: COLORS[opts.type ?? 'info'] }}
      action={{ label: 'Dismiss', onPress: onDismiss, textColor: 'var(--on-accent)' }}
    >
      <Text style={{ color: 'var(--on-accent)', fontWeight: '600' }}>{opts.text1}</Text>
      {opts.text2 ? (
        <Text style={{ color: 'var(--on-accent)', fontSize: 12, marginTop: 2 }}>{opts.text2}</Text>
      ) : null}
    </Snackbar>
  );
}
