import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCall } from '../contexts/CallContext';
import { useCache } from '../contexts/CacheContext';
import UserService from '../services/UserService';
import { API_BASE_URL } from '../config/environment.js';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Avatar,
  Chip,
  IconButton,
  Button,
  TextField,
  InputAdornment,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  Tooltip,
  Paper,
  useTheme,
  alpha,
  Zoom,
} from '@mui/material';
import {
  Search as SearchIcon,
  FilterList as FilterIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  MoreVert as MoreVertIcon,
  Person as PersonIcon,
  School as SchoolIcon,
  AdminPanelSettings as AdminIcon,
  Circle as CircleIcon,
  Group as GroupIcon,
  PersonAdd as PersonAddIcon,
  Check as CheckIcon,
  Close as CloseIcon,
  Language as LanguageIcon,
  Chat as ChatIcon,
  Videocam as VideocamIcon,
  Block as BlockIcon,
  CheckCircleOutline as EnableIcon,
} from '@mui/icons-material';

// Modern User Row Component - Memoized to prevent unnecessary re-renders
const UserRow = React.memo(function UserRow({ user, onEdit, onDelete, onAssign, onSetLanguage, onChat, onCall, onToggleActive }) {
  const theme = useTheme();
  const [anchorEl, setAnchorEl] = useState(null);
  const [isCalling, setIsCalling] = useState(false);
  
  const handleMenuOpen = (event) => {
    setAnchorEl(event.currentTarget);
  };
  
  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const getRoleIcon = (role) => {
    switch (role) {
      case 'admin': return <AdminIcon />;
      case 'teacher': return <SchoolIcon />;
      case 'student': return <PersonIcon />;
      default: return <PersonIcon />;
    }
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'admin': return theme.palette.warning.main;
      case 'teacher': return theme.palette.secondary.main;
      case 'student': return theme.palette.primary.main;
      default: return theme.palette.text.secondary;
    }
  };

  const getStatusColor = (status) => {
    if (status === 'disabled') {
      return theme.palette.error.main;
    }
    return status === 'online' ? theme.palette.success.main : theme.palette.text.disabled;
  };

  // Get background color based on role
  const getRowBackgroundColor = (role) => {
    switch (role) {
      case 'teacher':
        return '#f3e5f5'; // Light purple
      case 'student':
        return '#e3f2fd'; // Light blue
      case 'parent':
        return '#e0f2f1'; // Light teal
      case 'admin':
        return '#fff3e0'; // Light orange
      default:
        return 'transparent';
    }
  };

  const getRowHoverColor = (role) => {
    switch (role) {
      case 'teacher':
        return '#e1bee7'; // Darker purple on hover
      case 'student':
        return '#bbdefb'; // Darker blue on hover
      case 'parent':
        return '#b2dfdb'; // Darker teal on hover
      case 'admin':
        return '#ffe0b2'; // Darker orange on hover
      default:
        return alpha(theme.palette.primary.main, 0.02);
    }
  };

  return (
    <TableRow
      hover
      sx={{
        cursor: 'pointer',
        backgroundColor: getRowBackgroundColor(user.role),
        opacity: user.isActive === false ? 0.6 : 1,
        '&:hover': {
          backgroundColor: getRowHoverColor(user.role),
        },
        '&.Mui-selected': {
          backgroundColor: alpha(theme.palette.primary.main, 0.12),
          '&:hover': {
            backgroundColor: alpha(theme.palette.primary.main, 0.15),
          },
        },
      }}
    >
      <TableCell>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ position: 'relative' }}>
            <Avatar
              sx={{
                width: 40,
                height: 40,
                backgroundColor: getRoleColor(user.role),
              }}
            >
              {(user.name || user.email?.split('@')[0])?.charAt(0)?.toUpperCase()}
            </Avatar>
            <CircleIcon
              sx={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                fontSize: 12,
                color: getStatusColor(user.status),
                backgroundColor: theme.palette.background.paper,
                borderRadius: '50%',
              }}
            />
          </Box>
          
          <Box>
            <Typography variant="body2" fontWeight={600}>
              {user.name || user.email?.split('@')[0] || 'Unknown User'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {user.email}
            </Typography>
          </Box>
        </Box>
      </TableCell>
      
      <TableCell>
        <Chip
          icon={getRoleIcon(user.role)}
          label={user.role}
          size="small"
          sx={{
            backgroundColor: alpha(getRoleColor(user.role), 0.1),
            color: getRoleColor(user.role),
            border: `1px solid ${alpha(getRoleColor(user.role), 0.3)}`,
            fontWeight: 500,
          }}
        />
      </TableCell>
      
      <TableCell>
        <Chip
          icon={<CircleIcon sx={{ fontSize: 8 }} />}
          label={user.status}
          size="small"
          variant="outlined"
          sx={{
            borderColor: getStatusColor(user.status),
            color: getStatusColor(user.status),
          }}
        />
      </TableCell>
      
      <TableCell>
        {user.role === 'student' ? (
          // Students: Show assigned teacher
          user.assignedTo ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Avatar sx={{ width: 24, height: 24, fontSize: '0.75rem' }}>
                {user.assignedTo.charAt(0)}
              </Avatar>
              <Typography variant="caption">
                {user.assignedTo} <span style={{ color: theme.palette.text.secondary }}>(Teacher)</span>
              </Typography>
            </Box>
          ) : (
            <Typography variant="caption" color="text.disabled">
              No teacher
            </Typography>
          )
        ) : user.role === 'teacher' ? (
          // Teachers: Show student name if 1, hoverable chip if multiple
          user.studentCount === 0 ? (
            <Typography variant="caption" color="text.disabled">
              No students
            </Typography>
          ) : user.studentCount === 1 && user.studentNames && user.studentNames.length === 1 ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Avatar sx={{ width: 24, height: 24, fontSize: '0.75rem' }}>
                {user.studentNames[0].charAt(0)}
              </Avatar>
              <Typography variant="caption">
                {user.studentNames[0]} <span style={{ color: theme.palette.text.secondary }}>(Student)</span>
              </Typography>
            </Box>
          ) : (
            <Tooltip
              title={
                <Box sx={{ p: 0.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
                    Students:
                  </Typography>
                  {user.studentNames && user.studentNames.length > 0 ? (
                    user.studentNames.map((name, idx) => (
                      <Typography key={idx} variant="caption" sx={{ display: 'block' }}>
                        • {name}
                      </Typography>
                    ))
                  ) : (
                    <Typography variant="caption" sx={{ fontStyle: 'italic' }}>
                      No student details available
                    </Typography>
                  )}
                </Box>
              }
              arrow
            >
              <Chip
                label={`${user.studentCount} student${user.studentCount !== 1 ? 's' : ''}`}
                size="small"
                variant="outlined"
                sx={{
                  borderColor: alpha(theme.palette.info.main, 0.3),
                  color: theme.palette.info.main,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                  '&:hover': {
                    backgroundColor: alpha(theme.palette.info.main, 0.1),
                    borderColor: theme.palette.info.main,
                  },
                }}
              />
            </Tooltip>
          )
        ) : user.role === 'parent' ? (
          // Parents: Show child name if 1, hoverable chip if multiple
          (() => {
            if (user.childrenCount === 0) {
              return (
                <Typography variant="caption" color="text.disabled">
                  No children
                </Typography>
              );
            } else if (user.childrenCount === 1 && user.childrenNames && user.childrenNames.length === 1) {
              return (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Avatar sx={{ width: 24, height: 24, fontSize: '0.75rem' }}>
                    {user.childrenNames[0].charAt(0)}
                  </Avatar>
                  <Typography variant="caption">
                    {user.childrenNames[0]} <span style={{ color: theme.palette.text.secondary }}>(Child)</span>
                  </Typography>
                </Box>
              );
            } else {
              return (
                <Tooltip
                  title={
                    <Box sx={{ p: 0.5 }}>
                      <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
                        Children:
                      </Typography>
                      {user.childrenNames && user.childrenNames.length > 0 ? (
                        user.childrenNames.map((name, idx) => (
                          <Typography key={idx} variant="caption" sx={{ display: 'block' }}>
                            • {name}
                          </Typography>
                        ))
                      ) : (
                        <Typography variant="caption" sx={{ fontStyle: 'italic' }}>
                          No children details available
                        </Typography>
                      )}
                    </Box>
                  }
                  arrow
                >
                  <Chip
                    label={`${user.childrenCount} child${user.childrenCount !== 1 ? 'ren' : ''}`}
                    size="small"
                    variant="outlined"
                    sx={{
                      borderColor: alpha(theme.palette.secondary.main, 0.3),
                      color: theme.palette.secondary.main,
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                      '&:hover': {
                        backgroundColor: alpha(theme.palette.secondary.main, 0.1),
                        borderColor: theme.palette.secondary.main,
                      },
                    }}
                  />
                </Tooltip>
              );
            }
          })()
        ) : (
          // Admins: Show dash
          <Typography variant="caption" color="text.disabled">
            -
          </Typography>
        )}
      </TableCell>
      
      <TableCell>
        <Typography variant="caption" color="text.secondary">
          {user.createdAt instanceof Date && !isNaN(user.createdAt.getTime())
            ? user.createdAt.toLocaleDateString()
            : 'N/A'}
        </Typography>
      </TableCell>

      <TableCell align="center">
        <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center' }}>
          {(user.role === 'teacher' || user.role === 'student' || user.role === 'parent') && (
            <>
              <Tooltip title="Start Chat" arrow>
                <IconButton
                  size="small"
                  onClick={() => onChat(user)}
                  sx={{
                    color: theme.palette.primary.main,
                    '&:hover': {
                      backgroundColor: alpha(theme.palette.primary.main, 0.1),
                    },
                  }}
                >
                  <ChatIcon fontSize="small" />
                </IconButton>
              </Tooltip>

              <Tooltip title="Start Video Call" arrow>
                <IconButton
                  size="small"
                  disabled={isCalling}
                  onClick={async () => {
                    setIsCalling(true);
                    await onCall(user);
                    setIsCalling(false);
                  }}
                  sx={{
                    color: isCalling ? theme.palette.text.disabled : theme.palette.success.main,
                    '&:hover': {
                      backgroundColor: alpha(theme.palette.success.main, 0.1),
                    },
                    '&:disabled': {
                      color: theme.palette.text.disabled,
                    },
                  }}
                >
                  {isCalling ? (
                    <Box
                      sx={{
                        width: 20,
                        height: 20,
                        border: '2px solid',
                        borderColor: theme.palette.text.disabled,
                        borderTopColor: 'transparent',
                        borderRadius: '50%',
                        animation: 'spin 1s linear infinite',
                        '@keyframes spin': {
                          '0%': { transform: 'rotate(0deg)' },
                          '100%': { transform: 'rotate(360deg)' },
                        },
                      }}
                    />
                  ) : (
                    <VideocamIcon fontSize="small" />
                  )}
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      </TableCell>

      <TableCell align="right">
        <IconButton size="small" onClick={handleMenuOpen}>
          <MoreVertIcon />
        </IconButton>
        
        <Menu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={handleMenuClose}
          PaperProps={{
            sx: {
              backgroundColor: theme.palette.background.paper,
              backdropFilter: 'blur(20px)',
              border: '1px solid',
              borderColor: theme.palette.divider,
            },
          }}
        >
          <MenuItem onClick={() => { handleMenuClose(); onEdit(user); }}>
            <EditIcon fontSize="small" sx={{ mr: 1 }} />
            Edit User
          </MenuItem>
          {user.role === 'student' && (
            <MenuItem onClick={() => { handleMenuClose(); onAssign(user); }}>
              <PersonAddIcon fontSize="small" sx={{ mr: 1 }} />
              Assign Teacher
            </MenuItem>
          )}
          {user.role === 'teacher' && (
            <MenuItem onClick={() => { handleMenuClose(); onSetLanguage(user); }}>
              <LanguageIcon fontSize="small" sx={{ mr: 1 }} />
              Set Language
            </MenuItem>
          )}
          <MenuItem
            onClick={() => { handleMenuClose(); onToggleActive(user); }}
            sx={{ color: user.isActive === false ? theme.palette.success.main : theme.palette.warning.main }}
          >
            {user.isActive === false ? (
              <EnableIcon fontSize="small" sx={{ mr: 1 }} />
            ) : (
              <BlockIcon fontSize="small" sx={{ mr: 1 }} />
            )}
            {user.isActive === false ? 'Enable User' : 'Disable User'}
          </MenuItem>
          <MenuItem
            onClick={() => { handleMenuClose(); onDelete(user); }}
            sx={{ color: theme.palette.error.main }}
          >
            <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
            Delete User
          </MenuItem>
        </Menu>
      </TableCell>
    </TableRow>
  );
});

