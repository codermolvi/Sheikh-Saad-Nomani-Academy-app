import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAnalytics } from 'firebase/analytics';

// Firebase configuration for Saad Nomani Academy (saad-nomani-academy project)
const firebaseConfig = {
  apiKey: "AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ",
  authDomain: "saad-nomani-academy.firebaseapp.com",
  projectId: "saad-nomani-academy",
  storageBucket: "saad-nomani-academy.firebasestorage.app",
  messagingSenderId: "89609436879",
  appId: "1:89609436879:web:9d858381b4eb74187ec1ba"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize secondary app for user creation (prevents admin logout)
const secondaryApp = initializeApp(firebaseConfig, 'Secondary');

// Initialize Firebase services
export const auth = getAuth(app);
export const secondaryAuth = getAuth(secondaryApp);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Initialize Analytics (only in browser environment)
let analytics = null;
if (typeof window !== 'undefined') {
  analytics = getAnalytics(app);
}
export { analytics };

// Authentication functions
export const firebaseLogin = async (email, password) => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    // Get Firebase ID token
    const idToken = await user.getIdToken();

    return {
      success: true,
      user: {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        displayName: user.displayName
      },
      idToken
    };
  } catch (error) {
    console.error('Firebase login error:', error);

    let message = 'Login failed';
    switch (error.code) {
      case 'auth/user-not-found':
        message = 'User not found';
        break;
      case 'auth/wrong-password':
        message = 'Invalid password';
        break;
      case 'auth/invalid-email':
        message = 'Invalid email address';
        break;
      case 'auth/user-disabled':
        message = 'Account has been disabled';
        break;
      default:
        message = error.message;
    }

    return {
      success: false,
      error: message
    };
  }
};

export const firebaseLogout = async () => {
  try {
    await signOut(auth);
    return { success: true };
  } catch (error) {
    console.error('Firebase logout error:', error);
    return { success: false, error: error.message };
  }
};

// Get current user ID token
export const getCurrentUserToken = async () => {
  const user = auth.currentUser;
  if (!user) {
    return null;
  }
  return await user.getIdToken();
};

// Auth state observer
export const onAuthChange = (callback) => {
  return onAuthStateChanged(auth, callback);
};

export default app;
