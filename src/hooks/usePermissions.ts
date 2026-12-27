import { useCallback, useEffect, useState } from 'react';
import type { PermissionKey, PermissionStatusState } from '../types';

export interface PermissionRequestState {
  key: PermissionKey;
  onGranted?: () => void;
  onDenied?: (fallbackTriggered: boolean) => void;
}

const INITIAL_STATES: Record<PermissionKey, PermissionStatusState> = {
  notifications: 'prompt',
  camera: 'prompt',
  microphone: 'prompt',
  contacts: 'prompt',
  clipboard: 'prompt',
  internet: 'granted',
  call_screening: 'android_only',
  call_log: 'android_only',
  phone_state: 'android_only',
};

function mapBrowserPermission(state: PermissionState): PermissionStatusState {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  return 'prompt';
}

export function usePermissions() {
  const [statuses, setStatuses] = useState<Record<PermissionKey, PermissionStatusState>>(INITIAL_STATES);
  const [activeRequest, setActiveRequest] = useState<PermissionRequestState | null>(null);
  const [revokedAlert, setRevokedAlert] = useState<PermissionKey | null>(null);
  const [feedback, setFeedback] = useState<{ key: PermissionKey; message: string; type: 'info' | 'warn' | 'success' } | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const refreshStatuses = useCallback(async () => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    const next: Record<PermissionKey, PermissionStatusState> = { ...INITIAL_STATES };

    next.internet = navigator.onLine ? 'granted' : 'denied';

    // Notifications
    if ('Notification' in window) {
      const p = Notification.permission;
      next.notifications = p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt';
    } else {
      next.notifications = 'unsupported';
    }

    // Contact Picker API (Chromium Android mainly)
    const navWithContacts = navigator as Navigator & { contacts?: { select?: unknown } };
    next.contacts = navWithContacts.contacts && typeof navWithContacts.contacts.select === 'function'
      ? 'prompt'
      : 'unsupported';

    // Clipboard
    next.clipboard = navigator.clipboard && typeof navigator.clipboard.readText === 'function'
      ? 'prompt'
      : 'unsupported';

    // Camera / Microphone availability
    next.camera = navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'
      ? 'prompt'
      : 'unsupported';
    next.microphone = navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'
      ? 'prompt'
      : 'unsupported';

    // Query Permissions API where supported to detect live grants/revocations
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const queryTargets: Array<{ permName: PermissionName; key: PermissionKey }> = [
        { permName: 'camera' as PermissionName, key: 'camera' },
        { permName: 'microphone' as PermissionName, key: 'microphone' },
        { permName: 'clipboard-read' as PermissionName, key: 'clipboard' },
        { permName: 'notifications' as PermissionName, key: 'notifications' },
      ];

      await Promise.all(
        queryTargets.map(async ({ permName, key }) => {
          try {
            const result = await navigator.permissions.query({ name: permName });
            next[key] = mapBrowserPermission(result.state);
          } catch {
            // Browser does not support querying this permission name
          }
        })
      );
    }

    setStatuses((prev) => {
      // Detect revocation (was granted, now denied/prompt)
      (['notifications', 'camera', 'microphone', 'clipboard'] as PermissionKey[]).forEach((k) => {
        if (prev[k] === 'granted' && next[k] === 'denied') {
          setRevokedAlert(k);
        }
      });
      return next;
    });
  }, []);

  useEffect(() => {
    refreshStatuses();

    const handleOnline = () => {
      setIsOnline(true);
      setStatuses((prev) => ({ ...prev, internet: 'granted' }));
    };
    const handleOffline = () => {
      setIsOnline(false);
      setStatuses((prev) => ({ ...prev, internet: 'denied' }));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Subscribe to permission changes where supported
    const cleanups: Array<() => void> = [];
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      (['camera', 'microphone', 'notifications'] as PermissionName[]).forEach((name) => {
        navigator.permissions
          .query({ name })
          .then((status) => {
            const handler = () => {
              const mapped = mapBrowserPermission(status.state);
              const key = name as PermissionKey;
              setStatuses((prev) => {
                if (prev[key] === 'granted' && mapped !== 'granted') {
                  setRevokedAlert(key);
                }
                return { ...prev, [key]: mapped };
              });
            };
            status.addEventListener('change', handler);
            cleanups.push(() => status.removeEventListener('change', handler));
          })
          .catch(() => {
            // Unsupported permission query name
          });
      });
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      cleanups.forEach((fn) => fn());
    };
  }, [refreshStatuses]);

  const requestPermission = useCallback(
    (key: PermissionKey, callbacks?: { onGranted?: () => void; onDenied?: (fallbackTriggered: boolean) => void }) => {
      // Never request blindly — always open the in-app Bangla/English popup first
      if (key === 'internet') {
        setFeedback({
          key,
          type: isOnline ? 'success' : 'warn',
          message: isOnline ? 'online' : 'offline',
        });
        return;
      }
      if (statuses[key] === 'granted' && (key === 'camera' || key === 'microphone' || key === 'notifications')) {
        callbacks?.onGranted?.();
        return;
      }
      setActiveRequest({
        key,
        onGranted: callbacks?.onGranted,
        onDenied: callbacks?.onDenied,
      });
    },
    [isOnline, statuses]
  );

  const approveActiveRequest = useCallback(async () => {
    if (!activeRequest) return;
    const { key, onGranted, onDenied } = activeRequest;
    setActiveRequest(null);

    if (key === 'call_screening' || key === 'call_log' || key === 'phone_state') {
      setFeedback({ key, type: 'info', message: 'android_only' });
      onDenied?.(true);
      return;
    }

    try {
      if (key === 'notifications') {
        if (!('Notification' in window)) {
          setStatuses((prev) => ({ ...prev, notifications: 'unsupported' }));
          setFeedback({ key, type: 'warn', message: 'unsupported' });
          onDenied?.(true);
          return;
        }
        const result = await Notification.requestPermission();
        const mapped = result === 'granted' ? 'granted' : result === 'denied' ? 'denied' : 'prompt';
        setStatuses((prev) => ({ ...prev, notifications: mapped }));
        if (mapped === 'granted') {
          setFeedback({ key, type: 'success', message: 'granted' });
          onGranted?.();
        } else {
          setFeedback({ key, type: 'warn', message: 'denied' });
          onDenied?.(true);
        }
        return;
      }

      if (key === 'camera' || key === 'microphone') {
        if (!navigator.mediaDevices?.getUserMedia) {
          setStatuses((prev) => ({ ...prev, [key]: 'unsupported' }));
          setFeedback({ key, type: 'warn', message: 'unsupported' });
          onDenied?.(true);
          return;
        }
        const constraints = key === 'camera' ? { video: { facingMode: 'environment' } } : { audio: true };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        // Release test stream immediately to avoid battery drain / lingering indicator
        stream.getTracks().forEach((track) => track.stop());
        setStatuses((prev) => ({ ...prev, [key]: 'granted' }));
        setFeedback({ key, type: 'success', message: 'granted' });
        onGranted?.();
        return;
      }

      if (key === 'contacts') {
        const nav = navigator as Navigator & {
          contacts?: { select: (props: string[], opts: { multiple: boolean }) => Promise<unknown[]> };
        };
        if (!nav.contacts?.select) {
          setStatuses((prev) => ({ ...prev, contacts: 'unsupported' }));
          setFeedback({ key, type: 'info', message: 'unsupported' });
          onDenied?.(true);
          return;
        }
        setStatuses((prev) => ({ ...prev, contacts: 'granted' }));
        setFeedback({ key, type: 'success', message: 'granted' });
        onGranted?.();
        return;
      }

      if (key === 'clipboard') {
        if (!navigator.clipboard?.readText) {
          setStatuses((prev) => ({ ...prev, clipboard: 'unsupported' }));
          setFeedback({ key, type: 'info', message: 'unsupported' });
          onDenied?.(true);
          return;
        }
        await navigator.clipboard.readText();
        setStatuses((prev) => ({ ...prev, clipboard: 'granted' }));
        setFeedback({ key, type: 'success', message: 'granted' });
        onGranted?.();
      }
    } catch {
      setStatuses((prev) => ({ ...prev, [key]: 'denied' }));
      setFeedback({ key, type: 'warn', message: 'denied' });
      onDenied?.(true);
    }
  }, [activeRequest]);

  const cancelActiveRequest = useCallback(() => {
    if (!activeRequest) return;
    const { key, onDenied } = activeRequest;
    setActiveRequest(null);
    setFeedback({ key, type: 'info', message: 'cancelled' });
    onDenied?.(true);
  }, [activeRequest]);

  const triggerLocalNotification = useCallback(
    (title: string, body: string) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return false;
      if (Notification.permission !== 'granted') return false;
      try {
        new Notification(title, { body, icon: '/icon.svg' });
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  return {
    statuses,
    isOnline,
    activeRequest,
    revokedAlert,
    dismissRevokedAlert: () => setRevokedAlert(null),
    feedback,
    clearFeedback: () => setFeedback(null),
    requestPermission,
    approveActiveRequest,
    cancelActiveRequest,
    refreshStatuses,
    triggerLocalNotification,
  };
}
