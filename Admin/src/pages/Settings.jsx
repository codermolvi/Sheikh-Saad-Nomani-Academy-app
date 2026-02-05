import React, { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Switch,
  FormControlLabel,
  TextField,
  Button,
  Divider,
  Alert,
  Tabs,
  Tab,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Chip,
} from '@mui/material';
import {
  Security as SecurityIcon,
  Notifications as NotificationsIcon,
  Storage as StorageIcon,
  Settings as SettingsIcon,
  Save as SaveIcon,
} from '@mui/icons-material';

function TabPanel({ children, value, index, ...other }) {
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`settings-tabpanel-${index}`}
      aria-labelledby={`settings-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

function Settings() {
  const [activeTab, setActiveTab] = useState(0);
  const [settings, setSettings] = useState({
    // AI Monitoring Settings
    aiMonitoring: {
      enabled: true,
      textAnalysis: true,
      callAnalysis: true,
      confidenceThreshold: 0.8,
      autoFlag: true,
      realTimeAlerts: true,
      personalInfoDetection: true
    },
    
    // Security Settings
    security: {
      requireStrongPasswords: true,
      sessionTimeout: 30, // minutes
      maxLoginAttempts: 5,
      twoFactorAuth: false,
      adminApprovalRequired: true,
      auditLogging: true
    },
    
    // Notification Settings
    notifications: {
      emailAlerts: true,
      pushNotifications: true,
      soundEnabled: true,
      aiAlertSound: true,
      callAlertSound: true,
      messageAlertSound: false
    },
    
    // System Settings
    system: {
      autoBackup: true,
      backupFrequency: 'daily',
      dataRetention: 365, // days
      maxConcurrentCalls: 50,
      recordingEnabled: true,
      callQuality: 'HD'
    }
  });

  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleSettingChange = (category, setting, value) => {
    setSettings(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [setting]: value
      }
    }));
  };

  const handleSaveSettings = async () => {
    try {
      // Save settings to backend
      console.log('Saving settings:', settings);
      
      // Show success message
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        System Settings
      </Typography>

      {saveSuccess && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Settings saved successfully!
        </Alert>
      )}

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
          <Tab label="AI Monitoring" />
          <Tab label="Security" />
          <Tab label="Notifications" />
          <Tab label="System" />
        </Tabs>
      </Box>

      {/* AI Monitoring Settings */}
      <TabPanel value={activeTab} index={0}>
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Card>
              <CardHeader
                avatar={<SecurityIcon />}
                title="AI Monitoring Configuration"
                subheader="Configure AI-powered safety monitoring"
              />
              <CardContent>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.aiMonitoring.enabled}
                          onChange={(e) => handleSettingChange('aiMonitoring', 'enabled', e.target.checked)}
                        />
                      }
                      label="Enable AI Monitoring"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.aiMonitoring.textAnalysis}
                          onChange={(e) => handleSettingChange('aiMonitoring', 'textAnalysis', e.target.checked)}
                        />
                      }
                      label="Text Message Analysis"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.aiMonitoring.callAnalysis}
                          onChange={(e) => handleSettingChange('aiMonitoring', 'callAnalysis', e.target.checked)}
                        />
                      }
                      label="Voice Call Analysis"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.aiMonitoring.personalInfoDetection}
                          onChange={(e) => handleSettingChange('aiMonitoring', 'personalInfoDetection', e.target.checked)}
                        />
                      }
                      label="Personal Information Detection"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Confidence Threshold"
                      type="number"
                      value={settings.aiMonitoring.confidenceThreshold}
                      onChange={(e) => handleSettingChange('aiMonitoring', 'confidenceThreshold', parseFloat(e.target.value))}
                      inputProps={{ min: 0.1, max: 1.0, step: 0.1 }}
                      helperText="Minimum confidence for flagging (0.1 - 1.0)"
                      fullWidth
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.aiMonitoring.autoFlag}
                          onChange={(e) => handleSettingChange('aiMonitoring', 'autoFlag', e.target.checked)}
                        />
                      }
                      label="Auto-flag Violations"
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Security Settings */}
      <TabPanel value={activeTab} index={1}>
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Card>
              <CardHeader
                avatar={<SecurityIcon />}
                title="Security Configuration"
                subheader="Manage system security settings"
              />
              <CardContent>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.security.requireStrongPasswords}
                          onChange={(e) => handleSettingChange('security', 'requireStrongPasswords', e.target.checked)}
                        />
                      }
                      label="Require Strong Passwords"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.security.twoFactorAuth}
                          onChange={(e) => handleSettingChange('security', 'twoFactorAuth', e.target.checked)}
                        />
                      }
                      label="Two-Factor Authentication"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Session Timeout (minutes)"
                      type="number"
                      value={settings.security.sessionTimeout}
                      onChange={(e) => handleSettingChange('security', 'sessionTimeout', parseInt(e.target.value))}
                      fullWidth
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Max Login Attempts"
                      type="number"
                      value={settings.security.maxLoginAttempts}
                      onChange={(e) => handleSettingChange('security', 'maxLoginAttempts', parseInt(e.target.value))}
                      fullWidth
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.security.adminApprovalRequired}
                          onChange={(e) => handleSettingChange('security', 'adminApprovalRequired', e.target.checked)}
                        />
                      }
                      label="Admin Approval for New Users"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.security.auditLogging}
                          onChange={(e) => handleSettingChange('security', 'auditLogging', e.target.checked)}
                        />
                      }
                      label="Audit Logging"
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Notification Settings */}
      <TabPanel value={activeTab} index={2}>
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Card>
              <CardHeader
                avatar={<NotificationsIcon />}
                title="Notification Configuration"
                subheader="Manage alert and notification settings"
              />
              <CardContent>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.notifications.emailAlerts}
                          onChange={(e) => handleSettingChange('notifications', 'emailAlerts', e.target.checked)}
                        />
                      }
                      label="Email Alerts"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.notifications.pushNotifications}
                          onChange={(e) => handleSettingChange('notifications', 'pushNotifications', e.target.checked)}
                        />
                      }
                      label="Push Notifications"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.notifications.soundEnabled}
                          onChange={(e) => handleSettingChange('notifications', 'soundEnabled', e.target.checked)}
                        />
                      }
                      label="Sound Notifications"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.notifications.aiAlertSound}
                          onChange={(e) => handleSettingChange('notifications', 'aiAlertSound', e.target.checked)}
                        />
                      }
                      label="AI Alert Sound"
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </TabPanel>

      {/* System Settings */}
      <TabPanel value={activeTab} index={3}>
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Card>
              <CardHeader
                avatar={<StorageIcon />}
                title="System Configuration"
                subheader="Manage system-wide settings"
              />
              <CardContent>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.system.autoBackup}
                          onChange={(e) => handleSettingChange('system', 'autoBackup', e.target.checked)}
                        />
                      }
                      label="Automatic Backups"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth>
                      <InputLabel>Backup Frequency</InputLabel>
                      <Select
                        value={settings.system.backupFrequency}
                        label="Backup Frequency"
                        onChange={(e) => handleSettingChange('system', 'backupFrequency', e.target.value)}
                      >
                        <MenuItem value="hourly">Hourly</MenuItem>
                        <MenuItem value="daily">Daily</MenuItem>
                        <MenuItem value="weekly">Weekly</MenuItem>
                        <MenuItem value="monthly">Monthly</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Data Retention (days)"
                      type="number"
                      value={settings.system.dataRetention}
                      onChange={(e) => handleSettingChange('system', 'dataRetention', parseInt(e.target.value))}
                      fullWidth
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Max Concurrent Calls"
                      type="number"
                      value={settings.system.maxConcurrentCalls}
                      onChange={(e) => handleSettingChange('system', 'maxConcurrentCalls', parseInt(e.target.value))}
                      fullWidth
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings.system.recordingEnabled}
                          onChange={(e) => handleSettingChange('system', 'recordingEnabled', e.target.checked)}
                        />
                      }
                      label="Call Recording"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth>
                      <InputLabel>Call Quality</InputLabel>
                      <Select
                        value={settings.system.callQuality}
                        label="Call Quality"
                        onChange={(e) => handleSettingChange('system', 'callQuality', e.target.value)}
                      >
                        <MenuItem value="SD">Standard Definition</MenuItem>
                        <MenuItem value="HD">High Definition</MenuItem>
                        <MenuItem value="FHD">Full HD</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* System Status */}
          <Grid item xs={12}>
            <Card>
              <CardHeader
                title="System Status"
                subheader="Current system information"
              />
              <CardContent>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography>Database Status:</Typography>
                      <Chip label="Connected" color="success" size="small" />
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography>AI Service Status:</Typography>
                      <Chip label="Active" color="success" size="small" />
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography>Storage Usage:</Typography>
                      <Typography>2.4 GB / 100 GB</Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography>Active Users:</Typography>
                      <Typography>23</Typography>
                    </Box>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Save Button */}
      <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end' }}>
        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={handleSaveSettings}
          size="large"
        >
          Save All Settings
        </Button>
      </Box>
    </Box>
  );
}

export default Settings;