import { createTheme } from '@mui/material/styles';

// Modern 2025 Desktop App Theme for Admin App
export const modernTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#73390A', // Saad Nomani Academy brown
      light: '#8B4A0F',
      dark: '#5A2D08',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#DB9E30', // Gold accent
      light: '#E8B961',
      dark: '#C08A1F',
      contrastText: '#FFFFFF',
    },
    background: {
      default: '#FAF0E0', // Cream background
      paper: '#FFFFFF', // White card/panel background
      surface: '#FAF0E0', // Cream surface elements
    },
    surface: {
      main: '#FAF0E0',
      light: '#FFFFFF',
      dark: '#F5E6D3',
    },
    text: {
      primary: 'rgba(0, 0, 0, 0.87)',
      secondary: 'rgba(0, 0, 0, 0.6)',
      disabled: 'rgba(0, 0, 0, 0.38)',
    },
    divider: 'rgba(44, 44, 44, 0.12)',
    error: {
      main: '#D32F2F',
      light: '#EF5350',
      dark: '#C62828',
    },
    warning: {
      main: '#F57C00',
      light: '#FF9800',
      dark: '#E65100',
    },
    success: {
      main: '#388E3C',
      light: '#4CAF50',
      dark: '#2E7D32',
    },
    info: {
      main: '#73390A',
      light: '#8B4A0F',
      dark: '#5A2D08',
    },
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h1: {
      fontSize: '2.5rem',
      fontWeight: 700,
      letterSpacing: '-0.02em',
    },
    h2: {
      fontSize: '2rem',
      fontWeight: 600,
      letterSpacing: '-0.01em',
    },
    h3: {
      fontSize: '1.75rem',
      fontWeight: 600,
      letterSpacing: '-0.01em',
    },
    h4: {
      fontSize: '1.5rem',
      fontWeight: 600,
      letterSpacing: '-0.005em',
    },
    h5: {
      fontSize: '1.25rem',
      fontWeight: 600,
    },
    h6: {
      fontSize: '1.125rem',
      fontWeight: 600,
    },
    body1: {
      fontSize: '0.875rem',
      lineHeight: 1.6,
    },
    body2: {
      fontSize: '0.75rem',
      lineHeight: 1.5,
    },
    button: {
      fontSize: '0.875rem',
      fontWeight: 500,
      textTransform: 'none',
      letterSpacing: '0.02em',
    },
    caption: {
      fontSize: '0.75rem',
      fontWeight: 400,
      letterSpacing: '0.03em',
    },
  },
  shape: {
    borderRadius: 12,
  },
  shadows: [
    'none',
    '0px 2px 4px rgba(0, 0, 0, 0.2)',
    '0px 4px 8px rgba(0, 0, 0, 0.25)',
    '0px 8px 16px rgba(0, 0, 0, 0.3)',
    '0px 12px 24px rgba(0, 0, 0, 0.35)',
    '0px 16px 32px rgba(0, 0, 0, 0.4)',
    // ... add more shadows as needed
    '0px 2px 4px rgba(0, 0, 0, 0.2)',
    '0px 4px 8px rgba(0, 0, 0, 0.25)',
    '0px 8px 16px rgba(0, 0, 0, 0.3)',
    '0px 12px 24px rgba(0, 0, 0, 0.35)',
    '0px 16px 32px rgba(0, 0, 0, 0.4)',
    '0px 20px 40px rgba(0, 0, 0, 0.45)',
    '0px 24px 48px rgba(0, 0, 0, 0.5)',
    '0px 28px 56px rgba(0, 0, 0, 0.55)',
    '0px 32px 64px rgba(0, 0, 0, 0.6)',
    '0px 36px 72px rgba(0, 0, 0, 0.65)',
    '0px 40px 80px rgba(0, 0, 0, 0.7)',
    '0px 44px 88px rgba(0, 0, 0, 0.75)',
    '0px 48px 96px rgba(0, 0, 0, 0.8)',
    '0px 52px 104px rgba(0, 0, 0, 0.85)',
    '0px 56px 112px rgba(0, 0, 0, 0.9)',
    '0px 60px 120px rgba(0, 0, 0, 0.95)',
    '0px 64px 128px rgba(0, 0, 0, 1.0)',
    '0px 68px 136px rgba(0, 0, 0, 1.0)',
    '0px 72px 144px rgba(0, 0, 0, 1.0)',
  ],
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          scrollbarWidth: 'thin',
          scrollbarColor: '#73390A #FAF0E0',
          '&::-webkit-scrollbar': {
            width: '8px',
          },
          '&::-webkit-scrollbar-track': {
            background: '#FAF0E0',
          },
          '&::-webkit-scrollbar-thumb': {
            background: '#73390A',
            borderRadius: '4px',
          },
          '&::-webkit-scrollbar-thumb:hover': {
            background: '#5A2D08',
          },
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          padding: '10px 20px',
          backdropFilter: 'blur(10px)',
          transition: 'all 0.2s ease-in-out',
          '&:hover': {
            transform: 'translateY(-1px)',
            boxShadow: '0px 8px 16px rgba(115, 57, 10, 0.3)',
          },
        },
        contained: {
          backgroundColor: '#73390A',
          boxShadow: '0px 4px 12px rgba(115, 57, 10, 0.4)',
          '&:hover': {
            backgroundColor: '#5A2D08',
          },
        },
        outlined: {
          borderColor: 'rgba(115, 57, 10, 0.5)',
          backgroundColor: 'rgba(115, 57, 10, 0.1)',
          backdropFilter: 'blur(10px)',
          '&:hover': {
            borderColor: '#73390A',
            backgroundColor: 'rgba(115, 57, 10, 0.2)',
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundColor: '#FFFFFF',
          backdropFilter: 'blur(20px)',
          border: 'none',
          borderRadius: 16,
          boxShadow: '0px 4px 20px rgba(0, 0, 0, 0.1)',
          transition: 'all 0.3s ease-in-out',
          '&:hover': {
            transform: 'translateY(-2px)',
            boxShadow: '0px 8px 28px rgba(0, 0, 0, 0.15)',
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundColor: '#FFFFFF',
          backdropFilter: 'blur(20px)',
          border: 'none',
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: '#FFFFFF',
          border: 'none',
          backdropFilter: 'blur(20px)',
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: '#FFFFFF',
          backdropFilter: 'blur(20px)',
          border: 'none',
          boxShadow: '0px 4px 20px rgba(0, 0, 0, 0.1)',
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          margin: '4px 8px',
          transition: 'all 0.2s ease-in-out',
          '&:hover': {
            backgroundColor: 'rgba(115, 57, 10, 0.08)',
            transform: 'translateX(4px)',
          },
          '&.Mui-selected': {
            backgroundColor: 'rgba(115, 57, 10, 0.2)',
            borderLeft: '3px solid #73390A',
            '&:hover': {
              backgroundColor: 'rgba(115, 57, 10, 0.25)',
            },
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          backdropFilter: 'blur(10px)',
          border: 'none',
        },
        filled: {
          backgroundColor: 'rgba(115, 57, 10, 0.2)',
          color: '#5A2D08',
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            backdropFilter: 'blur(10px)',
            borderRadius: 8,
            '& fieldset': {
              borderColor: 'rgba(115, 57, 10, 0.2)',
            },
            '&:hover fieldset': {
              borderColor: 'rgba(115, 57, 10, 0.5)',
            },
            '&.Mui-focused fieldset': {
              borderColor: '#73390A',
            },
          },
        },
      },
    },
  },
});

export default modernTheme;