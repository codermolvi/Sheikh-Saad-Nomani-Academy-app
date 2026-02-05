import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Alert,
  Grid,
  Card,
  CardContent,
  Divider,
} from '@mui/material';
import {
  PersonAdd as PersonAddIcon,
  PersonRemove as PersonRemoveIcon,
  School as SchoolIcon,
  Person as PersonIcon,
  Assignment as AssignmentIcon,
} from '@mui/icons-material';

function StudentAssignment({ 
  open, 
  onClose, 
  teacher, 
  students, 
  onAssignmentChange,
  apiClient 
}) {
  const [availableStudents, setAvailableStudents] = useState([]);
  const [assignedStudents, setAssignedStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (open && teacher) {
      loadStudentData();
      setSuccessMessage(''); // Clear any previous success messages
    }
  }, [open, teacher]);

  // Helper function to get teacher name from ID
  const getTeacherName = (teacherId) => {
    const teacherUser = students.find(u => u._id === teacherId || u.id === teacherId);
    return teacherUser?.name || 'Unknown Teacher';
  };

  const loadStudentData = async () => {
    try {
      setLoading(true);
      
      // Get all students
      const allStudents = students.filter(user => user.role === 'student');
      
      // Separate assigned and unassigned students for this teacher
      const assigned = allStudents.filter(student => {
        // Handle both cases: assignedTeacher as string ID or as object
        if (typeof student.assignedTeacher === 'string') {
          return student.assignedTeacher === (teacher._id || teacher.id);
        } else if (student.assignedTeacher?.name) {
          return student.assignedTeacher.name === teacher.name;
        }
        return false;
      });
      
      const available = allStudents.filter(student => {
        // If no assigned teacher, it's available
        if (!student.assignedTeacher) return true;
        
        // Handle both cases: assignedTeacher as string ID or as object
        if (typeof student.assignedTeacher === 'string') {
          return student.assignedTeacher !== (teacher._id || teacher.id);
        } else if (student.assignedTeacher?.name) {
          return student.assignedTeacher.name !== teacher.name;
        }
        return true;
      });
      
      setAssignedStudents(assigned);
      setAvailableStudents(available);
    } catch (error) {
      console.error('Failed to load student data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAssignStudent = async () => {
    if (!selectedStudent) return;

    try {
      const student = availableStudents.find(s => s._id === selectedStudent);
      if (!student) return;

      setLoading(true);

      // Call API to assign student
      const response = await apiClient.assignStudent(teacher._id || teacher.id, student._id || student.id);
      
      if (response.success) {
        // Move student from available to assigned
        setAvailableStudents(prev => prev.filter(s => s._id !== selectedStudent));
        setAssignedStudents(prev => [...prev, {
          ...student,
          assignedTeacher: {
            name: teacher.name,
            email: teacher.email,
            role: teacher.role
          }
        }]);

        setSelectedStudent('');
        
        // Notify parent component
        if (onAssignmentChange) {
          onAssignmentChange(teacher._id, student._id, 'assign');
        }
        
        // Show success message
        setSuccessMessage(`Successfully assigned ${student.name || student.email} to ${teacher.name || teacher.email}`);
        setTimeout(() => setSuccessMessage(''), 3000);
      } else {
        throw new Error(response.message || 'Failed to assign student');
      }
    } catch (error) {
      console.error('Failed to assign student:', error);
      alert('Failed to assign student: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUnassignStudent = async (student) => {
    try {
      setLoading(true);

      // Call API to unassign student
      const response = await apiClient.unassignStudent(teacher._id || teacher.id, student._id || student.id);
      
      if (response.success) {
        // Move student from assigned to available
        setAssignedStudents(prev => prev.filter(s => s._id !== student._id));
        setAvailableStudents(prev => [...prev, {
          ...student,
          assignedTeacher: null
        }]);

        // Notify parent component
        if (onAssignmentChange) {
          onAssignmentChange(teacher._id, student._id, 'unassign');
        }
        
        // Show success message
        setSuccessMessage(`Successfully unassigned ${student.name || student.email} from ${teacher.name || teacher.email}`);
        setTimeout(() => setSuccessMessage(''), 3000);
      } else {
        throw new Error(response.message || 'Failed to unassign student');
      }
    } catch (error) {
      console.error('Failed to unassign student:', error);
      alert('Failed to unassign student: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    // Since we're saving assignments in real-time via API calls,
    // we can just close the dialog
    onClose();
  };

  if (!teacher) return null;

  return (
    <Dialog 
      open={open} 
      onClose={onClose} 
      maxWidth="md" 
      fullWidth
      PaperProps={{
        sx: { minHeight: '70vh' }
      }}
    >
      <DialogTitle>
        <Box display="flex" alignItems="center" gap={2}>
          <AssignmentIcon color="primary" />
          <Box>
            <Typography variant="h6">
              Student Assignment
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Manage students for {teacher.name || teacher.email}
            </Typography>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent>
        {successMessage && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {successMessage}
          </Alert>
        )}

        <Grid container spacing={3}>
          {/* Teacher Info */}
          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Box display="flex" alignItems="center" gap={2}>
                  <PersonIcon color="primary" />
                  <Box>
                    <Typography variant="h6">
                      {teacher.name || teacher.email}
                    </Typography>
                    <Typography color="text.secondary">
                      {teacher.email}
                    </Typography>
                    <Chip 
                      label={teacher.role.toUpperCase()} 
                      color="primary" 
                      size="small" 
                      sx={{ mt: 1 }}
                    />
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* Assignment Interface */}
          <Grid item xs={12} md={6}>
            <Typography variant="h6" gutterBottom>
              Available Students
            </Typography>
            
            <Box sx={{ mb: 2 }}>
              <FormControl fullWidth>
                <InputLabel>Select Student to Assign</InputLabel>
                <Select
                  value={selectedStudent}
                  label="Select Student to Assign"
                  onChange={(e) => setSelectedStudent(e.target.value)}
                >
                  {availableStudents.map((student) => (
                    <MenuItem key={student._id} value={student._id}>
                      <Box>
                        <Typography>{student.name || student.email}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {student.email}
                        </Typography>
                      </Box>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <Button
                variant="contained"
                startIcon={<PersonAddIcon />}
                onClick={handleAssignStudent}
                disabled={!selectedStudent || loading}
                fullWidth
                sx={{ mt: 2 }}
              >
                Assign Student
              </Button>
            </Box>

            <Paper variant="outlined" sx={{ maxHeight: 300, overflow: 'auto' }}>
              <List>
                {availableStudents.length === 0 ? (
                  <ListItem>
                    <ListItemText 
                      primary="No available students"
                      secondary="All students are assigned to teachers"
                    />
                  </ListItem>
                ) : (
                  availableStudents.map((student) => (
                    <ListItem key={student._id}>
                      <ListItemText
                        primary={student.name || student.email}
                        secondary={
                          <Box>
                            <Typography variant="body2" color="text.secondary">
                              {student.email}
                            </Typography>
                            {student.assignedTeacher && (
                              <Chip 
                                label={`Assigned to: ${
                                  typeof student.assignedTeacher === 'string' 
                                    ? getTeacherName(student.assignedTeacher)
                                    : student.assignedTeacher.name || 'Unknown'
                                }`}
                                size="small"
                                color="warning"
                                sx={{ mt: 0.5 }}
                              />
                            )}
                          </Box>
                        }
                      />
                    </ListItem>
                  ))
                )}
              </List>
            </Paper>
          </Grid>

          {/* Assigned Students */}
          <Grid item xs={12} md={6}>
            <Typography variant="h6" gutterBottom>
              Assigned Students ({assignedStudents.length})
            </Typography>

            <Paper variant="outlined" sx={{ maxHeight: 400, overflow: 'auto' }}>
              <List>
                {assignedStudents.length === 0 ? (
                  <ListItem>
                    <ListItemText 
                      primary="No assigned students"
                      secondary="Assign students from the available list"
                    />
                  </ListItem>
                ) : (
                  assignedStudents.map((student) => (
                    <ListItem key={student._id}>
                      <SchoolIcon color="success" sx={{ mr: 2 }} />
                      <ListItemText
                        primary={student.name || student.email}
                        secondary={
                          <Box>
                            <Typography variant="body2" color="text.secondary">
                              {student.email}
                            </Typography>
                            <Chip 
                              label="ASSIGNED"
                              size="small"
                              color="success"
                              sx={{ mt: 0.5 }}
                            />
                          </Box>
                        }
                      />
                      <ListItemSecondaryAction>
                        <IconButton
                          edge="end"
                          color="error"
                          onClick={() => handleUnassignStudent(student)}
                          disabled={loading}
                          title="Unassign Student"
                        >
                          <PersonRemoveIcon />
                        </IconButton>
                      </ListItemSecondaryAction>
                    </ListItem>
                  ))
                )}
              </List>
            </Paper>
          </Grid>

          {/* Assignment Summary */}
          <Grid item xs={12}>
            <Divider sx={{ my: 2 }} />
            
            <Box display="flex" justifyContent="space-between" alignItems="center">
              <Typography variant="body2" color="text.secondary">
                Assignment Summary for {teacher.name || teacher.email}
              </Typography>
              <Box display="flex" gap={1}>
                <Chip 
                  label={`${assignedStudents.length} Assigned`}
                  color="success"
                  size="small"
                />
                <Chip 
                  label={`${availableStudents.filter(s => !s.assignedTeacher).length} Unassigned`}
                  color="default"
                  size="small"
                />
              </Box>
            </Box>
          </Grid>
        </Grid>
      </DialogContent>

      <DialogActions>
        <Button 
          variant="contained" 
          onClick={handleSave}
          disabled={loading}
        >
          {loading ? 'Processing...' : 'Done'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default StudentAssignment;
