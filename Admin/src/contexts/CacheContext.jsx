import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import StatsService from '../services/StatsService';
import DataService from '../services/DataService';
import RealTimeAlertsService from '../services/RealTimeAlertsService';
import { API_BASE_URL } from '../config/environment';

const CacheContext = createContext();

export const useCache = () => {
  const context = useContext(CacheContext);
  if (!context) {
    throw new Error('useCache must be used within a CacheProvider');
  }
  return context;
};

export const CacheProvider = ({ children }) => {
  const [cache, setCache] = useState({});
  const [loadingStates, setLoadingStates] = useState({});
  const [realTimeAlerts, setRealTimeAlerts] = useState([]);
  const [alertsSubscription, setAlertsSubscription] = useState(null);

  // Load cache from localStorage on mount
  useEffect(() => {
    try {
      const savedCache = localStorage.getItem('admin-app-cache');
      if (savedCache) {
        const parsedCache = JSON.parse(savedCache);
        // Only restore cache if it's less than 10 minutes old
        const now = Date.now();
        const filteredCache = {};
        
        Object.keys(parsedCache).forEach(key => {
          const item = parsedCache[key];
          if (item && item.timestamp && (now - item.timestamp < 600000)) { // 10 minutes
            filteredCache[key] = item;
          }
        });
        
        setCache(filteredCache);
      }
    } catch (error) {
      console.error('Error loading cache from localStorage:', error);
    }
  }, []);

  // Set up real-time alerts subscription
  useEffect(() => {
    const subscription = RealTimeAlertsService.subscribeToAlerts((alertsData) => {
      setRealTimeAlerts(alertsData.alerts);
      
      // Update cache with real-time alerts (no expiration for real-time data)
      setCachedData('realTimeAlerts', alertsData.alerts);
      
      // If we have new alerts, invalidate related cache entries
      if (alertsData.changes.added.length > 0) {
        invalidateCache(['flaggedMessages', 'recentActivity', 'messageStats']);
      }
    }, {
      limit: 100, // Keep last 100 alerts in memory
      severity: null // All severities
    });

    setAlertsSubscription(subscription);

    // Cleanup on unmount
    return () => {
      if (subscription) {
        subscription.unsubscribe();
      }
      RealTimeAlertsService.cleanup();
    };
  }, []);

  // Save cache to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem('admin-app-cache', JSON.stringify(cache));
    } catch (error) {
      console.error('Error saving cache to localStorage:', error);
    }
  }, [cache]);

  // Cache duration configurations
  const CACHE_DURATIONS = {
    stats: 5 * 60 * 1000,        // 5 minutes for stats
    users: 10 * 60 * 1000,       // 10 minutes for user lists
    messages: 2 * 60 * 1000,     // 2 minutes for messages
    calls: 3 * 60 * 1000,        // 3 minutes for calls
    alerts: 1 * 60 * 1000,       // 1 minute for alerts
    activity: 2 * 60 * 1000,     // 2 minutes for recent activity
    default: 10 * 60 * 1000      // 10 minutes default
  };

  // Smart TTL determination based on cache key
  const getSmartTTL = useCallback((key) => {
    if (key.includes('Stats')) return CACHE_DURATIONS.stats;
    if (key.includes('users')) return CACHE_DURATIONS.users;
    if (key.includes('messages')) return CACHE_DURATIONS.messages;
    if (key.includes('calls')) return CACHE_DURATIONS.calls;
    if (key.includes('alerts') || key.includes('flagged')) return CACHE_DURATIONS.alerts;
    if (key.includes('recentActivity')) return CACHE_DURATIONS.activity;
    return CACHE_DURATIONS.default;
  }, []);

  const getCachedData = useCallback((key) => {
    const cachedItem = cache[key];
    if (!cachedItem) return null;
    
    // Use smart TTL based on data type
    const ttl = getSmartTTL(key);
    const now = Date.now();
    if (now - cachedItem.timestamp > ttl) {
      // Cache expired, remove it
      setCache(prev => {
        const newCache = { ...prev };
        delete newCache[key];
        return newCache;
      });
      return null;
    }
    
    return cachedItem.data;
  }, [cache, getSmartTTL]);

  const setCachedData = useCallback((key, data) => {
    setCache(prev => {
      const newCache = {
        ...prev,
        [key]: {
          data,
          timestamp: Date.now()
        }
      };
      
      // Memory management: Keep cache under reasonable size
      const cacheKeys = Object.keys(newCache);
      if (cacheKeys.length > 50) { // Limit to 50 cache entries
        // Remove oldest entries first
        const sortedKeys = cacheKeys.sort((a, b) => 
          newCache[a].timestamp - newCache[b].timestamp
        );
        
        // Remove oldest 10 entries
        sortedKeys.slice(0, 10).forEach(oldKey => {
          delete newCache[oldKey];
        });
        
        console.log('Cache cleanup: Removed', 10, 'old entries');
      }
      
      return newCache;
    });
  }, []);

  const isLoading = useCallback((key) => {
    return loadingStates[key] || false;
  }, [loadingStates]);

  const setLoading = useCallback((key, loading) => {
    setLoadingStates(prev => ({
      ...prev,
      [key]: loading
    }));
  }, []);

  const fetchWithCache = useCallback(async (key, fetchFunction, forceRefresh = false) => {
    // Check cache first if not forcing refresh
    if (!forceRefresh) {
      const cachedData = getCachedData(key);
      if (cachedData) {
        return cachedData;
      }
    }

    // If already loading this key, return null to prevent duplicate requests
    if (isLoading(key)) {
      return null;
    }

    try {
      setLoading(key, true);
      const data = await fetchFunction();
      setCachedData(key, data);
      return data;
    } catch (error) {
      console.error(`Error fetching ${key}:`, error);
      throw error;
    } finally {
      setLoading(key, false);
    }
  }, [getCachedData, setCachedData, isLoading, setLoading]);

  // Enhanced cache for messaging with better granularity
  const getConversationMessages = useCallback(async (userId, forceRefresh = false) => {
    const cacheKey = `conversation-${userId}`;
    return fetchWithCache(cacheKey, async () => {
      // Use DataService to get messages directly from Firestore
      const result = await DataService.getMessages(1, 100, { userId });
      return result;
    }, forceRefresh);
  }, [fetchWithCache]);

  const getConversationsList = useCallback(async (forceRefresh = false) => {
    return fetchWithCache('conversations-list', async () => {
      // Use DataService to get all messages directly from Firestore
      const result = await DataService.getMessages(1, 1000);
      return result;
    }, forceRefresh);
  }, [fetchWithCache]);

  // Smart invalidation for messages - moved after invalidateCache definition
  const invalidateConversation = useCallback((userId) => {
    setCache(prev => {
      const newCache = { ...prev };
      [`conversation-${userId}`, 'conversations-list'].forEach(key => {
        delete newCache[key];
      });
      return newCache;
    });
  }, []);

  // Cross-tab cache sync using storage events
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'admin-app-cache' && e.newValue) {
        try {
          const newCache = JSON.parse(e.newValue);
          setCache(newCache);
          console.log('Cache synced from another tab');
        } catch (error) {
          console.error('Failed to sync cache from storage:', error);
        }
      }
    };
    
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Pre-defined cache functions for common API calls
  const getUserStats = useCallback(async (forceRefresh = false) => {
    return fetchWithCache('userStats', () => StatsService.getUserStats(), forceRefresh);
  }, [fetchWithCache]);

  const getMessageStats = useCallback(async (forceRefresh = false) => {
    return fetchWithCache('messageStats', () => StatsService.getMessageStats(), forceRefresh);
  }, [fetchWithCache]);

  const getCallStats = useCallback(async (forceRefresh = false) => {
    return fetchWithCache('callStats', () => StatsService.getCallStats(), forceRefresh);
  }, [fetchWithCache]);

  const getUsers = useCallback(async (page = 1, pageSize = 10, filters = {}, forceRefresh = false) => {
    const effectivePageSize = Math.min(pageSize, 100);
    const cacheKey = `users_${page}_${effectivePageSize}_${JSON.stringify(filters)}`;
    return fetchWithCache(cacheKey, () => DataService.getUsers(page, effectivePageSize, filters), forceRefresh);
  }, [fetchWithCache]);

  const getMessages = useCallback(async (page = 1, pageSize = 20, filters = {}, forceRefresh = false) => {
    const effectivePageSize = Math.min(pageSize, 100);
    const cacheKey = `messages_${page}_${effectivePageSize}_${JSON.stringify(filters)}`;
    return fetchWithCache(cacheKey, () => DataService.getMessages(page, effectivePageSize, filters), forceRefresh);
  }, [fetchWithCache]);

  const getCalls = useCallback(async (page = 1, pageSize = 20, filters = {}, forceRefresh = false) => {
    const effectivePageSize = Math.min(pageSize, 100);
    const cacheKey = `calls_${page}_${effectivePageSize}_${JSON.stringify(filters)}`;
    return fetchWithCache(cacheKey, () => DataService.getCalls(page, effectivePageSize, filters), forceRefresh);
  }, [fetchWithCache]);

  const getRecentActivity = useCallback(async (limit = 10, forceRefresh = false) => {
    // For recent activity, combine real-time alerts with cached data
    if (!forceRefresh && realTimeAlerts.length > 0) {
      const recentAlerts = realTimeAlerts
        .slice(0, Math.min(limit, realTimeAlerts.length))
        .map(alert => ({
          id: alert.id,
          type: 'safety_alert',
          description: `${alert.severity.toUpperCase()}: ${alert.reason || alert.behavior || 'Safety alert triggered'}`,
          timestamp: alert.timestamp,
          user: alert.teacherId || alert.studentId || 'Unknown',
          severity: alert.severity,
          source: 'realtime'
        }));

      if (recentAlerts.length >= limit) {
        return {
          success: true,
          activities: recentAlerts,
          source: 'realtime'
        };
      }
    }
    
    return fetchWithCache(`recentActivity_${limit}`, () => StatsService.getRecentActivity(limit), forceRefresh);
  }, [fetchWithCache, realTimeAlerts]);

  const getFlaggedMessages = useCallback(async (forceRefresh = false) => {
    // For flagged messages, prioritize real-time alerts if available
    if (!forceRefresh && realTimeAlerts.length > 0) {
      const flaggedFromAlerts = realTimeAlerts.filter(alert => 
        alert.severity === 'high' || alert.blocked === true
      );
      
      if (flaggedFromAlerts.length > 0) {
        return {
          success: true,
          messages: flaggedFromAlerts,
          source: 'realtime'
        };
      }
    }
    
    return fetchWithCache('flaggedMessages', () => StatsService.getFlaggedMessages(), forceRefresh);
  }, [fetchWithCache, realTimeAlerts]);

  const getFlaggedCalls = useCallback(async (forceRefresh = false) => {
    return fetchWithCache('flaggedCalls', () => DataService.getCalls(1, 100, { flagged: true }), forceRefresh);
  }, [fetchWithCache]);


  // Invalidate specific cache keys
  const invalidateCache = useCallback((keys) => {
    if (typeof keys === 'string') {
      keys = [keys];
    }
    
    setCache(prev => {
      const newCache = { ...prev };
      keys.forEach(key => {
        // Support wildcard patterns
        if (key.includes('*')) {
          const pattern = key.replace('*', '');
          Object.keys(newCache).forEach(cacheKey => {
            if (cacheKey.startsWith(pattern)) {
              delete newCache[cacheKey];
            }
          });
        } else {
          delete newCache[key];
        }
      });
      return newCache;
    });
  }, []);

  // Clear all cache
  const clearCache = useCallback(() => {
    setCache({});
    localStorage.removeItem('admin-app-cache');
  }, []);

  // Refresh all dashboard data
  const refreshDashboard = useCallback(async () => {
    const dashboardKeys = ['userStats', 'messageStats', 'callStats', 'recentActivity_10'];
    invalidateCache(dashboardKeys);
    
    try {
      await Promise.all([
        getUserStats(true),
        getMessageStats(true),
        getCallStats(true),
        getRecentActivity(10, true)
      ]);
    } catch (error) {
      console.error('Error refreshing dashboard:', error);
    }
  }, [getUserStats, getMessageStats, getCallStats, getRecentActivity, invalidateCache]);

  // Get cache statistics for debugging
  const getCacheStats = useCallback(() => {
    const keys = Object.keys(cache);
    const now = Date.now();
    
    return {
      totalItems: keys.length,
      validItems: keys.filter(key => now - cache[key].timestamp < 600000).length,
      expiredItems: keys.filter(key => now - cache[key].timestamp >= 600000).length,
      loadingItems: Object.keys(loadingStates).filter(key => loadingStates[key]).length,
      cacheKeys: keys
    };
  }, [cache, loadingStates]);

  const value = {
    // Core cache functions
    getCachedData,
    setCachedData,
    fetchWithCache,
    isLoading,
    
    // API cache functions
    getUserStats,
    getMessageStats,
    getCallStats,
    getUsers,
    getMessages,
    getCalls,
    getRecentActivity,
    getFlaggedMessages,
    getFlaggedCalls,
    
    // Enhanced messaging cache
    getConversationMessages,
    getConversationsList,
    invalidateConversation,
    
    // Cache management
    invalidateCache,
    clearCache,
    refreshDashboard,
    getCacheStats,
    
    // Real-time alerts
    realTimeAlerts,
    getRealTimeAlerts: () => realTimeAlerts,
    getCachedAlert: RealTimeAlertsService.getCachedAlert.bind(RealTimeAlertsService),
    getAllCachedAlerts: RealTimeAlertsService.getAllCachedAlerts.bind(RealTimeAlertsService),
    getCachedAlertsBySeverity: RealTimeAlertsService.getCachedAlertsBySeverity.bind(RealTimeAlertsService),
    getAlertsStats: RealTimeAlertsService.getCacheStats.bind(RealTimeAlertsService),
    
    // Data operations - direct Firebase operations
    updateUser: DataService.updateUser.bind(DataService),
    deleteUser: DataService.deleteUser.bind(DataService),
    createUser: DataService.createUser.bind(DataService),
    flagMessage: DataService.flagMessage.bind(DataService),
    unflagMessage: DataService.unflagMessage.bind(DataService),
    deleteMessage: DataService.deleteMessage.bind(DataService),
    
    // State
    cache,
    loadingStates
  };

  return (
    <CacheContext.Provider value={value}>
      {children}
    </CacheContext.Provider>
  );
};

export default CacheProvider;
