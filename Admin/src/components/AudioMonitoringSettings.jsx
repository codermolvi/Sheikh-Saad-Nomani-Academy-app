import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Switch,
  FormControlLabel,
  Slider,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  Divider,
  Grid,
  Alert,
  Chip,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  TextField,
  useTheme,
  alpha,
} from '@mui/material';
import {
  Save as SaveIcon,
  RestartAlt as ResetIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
  MicNone as MicIcon,
  Language as LanguageIcon,
  NotificationsActive as NotificationIcon,
  Speed as SpeedIcon,
} from '@mui/icons-material';

const DEFAULT_SETTINGS = {
  audioMonitoring: {
    enabled: true,
    chunkDuration: 30, // seconds
    languages: ['en-US', 'hi-IN'],
    autoTranscribe: true,
    saveRecordings: true,
    realTimeAlerts: true,
  },
  alerts: {
    audioEnabled: true,
    popupEnabled: true,
    emailEnabled: false,
    severityThreshold: 'medium', // low, medium, high
    soundVolume: 0.7,
  },
  patterns: {
    phoneNumbers: true,
    emails: true,
    socialMedia: true,
    contactRequests: true,
    privateMeetings: true,
    customPatterns: [],
  },
  processing: {
    maxConcurrentChunks: 5,
    retryFailedChunks: true,
    processingTimeout: 120, // seconds
  },
};

