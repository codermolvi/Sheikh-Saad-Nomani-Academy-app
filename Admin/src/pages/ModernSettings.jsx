import React, { useState, useEffect } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  TextField,
  Switch,
  FormControlLabel,
  Button,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Avatar,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Slider,
  Paper,
  useTheme,
  alpha,
  Tabs,
  Tab,
  Alert,
  Snackbar,
} from '@mui/material';
import {
  Settings as SettingsIcon,
  Security as SecurityIcon,
  Notifications as NotificationsIcon,
  Palette as PaletteIcon,
  Language as LanguageIcon,
  Storage as StorageIcon,
  AdminPanelSettings as AdminIcon,
  Save as SaveIcon,
  Restore as RestoreIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Add as AddIcon,
  Brightness4 as DarkModeIcon,
  VolumeUp as VolumeIcon,
  Wifi as NetworkIcon,
  Shield as ShieldIcon,
  Key as KeyIcon,
  Email as EmailIcon,
  Sms as SmsIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';

function SettingsSection({ title, icon, children }) {
  const theme = useTheme();
  
  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
          <Avatar
            sx={{
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              color: theme.palette.primary.main,
            }}
          >
            {icon}
          </Avatar>
          <Typography variant="h6" fontWeight={600}>
            {title}
          </Typography>
        </Box>
        {children}
      </CardContent>
    </Card>
  );
}

