import { API_BASE_URL } from '../config/environment';

class ApiClient {
  constructor() {
    this.baseURL = API_BASE_URL;
    this.token = localStorage.getItem('authToken');
  }

  setAuthToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('authToken', token);
    } else {
      localStorage.removeItem('authToken');
    }
  }

  getAuthHeaders() {
    return {
      'Content-Type': 'application/json',
      ...(this.token && { 'Authorization': `Bearer ${this.token}` })
    };
  }

  async makeRequest(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const config = {
      headers: this.getAuthHeaders(),
      ...options
    };

    try {
      const response = await fetch(url, config);
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('API Request failed:', error);
      throw error;
    }
  }

  // Authentication
  async login(credentials) {
    return this.makeRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials)
    });
  }

  async logout() {
    this.setAuthToken(null);
    return { success: true };
  }

  // User Management
  async getUsers() {
    return this.makeRequest('/users');
  }

  async getUserById(userId) {
    return this.makeRequest(`/users/${userId}`);
  }

  async createUser(userData) {
    return this.makeRequest('/users', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
  }

  async updateUser(userId, userData) {
    return this.makeRequest(`/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(userData)
    });
  }

  async deleteUser(userId) {
    return this.makeRequest(`/users/${userId}`, {
      method: 'DELETE'
    });
  }

  // Statistics
  async getUserStats() {
    return this.makeRequest('/stats/users/overview');
  }

  async getMessageStats() {
    return this.makeRequest('/stats/messages/overview');
  }

  async getCallStats() {
    return this.makeRequest('/stats/calls/overview');
  }

  // Messages
  async getMessages(page = 1, limit = 20) {
    return this.makeRequest(`/messages?page=${page}&limit=${limit}`);
  }

  async getFlaggedMessages(page = 1, limit = 20, severity = null) {
    const params = new URLSearchParams({ page, limit });
    if (severity) params.append('severity', severity);
    return this.makeRequest(`/messages/flagged?${params}`);
  }

  // Calls
  async getCalls(page = 1, limit = 20) {
    return this.makeRequest(`/calls?page=${page}&limit=${limit}`);
  }

  async getCallById(callId) {
    return this.makeRequest(`/calls/${callId}`);
  }

  // Audio Monitoring (NEW)
  async getAudioStats() {
    return this.makeRequest('/audio/admin/stats');
  }

  async getFlaggedAudioChunks(page = 1, limit = 20, severity = null) {
    const params = new URLSearchParams({ page, limit });
    if (severity) params.append('severity', severity);
    return this.makeRequest(`/audio/admin/flagged?${params}`);
  }

  async getAudioRecordings(teacherId, date) {
    return this.makeRequest(`/audio/recordings/${date || new Date().toISOString().split('T')[0]}`);
  }

  async getAudioDownloadUrl(s3Key) {
    return this.makeRequest(`/audio/download/${encodeURIComponent(s3Key)}`);
  }

  // Schedules
  async getSchedules() {
    return this.makeRequest('/schedules');
  }

  async createSchedule(scheduleData) {
    return this.makeRequest('/schedules', {
      method: 'POST',
      body: JSON.stringify(scheduleData)
    });
  }

  async updateSchedule(scheduleId, scheduleData) {
    return this.makeRequest(`/schedules/${scheduleId}`, {
      method: 'PUT',
      body: JSON.stringify(scheduleData)
    });
  }

  async deleteSchedule(scheduleId) {
    return this.makeRequest(`/schedules/${scheduleId}`, {
      method: 'DELETE'
    });
  }

  // Activity
  async getActivity(page = 1, limit = 20) {
    return this.makeRequest(`/activity?page=${page}&limit=${limit}`);
  }

  async getUserActivity(userId, page = 1, limit = 10) {
    return this.makeRequest(`/activity/user/${userId}?page=${page}&limit=${limit}`);
  }

  // Health Check
  async healthCheck() {
    return this.makeRequest('/health');
  }

  // ========== SALARY MANAGEMENT ==========

  /**
   * Get all salaries with optional filters
   */
  async getSalaries(month, year, status = null) {
    const params = new URLSearchParams({ month, year });
    if (status) params.append('status', status);
    return this.makeRequest(`/salaries?${params}`);
  }

  /**
   * Generate monthly salaries for all active employees
   */
  async generateMonthlySalaries(month, year) {
    return this.makeRequest('/salaries/generate', {
      method: 'POST',
      body: JSON.stringify({ month, year })
    });
  }

  /**
   * Get salary by ID
   */
  async getSalaryById(salaryId) {
    return this.makeRequest(`/salaries/${salaryId}`);
  }

  /**
   * Get salaries for a specific employee
   */
  async getSalariesByEmployee(employeeId) {
    return this.makeRequest(`/salaries/employee/${employeeId}`);
  }

  /**
   * Update salary
   */
  async updateSalary(salaryId, updates) {
    return this.makeRequest(`/salaries/${salaryId}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  /**
   * Approve salary
   */
  async approveSalary(salaryId) {
    return this.makeRequest(`/salaries/${salaryId}/approve`, {
      method: 'POST'
    });
  }

  /**
   * Mark salary as paid
   */
  async markSalaryPaid(salaryId, paymentData) {
    return this.makeRequest(`/salaries/${salaryId}/pay`, {
      method: 'POST',
      body: JSON.stringify(paymentData)
    });
  }

  /**
   * Delete salary
   */
  async deleteSalary(salaryId) {
    return this.makeRequest(`/salaries/${salaryId}`, {
      method: 'DELETE'
    });
  }

  /**
   * Get salary statistics
   */
  async getSalaryStats(month, year) {
    return this.makeRequest(`/salaries/stats?month=${month}&year=${year}`);
  }

  // ========== SALARY ADVANCES ==========

  /**
   * Get all advances
   */
  async getAdvances(employeeId = null) {
    const url = employeeId ? `/advances?employeeId=${employeeId}` : '/advances';
    return this.makeRequest(url);
  }

  /**
   * Request salary advance
   */
  async requestAdvance(advanceData) {
    return this.makeRequest('/advances', {
      method: 'POST',
      body: JSON.stringify(advanceData)
    });
  }

  /**
   * Approve advance
   */
  async approveAdvance(advanceId) {
    return this.makeRequest(`/advances/${advanceId}/approve`, {
      method: 'POST'
    });
  }

  /**
   * Reject advance
   */
  async rejectAdvance(advanceId, reason) {
    return this.makeRequest(`/advances/${advanceId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  }

  // ========== INVOICE MANAGEMENT ==========

  /**
   * Get all invoices with optional filters
   */
  async getInvoices(month, year, status = null) {
    const params = new URLSearchParams({ month, year });
    if (status) params.append('status', status);
    return this.makeRequest(`/invoices?${params}`);
  }

  /**
   * Generate monthly invoices for all active families
   */
  async generateMonthlyInvoices(month, year) {
    return this.makeRequest('/invoices/generate', {
      method: 'POST',
      body: JSON.stringify({ month, year })
    });
  }

  /**
   * Get invoice by ID
   */
  async getInvoiceById(invoiceId) {
    return this.makeRequest(`/invoices/${invoiceId}`);
  }

  /**
   * Get invoices for a specific family
   */
  async getInvoicesByFamily(familyId) {
    return this.makeRequest(`/invoices/family/${familyId}`);
  }

  /**
   * Update invoice
   */
  async updateInvoice(invoiceId, updates) {
    return this.makeRequest(`/invoices/${invoiceId}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  /**
   * Send invoice to parent via email/notification
   */
  async sendInvoiceToParent(invoiceId) {
    return this.makeRequest(`/invoices/${invoiceId}/send`, {
      method: 'POST'
    });
  }

  /**
   * Delete invoice
   */
  async deleteInvoice(invoiceId) {
    return this.makeRequest(`/invoices/${invoiceId}`, {
      method: 'DELETE'
    });
  }

  /**
   * Get invoice statistics
   */
  async getInvoiceStats(month, year) {
    return this.makeRequest(`/invoices/stats?month=${month}&year=${year}`);
  }

  // ========== PAYMENT MANAGEMENT ==========

  /**
   * Record payment for an invoice
   */
  async recordPayment(paymentData) {
    return this.makeRequest('/payments', {
      method: 'POST',
      body: JSON.stringify(paymentData)
    });
  }

  /**
   * Get all payments
   */
  async getAllPayments(filters = {}) {
    const params = new URLSearchParams(filters);
    return this.makeRequest(`/payments?${params}`);
  }

  /**
   * Get payments for an invoice
   */
  async getPaymentsByInvoice(invoiceId) {
    return this.makeRequest(`/payments/invoice/${invoiceId}`);
  }

  /**
   * Get payments for a family
   */
  async getPaymentsByFamily(familyId) {
    return this.makeRequest(`/payments/family/${familyId}`);
  }

  // ========== CLASS HOURS MANAGEMENT ==========

  /**
   * Log class hours (for hourly billing)
   */
  async logClassHours(hoursData) {
    return this.makeRequest('/class-hours', {
      method: 'POST',
      body: JSON.stringify(hoursData)
    });
  }

  /**
   * Get class hours for a family
   */
  async getClassHours(familyId, month, year) {
    return this.makeRequest(`/class-hours?familyId=${familyId}&month=${month}&year=${year}`);
  }

  /**
   * Update class hours
   */
  async updateClassHours(hourId, updates) {
    return this.makeRequest(`/class-hours/${hourId}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }
}

export default new ApiClient();