// Modern Create/Edit User Dialog
function UserDialog({ open, onClose, user, onSave, parentOptions = [], teachers = [] }) {
  const theme = useTheme();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'student',
    assignedTeacher: '',
  });

  // Reset form data when dialog opens or user changes
  useEffect(() => {
    if (open) {
      if (user) {
        // Editing existing user
        setFormData({
          name: user.name || '',
          email: user.email || '',
          password: '',
          role: user.role || 'student',
          assignedTeacher: user.assignedTeacher || user.assignedTeacherId || '',
        });
      } else {
        // Creating new user - reset form
        setFormData({
          name: '',
          email: '',
          password: '',
          role: 'student',
          assignedTeacher: '',
        });
      }
    }
  }, [open, user]);

  const handleChange = (field) => (event) => {
    setFormData({ ...formData, [field]: event.target.value });
  };

  const handleSubmit = () => {
    // Validate form data
    if (!formData.name || !formData.email || (!user && !formData.password)) {
      alert('Please fill in all required fields');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      alert('Please enter a valid email address');
      return;
    }

    // Clean the form data
    const cleanedData = {
      name: formData.name.trim(),
      email: formData.email.trim().toLowerCase(),
      role: formData.role
    };

    // Only add password if it's provided (for new users or password updates)
    if (formData.password && formData.password.trim()) {
      cleanedData.password = formData.password;
    }

    // Add assigned teacher if provided for students
    if (formData.role === 'student' && formData.assignedTeacher) {
      cleanedData.assignedTeacher = formData.assignedTeacher;
    }

    onSave(cleanedData, []);
  };

  return (
    <Dialog 
      open={open} 
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      scroll="paper"
      TransitionComponent={Zoom}
      PaperProps={{
        sx: {
          backgroundColor: '#FFFFFF',
          backdropFilter: 'blur(20px)',
          border: '1px solid',
          borderColor: theme.palette.divider,
          borderRadius: 2,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          m: 2,
        },
      }}
    >
      <DialogTitle sx={{ borderBottom: '1px solid', borderColor: theme.palette.divider }}>
        <Typography variant="h6" fontWeight={600}>
          {user ? 'Edit User' : 'Create New User'}
        </Typography>
      </DialogTitle>
      
      <DialogContent sx={{
        pt: 3, pb: 1, px: 3, overflowY: 'auto', flex: 1,
        '&::-webkit-scrollbar': {
          width: '8px',
        },
        '&::-webkit-scrollbar-track': {
          backgroundColor: alpha(theme.palette.primary.main, 0.05),
          borderRadius: '10px',
        },
        '&::-webkit-scrollbar-thumb': {
          backgroundColor: alpha(theme.palette.primary.main, 0.3),
          borderRadius: '10px',
          '&:hover': {
            backgroundColor: alpha(theme.palette.primary.main, 0.5),
          },
        },
        scrollbarWidth: 'thin',
        scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
      }}>
        <TextField
          fullWidth
          label="Name"
          value={formData.name}
          onChange={handleChange('name')}
          sx={{ 
            mb: 2,
            mt: 2,
            '& .MuiInputLabel-root': {
              color: 'text.primary',
              transform: 'translate(14px, 16px) scale(1)',
            },
            '& .MuiInputLabel-root.MuiInputLabel-shrink': {
              transform: 'translate(14px, -9px) scale(0.75)',
            },
            '& .MuiInputLabel-root.Mui-focused': {
              color: theme.palette.primary.main,
            },
          }}
        />

        <TextField
          fullWidth
          label="Email"
          type="email"
          value={formData.email}
          onChange={handleChange('email')}
          sx={{ 
            mb: 2,
            '& .MuiInputLabel-root': {
              color: 'text.primary',
            },
            '& .MuiInputLabel-root.Mui-focused': {
              color: theme.palette.primary.main,
            },
          }}
        />
        
        {!user && (
          <TextField
            fullWidth
            label="Password"
            type="password"
            value={formData.password}
            onChange={handleChange('password')}
            sx={{
              mb: 2,
              '& .MuiInputLabel-root': {
                color: 'text.primary',
              },
              '& .MuiInputLabel-root.Mui-focused': {
                color: theme.palette.primary.main,
              },
            }}
          />
        )}
        
        <FormControl fullWidth sx={{
          mb: 2,
          '& .MuiInputLabel-root': {
            color: 'text.primary',
          },
          '& .MuiInputLabel-root.Mui-focused': {
            color: theme.palette.primary.main,
          },
        }}>
          <InputLabel>Role</InputLabel>
          <Select
            value={formData.role}
            onChange={handleChange('role')}
            label="Role"
          >
            <MenuItem value="student">Student</MenuItem>
            <MenuItem value="teacher">Teacher</MenuItem>
            <MenuItem value="admin">Admin</MenuItem>
          </Select>
        </FormControl>

        {formData.role === 'student' && (
          <FormControl fullWidth sx={{
            mb: 2,
            '& .MuiInputLabel-root': {
              color: 'text.primary',
            },
            '& .MuiInputLabel-root.Mui-focused': {
              color: theme.palette.primary.main,
            },
          }}>
            <InputLabel>Assign Teacher (Optional)</InputLabel>
            <Select
              value={formData.assignedTeacher}
              onChange={handleChange('assignedTeacher')}
              label="Assign Teacher (Optional)"
            >
              <MenuItem value="">
                <em>No Teacher Assigned</em>
              </MenuItem>
              {teachers.map((teacher) => (
                <MenuItem key={teacher.id || teacher.uid} value={teacher.id || teacher.uid}>
                  {teacher.name || teacher.email}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

      </DialogContent>
      
      <DialogActions sx={{ p: 3, borderTop: '1px solid', borderColor: theme.palette.divider }}>
        <Button onClick={onClose} variant="outlined">
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          startIcon={user ? <CheckIcon /> : <AddIcon />}
          sx={{
            backgroundColor: theme.palette.primary.main,
            fontWeight: 600,
            boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.3)}`,
            '&:hover': {
              backgroundColor: theme.palette.primary.dark,
              transform: 'translateY(-2px)',
              boxShadow: `0 8px 20px ${alpha(theme.palette.primary.main, 0.4)}`,
            },
          }}
        >
          {user ? 'Update' : 'Create'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function ModernUsers() {
  const theme = useTheme();
  const navigate = useNavigate();
  const { initiateCall } = useCall();
  const { getCachedData, setCachedData, invalidateCache } = useCache();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastFetchTime, setLastFetchTime] = useState(null);
  // Removed activeTab - using only filterRole for consistency
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [userToAssign, setUserToAssign] = useState(null);
  const [selectedTeacher, setSelectedTeacher] = useState('');
  const [teachers, setTeachers] = useState([]);
  const [languageDialogOpen, setLanguageDialogOpen] = useState(false);
  const [teacherForLanguage, setTeacherForLanguage] = useState(null);
  const [selectedLanguage, setSelectedLanguage] = useState('en-US');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const searchDebounceRef = useRef(null);

  // Debounce search term to prevent freezing
  const handleSearchChange = useCallback((e) => {
    const value = e.target.value;
    setSearchTerm(value);

    // Clear previous timeout
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    // Set new timeout for debounced value
    searchDebounceRef.current = setTimeout(() => {
      setDebouncedSearchTerm(value);
    }, 300);
  }, []);

  // Cleanup debounce timeout on unmount
  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    };
  }, []);

  const parentUsers = useMemo(
    () => users.filter((user) => user.role === 'parent' && user.isActive !== false),
    [users]
  );

  // Load users and teachers on mount only
  useEffect(() => {
    loadUsers();
    loadTeachers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Memoized enrichment function to process raw user data
  const enrichUsers = useCallback((rawUsers) => {
    // Enrich users with additional data
    const enrichedUsers = rawUsers.map(user => {
      const isActive = user.isActive !== false;
      // Convert Firebase Timestamp to JavaScript Date
      let createdAtDate;
      if (user.createdAt) {
        if (typeof user.createdAt.toDate === 'function') {
          createdAtDate = user.createdAt.toDate();
        } else if (user.createdAt._seconds) {
          createdAtDate = new Date(user.createdAt._seconds * 1000);
        } else if (user.createdAt.seconds) {
          createdAtDate = new Date(user.createdAt.seconds * 1000);
        } else {
          createdAtDate = new Date(user.createdAt);
        }
      } else {
        createdAtDate = null;
      }

      let assignedTeacherName = null;
      if (user.assignedTeacherName) {
        assignedTeacherName = user.assignedTeacherName;
      } else if (user.assignedTeacher) {
        assignedTeacherName = user.assignedTeacher;
      }

      return {
        ...user,
        isActive,
        status: isActive ? (user.isOnline ? 'online' : 'offline') : 'disabled',
        createdAt: createdAtDate,
        assignedTo: assignedTeacherName,
        assignedTeacherId: user.assignedTeacher || null,
      };
    });

    // Calculate student counts and names for teachers
    const teacherStudentCounts = {};
    const teacherStudentNames = {};
    enrichedUsers.forEach(user => {
      if (user.role === 'student' && user.assignedTeacher) {
        const teacherId = user.assignedTeacher;
        teacherStudentCounts[teacherId] = (teacherStudentCounts[teacherId] || 0) + 1;
        if (!teacherStudentNames[teacherId]) {
          teacherStudentNames[teacherId] = [];
        }
        const studentName = user.name || user.email?.split('@')[0] || 'Unknown';
        teacherStudentNames[teacherId].push(studentName);
      }
    });

    // Calculate children counts and names for parents
    const parentChildrenCounts = {};
    const parentChildrenNames = {};

    enrichedUsers.forEach(user => {
      if (user.role === 'student' && user.parents) {
        const parentIds = Array.isArray(user.parents) ? user.parents : [];
        parentIds.forEach(parentId => {
          parentChildrenCounts[parentId] = (parentChildrenCounts[parentId] || 0) + 1;
          if (!parentChildrenNames[parentId]) {
            parentChildrenNames[parentId] = [];
          }
          const childName = user.name || user.email?.split('@')[0] || 'Unknown';
          parentChildrenNames[parentId].push(childName);
        });
      }
    });

    enrichedUsers.forEach(parent => {
      if (parent.role === 'parent' && parent.children) {
        const childIds = Array.isArray(parent.children) ? parent.children : [];
        childIds.forEach(childObj => {
          const childName = childObj.childName || 'Unknown';
          if (!parentChildrenCounts[parent.id]) {
            parentChildrenCounts[parent.id] = 0;
          }
          if (!parentChildrenNames[parent.id]) {
            parentChildrenNames[parent.id] = [];
          }
          if (!parentChildrenNames[parent.id].includes(childName)) {
            parentChildrenNames[parent.id].push(childName);
            parentChildrenCounts[parent.id] = (parentChildrenCounts[parent.id] || 0) + 1;
          }
          if (parent.uid && parent.uid !== parent.id) {
            if (!parentChildrenCounts[parent.uid]) {
              parentChildrenCounts[parent.uid] = 0;
            }
            if (!parentChildrenNames[parent.uid]) {
              parentChildrenNames[parent.uid] = [];
            }
            if (!parentChildrenNames[parent.uid].includes(childName)) {
              parentChildrenNames[parent.uid].push(childName);
              parentChildrenCounts[parent.uid] = (parentChildrenCounts[parent.uid] || 0) + 1;
            }
          }
        });
      }
    });

    // Create teacher ID to name map
    const teacherMap = {};
    enrichedUsers.forEach(user => {
      if (user.role === 'teacher') {
        teacherMap[user.id] = user.name || user.email?.split('@')[0];
        if (user.uid && user.uid !== user.id) {
          teacherMap[user.uid] = user.name || user.email?.split('@')[0];
        }
      }
    });

    // Final users with all counts and names
    return enrichedUsers.map(user => {
      let assignedTeacherName = user.assignedTo;
      if (user.role === 'student' && user.assignedTeacherId && !user.assignedTeacherName) {
        assignedTeacherName = teacherMap[user.assignedTeacherId] || user.assignedTeacherId;
      }
      return {
        ...user,
        assignedTo: assignedTeacherName,
        studentCount: user.role === 'teacher' ? (teacherStudentCounts[user.id] || teacherStudentCounts[user.uid] || 0) : 0,
        studentNames: user.role === 'teacher' ? (teacherStudentNames[user.id] || teacherStudentNames[user.uid] || []) : [],
        childrenCount: user.role === 'parent' ? (parentChildrenCounts[user.id] || parentChildrenCounts[user.uid] || (user.children?.length || 0)) : 0,
        childrenNames: user.role === 'parent' ? (parentChildrenNames[user.id] || parentChildrenNames[user.uid] || []) : [],
      };
    });
  }, []);

  const loadTeachers = useCallback(async (forceRefresh = false) => {
    try {
      // Check cache first
      const cacheKey = 'users-teachers-list';
      if (!forceRefresh) {
        const cachedTeachers = getCachedData(cacheKey);
        if (cachedTeachers) {
          setTeachers(cachedTeachers);
          return;
        }
      }

      // Fetch teachers from users collection
      const usersResponse = await UserService.getUsersByRole('teacher');

      let allTeachers = [];

      // Add teachers from users collection
      if (usersResponse?.success) {
        allTeachers = usersResponse.users;
      }

      setTeachers(allTeachers);
      setCachedData(cacheKey, allTeachers);
    } catch (error) {
      console.error('Failed to load teachers:', error);
    }
  }, [getCachedData, setCachedData]);

  const loadUsers = useCallback(async (forceRefresh = false) => {
    const cacheKey = 'users-all-list';

    // Check cache first if not forcing refresh
    if (!forceRefresh) {
      const cachedUsers = getCachedData(cacheKey);
      if (cachedUsers && cachedUsers.length > 0) {
        console.log('📦 Using cached users data');
        setUsers(cachedUsers);
        setLoading(false);
        setLastFetchTime(new Date());
        return;
      }
    }

    setLoading(true);
    try {
      console.log('🔄 Fetching users from server...');
      const response = await UserService.getAllUsers();
      if (response?.success) {
        // Enrich users using memoized function
        const finalUsers = enrichUsers(response.users);

        // Cache the enriched users
        setCachedData(cacheKey, finalUsers);
        setUsers(finalUsers);
        setLastFetchTime(new Date());
        console.log('✅ Users loaded and cached:', finalUsers.length);
      } else {
        console.error('Failed to load users:', response.error);
        setUsers([]);
      }
    } catch (error) {
      console.error('Failed to load users:', error);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [getCachedData, setCachedData, enrichUsers]);

  // Helper to invalidate user-related caches
  const invalidateUserCaches = useCallback(() => {
    console.log('🗑️ Invalidating user caches...');
    invalidateCache(['users-all-list', 'users-teachers-list', 'users*']);
  }, [invalidateCache]);

  // Helper to refresh users with cache invalidation
  const refreshUsers = useCallback(async () => {
    invalidateUserCaches();
    await loadUsers(true);
    await loadTeachers(true);
  }, [invalidateUserCaches, loadUsers, loadTeachers]);

  const syncStudentParents = async (studentId, parentEntries = [], studentName, { force = false } = {}) => {
    if (!force && parentEntries.length === 0) {
      return;
    }

    const parentPayloads = [];

    for (const entry of parentEntries) {
      if (entry.mode === 'existing') {
        if (!entry.parentId) {
          continue;
        }

        const parentRecord = parentUsers.find((parent) => parent.id === entry.parentId || parent.uid === entry.parentId);
        if (!parentRecord) {
          throw new Error('Selected parent not found.');
        }

        const resolvedParentId = parentRecord.id || parentRecord.uid;
        parentPayloads.push({
          parentId: resolvedParentId,
          relationship: entry.relationship || 'guardian',
          parentName: parentRecord.name || parentRecord.email,
        });
      } else if (entry.mode === 'new') {
        if (!entry.name || !entry.email || !entry.password) {
          throw new Error('Please provide name, email, and password for new parents.');
        }

        const parentResponse = await UserService.createUser({
          name: entry.name.trim(),
          email: entry.email.trim().toLowerCase(),
          password: entry.password,
          role: 'parent',
        });

        if (!parentResponse?.success) {
          throw new Error(parentResponse?.error || 'Failed to create parent account');
        }

        parentPayloads.push({
          parentId: parentResponse.user.id,
          relationship: entry.relationship || 'guardian',
          parentName: entry.name.trim(),
        });
      }
    }

    await UserService.linkStudentParents(studentId, parentPayloads, studentName);
  };

  const handleCreateUser = async (userData, parentEntries = []) => {
    try {
      console.log('Creating user with data:', userData);
      const response = await UserService.createUser(userData);
      console.log('Create user response:', response);

      if (response && response.success) {
        if (userData.role === 'student' && response.user?.id) {
          const studentName = userData.name || userData.email?.split('@')[0] || 'Student';

          // Sync parent associations
          if (parentEntries.length > 0) {
            await syncStudentParents(response.user.id, parentEntries, studentName, { force: false });
          }

          // Assign teacher if provided
          if (userData.assignedTeacher) {
            await UserService.assignStudentToTeacher(userData.assignedTeacher, response.user.id);
          }
        }

        // Close dialog first
        setDialogOpen(false);

        // Invalidate cache and reload users and teachers
        invalidateUserCaches();
        await Promise.all([
          loadUsers(true),
          loadTeachers(true)
        ]);
        alert('User created successfully!');
      } else {
        throw new Error(response?.error || 'Failed to create user');
      }
    } catch (error) {
      console.error('Failed to create user:', error);
      alert(`Failed to create user: ${error.message}`);
    }
  };

  const handleUpdateUser = async (userData, parentEntries = []) => {
    try {
      const response = await UserService.updateUser(editingUser.id, userData);
      if (response.success) {
        if (userData.role === 'student') {
          const studentName = userData.name || editingUser.name || editingUser.email?.split('@')[0] || 'Student';

          // Sync parent associations
          await syncStudentParents(editingUser.id, parentEntries, studentName, { force: true });

          // Update teacher assignment if provided
          if (userData.assignedTeacher) {
            await UserService.assignStudentToTeacher(userData.assignedTeacher, editingUser.id);
          }
        }

        // Close dialog first
        setDialogOpen(false);

        // Invalidate cache and reload users
        invalidateUserCaches();
        loadUsers(true);
        alert('User updated successfully!');
      } else {
        throw new Error(response?.error || 'Failed to update user');
      }
    } catch (error) {
      console.error('Failed to update user:', error);
      alert(`Failed to update user: ${error.message}`);
    }
  };

  const handleAssignStudent = async () => {
    if (!userToAssign || !selectedTeacher) return;

    try {
      const response = await UserService.assignStudentToTeacher(selectedTeacher, userToAssign.id);

      if (response.success) {
        invalidateUserCaches();
        loadUsers(true);
        setAssignDialogOpen(false);
        setUserToAssign(null);
        setSelectedTeacher('');
        alert('Student assigned successfully!');
      } else {
        throw new Error(response?.error || 'Failed to assign student');
      }
    } catch (error) {
      console.error('Failed to assign student:', error);
      alert(`Failed to assign student: ${error.message}`);
    }
  };

  const handleSetTeacherLanguage = async () => {
    if (!teacherForLanguage || !selectedLanguage) return;

    try {
      const response = await UserService.updateTeacherLanguage(teacherForLanguage.id, selectedLanguage);

      if (response.success) {
        invalidateUserCaches();
        loadUsers(true);
        setLanguageDialogOpen(false);
        setTeacherForLanguage(null);
        setSelectedLanguage('en-US');
        alert('Teacher language updated successfully!');
      } else {
        throw new Error(response?.error || 'Failed to update language');
      }
    } catch (error) {
      console.error('Failed to update teacher language:', error);
      alert(`Failed to update language: ${error.message}`);
    }
  };

  const handleToggleUserActive = async (user) => {
    if (!user) return;

    const currentlyActive = user.isActive !== false;
    const nextState = !currentlyActive;

    try {
      const response = await fetch(`${API_BASE_URL}/admin/user-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          userId: user.id,
          isActive: nextState
        })
      });

      let data = {};
      try {
        data = await response.json();
      } catch (error) {
        console.warn('Failed to parse user status response:', error);
      }

      if (!response.ok || data.success === false) {
        throw new Error(data?.error || 'Failed to update user status');
      }

      invalidateUserCaches();
      await loadUsers(true);
      alert(nextState ? 'User enabled successfully!' : 'User disabled successfully!');
    } catch (error) {
      console.error('Failed to toggle user status:', error);
      alert(`Failed to update user: ${error.message}`);
    }
  };

  const handleDeleteUser = async () => {
    try {
      const response = await UserService.deleteUser(userToDelete.id);
      if (response.success) {
        invalidateUserCaches();
        loadUsers(true);
        setDeleteConfirmOpen(false);
        setUserToDelete(null);
        alert('User deleted successfully!');
      } else {
        throw new Error(response?.error || 'Failed to delete user');
      }
    } catch (error) {
      console.error('Failed to delete user:', error);
      alert(`Failed to delete user: ${error.message}`);
    }
  };

  const handleStartChat = (user) => {
    console.log('🎯 Starting chat with user:', user);
    const selectedUserData = {
      id: user.id,
      uid: user.uid || user.id,
      name: user.name || user.email?.split('@')[0],
      email: user.email,
      role: user.role,
    };
    console.log('📤 Navigating to messages with data:', selectedUserData);

    // Navigate to messages page with the selected user pre-selected
    navigate('/messages', {
      state: {
        selectedUser: selectedUserData
      }
    });
  };

  const handleStartCall = async (user) => {
    console.log('📞 Admin: Starting call to user:', user);
    const userName = user.name || user.email?.split('@')[0] || 'User';
    const userId = user.uid || user.id;
    const userRole = user.role;

    try {
      const result = await initiateCall(userId, userName, userRole);
      if (result.success) {
        console.log('✅ Admin: Call initiated successfully to', userName);
      } else {
        console.error('❌ Admin: Failed to initiate call:', result.error);
        alert(`Failed to initiate call: ${result.error}`);
      }
    } catch (error) {
      console.error('❌ Admin: Error initiating call:', error);
      alert(`Error initiating call: ${error.message}`);
    }
  };

  // Memoized filtered users to prevent recalculation on every render
  const filteredUsers = useMemo(() => {
    const searchLower = debouncedSearchTerm.toLowerCase();
    return users.filter(user => {
      const matchesSearch = !searchLower ||
        (user.name || user.email?.split('@')[0])?.toLowerCase().includes(searchLower) ||
        user.email?.toLowerCase().includes(searchLower);

      const matchesRole = filterRole === 'all' || user.role === filterRole;
      return matchesSearch && matchesRole;
    });
  }, [users, debouncedSearchTerm, filterRole]);

  // Memoized tab counts
  const tabCounts = useMemo(() => {
    const teachers = users.filter(user => user.role === 'teacher').length;
    const students = users.filter(user => user.role === 'student').length;
    const parents = users.filter(user => user.role === 'parent').length;
    return { all: users.length, teachers, students, parents };
  }, [users]);

  // Memoized paginated users
  const paginatedUsers = useMemo(() => {
    return filteredUsers.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  }, [filteredUsers, page, rowsPerPage]);

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
            User Management
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage users, roles, and permissions
          </Typography>
        </Box>
        
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setEditingUser(null);
              setDialogOpen(true);
            }}
            sx={{
              borderRadius: 2,
              backgroundColor: theme.palette.primary.main,
              fontWeight: 600,
              boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.3)}`,
              '&:hover': {
                backgroundColor: theme.palette.primary.dark,
                transform: 'translateY(-2px)',
                boxShadow: `0 8px 20px ${alpha(theme.palette.primary.main, 0.4)}`,
              },
            }}
          >
            Add User
          </Button>
        </Box>
      </Box>


      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ 
            backgroundColor: '#FFFFFF',
            border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
          }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Avatar sx={{ 
                  backgroundColor: theme.palette.primary.main,
                }}>
                  <GroupIcon />
                </Avatar>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {users.length}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Total Users
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ 
            backgroundColor: '#FFFFFF',
            border: `1px solid ${alpha(theme.palette.success.main, 0.2)}`,
          }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Avatar sx={{ 
                  backgroundColor: theme.palette.success.main,
                }}>
                  <CircleIcon />
                </Avatar>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {users.filter(u => u.status === 'online').length}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Online Now
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ 
            backgroundColor: '#FFFFFF',
            border: `1px solid ${alpha(theme.palette.secondary.main, 0.2)}`,
          }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Avatar sx={{ 
                  backgroundColor: theme.palette.secondary.main,
                }}>
                  <SchoolIcon />
                </Avatar>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {users.filter(u => u.role === 'teacher').length}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Teachers
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ 
            backgroundColor: '#FFFFFF',
            border: `1px solid ${alpha(theme.palette.info.main, 0.2)}`,
          }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Avatar sx={{ 
                  backgroundColor: theme.palette.info.main,
                }}>
                  <PersonIcon />
                </Avatar>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {users.filter(u => u.role === 'student').length}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Students
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Users Table */}
      <Card>
        <CardContent>
          {/* Filters */}
          <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
            <TextField
              fullWidth
              variant="outlined"
              placeholder="Search users..."
              value={searchTerm}
              onChange={handleSearchChange}
              autoComplete="off"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
              sx={{ maxWidth: 400 }}
            />
            
            <FormControl sx={{ minWidth: 150 }}>
              <InputLabel>Role</InputLabel>
              <Select
                value={filterRole}
                onChange={(e) => setFilterRole(e.target.value)}
                label="Role"
              >
                <MenuItem value="all">All Roles</MenuItem>
                <MenuItem value="admin">Admin</MenuItem>
                <MenuItem value="teacher">Teacher</MenuItem>
                <MenuItem value="student">Student</MenuItem>
                <MenuItem value="parent">Parent</MenuItem>
              </Select>
            </FormControl>
            
          </Box>

          {/* Table */}
          <TableContainer sx={{
            maxHeight: 600,
            '&::-webkit-scrollbar': {
              width: '8px',
              height: '8px',
            },
            '&::-webkit-scrollbar-track': {
              backgroundColor: alpha(theme.palette.primary.main, 0.05),
              borderRadius: '10px',
            },
            '&::-webkit-scrollbar-thumb': {
              backgroundColor: alpha(theme.palette.primary.main, 0.3),
              borderRadius: '10px',
              '&:hover': {
                backgroundColor: alpha(theme.palette.primary.main, 0.5),
              },
            },
            scrollbarWidth: 'thin',
            scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
          }}>
            <Table stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>User</TableCell>
                  <TableCell>Role</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Assignment</TableCell>
                  <TableCell>Created</TableCell>
                  <TableCell align="center">Quick Actions</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              
              <TableBody>
                {paginatedUsers.map((user) => (
                  <UserRow
                    key={user.id}
                    user={user}
                    onEdit={(user) => {
                      setEditingUser(user);
                      setDialogOpen(true);
                    }}
                    onDelete={(user) => {
                      setUserToDelete(user);
                      setDeleteConfirmOpen(true);
                    }}
                    onAssign={async (user) => {
                      if (user.role === 'student') {
                        setUserToAssign(user);
                        setSelectedTeacher(user.assignedTeacher || '');
                        // Force refresh teachers list to include newly added teachers
                        await loadTeachers(true);
                        setAssignDialogOpen(true);
                      }
                    }}
                    onSetLanguage={(user) => {
                      if (user.role === 'teacher') {
                        setTeacherForLanguage(user);
                        setSelectedLanguage(user.preferences?.language || 'en-US');
                        setLanguageDialogOpen(true);
                      }
                    }}
                    onToggleActive={handleToggleUserActive}
                    onChat={handleStartChat}
                    onCall={handleStartCall}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          
          {/* Pagination */}
          <TablePagination
            component="div"
            count={filteredUsers.length}
            page={page}
            onPageChange={(e, newPage) => setPage(newPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => {
              setRowsPerPage(parseInt(e.target.value, 10));
              setPage(0);
            }}
          />
        </CardContent>
      </Card>

      {/* Dialogs */}
      <UserDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        user={editingUser}
        parentOptions={parentUsers}
        teachers={teachers}
        onSave={(formValues, parentEntries) => {
          if (editingUser) {
            handleUpdateUser(formValues, parentEntries);
          } else {
            handleCreateUser(formValues, parentEntries);
          }
        }}
      />
      
      <Dialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        TransitionComponent={Zoom}
      >
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete user "{userToDelete?.name || userToDelete?.email}"? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteConfirmOpen(false)}>Cancel</Button>
          <Button onClick={handleDeleteUser} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
      
      {/* Assign Student Dialog */}
      <Dialog
        open={assignDialogOpen}
        onClose={() => {
          setAssignDialogOpen(false);
          setUserToAssign(null);
          setSelectedTeacher('');
        }}
        TransitionComponent={Zoom}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Assign Student to Teacher</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 3 }}>
            Assign student "{userToAssign?.name || userToAssign?.email}" to a teacher
          </Typography>

          <FormControl fullWidth>
            <InputLabel>Select Teacher</InputLabel>
            <Select
              value={selectedTeacher}
              onChange={(e) => setSelectedTeacher(e.target.value)}
              label="Select Teacher"
            >
              <MenuItem value="">
                <em>No Teacher Assigned</em>
              </MenuItem>
              {teachers.map((teacher) => (
                <MenuItem key={teacher.id} value={teacher.id}>
                  {teacher.name || teacher.email}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setAssignDialogOpen(false);
            setUserToAssign(null);
            setSelectedTeacher('');
          }}>
            Cancel
          </Button>
          <Button
            onClick={handleAssignStudent}
            variant="contained"
            disabled={!selectedTeacher}
            startIcon={<PersonAddIcon />}
            sx={{
              backgroundColor: theme.palette.primary.main,
              fontWeight: 600,
              boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.3)}`,
              '&:hover': {
                backgroundColor: theme.palette.primary.dark,
                transform: 'translateY(-2px)',
                boxShadow: `0 8px 20px ${alpha(theme.palette.primary.main, 0.4)}`,
              },
              '&:disabled': {
                backgroundColor: alpha(theme.palette.primary.main, 0.3),
              },
            }}
          >
            Assign
          </Button>
        </DialogActions>
      </Dialog>

      {/* Set Teacher Language Dialog */}
      <Dialog
        open={languageDialogOpen}
        onClose={() => {
          setLanguageDialogOpen(false);
          setTeacherForLanguage(null);
          setSelectedLanguage('en-US');
        }}
        TransitionComponent={Zoom}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            backgroundColor: '#FFFFFF',
            backdropFilter: 'blur(20px)',
            border: '1px solid',
            borderColor: theme.palette.divider,
            borderRadius: 2,
          },
        }}
      >
        <DialogTitle sx={{ borderBottom: '1px solid', borderColor: theme.palette.divider }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <LanguageIcon color="primary" />
            <Typography variant="h6" fontWeight={600}>
              Set Language
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ pt: 3 }}>
          <Typography variant="body2" sx={{ mb: 3, color: 'text.secondary' }}>
            Set the language for teacher "{teacherForLanguage?.name || teacherForLanguage?.email}"
          </Typography>

          <FormControl fullWidth sx={{
            '& .MuiInputLabel-root': {
              color: 'text.primary',
            },
            '& .MuiInputLabel-root.Mui-focused': {
              color: theme.palette.primary.main,
            },
          }}>
            <InputLabel>Language</InputLabel>
            <Select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              label="Language"
              startAdornment={
                <Box sx={{ ml: 1, mr: 0.5, fontSize: '1.2rem' }}>
                  {selectedLanguage === 'en-US' && '🇺🇸'}
                  {selectedLanguage === 'hi-IN' && '🇮🇳'}
                  {selectedLanguage === 'ar-SA' && '🇸🇦'}
                </Box>
              }
            >
              <MenuItem value="en-US">
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <span>🇺🇸</span>
                  <span>English (US)</span>
                </Box>
              </MenuItem>
              <MenuItem value="hi-IN">
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <span>🇮🇳</span>
                  <span>Hindi/Urdu</span>
                </Box>
              </MenuItem>
              <MenuItem value="ar-SA">
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <span>🇸🇦</span>
                  <span>Arabic</span>
                </Box>
              </MenuItem>
            </Select>
          </FormControl>

          <Typography variant="caption" sx={{ mt: 2, display: 'block', color: 'text.secondary' }}>
            This language will be used for speech recognition during video calls
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 3, borderTop: '1px solid', borderColor: theme.palette.divider }}>
          <Button
            onClick={() => {
              setLanguageDialogOpen(false);
              setTeacherForLanguage(null);
              setSelectedLanguage('en-US');
            }}
            variant="outlined"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSetTeacherLanguage}
            variant="contained"
            startIcon={<CheckIcon />}
            sx={{
              backgroundColor: theme.palette.primary.main,
              fontWeight: 600,
              boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.3)}`,
              '&:hover': {
                backgroundColor: theme.palette.primary.dark,
                transform: 'translateY(-2px)',
                boxShadow: `0 8px 20px ${alpha(theme.palette.primary.main, 0.4)}`,
              },
            }}
          >
            Save Language
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default ModernUsers;