function SettingItem({ title, description, control }) {
  return (
    <Box sx={{ py: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <Box sx={{ flex: 1 }}>
        <Typography variant="body1" fontWeight={500}>
          {title}
        </Typography>
        {description && (
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        )}
      </Box>
      <Box sx={{ ml: 2 }}>
        {control}
      </Box>
    </Box>
  );
}

function ModernSettings({ apiClient }) {
  const theme = useTheme();
  const [activeTab, setActiveTab] = useState(0);
  const { settings, updateSettings, getAuditLogs, playAlertSound } = useSettings();
  
  const [saveStatus, setSaveStatus] = useState(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      // Load settings from API
      console.log('Loading settings...');
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  };

  const handleSettingChange = (key, value) => {
    updateSettings({ [key]: value });
    
    // Play confirmation sound for sound-related settings
    if (key === 'alertSounds' && value) {
      playAlertSound('success');
    } else if (key === 'notificationVolume') {
      playAlertSound('default');
    }
  };

  const handleSaveSettings = async () => {
    try {
      // Settings are automatically saved through the context
      console.log('Settings saved successfully:', settings);
      setSaveStatus('success');
      playAlertSound('success');
      
      // Auto-hide success message
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (error) {
      console.error('Failed to save settings:', error);
      setSaveStatus('error');
      playAlertSound('error');
    }
  };

  const handleResetSettings = () => {
    const defaultSettings = {
      timeZone: 'UTC',
      autoSave: true,
      sessionTimeout: 30,
      auditLogging: true,
      alertSounds: true,
      notificationVolume: 70,
      quietHours: false,
      quietStart: '22:00',
      quietEnd: '08:00',
      dataRetention: 365,
      anonymizeData: false,
    };
    
    updateSettings(defaultSettings);
    setResetDialogOpen(false);
    setSaveStatus('success');
    playAlertSound('warning');
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
            Settings & Preferences
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Configure application settings and preferences
          </Typography>
        </Box>
        
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<RestoreIcon />}
            onClick={() => setResetDialogOpen(true)}
            sx={{ borderRadius: 2 }}
          >
            Reset
          </Button>
          
          <Button
            variant="contained"
            startIcon={<SaveIcon />}
            onClick={handleSaveSettings}
            sx={{
              borderRadius: 2,
            }}
          >
            Save Changes
          </Button>
        </Box>
      </Box>

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(e, newValue) => setActiveTab(newValue)}
          sx={{
            '& .MuiTab-root': {
              textTransform: 'none',
              fontWeight: 600,
            },
          }}
        >
          <Tab label="General" />
          <Tab label="Security" />
          <Tab label="Notifications" />
          <Tab label="Privacy" />
        </Tabs>
      </Paper>

      {/* General Settings */}
      {activeTab === 0 && (
        <Box>
          <SettingsSection title="Application Settings" icon={<SettingsIcon />}>
            <SettingItem
              title="Time Zone"
              description="Default time zone for timestamps"
              control={
                <FormControl size="small" sx={{ width: 200 }}>
                  <Select
                    value={settings.timeZone}
                    onChange={(e) => handleSettingChange('timeZone', e.target.value)}
                  >
                    <MenuItem value="UTC">UTC</MenuItem>
                    <MenuItem value="America/New_York">Eastern Time</MenuItem>
                    <MenuItem value="America/Los_Angeles">Pacific Time</MenuItem>
                    <MenuItem value="Europe/London">London</MenuItem>
                  </Select>
                </FormControl>
              }
            />
            
            <Divider sx={{ my: 2 }} />
            
            <SettingItem
              title="Auto Save"
              description="Automatically save changes"
              control={
                <Switch
                  checked={settings.autoSave}
                  onChange={(e) => handleSettingChange('autoSave', e.target.checked)}
                />
              }
            />
          </SettingsSection>
        </Box>
      )}

      {/* Security Settings */}
      {activeTab === 1 && (
        <Box>
          <SettingsSection title="Authentication & Security" icon={<SecurityIcon />}>
            <SettingItem
              title="Session Timeout"
              description="Session timeout is currently disabled"
              control={
                <Chip 
                  label="Disabled" 
                  color="default" 
                  size="small"
                />
              }
            />
            
            <Divider sx={{ my: 2 }} />
            
            
            <SettingItem
              title="Audit Logging"
              description="Log all admin actions"
              control={
                <Switch
                  checked={settings.auditLogging}
                  onChange={(e) => handleSettingChange('auditLogging', e.target.checked)}
                />
              }
            />
          </SettingsSection>
        </Box>
      )}

      {/* Notification Settings */}
      {activeTab === 2 && (
        <Box>
          <SettingsSection title="Alert Settings" icon={<NotificationsIcon />}>
            <SettingItem
              title="Alert Sounds"
              description="Play sounds for notifications"
              control={
                <Switch
                  checked={settings.alertSounds}
                  onChange={(e) => handleSettingChange('alertSounds', e.target.checked)}
                />
              }
            />
            
            <Divider sx={{ my: 2 }} />
            
            <SettingItem
              title="Notification Volume"
              description="Volume level for alert sounds"
              control={
                <Box sx={{ width: 150 }}>
                  <Slider
                    value={settings.notificationVolume}
                    onChange={(e, value) => handleSettingChange('notificationVolume', value)}
                    min={0}
                    max={100}
                    disabled={!settings.alertSounds}
                    valueLabelDisplay="on"
                    valueLabelFormat={(value) => `${value}%`}
                  />
                </Box>
              }
            />
            
            <Divider sx={{ my: 2 }} />
            
            <SettingItem
              title="Quiet Hours"
              description="Suppress non-critical notifications during specific hours"
              control={
                <Switch
                  checked={settings.quietHours}
                  onChange={(e) => handleSettingChange('quietHours', e.target.checked)}
                />
              }
            />
            
            {settings.quietHours && (
              <>
                <Box sx={{ mt: 2, display: 'flex', gap: 2, alignItems: 'center' }}>
                  <TextField
                    label="Start Time"
                    type="time"
                    size="small"
                    value={settings.quietStart}
                    onChange={(e) => handleSettingChange('quietStart', e.target.value)}
                    sx={{ width: 120 }}
                  />
                  <Typography>to</Typography>
                  <TextField
                    label="End Time"
                    type="time"
                    size="small"
                    value={settings.quietEnd}
                    onChange={(e) => handleSettingChange('quietEnd', e.target.value)}
                    sx={{ width: 120 }}
                  />
                </Box>
              </>
            )}
          </SettingsSection>
        </Box>
      )}

      {/* Privacy Settings */}
      {activeTab === 3 && (
        <Box>
          <SettingsSection title="Privacy & Data" icon={<StorageIcon />}>
            <SettingItem
              title="Data Retention"
              description="Days to keep user data and logs"
              control={
                <TextField
                  size="small"
                  type="number"
                  value={settings.dataRetention}
                  onChange={(e) => handleSettingChange('dataRetention', parseInt(e.target.value))}
                  InputProps={{ endAdornment: 'days' }}
                  sx={{ width: 120 }}
                />
              }
            />
            
          </SettingsSection>
        </Box>
      )}

      {/* Reset Dialog */}
      <Dialog open={resetDialogOpen} onClose={() => setResetDialogOpen(false)}>
        <DialogTitle>Reset Settings</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            This will reset all settings to their default values. This action cannot be undone.
          </Alert>
          <Typography>
            Are you sure you want to reset all settings to defaults?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleResetSettings} color="error" variant="contained">
            Reset All Settings
          </Button>
        </DialogActions>
      </Dialog>

      {/* Save Status Snackbar */}
      <Snackbar
        open={saveStatus !== null}
        autoHideDuration={3000}
        onClose={() => setSaveStatus(null)}
      >
        <Alert
          onClose={() => setSaveStatus(null)}
          severity={saveStatus === 'success' ? 'success' : 'error'}
        >
          {saveStatus === 'success' 
            ? 'Settings saved successfully!' 
            : 'Failed to save settings. Please try again.'
          }
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default ModernSettings;
