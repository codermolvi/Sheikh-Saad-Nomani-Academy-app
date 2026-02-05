import React, { createContext, useContext, useState, useEffect } from 'react';

const SettingsContext = createContext();

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};

export const SettingsProvider = ({ children }) => {
  const [settings, setSettings] = useState({
    // General Settings
    appName: 'Tarteel-e-Quran Admin',
    timeZone: 'UTC',
    autoSave: true,
    
    // Security Settings
    sessionTimeout: 30,
    auditLogging: true,
    
    // Notification Settings
    alertSounds: true,
    notificationVolume: 70,
    quietHours: false,
    quietStart: '22:00',
    quietEnd: '08:00',
    
    // Privacy
    dataRetention: 365,
    anonymizeData: false,
  });

  const [sessionTimer, setSessionTimer] = useState(null);
  const [lastActivity, setLastActivity] = useState(Date.now());
  const [audioContext, setAudioContext] = useState(null);

  // Load settings from localStorage on mount
  useEffect(() => {
    const savedSettings = localStorage.getItem('admin-settings');
    if (savedSettings) {
      try {
        const parsed = JSON.parse(savedSettings);
        setSettings(prev => ({ ...prev, ...parsed }));
      } catch (error) {
        console.error('Failed to parse saved settings:', error);
      }
    }
    
    // Clean up session timeout logs on mount
    clearSessionTimeoutLogs();
  }, []);

  // Initialize audio context for alert sounds
  useEffect(() => {
    if (settings.alertSounds && !audioContext) {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        setAudioContext(ctx);
      } catch (error) {
        console.error('Failed to initialize audio context:', error);
      }
    }
  }, [settings.alertSounds, audioContext]);

  // Session timeout management - DISABLED
  // useEffect(() => {
  //   if (settings.sessionTimeout > 0) {
  //     // Session timeout functionality disabled
  //   }
  // }, [settings.sessionTimeout, settings.auditLogging]);

  // Update settings and persist
  const updateSettings = (newSettings) => {
    const updatedSettings = { ...settings, ...newSettings };
    setSettings(updatedSettings);
    
    // Persist to localStorage
    localStorage.setItem('admin-settings', JSON.stringify(updatedSettings));
    
    // Log the change if audit logging is enabled
    if (updatedSettings.auditLogging) {
      logAuditEvent('settings_updated', { changes: newSettings });
    }

    return updatedSettings;
  };

  // Audit logging function
  const logAuditEvent = (action, details = {}) => {
    if (!settings.auditLogging) return;

    const auditLog = {
      timestamp: new Date().toISOString(),
      action,
      details,
      userAgent: navigator.userAgent,
      timezone: settings.timeZone,
    };

    // Get existing logs
    const existingLogs = JSON.parse(localStorage.getItem('admin-audit-logs') || '[]');
    
    // Add new log
    existingLogs.push(auditLog);
    
    // Apply data retention policy
    const retentionDate = new Date();
    retentionDate.setDate(retentionDate.getDate() - settings.dataRetention);
    
    const filteredLogs = existingLogs.filter(log => 
      new Date(log.timestamp) > retentionDate
    );
    
    // Save back to localStorage
    localStorage.setItem('admin-audit-logs', JSON.stringify(filteredLogs));
    
    console.log('Audit Event:', auditLog);
  };

  // Play alert sound
  const playAlertSound = (type = 'default') => {
    if (!settings.alertSounds || !audioContext) return;

    // Check quiet hours
    if (settings.quietHours && isInQuietHours()) {
      return;
    }

    try {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      // Different tones for different alert types
      const frequencies = {
        default: 800,
        warning: 600,
        error: 400,
        success: 1000,
      };

      oscillator.frequency.setValueAtTime(frequencies[type] || frequencies.default, audioContext.currentTime);
      oscillator.type = 'sine';

      // Apply volume setting
      const volume = (settings.notificationVolume / 100) * 0.3; // Max 30% to prevent ear damage
      gainNode.gain.setValueAtTime(volume, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.3);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.3);

      if (settings.auditLogging) {
        logAuditEvent('alert_sound_played', { type, volume: settings.notificationVolume });
      }
    } catch (error) {
      console.error('Failed to play alert sound:', error);
    }
  };

  // Check if current time is within quiet hours
  const isInQuietHours = () => {
    if (!settings.quietHours) return false;

    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();
    
    const [startHour, startMin] = settings.quietStart.split(':').map(Number);
    const [endHour, endMin] = settings.quietEnd.split(':').map(Number);
    
    const startTime = startHour * 60 + startMin;
    const endTime = endHour * 60 + endMin;

    // Handle overnight quiet hours (e.g., 22:00 to 08:00)
    if (startTime > endTime) {
      return currentTime >= startTime || currentTime <= endTime;
    } else {
      return currentTime >= startTime && currentTime <= endTime;
    }
  };

  // Format timestamp according to timezone setting
  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    return new Intl.DateTimeFormat('en-US', {
      timeZone: settings.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  };

  // Auto-save functionality
  const performAutoSave = (data, key) => {
    if (!settings.autoSave) return false;

    try {
      localStorage.setItem(`autosave-${key}`, JSON.stringify({
        data,
        timestamp: Date.now(),
      }));

      if (settings.auditLogging) {
        logAuditEvent('auto_save_performed', { key });
      }

      return true;
    } catch (error) {
      console.error('Auto-save failed:', error);
      return false;
    }
  };

  // Get auto-saved data
  const getAutoSavedData = (key) => {
    if (!settings.autoSave) return null;

    try {
      const saved = localStorage.getItem(`autosave-${key}`);
      return saved ? JSON.parse(saved) : null;
    } catch (error) {
      console.error('Failed to retrieve auto-saved data:', error);
      return null;
    }
  };

  // Get audit logs with retention policy applied
  const getAuditLogs = () => {
    if (!settings.auditLogging) return [];

    try {
      const logs = JSON.parse(localStorage.getItem('admin-audit-logs') || '[]');
      
      // Apply data retention
      const retentionDate = new Date();
      retentionDate.setDate(retentionDate.getDate() - settings.dataRetention);
      
      // Filter out session_timeout logs since that feature is disabled
      return logs
        .filter(log => new Date(log.timestamp) > retentionDate)
        .filter(log => log.action !== 'session_timeout');
    } catch (error) {
      console.error('Failed to retrieve audit logs:', error);
      return [];
    }
  };

  // Clear session timeout logs from audit history
  const clearSessionTimeoutLogs = () => {
    try {
      const logs = JSON.parse(localStorage.getItem('admin-audit-logs') || '[]');
      const filteredLogs = logs.filter(log => log.action !== 'session_timeout');
      localStorage.setItem('admin-audit-logs', JSON.stringify(filteredLogs));
      console.log('Cleared session timeout logs from audit history');
    } catch (error) {
      console.error('Failed to clear session timeout logs:', error);
    }
  };

  const contextValue = {
    settings,
    updateSettings,
    logAuditEvent,
    playAlertSound,
    isInQuietHours,
    formatTimestamp,
    performAutoSave,
    getAutoSavedData,
    getAuditLogs,
    clearSessionTimeoutLogs,
    lastActivity,
  };

  return (
    <SettingsContext.Provider value={contextValue}>
      {children}
    </SettingsContext.Provider>
  );
};
