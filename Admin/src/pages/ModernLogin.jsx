import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  TextField,
  Button,
  Typography,
  Alert,
  CircularProgress,
  Container,
  Avatar,
  IconButton,
  useTheme,
  alpha,
  FormControlLabel,
  Checkbox,
} from '@mui/material';
import {
  AdminPanelSettings as AdminIcon,
  Email as EmailIcon,
  Lock as LockIcon,
  Minimize as MinimizeIcon,
  CropSquare as MaximizeIcon,
  FilterNone as RestoreIcon,
  Close as CloseIcon,
  Security as SecurityIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
} from '@mui/icons-material';

function ModernLogin({ onLogin }) {
  const theme = useTheme();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isMaximized, setIsMaximized] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Load saved credentials on mount
  useEffect(() => {
    const savedEmail = localStorage.getItem('admin_remembered_email');
    const savedPassword = localStorage.getItem('admin_remembered_password');
    if (savedEmail) {
      setFormData(prev => ({
        ...prev,
        email: savedEmail,
        password: savedPassword || ''
      }));
      setRememberMe(true);
    }
  }, []);

  // Track window state changes
  useEffect(() => {
    const handleResize = () => {
      // Detect maximized state by comparing screen dimensions
      const isFullScreen = window.innerWidth === window.screen.width &&
                          window.innerHeight === window.screen.height;
      setIsMaximized(isFullScreen);
    };

    // Check initial state
    handleResize();

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await onLogin(formData.email, formData.password);
      if (!result.success) {
        setError(result.error || 'Login failed');
      } else {
        // Save or clear remembered credentials
        if (rememberMe) {
          localStorage.setItem('admin_remembered_email', formData.email);
          localStorage.setItem('admin_remembered_password', formData.password);
        } else {
          localStorage.removeItem('admin_remembered_email');
          localStorage.removeItem('admin_remembered_password');
        }

        // Expand window after successful login
        if (window.electronAPI && window.electronAPI.expandWindowAfterLogin) {
          await window.electronAPI.expandWindowAfterLogin();
        }
      }
    } catch (error) {
      setError('An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };


  const handleMinimize = async () => {
    try {
      console.log('🔧 Admin: Minimize button clicked, electronAPI available:', !!window.electronAPI);
      if (window.electronAPI) {
        console.log('🔧 Admin: Calling electronAPI.minimize...');
        await window.electronAPI.minimize();
        console.log('🔧 Admin: Minimize call completed');
      } else {
        console.error('❌ Admin: electronAPI not available');
      }
    } catch (error) {
      console.error('❌ Admin: Failed to minimize window:', error);
    }
  };

  const handleMaximize = async () => {
    try {
      console.log('🔧 Admin: Maximize button clicked');
      if (window.electronAPI) {
        await window.electronAPI.maximize();
        setIsMaximized(!isMaximized);
      }
    } catch (error) {
      console.error('❌ Admin: Failed to maximize window:', error);
    }
  };

  const handleClose = async () => {
    try {
      console.log('🔧 Admin: Close button clicked');
      if (window.electronAPI) {
        await window.electronAPI.close();
      }
    } catch (error) {
      console.error('❌ Admin: Failed to close window:', error);
    }
  };

  return (
    <Box sx={{
      height: '100vh',
      width: '100vw',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      overflow: 'hidden',
      background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.05)} 0%, ${alpha(theme.palette.background.default, 1)} 50%, ${alpha(theme.palette.secondary.main, 0.05)} 100%)`,
    }}>
      {/* Window Controls */}
      <Box
        sx={{
          position: 'fixed',
          top: 7,
          right: 8,
          display: 'flex',
          gap: 0.5,
          zIndex: 1001,
          WebkitAppRegion: 'no-drag !important',
          pointerEvents: 'auto !important',
        }}
      >
        <IconButton
          size="small"
          onClick={handleMinimize}
          sx={{
            width: 32,
            height: 32,
            borderRadius: '8px',
            backgroundColor: alpha(theme.palette.primary.main, 0.15),
            color: theme.palette.primary.main,
            backdropFilter: 'blur(10px)',
            border: `1px solid ${alpha(theme.palette.primary.main, 0.3)}`,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
            WebkitAppRegion: 'no-drag !important',
            pointerEvents: 'auto !important',
            cursor: 'pointer !important',
            '&:hover': {
              backgroundColor: alpha(theme.palette.primary.main, 0.25),
              borderColor: theme.palette.primary.main,
              transform: 'scale(1.05)',
              boxShadow: '0 4px 12px rgba(85, 107, 47, 0.2)',
            },
            '&:active': {
              transform: 'scale(0.95)',
            },
            transition: 'all 0.2s ease-in-out',
          }}
        >
          <MinimizeIcon sx={{ fontSize: 16, transform: 'translateY(-2px)', pointerEvents: 'none' }} />
        </IconButton>

        <IconButton
          size="small"
          onClick={handleMaximize}
          sx={{
            width: 32,
            height: 32,
            borderRadius: '8px',
            backgroundColor: alpha(theme.palette.primary.main, 0.15),
            color: theme.palette.primary.main,
            backdropFilter: 'blur(10px)',
            border: `1px solid ${alpha(theme.palette.primary.main, 0.3)}`,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
            WebkitAppRegion: 'no-drag !important',
            pointerEvents: 'auto !important',
            cursor: 'pointer !important',
            '&:hover': {
              backgroundColor: alpha(theme.palette.primary.main, 0.25),
              borderColor: theme.palette.primary.main,
              transform: 'scale(1.05)',
              boxShadow: '0 4px 12px rgba(85, 107, 47, 0.2)',
            },
            '&:active': {
              transform: 'scale(0.95)',
            },
            transition: 'all 0.2s ease-in-out',
          }}
        >
          {isMaximized ? (
            <RestoreIcon sx={{ fontSize: 16, pointerEvents: 'none' }} />
          ) : (
            <MaximizeIcon sx={{ fontSize: 16, pointerEvents: 'none' }} />
          )}
        </IconButton>

        <IconButton
          size="small"
          onClick={handleClose}
          sx={{
            width: 32,
            height: 32,
            borderRadius: '8px',
            backgroundColor: 'rgba(232, 17, 35, 0.15)',
            color: '#E81123',
            backdropFilter: 'blur(10px)',
            border: `1px solid rgba(232, 17, 35, 0.3)`,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
            WebkitAppRegion: 'no-drag !important',
            pointerEvents: 'auto !important',
            cursor: 'pointer !important',
            '&:hover': {
              backgroundColor: '#E81123',
              color: '#FFFFFF',
              borderColor: '#E81123',
              transform: 'scale(1.05)',
              boxShadow: '0 4px 12px rgba(232, 17, 35, 0.3)',
            },
            '&:active': {
              transform: 'scale(0.95)',
            },
            transition: 'all 0.2s ease-in-out',
          }}
        >
          <CloseIcon sx={{ fontSize: 16, pointerEvents: 'none' }} />
        </IconButton>
      </Box>

      {/* Centered Login Form */}
      <Container maxWidth="sm">
        <Paper
          elevation={8}
          sx={{
            p: { xs: 3, md: 5 },
            borderRadius: 4,
            backgroundColor: alpha(theme.palette.background.paper, 0.98),
            backdropFilter: 'blur(20px)',
            border: `1px solid ${alpha(theme.palette.primary.main, 0.1)}`,
            boxShadow: `0 20px 60px ${alpha(theme.palette.primary.main, 0.15)}`,
          }}
        >
          {/* Logo */}
          <Box textAlign="center" mb={3}>
            <Box
              component="img"
              src="./logo.svg"
              alt="Sheikh Saad Nomani Academy Logo"
              sx={{
                width: { xs: 120, md: 150 },
                height: { xs: 120, md: 150 },
                objectFit: 'contain',
                margin: '0 auto',
                mb: 2,
              }}
            />

            <Typography
              variant="h4"
              gutterBottom
              sx={{
                fontWeight: 700,
                color: theme.palette.primary.main,
                mb: 2,
              }}
            >
              Admin Portal
            </Typography>

            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                fontSize: '0.95rem',
                fontStyle: 'italic',
                display: 'block',
                opacity: 0.75,
                fontWeight: 500
              }}
            >
              Powered by Multaqa
            </Typography>
          </Box>

          {/* Error Alert */}
          {error && (
            <Alert
              severity="error"
              sx={{
                mb: 3,
                borderRadius: 2,
                '& .MuiAlert-message': {
                  fontSize: '0.95rem',
                }
              }}
            >
              {error}
            </Alert>
          )}

          {/* Login Form */}
          <Box component="form" onSubmit={handleSubmit} sx={{ width: '100%' }}>
              <TextField
                fullWidth
                label="Email Address"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                margin="normal"
                required
                autoFocus
                sx={{
                  mb: 2,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2,
                    '& fieldset': {
                      borderColor: theme.palette.divider,
                      borderWidth: '1px',
                    },
                    '&:hover fieldset': {
                      borderColor: theme.palette.primary.main,
                    },
                    '&.Mui-focused fieldset': {
                      borderColor: theme.palette.primary.main,
                      borderWidth: '2px',
                    },
                  },
                  '& .MuiInputLabel-root': {
                    color: theme.palette.text.secondary,
                    '&.Mui-focused': {
                      color: theme.palette.primary.main,
                    },
                  },
                }}
              />

              <TextField
                fullWidth
                label="Password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={formData.password}
                onChange={handleChange}
                margin="normal"
                required
                InputProps={{
                  endAdornment: (
                    <IconButton
                      onClick={() => setShowPassword(!showPassword)}
                      edge="end"
                      sx={{
                        color: theme.palette.text.secondary,
                        '&:hover': {
                          color: theme.palette.primary.main,
                        },
                      }}
                    >
                      {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  ),
                }}
                sx={{
                  mb: 3,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2,
                    '& fieldset': {
                      borderColor: theme.palette.divider,
                      borderWidth: '1px',
                    },
                    '&:hover fieldset': {
                      borderColor: theme.palette.primary.main,
                    },
                    '&.Mui-focused fieldset': {
                      borderColor: theme.palette.primary.main,
                      borderWidth: '2px',
                    },
                  },
                  '& .MuiInputLabel-root': {
                    color: theme.palette.text.secondary,
                    '&.Mui-focused': {
                      color: theme.palette.primary.main,
                    },
                  },
                }}
              />

              <FormControlLabel
                control={
                  <Checkbox
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    sx={{
                      color: theme.palette.primary.main,
                      '&.Mui-checked': {
                        color: theme.palette.primary.main,
                      },
                    }}
                  />
                }
                label="Remember me"
                sx={{
                  mb: 2,
                  '& .MuiFormControlLabel-label': {
                    fontSize: '0.9rem',
                    color: theme.palette.text.secondary,
                  },
                }}
              />

              <Button
                type="submit"
                fullWidth
                variant="contained"
                disabled={loading}
                sx={{
                  py: 1.5,
                  borderRadius: 2,
                  textTransform: 'none',
                  fontSize: '1.1rem',
                  fontWeight: 600,
                  background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
                  boxShadow: `0 4px 16px ${alpha(theme.palette.primary.main, 0.4)}`,
                  '&:hover': {
                    background: `linear-gradient(135deg, ${theme.palette.primary.dark} 0%, ${theme.palette.primary.main} 100%)`,
                    boxShadow: `0 6px 24px ${alpha(theme.palette.primary.main, 0.5)}`,
                    transform: 'translateY(-2px)',
                  },
                  '&:disabled': {
                    background: theme.palette.action.disabledBackground,
                    color: theme.palette.action.disabled,
                  },
                  transition: 'all 0.3s ease-in-out',
                }}
              >
                {loading ? (
                  <CircularProgress size={24} color="inherit" />
                ) : (
                  'Sign In to Admin Panel'
                )}
            </Button>
          </Box>

          {/* Footer */}
          <Box textAlign="center" mt={3}>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.5,
                mb: 1,
              }}
            >
              <SecurityIcon sx={{ fontSize: 16 }} />
              Admin access required • Secure login
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{
                fontSize: '0.8rem',
                display: 'block',
                opacity: 0.65,
                fontWeight: 500,
                letterSpacing: '0.5px'
              }}
            >
              © Multaqa Platform - All Rights Reserved
            </Typography>
          </Box>
        </Paper>
      </Container>
    </Box>
  );
}

export default ModernLogin;