function AudioMonitoringSettings({ apiClient, onSettingsChange }) {
  const theme = useTheme();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [hasChanges, setHasChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newPattern, setNewPattern] = useState('');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      // Load settings from backend or localStorage
      const savedSettings = localStorage.getItem('audioMonitoringSettings');
      if (savedSettings) {
        setSettings(JSON.parse(savedSettings));
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  };

  const handleSettingChange = (category, field, value) => {
    setSettings(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [field]: value,
      },
    }));
    setHasChanges(true);
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      // Save to localStorage for now
      localStorage.setItem('audioMonitoringSettings', JSON.stringify(settings));
      
      // In production, save to backend
      // await apiClient.updateAudioSettings(settings);
      
      if (onSettingsChange) {
        onSettingsChange(settings);
      }
      
      setHasChanges(false);
    } catch (error) {
      console.error('Error saving settings:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleResetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    setHasChanges(true);
  };

  const addCustomPattern = () => {
    if (newPattern.trim()) {
      handleSettingChange('patterns', 'customPatterns', [
        ...settings.patterns.customPatterns,
        { id: Date.now(), pattern: newPattern.trim(), enabled: true }
      ]);
      setNewPattern('');
    }
  };

  const removeCustomPattern = (id) => {
    handleSettingChange(
      'patterns',
      'customPatterns',
      settings.patterns.customPatterns.filter(p => p.id !== id)
    );
  };

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Audio Monitoring Settings
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        Configure how audio calls are monitored and analyzed
      </Typography>

      {hasChanges && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You have unsaved changes
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* General Audio Settings */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <MicIcon color="primary" sx={{ mr: 1 }} />
                <Typography variant="h6">Audio Monitoring</Typography>
              </Box>
              
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.audioMonitoring.enabled}
                    onChange={(e) => handleSettingChange('audioMonitoring', 'enabled', e.target.checked)}
                  />
                }
                label="Enable Audio Monitoring"
                sx={{ mb: 2 }}
              />

              <Box sx={{ mb: 3 }}>
                <Typography gutterBottom>Chunk Duration: {settings.audioMonitoring.chunkDuration}s</Typography>
                <Slider
                  value={settings.audioMonitoring.chunkDuration}
                  onChange={(e, value) => handleSettingChange('audioMonitoring', 'chunkDuration', value)}
                  min={10}
                  max={60}
                  step={5}
                  marks
                  disabled={!settings.audioMonitoring.enabled}
                />
              </Box>

              <FormControlLabel
                control={
                  <Switch
                    checked={settings.audioMonitoring.autoTranscribe}
                    onChange={(e) => handleSettingChange('audioMonitoring', 'autoTranscribe', e.target.checked)}
                    disabled={!settings.audioMonitoring.enabled}
                  />
                }
                label="Auto-transcribe Audio"
                sx={{ mb: 1 }}
              />

              <FormControlLabel
                control={
                  <Switch
                    checked={settings.audioMonitoring.saveRecordings}
                    onChange={(e) => handleSettingChange('audioMonitoring', 'saveRecordings', e.target.checked)}
                    disabled={!settings.audioMonitoring.enabled}
                  />
                }
                label="Save Audio Recordings"
                sx={{ mb: 1 }}
              />

              <FormControlLabel
                control={
                  <Switch
                    checked={settings.audioMonitoring.realTimeAlerts}
                    onChange={(e) => handleSettingChange('audioMonitoring', 'realTimeAlerts', e.target.checked)}
                    disabled={!settings.audioMonitoring.enabled}
                  />
                }
                label="Real-time Alerts"
              />
            </CardContent>
          </Card>
        </Grid>

        {/* Language Settings */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <LanguageIcon color="primary" sx={{ mr: 1 }} />
                <Typography variant="h6">Language Detection</Typography>
              </Box>

              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Supported Languages</InputLabel>
                <Select
                  multiple
                  value={settings.audioMonitoring.languages}
                  onChange={(e) => handleSettingChange('audioMonitoring', 'languages', e.target.value)}
                  disabled={!settings.audioMonitoring.enabled}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((value) => (
                        <Chip key={value} label={value} size="small" />
                      ))}
                    </Box>
                  )}
                >
                  <MenuItem value="en-US">English (US)</MenuItem>
                  <MenuItem value="en-GB">English (UK)</MenuItem>
                  <MenuItem value="hi-IN">Hindi</MenuItem>
                  <MenuItem value="ur-PK">Urdu</MenuItem>
                  <MenuItem value="ar-SA">Arabic</MenuItem>
                  <MenuItem value="es-ES">Spanish</MenuItem>
                </Select>
              </FormControl>

              <Alert severity="info" icon={<LanguageIcon />}>
                Hindi language model also detects Urdu and Roman Urdu/Hindi patterns
              </Alert>
            </CardContent>
          </Card>
        </Grid>

        {/* Alert Settings */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <NotificationIcon color="primary" sx={{ mr: 1 }} />
                <Typography variant="h6">Alert Preferences</Typography>
              </Box>

              <FormControlLabel
                control={
                  <Switch
                    checked={settings.alerts.audioEnabled}
                    onChange={(e) => handleSettingChange('alerts', 'audioEnabled', e.target.checked)}
                  />
                }
                label="Audio Notifications"
                sx={{ mb: 1 }}
              />

              <FormControlLabel
                control={
                  <Switch
                    checked={settings.alerts.popupEnabled}
                    onChange={(e) => handleSettingChange('alerts', 'popupEnabled', e.target.checked)}
                  />
                }
                label="Popup Notifications"
                sx={{ mb: 1 }}
              />

              <FormControlLabel
                control={
                  <Switch
                    checked={settings.alerts.emailEnabled}
                    onChange={(e) => handleSettingChange('alerts', 'emailEnabled', e.target.checked)}
                  />
                }
                label="Email Notifications"
                sx={{ mb: 2 }}
              />

              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Alert Threshold</InputLabel>
                <Select
                  value={settings.alerts.severityThreshold}
                  onChange={(e) => handleSettingChange('alerts', 'severityThreshold', e.target.value)}
                >
                  <MenuItem value="low">All Alerts</MenuItem>
                  <MenuItem value="medium">Medium & High</MenuItem>
                  <MenuItem value="high">High Only</MenuItem>
                </Select>
              </FormControl>

              <Box>
                <Typography gutterBottom>Sound Volume: {Math.round(settings.alerts.soundVolume * 100)}%</Typography>
                <Slider
                  value={settings.alerts.soundVolume}
                  onChange={(e, value) => handleSettingChange('alerts', 'soundVolume', value)}
                  min={0}
                  max={1}
                  step={0.1}
                  disabled={!settings.alerts.audioEnabled}
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Pattern Detection */
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Pattern Detection
              </Typography>

              <List dense>
                <ListItem>
                  <ListItemText primary="Phone Numbers" />
                  <ListItemSecondaryAction>
                    <Switch
                      checked={settings.patterns.phoneNumbers}
                      onChange={(e) => handleSettingChange('patterns', 'phoneNumbers', e.target.checked)}
                    />
                  </ListItemSecondaryAction>
                </ListItem>
                <ListItem>
                  <ListItemText primary="Email Addresses" />
                  <ListItemSecondaryAction>
                    <Switch
                      checked={settings.patterns.emails}
                      onChange={(e) => handleSettingChange('patterns', 'emails', e.target.checked)}
                    />
                  </ListItemSecondaryAction>
                </ListItem>
                <ListItem>
                  <ListItemText primary="Social Media" />
                  <ListItemSecondaryAction>
                    <Switch
                      checked={settings.patterns.socialMedia}
                      onChange={(e) => handleSettingChange('patterns', 'socialMedia', e.target.checked)}
                    />
                  </ListItemSecondaryAction>
                </ListItem>
                <ListItem>
                  <ListItemText primary="Contact Requests" />
                  <ListItemSecondaryAction>
                    <Switch
                      checked={settings.patterns.contactRequests}
                      onChange={(e) => handleSettingChange('patterns', 'contactRequests', e.target.checked)}
                    />
                  </ListItemSecondaryAction>
                </ListItem>
                <ListItem>
                  <ListItemText primary="Private Meeting Attempts" />
                  <ListItemSecondaryAction>
                    <Switch
                      checked={settings.patterns.privateMeetings}
                      onChange={(e) => handleSettingChange('patterns', 'privateMeetings', e.target.checked)}
                    />
                  </ListItemSecondaryAction>
                </ListItem>
              </List>

              <Divider sx={{ my: 2 }} />

              <Typography variant="subtitle2" gutterBottom>
                Custom Patterns
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
                <TextField
                  size="small"
                  placeholder="Add custom pattern..."
                  value={newPattern}
                  onChange={(e) => setNewPattern(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && addCustomPattern()}
                  sx={{ flex: 1 }}
                />
                <IconButton onClick={addCustomPattern} color="primary">
                  <AddIcon />
                </IconButton>
              </Box>

              {settings.patterns.customPatterns.map((pattern) => (
                <Box key={pattern.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <Chip
                    label={pattern.pattern}
                    size="small"
                    onDelete={() => removeCustomPattern(pattern.id)}
                  />
                </Box>
              ))}
            </CardContent>
          </Card>
        </Grid>

        {/* Processing Settings */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <SpeedIcon color="primary" sx={{ mr: 1 }} />
                <Typography variant="h6">Processing Configuration</Typography>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <TextField
                    type="number"
                    label="Max Concurrent Chunks"
                    value={settings.processing.maxConcurrentChunks}
                    onChange={(e) => handleSettingChange('processing', 'maxConcurrentChunks', parseInt(e.target.value))}
                    fullWidth
                    InputProps={{ inputProps: { min: 1, max: 10 } }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    type="number"
                    label="Processing Timeout (seconds)"
                    value={settings.processing.processingTimeout}
                    onChange={(e) => handleSettingChange('processing', 'processingTimeout', parseInt(e.target.value))}
                    fullWidth
                    InputProps={{ inputProps: { min: 30, max: 300 } }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={settings.processing.retryFailedChunks}
                        onChange={(e) => handleSettingChange('processing', 'retryFailedChunks', e.target.checked)}
                      />
                    }
                    label="Retry Failed Chunks"
                    sx={{ mt: 1 }}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* Action Buttons */}
        <Grid item xs={12}>
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
            <Button
              variant="outlined"
              startIcon={<ResetIcon />}
              onClick={handleResetSettings}
            >
              Reset to Default
            </Button>
            <Button
              variant="contained"
              startIcon={<SaveIcon />}
              onClick={handleSaveSettings}
              disabled={!hasChanges || saving}
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}

export default AudioMonitoringSettings;