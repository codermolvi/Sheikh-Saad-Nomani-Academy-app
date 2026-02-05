import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  Typography,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Avatar,
  Chip,
  Box,
  Divider,
  useTheme,
  alpha,
} from '@mui/material';
import {
  Person as PersonIcon,
  Circle as CircleIcon,
} from '@mui/icons-material';
import { API_BASE_URL } from '../config/environment';

function UserActivityMonitor({ apiClient }) {
  const theme = useTheme();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUsers();
    
    // Refresh every 5 minutes (reduced from 60s to save Firebase quota)
    const interval = setInterval(loadUsers, 300000);
    
    return () => clearInterval(interval);
  }, []);

  const loadUsers = async () => {
    try {
      const token = localStorage.getItem('auth_token');
      if (!token) {
        loadMockUsers();
        return;
      }

      const response = await fetch(`${API_BASE_URL}/users`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.users) {
          // Sort by role and then by online status
          const sortedUsers = data.users
            .sort((a, b) => {
              // Admin first, then teachers, then students
              const roleOrder = { admin: 0, teacher: 1, student: 2 };
              if (roleOrder[a.role] !== roleOrder[b.role]) {
                return roleOrder[a.role] - roleOrder[b.role];
              }
              // Online users first within each role
              if (a.online !== b.online) {
                return b.online - a.online;
              }
              return a.name.localeCompare(b.name);
            })
            .slice(0, 10); // Show only top 10 users

          setUsers(sortedUsers);
          console.log(`✅ Loaded ${sortedUsers.length} users activity`);
        } else {
          loadMockUsers();
        }
      } else {
        loadMockUsers();
      }
      
      setLoading(false);
    } catch (error) {
      console.error('Failed to load user activity:', error);
      loadMockUsers();
      setLoading(false);
    }
  };

  const loadMockUsers = () => {
    setUsers([
      {
        id: 'mock-admin',
        name: 'System Admin',
        email: 'admin@demo.com',
        role: 'admin',
        online: true,
        lastSeen: new Date()
      },
      {
        id: 'mock-teacher',
        name: 'Sample Teacher',
        role: 'teacher',
        online: false,
        lastSeen: new Date(Date.now() - 1800000) // 30 minutes ago
      },
      {
        id: 'mock-student',
        name: 'Sample Student',
        role: 'student',
        online: false,
        lastSeen: new Date(Date.now() - 3600000) // 1 hour ago
      }
    ]);
    setLoading(false);
  };

  const getStatusColor = (user) => {
    if (user.online) return 'success';
    
    const lastSeen = new Date(user.lastSeen);
    const minutesAgo = (Date.now() - lastSeen.getTime()) / (1000 * 60);
    
    if (minutesAgo < 5) return 'warning';
    return 'default';
  };

  const getStatusText = (user) => {
    if (user.online) return 'Online';
    
    const lastSeen = new Date(user.lastSeen);
    const minutesAgo = Math.floor((Date.now() - lastSeen.getTime()) / (1000 * 60));
    
    if (minutesAgo < 1) return 'Just now';
    if (minutesAgo < 60) return `${minutesAgo}m ago`;
    
    const hoursAgo = Math.floor(minutesAgo / 60);
    if (hoursAgo < 24) return `${hoursAgo}h ago`;
    
    const daysAgo = Math.floor(hoursAgo / 24);
    return `${daysAgo}d ago`;
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'admin': return 'error';
      case 'teacher': return 'primary';
      case 'student': return 'info';
      default: return 'default';
    }
  };

  return (
    <Card sx={{
      background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.1)} 0%, ${alpha(theme.palette.primary.main, 0.05)} 100%)`,
      border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
    }}>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          User Activity
        </Typography>
        
        {loading ? (
          <Typography color="text.secondary">Loading...</Typography>
        ) : (
          <List dense>
            {users.map((user, index) => (
              <React.Fragment key={user.id}>
                <ListItem sx={{ px: 0 }}>
                  <ListItemAvatar>
                    <Avatar sx={{
                      width: 32,
                      height: 32,
                      bgcolor: alpha(theme.palette.primary.main, 0.1),
                      color: theme.palette.primary.main,
                    }}>
                      <PersonIcon fontSize="small" />
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="body2" sx={{ flexGrow: 1 }}>
                          {user.name}
                        </Typography>
                        <Chip
                          size="small"
                          label={user.role}
                          sx={{
                            minWidth: 60,
                            fontSize: '0.7rem',
                            backgroundColor: alpha(theme.palette.primary.main, 0.2),
                            color: theme.palette.primary.main,
                            fontWeight: 600,
                          }}
                        />
                      </Box>
                    }
                    secondary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                        <CircleIcon 
                          sx={{ 
                            fontSize: 8,
                            color: user.online ? '#4caf50' : '#bdbdbd'
                          }} 
                        />
                        <Typography variant="caption" color="text.secondary">
                          {getStatusText(user)}
                        </Typography>
                      </Box>
                    }
                  />
                </ListItem>
                {index < users.length - 1 && <Divider variant="inset" component="li" />}
              </React.Fragment>
            ))}
          </List>
        )}
        
        <Box sx={{ mt: 2, textAlign: 'center' }}>
          <Typography variant="caption" color="text.secondary">
            Showing recent activity • Updates every 5 minutes
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
}

export default UserActivityMonitor;