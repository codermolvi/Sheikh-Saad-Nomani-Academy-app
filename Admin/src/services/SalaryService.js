import { db } from '../config/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  Timestamp,
  writeBatch
} from 'firebase/firestore';

class SalaryService {
  constructor() {
    this.collectionName = 'salaries';
    this.advancesCollectionName = 'salary_advances';
    this.attendanceCollectionName = 'attendance_logs';
  }

  /**
   * Generate salaries for all active employees for a given month
   */
  async generateMonthlySalaries(month, year) {
    try {
      // Get all active employees
      const employeesRef = collection(db, 'employees');
      const employeesQuery = query(employeesRef, where('status', '==', 'active'));
      const employeesSnapshot = await getDocs(employeesQuery);

      const batch = writeBatch(db);
      const generatedSalaries = [];
      const monthKey = `${year}-${String(month).padStart(2, '0')}`;

      for (const employeeDoc of employeesSnapshot.docs) {
        const employee = { id: employeeDoc.id, ...employeeDoc.data() };

        // Check if salary already exists for this month
        const existingSalary = await this.getSalaryByEmployeeMonth(employee.id, monthKey);
        if (existingSalary) {
          continue; // Skip if already generated
        }

        // Calculate salary based on package type
        const salaryData = await this.calculateSalary(employee, month, year);

        // Create salary document
        const salaryRef = doc(collection(db, this.collectionName));
        batch.set(salaryRef, {
          ...salaryData,
          id: salaryRef.id,
          employeeId: employee.id,
          employeeName: employee.name,
          designation: employee.designation,
          month: monthKey,
          year,
          status: 'pending',
          generatedDate: Timestamp.now(),
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now()
        });

        generatedSalaries.push({ id: salaryRef.id, ...salaryData });
      }

      await batch.commit();

      return {
        success: true,
        count: generatedSalaries.length,
        salaries: generatedSalaries
      };
    } catch (error) {
      console.error('Error generating monthly salaries:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Calculate salary for an employee based on their package type
   */
  async calculateSalary(employee, month, year) {
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    const packageType = employee.salaryPackage;

    let grossSalary = 0;
    let baseAmount = parseFloat(employee.salaryAmount) || 0;
    let hourlyRate = parseFloat(employee.hourlyRate) || 0;
    let perStudentRate = parseFloat(employee.perStudentRate) || 0;
    let percentageRate = parseFloat(employee.percentageRate) || 0;

    // Get hours worked (from attendance logs)
    const hoursWorked = await this.getEmployeeHoursWorked(employee.id, month, year);

    // Get students assigned
    const studentsAssigned = await this.getAssignedStudentsCount(employee.id);

    // Get total student fees collected
    const totalStudentFees = await this.getStudentFeesCollected(employee.id, month, year);

    // Calculate based on package type
    switch (packageType) {
      case 'fixed':
        grossSalary = baseAmount;
        break;

      case 'variable_hourly':
        grossSalary = hoursWorked * hourlyRate;
        break;

      case 'fixed_plus_variable':
        grossSalary = baseAmount + (hoursWorked * hourlyRate);
        break;

      case 'variable_per_student':
        grossSalary = studentsAssigned * perStudentRate;
        break;

      case 'fixed_plus_per_student':
        grossSalary = baseAmount + (studentsAssigned * perStudentRate);
        break;

      case 'per_student_count':
        grossSalary = studentsAssigned * perStudentRate;
        break;

      case 'percentage_of_fee':
        grossSalary = (totalStudentFees * percentageRate) / 100;
        break;

      default:
        grossSalary = baseAmount;
    }

    // Get deductions (advances, etc.)
    const deductions = await this.getDeductions(employee.id, monthKey);

    // Calculate net salary
    const netSalary = grossSalary - deductions.total;

    return {
      salaryPackageType: packageType,
      baseAmount,
      hourlyRate,
      hoursWorked,
      perStudentRate,
      studentsAssigned,
      percentageRate,
      totalStudentFees,
      grossSalary,
      deductions,
      bonuses: {
        performance: 0,
        attendance: 0,
        other: 0,
        total: 0
      },
      netSalary,
      notes: '',
      adminNotes: ''
    };
  }

  /**
   * Get hours worked by employee in a month
   */
  async getEmployeeHoursWorked(employeeId, month, year) {
    try {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0);

      const attendanceRef = collection(db, this.attendanceCollectionName);
      const attendanceQuery = query(
        attendanceRef,
        where('employeeId', '==', employeeId),
        where('date', '>=', startDate.toISOString().split('T')[0]),
        where('date', '<=', endDate.toISOString().split('T')[0])
      );

      const snapshot = await getDocs(attendanceQuery);
      let totalHours = 0;

      snapshot.forEach(doc => {
        totalHours += doc.data().hoursWorked || 0;
      });

      return totalHours;
    } catch (error) {
      console.error('Error getting hours worked:', error);
      return 0;
    }
  }

  /**
   * Get number of students assigned to employee
   */
  async getAssignedStudentsCount(employeeId) {
    try {
      const usersRef = collection(db, 'users');
      const studentsQuery = query(
        usersRef,
        where('role', '==', 'student'),
        where('assignedTeacher', '==', employeeId)
      );

      const snapshot = await getDocs(studentsQuery);
      return snapshot.size;
    } catch (error) {
      console.error('Error getting assigned students:', error);
      return 0;
    }
  }

  /**
   * Get total fees collected from employee's students
   */
  async getStudentFeesCollected(employeeId, month, year) {
    // This will be integrated with the invoice system
    // For now, return 0
    return 0;
  }

  /**
   * Get deductions for an employee for a month
   */
  async getDeductions(employeeId, monthKey) {
    try {
      const advancesRef = collection(db, this.advancesCollectionName);
      const advancesQuery = query(
        advancesRef,
        where('employeeId', '==', employeeId),
        where('status', '==', 'approved')
      );

      const snapshot = await getDocs(advancesQuery);
      let advanceDeduction = 0;

      snapshot.forEach(doc => {
        const advance = doc.data();
        const deduction = advance.deductions?.find(d => d.month === monthKey);
        if (deduction) {
          advanceDeduction += deduction.amount;
        }
      });

      return {
        tax: 0,
        advance: advanceDeduction,
        other: 0,
        total: advanceDeduction
      };
    } catch (error) {
      console.error('Error getting deductions:', error);
      return { tax: 0, advance: 0, other: 0, total: 0 };
    }
  }

  /**
   * Get all salaries with optional filters
   */
  async getAllSalaries(filters = {}) {
    try {
      let salariesQuery = query(collection(db, this.collectionName), orderBy('createdAt', 'desc'));

      if (filters.month && filters.year) {
        const monthKey = `${filters.year}-${String(filters.month).padStart(2, '0')}`;
        salariesQuery = query(
          collection(db, this.collectionName),
          where('month', '==', monthKey),
          orderBy('createdAt', 'desc')
        );
      }

      if (filters.status) {
        salariesQuery = query(salariesQuery, where('status', '==', filters.status));
      }

      const snapshot = await getDocs(salariesQuery);
      const salaries = [];

      snapshot.forEach(doc => {
        salaries.push({ id: doc.id, ...doc.data() });
      });

      return {
        success: true,
        salaries
      };
    } catch (error) {
      console.error('Error getting salaries:', error);
      return {
        success: false,
        error: error.message,
        salaries: []
      };
    }
  }

  /**
   * Get salary by ID
   */
  async getSalaryById(salaryId) {
    try {
      const salaryDoc = await getDoc(doc(db, this.collectionName, salaryId));

      if (!salaryDoc.exists()) {
        return {
          success: false,
          error: 'Salary not found'
        };
      }

      return {
        success: true,
        salary: { id: salaryDoc.id, ...salaryDoc.data() }
      };
    } catch (error) {
      console.error('Error getting salary:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get salary for employee in a specific month
   */
  async getSalaryByEmployeeMonth(employeeId, monthKey) {
    try {
      const salariesQuery = query(
        collection(db, this.collectionName),
        where('employeeId', '==', employeeId),
        where('month', '==', monthKey)
      );

      const snapshot = await getDocs(salariesQuery);
      if (snapshot.empty) return null;

      const doc = snapshot.docs[0];
      return { id: doc.id, ...doc.data() };
    } catch (error) {
      console.error('Error getting salary by employee month:', error);
      return null;
    }
  }

  /**
   * Get salaries for a specific employee
   */
  async getSalariesByEmployee(employeeId) {
    try {
      const salariesQuery = query(
        collection(db, this.collectionName),
        where('employeeId', '==', employeeId),
        orderBy('createdAt', 'desc')
      );

      const snapshot = await getDocs(salariesQuery);
      const salaries = [];

      snapshot.forEach(doc => {
        salaries.push({ id: doc.id, ...doc.data() });
      });

      return {
        success: true,
        salaries
      };
    } catch (error) {
      console.error('Error getting employee salaries:', error);
      return {
        success: false,
        error: error.message,
        salaries: []
      };
    }
  }

  /**
   * Update salary
   */
  async updateSalary(salaryId, updates) {
    try {
      const salaryRef = doc(db, this.collectionName, salaryId);

      await updateDoc(salaryRef, {
        ...updates,
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        message: 'Salary updated successfully'
      };
    } catch (error) {
      console.error('Error updating salary:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Approve salary
   */
  async approveSalary(salaryId, approvedBy) {
    try {
      const salaryRef = doc(db, this.collectionName, salaryId);

      await updateDoc(salaryRef, {
        status: 'approved',
        approvedBy,
        approvedDate: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        message: 'Salary approved successfully'
      };
    } catch (error) {
      console.error('Error approving salary:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Mark salary as paid
   */
  async markSalaryPaid(salaryId, paymentData) {
    try {
      const salaryRef = doc(db, this.collectionName, salaryId);

      await updateDoc(salaryRef, {
        status: 'paid',
        paidDate: Timestamp.now(),
        paidBy: paymentData.paidBy,
        paymentMethod: paymentData.paymentMethod,
        paymentReference: paymentData.paymentReference,
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        message: 'Salary marked as paid successfully'
      };
    } catch (error) {
      console.error('Error marking salary as paid:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Delete salary
   */
  async deleteSalary(salaryId) {
    try {
      await deleteDoc(doc(db, this.collectionName, salaryId));

      return {
        success: true,
        message: 'Salary deleted successfully'
      };
    } catch (error) {
      console.error('Error deleting salary:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get salary statistics for a month
   */
  async getSalaryStats(month, year) {
    try {
      const monthKey = `${year}-${String(month).padStart(2, '0')}`;
      const salariesQuery = query(
        collection(db, this.collectionName),
        where('month', '==', monthKey)
      );

      const snapshot = await getDocs(salariesQuery);

      let stats = {
        total: 0,
        pending: 0,
        approved: 0,
        paid: 0,
        totalAmount: 0,
        paidAmount: 0,
        pendingAmount: 0
      };

      snapshot.forEach(doc => {
        const salary = doc.data();
        stats.total++;
        stats.totalAmount += salary.netSalary || 0;

        if (salary.status === 'pending') {
          stats.pending++;
          stats.pendingAmount += salary.netSalary || 0;
        } else if (salary.status === 'approved') {
          stats.approved++;
          stats.pendingAmount += salary.netSalary || 0;
        } else if (salary.status === 'paid') {
          stats.paid++;
          stats.paidAmount += salary.netSalary || 0;
        }
      });

      return {
        success: true,
        stats
      };
    } catch (error) {
      console.error('Error getting salary stats:', error);
      return {
        success: false,
        error: error.message,
        stats: null
      };
    }
  }

  // ========== ADVANCE MANAGEMENT ==========

  /**
   * Request salary advance
   */
  async requestAdvance(advanceData) {
    try {
      const advanceRef = await addDoc(collection(db, this.advancesCollectionName), {
        ...advanceData,
        status: 'pending',
        requestDate: Timestamp.now(),
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        advanceId: advanceRef.id,
        message: 'Advance request submitted successfully'
      };
    } catch (error) {
      console.error('Error requesting advance:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get all advances with optional filters
   */
  async getAllAdvances(filters = {}) {
    try {
      let advancesQuery = query(collection(db, this.advancesCollectionName), orderBy('requestDate', 'desc'));

      if (filters.employeeId) {
        advancesQuery = query(
          collection(db, this.advancesCollectionName),
          where('employeeId', '==', filters.employeeId),
          orderBy('requestDate', 'desc')
        );
      }

      if (filters.status) {
        advancesQuery = query(advancesQuery, where('status', '==', filters.status));
      }

      const snapshot = await getDocs(advancesQuery);
      const advances = [];

      snapshot.forEach(doc => {
        advances.push({ id: doc.id, ...doc.data() });
      });

      return {
        success: true,
        advances
      };
    } catch (error) {
      console.error('Error getting advances:', error);
      return {
        success: false,
        error: error.message,
        advances: []
      };
    }
  }

  /**
   * Approve advance
   */
  async approveAdvance(advanceId, approvedBy) {
    try {
      const advanceRef = doc(db, this.advancesCollectionName, advanceId);

      await updateDoc(advanceRef, {
        status: 'approved',
        approvedBy,
        approvedDate: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        message: 'Advance approved successfully'
      };
    } catch (error) {
      console.error('Error approving advance:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Reject advance
   */
  async rejectAdvance(advanceId, reason) {
    try {
      const advanceRef = doc(db, this.advancesCollectionName, advanceId);

      await updateDoc(advanceRef, {
        status: 'rejected',
        rejectionReason: reason,
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        message: 'Advance rejected'
      };
    } catch (error) {
      console.error('Error rejecting advance:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

export default new SalaryService();
