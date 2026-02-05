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
} from '@mui/icons-material';

function Login({ onLogin }) {
  const theme = useTheme();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isMaximized, setIsMaximized] = useState(false);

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

  // Fill demo credentials for testing
  const fillDemoCredentials = () => {
    setFormData({
      email: 'admin@demo.com',
      password: 'admin123'
    });
    setError('');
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
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Window Controls - Must be above title bar */}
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

      {/* Left Side - Beautiful Image with Overlay */}
      <Box
        sx={{
          flex: 1,
          position: 'relative',
          backgroundImage: 'url("https://images.unsplash.com/photo-1481627834876-b7833e8f5570?ixlib=rb-4.0.3&auto=format&fit=crop&w=2000&q=80")',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.8)} 0%, ${alpha(theme.palette.secondary.main, 0.6)} 100%)`,
            backdropFilter: 'blur(1px)',
          }
        }}
      >
        {/* Content Overlay */}
        <Box
          sx={{
            position: 'relative',
            zIndex: 1,
            textAlign: 'center',
            color: 'white',
            p: 4,
            maxWidth: 500,
          }}
        >
          {/* Logo */}
          <Box
            sx={{
              position: 'relative',
              display: 'inline-block',
              mb: 3,
              p: 2,
              borderRadius: '50%',
              backgroundColor: 'rgba(255, 255, 255, 0.95)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.2)',
              backdropFilter: 'blur(10px)',
              border: '2px solid rgba(255, 255, 255, 0.3)',
            }}
          >
            <Box
              component="img"
              src="./logo.png"
              alt="Tarteel-e-Quran Logo"
              sx={{
                width: 100,
                height: 100,
                objectFit: 'contain',
                display: 'block',
              }}
            />
          </Box>

          <Typography
            variant="h6"
            sx={{
              fontWeight: 400,
              opacity: 0.9,
              textShadow: '0 1px 5px rgba(0,0,0,0.2)',
              fontSize: { xs: '1rem', md: '1.25rem' }
            }}
          >
            Admin Management Portal
          </Typography>

          <Typography
            variant="body1"
            sx={{
              mt: 2,
              opacity: 0.8,
              textShadow: '0 1px 3px rgba(0,0,0,0.2)',
              fontSize: { xs: '0.9rem', md: '1rem' }
            }}
          >
            Secure access to system administration and user management
          </Typography>
        </Box>
      </Box>

      {/* Right Side - Login Form */}
      <Box
        sx={{
          width: { xs: '100%', md: 480 },
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: theme.palette.background.default,
          position: 'relative',
          p: 3,
        }}
      >
        <Container maxWidth="sm">
          <Box sx={{
            p: { xs: 3, md: 4 },
          }}>
            {/* Header */}
            <Box textAlign="center" mb={4}>
              <Avatar
                sx={{
                  width: 64,
                  height: 64,
                  backgroundColor: theme.palette.primary.main,
                  margin: '0 auto',
                  mb: 2,
                  boxShadow: `0 4px 20px ${alpha(theme.palette.primary.main, 0.3)}`,
                }}
              >
                <AdminIcon sx={{ fontSize: 32, color: 'white' }} />
              </Avatar>

              <Typography
                variant="h4"
                gutterBottom
                sx={{
                  fontWeight: 700,
                  color: theme.palette.primary.main,
                  mb: 1,
                }}
              >
                Admin Portal
              </Typography>

              <Typography
                variant="body1"
                color="text.secondary"
                sx={{ fontSize: '1.1rem' }}
              >
                Welcome! Sign in to access admin panel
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
                type="password"
                value={formData.password}
                onChange={handleChange}
                margin="normal"
                required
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

              <Button
                type="button"
                variant="outlined"
                fullWidth
                onClick={fillDemoCredentials}
                disabled={loading}
                sx={{
                  mb: 2,
                  py: 1.2,
                  borderRadius: 2,
                  textTransform: 'none',
                  fontSize: '1rem',
                  fontWeight: 500,
                  borderColor: theme.palette.primary.main,
                  color: theme.palette.primary.main,
                  '&:hover': {
                    borderColor: theme.palette.primary.dark,
                    backgroundColor: alpha(theme.palette.primary.main, 0.04),
                  },
                }}
              >
                Fill Demo Credentials
              </Button>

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
                }}
              >
                <SecurityIcon sx={{ fontSize: 16 }} />
                Admin access required • Secure login
              </Typography>
            </Box>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}

export default Login;