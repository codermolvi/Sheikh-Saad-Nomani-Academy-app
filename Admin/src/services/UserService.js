import { API_BASE_URL } from '../config/environment.js';
import { db, secondaryAuth } from '../config/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  query,
  where,
  orderBy,
  serverTimestamp
} from 'firebase/firestore';
import { getAuth, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';

class UserService {
  constructor() {
    this.auth = getAuth();
    this.secondaryAuth = secondaryAuth;
    this.usersCollection = collection(db, 'users');
  }

  // Get all users
  async getAllUsers() {
    try {
      // Firestore security rules will handle authentication checks
      // No need to check auth state here as it may not be ready yet
      const querySnapshot = await getDocs(this.usersCollection);
      const users = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      return {
        success: true,
        users: users
      };
    } catch (error) {
      console.error('Error fetching users:', error);

      // More helpful error message for auth issues
      if (error.code === 'permission-denied') {
        return {
          success: false,
          error: 'Permission denied. Please ensure you are logged in as admin.'
        };
      }

      return {
        success: false,
        error: error.message
      };
    }
  }

  // Get user by ID
  async getUserById(userId) {
    try {
      const userDoc = await getDoc(doc(db, 'users', userId));
      
      if (!userDoc.exists()) {
        return {
          success: false,
          error: 'User not found'
        };
      }
      
      return {
        success: true,
        user: {
          id: userDoc.id,
          ...userDoc.data()
        }
      };
    } catch (error) {
      console.error('Error fetching user:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Link student with parents (existing + new)
  async linkStudentParents(studentId, parents = [], studentName) {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/link-student-parents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          studentId,
          studentName,
          parents
        })
      });

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(data?.error || 'Failed to update parent links');
      }

      return { success: true };
    } catch (error) {
      console.error('Error linking student parents:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Create new user in Firestore with proper Firebase Auth handling
  async createUser(userData) {
    try {
      const { email, password, name, role = 'student' } = userData;

      console.log('🔨 Creating user:', { email, name, role });

      // Verify admin is logged in on primary auth
      const currentUser = this.auth.currentUser;
      if (!currentUser) {
        throw new Error('Admin must be logged in to create users');
      }

      // Create user in Firebase Auth using SECONDARY auth instance
      // This prevents the admin from being logged out
      const userCredential = await createUserWithEmailAndPassword(this.secondaryAuth, email, password);
      const newUser = userCredential.user;
      console.log('✅ Created Firebase Auth user:', newUser.uid);

      // Update display name
      const displayName = (name && name.trim()) || email.split('@')[0];

      if (displayName) {
        await updateProfile(newUser, {
          displayName
        });
      }

      // Create user document in Firestore
      const userDocData = {
        uid: newUser.uid,
        email: newUser.email,
        name: displayName,
        role: role,
        isActive: true,
        isOnline: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, 'users', newUser.uid), userDocData);
      console.log('✅ Created Firestore user document');

      // Sign out the newly created user from secondary auth
      await this.secondaryAuth.signOut();
      console.log('✅ Signed out new user from secondary auth (admin still logged in)');

      return {
        success: true,
        user: {
          id: newUser.uid,
          ...userDocData
        }
      };
    } catch (error) {
      console.error('Error creating user:', error);
      
      let message = 'Failed to create user';
      switch (error.code) {
        case 'auth/email-already-in-use':
          message = 'Email already exists';
          break;
        case 'auth/invalid-email':
          message = 'Invalid email address';
          break;
        case 'auth/weak-password':
          message = 'Password is too weak';
          break;
        default:
          message = error.message;
      }
      
      return {
        success: false,
        error: message
      };
    }
  }

  // Create initial admin user - can be called once to bootstrap the system
  async createInitialAdmin(email, password, name = 'Admin') {
    try {
      console.log('Creating initial admin user...');
      
      const userCredential = await createUserWithEmailAndPassword(this.auth, email, password);
      const user = userCredential.user;

      await updateProfile(user, {
        displayName: name
      });

      const adminData = {
        uid: user.uid,
        email: user.email,
        name,
        role: 'admin',
        isActive: true,
        isOnline: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, 'users', user.uid), adminData);

      console.log('Initial admin user created successfully');
      return {
        success: true,
        user: {
          id: user.uid,
          ...adminData
        }
      };
    } catch (error) {
      console.error('Error creating initial admin:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Update user
  async updateUser(userId, updates) {
    try {
      const userRef = doc(db, 'users', userId);
      
      const updateData = {
        ...updates,
        updatedAt: serverTimestamp()
      };

      await updateDoc(userRef, updateData);

      return {
        success: true,
        message: 'User updated successfully'
      };
    } catch (error) {
      console.error('Error updating user:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Delete user
  async deleteUser(userId) {
    try {
      // Delete user document from Firestore
      await deleteDoc(doc(db, 'users', userId));
      
      // Note: We cannot delete the user from Firebase Auth from client SDK
      // This would require Admin SDK or a backend function
      console.warn('User document deleted from Firestore, but Auth user still exists');

      return {
        success: true,
        message: 'User deleted successfully'
      };
    } catch (error) {
      console.error('Error deleting user:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Get users by role
  async getUsersByRole(role) {
    try {
      const q = query(this.usersCollection, where('role', '==', role));
      const querySnapshot = await getDocs(q);
      
      const users = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      return {
        success: true,
        users: users
      };
    } catch (error) {
      console.error('Error fetching users by role:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Assign student to teacher
  async assignStudentToTeacher(teacherId, studentId) {
    try {
      const studentRef = doc(db, 'users', studentId);
      await updateDoc(studentRef, {
        assignedTeacher: teacherId,
        updatedAt: serverTimestamp()
      });

      return {
        success: true,
        message: 'Student assigned successfully'
      };
    } catch (error) {
      console.error('Error assigning student:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Get user statistics
  async getUserStats() {
    try {
      const users = await this.getAllUsers();

      if (!users.success) {
        return users;
      }

      const userList = users.users;
      const stats = {
        total: userList.length,
        active: userList.filter(u => u.isActive !== false).length,
        online: userList.filter(u => u.isOnline === true).length,
        admins: userList.filter(u => u.role === 'admin').length,
        teachers: userList.filter(u => u.role === 'teacher').length,
        students: userList.filter(u => u.role === 'student').length
      };

      return {
        success: true,
        stats: stats
      };
    } catch (error) {
      console.error('Error getting user stats:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Update teacher's STT language preference
  async updateTeacherLanguage(teacherId, languageCode) {
    try {
      const teacherRef = doc(db, 'users', teacherId);

      // Update the language in the preferences object
      await updateDoc(teacherRef, {
        'preferences.language': languageCode,
        updatedAt: serverTimestamp()
      });

      console.log(`✅ Updated teacher ${teacherId} language to ${languageCode}`);

      return {
        success: true,
        message: 'Teacher language updated successfully'
      };
    } catch (error) {
      console.error('Error updating teacher language:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Set user online/offline status
  async setUserOnlineStatus(userId, isOnline) {
    try {
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        isOnline: isOnline,
        updatedAt: serverTimestamp()
      });

      console.log(`✅ Set user ${userId} online status to ${isOnline}`);

      return {
        success: true,
        message: `User online status updated to ${isOnline}`
      };
    } catch (error) {
      console.error('Error setting user online status:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

export default new UserService();
