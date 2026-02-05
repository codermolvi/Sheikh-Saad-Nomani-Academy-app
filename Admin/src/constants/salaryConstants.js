// Salary Status Options
export const SALARY_STATUSES = [
  {
    value: 'pending',
    label: 'Pending',
    color: '#FF9800',
    description: 'Awaiting approval'
  },
  {
    value: 'approved',
    label: 'Approved',
    color: '#2196F3',
    description: 'Approved but not yet paid'
  },
  {
    value: 'paid',
    label: 'Paid',
    color: '#4CAF50',
    description: 'Payment completed'
  },
  {
    value: 'cancelled',
    label: 'Cancelled',
    color: '#F44336',
    description: 'Salary cancelled'
  }
];

// Payment Methods
export const PAYMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'online_payment', label: 'Online Payment' },
  { value: 'other', label: 'Other' }
];

// Advance Status Options
export const ADVANCE_STATUSES = [
  {
    value: 'pending',
    label: 'Pending',
    color: '#FF9800',
    description: 'Awaiting approval'
  },
  {
    value: 'approved',
    label: 'Approved',
    color: '#4CAF50',
    description: 'Advance approved'
  },
  {
    value: 'rejected',
    label: 'Rejected',
    color: '#F44336',
    description: 'Advance request rejected'
  }
];

// Currency Symbols
export const CURRENCY_SYMBOLS = {
  'USD': '$',
  'PKR': 'Rs.',
  'GBP': '£',
  'EUR': '€',
  'AED': 'د.إ',
  'SAR': 'SR',
  'KWD': 'KD'
};

// Helper function to get salary status config
export const getSalaryStatusConfig = (status) => {
  return SALARY_STATUSES.find(s => s.value === status) || SALARY_STATUSES[0];
};

// Helper function to get advance status config
export const getAdvanceStatusConfig = (status) => {
  return ADVANCE_STATUSES.find(s => s.value === status) || ADVANCE_STATUSES[0];
};

// Helper function to get payment method label
export const getPaymentMethodLabel = (value) => {
  const method = PAYMENT_METHODS.find(m => m.value === value);
  return method ? method.label : value;
};

// Helper function to get currency symbol
export const getCurrencySymbol = (currency) => {
  return CURRENCY_SYMBOLS[currency] || currency;
};

// Helper function to format currency
export const formatCurrency = (amount, currency = 'USD') => {
  const symbol = getCurrencySymbol(currency);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount || 0);
  return `${symbol} ${formatted}`;
};

// Month options
export const getMonthOptions = () => {
  return [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' }
  ];
};

// Year options (current year and past 2 years)
export const getYearOptions = () => {
  const currentYear = new Date().getFullYear();
  return [
    { value: currentYear, label: String(currentYear) },
    { value: currentYear - 1, label: String(currentYear - 1) },
    { value: currentYear - 2, label: String(currentYear - 2) }
  ];
};
