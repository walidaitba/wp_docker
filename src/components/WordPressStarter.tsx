'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { FaWordpress, FaDocker, FaSpinner, FaCheckCircle, FaTimesCircle, FaSync, FaCopy, FaKey, FaExclamationTriangle } from 'react-icons/fa';
import { useWordPressInstallationStatus } from '@/hooks/useWordPressInstallationStatus';

interface WordPressSite {
  id: string;
  containerId: string;
  port: number;
  url: string;
  status: 'creating' | 'running' | 'error';
  error?: string;
  isResponding?: boolean;
  statusCheck?: {
    statusCode: number;
    hasDbError: boolean;
    timestamp: string;
  };
  adminUsername?: string;
  adminPassword?: string;
  adminEmail?: string;
}

export default function WordPressStarter() {
  // State variables
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [site, setSite] = useState<WordPressSite | null>(null);
  const [dockerStatus, setDockerStatus] = useState<boolean | null>(null);
  const [checkingDocker, setCheckingDocker] = useState(true);
  const [siteStatus, setSiteStatus] = useState<'checking' | 'responding' | 'not-responding'>('checking');
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [notification, setNotification] = useState<{type: 'success' | 'info' | 'warning' | 'error', message: string} | null>(null);
  
  // Refs for cleanup
  const statusCheckIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  // Hook to check WordPress installation status
  const { status: wpStatus, isChecking: isCheckingWP } = useWordPressInstallationStatus(
    site?.id,
    site?.url,
    site?.status === 'running'
  );
  
  // Debug flag
  const DEBUG = true;

  // Log debug information
  const debugLog = useCallback((message: string, data?: unknown): void => {
    if (DEBUG) {
      console.log(`[WordPressStarter] ${message}`, data || '');
    }
  }, []);

  // Check Docker availability on component mount
  useEffect(() => {
    async function checkDockerStatus() {
      try {
        setCheckingDocker(true);
        debugLog('Checking Docker availability');
        
        const response = await fetch('/api/docker-status');
        const data = await response.json();
        
        setDockerStatus(data.available);
        debugLog('Docker availability status:', data.available);
        
        if (!data.available) {
          setError('Docker is not available. Please make sure Docker is installed and running.');
        }
      } catch (err) {
        debugLog('Error checking Docker status', err);
        setDockerStatus(false);
        setError('Failed to check Docker status. Please make sure Docker is installed and running.');
      } finally {
        setCheckingDocker(false);
      }
    }
    
    checkDockerStatus();
  }, [debugLog]);

  // Check site status periodically when a site is running
  useEffect(() => {
    const checkSiteStatus = async (siteId: string) => {
      try {
        setCheckingStatus(true);
        debugLog(`Checking status for site with ID: ${siteId}`);
        
        const response = await fetch(`/api/site-status?id=${siteId}`);
        const data = await response.json();
        
        if (response.ok) {
          debugLog('Site status:', data);
          setSiteStatus(data.isResponding ? 'responding' : 'not-responding');
          
          // Update our site data with the latest info
          setSite(prevSite => prevSite ? {...prevSite, isResponding: data.isResponding} : null);
        } else {
          debugLog('Error checking site status:', data.error);
          setSiteStatus('not-responding');
        }
      } catch (err) {
        debugLog('Error checking site status', err);
        setSiteStatus('not-responding');
      } finally {
        setCheckingStatus(false);
      }
    };

    if (site?.status === 'running' && site.id) {
      // Initial check
      checkSiteStatus(site.id);
      
      // Set up interval for periodic checks
      statusCheckIntervalRef.current = setInterval(() => {
        if (site?.id) {
          checkSiteStatus(site.id);
        }
      }, 5000); // Check every 5 seconds
      
      return () => {
        if (statusCheckIntervalRef.current) {
          clearInterval(statusCheckIntervalRef.current);
        }
      };
    }
  }, [site?.id, site?.status, debugLog]);

  // Function to start a new WordPress session
  const startSession = async () => {
    try {
      setLoading(true);
      setError(null);
      debugLog('Starting a new WordPress session');
      
      const response = await fetch('/api/wordpress', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to start WordPress session');
      }
      
      debugLog('WordPress session started successfully', data);
      setSite(data);
      
      // Show a notification about WordPress setup
      showNotification(
        'info',
        'WordPress setup is in progress. Admin credentials will be ready in a few moments.',
        8000
      );
    } catch (err) {
      debugLog('Error starting WordPress session', err);
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setLoading(false);
    }
  };

  // Function to open the WordPress site in a new tab
  const openWordPressSite = () => {
    if (site?.url) {
      debugLog(`Opening WordPress site at ${site.url}`);
      window.open(site.url, '_blank');
      
      // Show troubleshooting info when opening the site
      if (siteStatus !== 'responding' || (wpStatus && !wpStatus.isInstalled)) {
        showWordPressSetupTroubleshooting();
      }
    }
  };

  // Function to refresh the site status and open in a new tab
  const refreshSite = () => {
    if (site?.id) {
      setCheckingStatus(true);
      // Check status and then open site
      fetch(`/api/site-status?id=${site.id}`)
        .then(response => response.json())
        .then(data => {
          setSiteStatus(data.isResponding ? 'responding' : 'not-responding');
          setSite(prevSite => prevSite ? {...prevSite, isResponding: data.isResponding} : null);
          window.open(site.url, '_blank');
        })
        .catch(err => {
          debugLog('Error refreshing site status', err);
          setSiteStatus('not-responding');
        })
        .finally(() => {
          setCheckingStatus(false);
        });
    }
  };
  
  // Function to copy admin credentials to clipboard
  const copyCredentials = () => {
    if (site?.adminUsername && site?.adminPassword) {
      const credentials = `Username: ${site.adminUsername}\nPassword: ${site.adminPassword}\nAdmin URL: ${site.url}/wp-admin`;
      navigator.clipboard.writeText(credentials)
        .then(() => {
          // Show success notification
          showNotification('success', 'Admin credentials copied to clipboard!', 3000);
          debugLog('Credentials copied to clipboard');
        })
        .catch(err => {
          debugLog('Error copying credentials', err);
          showNotification('error', 'Failed to copy credentials', 3000);
        });
    }
  };
  
  // Function to open WordPress admin page
  const openAdminLogin = () => {
    if (site?.url) {
      window.open(`${site.url}/wp-admin`, '_blank');
      
      // Show troubleshooting notification if site is not responding
      if (siteStatus !== 'responding' || (wpStatus && !wpStatus.isInstalled)) {
        showWordPressSetupTroubleshooting();
      }
    }
  };
  
  // Function to show notification and automatically hide it after a delay
  const showNotification = (type: 'success' | 'info' | 'warning' | 'error', message: string, duration = 5000) => {
    setNotification({ type, message });
    
    // Auto-dismiss notification after duration
    setTimeout(() => {
      setNotification(null);
    }, duration);
  };
  
  // Helper function to display notification for common issues
  const showWordPressSetupTroubleshooting = () => {
    showNotification(
      'info',
      'If WordPress setup screen appears, try these steps: 1) Refresh the page, 2) Close and reopen the site, 3) Wait 1-2 minutes for database initialization.',
      10000
    );
  };
  
  // Notification component
  const Notification = () => {
    if (!notification) return null;
    
    const bgColors = {
      success: 'bg-green-100 border-green-500 text-green-800',
      info: 'bg-blue-100 border-blue-500 text-blue-800',
      warning: 'bg-yellow-100 border-yellow-500 text-yellow-800',
      error: 'bg-red-100 border-red-500 text-red-800'
    };
    
    const icons = {
      success: <FaCheckCircle className="text-green-500" />,
      info: <FaCheckCircle className="text-blue-500" />,
      warning: <FaExclamationTriangle className="text-yellow-500" />,
      error: <FaTimesCircle className="text-red-500" />
    };
    
    return (
      <div className={`p-3 mb-4 border-l-4 rounded ${bgColors[notification.type]}`}>
        <div className="flex items-start">
          <div className="flex-shrink-0 mr-2">
            {icons[notification.type]}
          </div>
          <div className="text-sm">
            {notification.message}
          </div>
          <button 
            onClick={() => setNotification(null)}
            className="ml-auto text-gray-500 hover:text-gray-700"
          >
            <FaTimesCircle />
          </button>
        </div>
      </div>
    );
  };

  // Show WordPress installation status
  useEffect(() => {
    if (wpStatus) {
      debugLog('WordPress installation status:', wpStatus);
      
      if (wpStatus.isInstalled) {
        showNotification('success', 'WordPress has been successfully set up and is ready to use!', 5000);
      } else if (wpStatus.isSetupScreen) {
        showNotification('warning', 'WordPress is showing the setup screen. Admin user setup may have failed. Try refreshing the page.', 8000);
      }
    }
  }, [wpStatus, debugLog]);

  return (
    <div className="max-w-md mx-auto p-6 bg-white dark:bg-gray-800 rounded-lg shadow-md">
      <div className="flex items-center justify-center mb-6 gap-2">
        <FaDocker className="text-blue-500 text-3xl" />
        <span className="text-2xl font-bold">+</span>
        <FaWordpress className="text-blue-500 text-3xl" />
      </div>
      
      <h2 className="text-xl font-bold text-center mb-6">
        WordPress Container Launcher
      </h2>
      
      {notification && <Notification />}
      
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-2">
          <span className="font-medium">Docker Status:</span>
          {checkingDocker ? (
            <span className="flex items-center text-gray-500">
              <FaSpinner className="animate-spin mr-2" />
              Checking...
            </span>
          ) : dockerStatus ? (
            <span className="flex items-center text-green-500">
              <FaCheckCircle className="mr-2" />
              Available
            </span>
          ) : (
            <span className="flex items-center text-red-500">
              <FaTimesCircle className="mr-2" />
              Not Available
            </span>
          )}
        </div>
        
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Click the button below to start a new WordPress session. This will:
          <ul className="list-disc ml-5 mt-2 space-y-1">
            <li>Create an isolated Docker container</li>
            <li>Set up WordPress, PHP, and MySQL</li>
            <li>Assign a unique URL for your site</li>
            <li>Configure admin credentials automatically</li>
          </ul>
        </p>
      </div>
      
      {error && (
        <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-md">
          <p className="font-medium">Error:</p>
          <p>{error}</p>
        </div>
      )}
      
      {site && site.status === 'running' ? (
        <div className="mb-6">
          <div className="p-4 bg-green-100 dark:bg-green-900 rounded-md mb-4">
            <h3 className="font-bold text-green-800 dark:text-green-200">
              WordPress Site Ready!
            </h3>
            <div className="flex items-center gap-2 mt-2">
              <span className="text-sm">Status:</span>
              {checkingStatus ? (
                <span className="flex items-center text-gray-500 text-sm">
                  <FaSpinner className="animate-spin mr-1 text-xs" />
                  Checking...
                </span>
              ) : siteStatus === 'responding' ? (
                <span className="flex items-center text-green-500 text-sm">
                  <FaCheckCircle className="mr-1 text-xs" />
                  Responding
                </span>
              ) : (
                <span className="flex items-center text-orange-500 text-sm">
                  <FaTimesCircle className="mr-1 text-xs" />
                  Not Ready Yet
                </span>
              )}
            </div>
            
            {wpStatus && (
              <div className="flex items-center gap-2 mt-1">
                <span className="text-sm">WordPress:</span>
                {isCheckingWP ? (
                  <span className="flex items-center text-gray-500 text-sm">
                    <FaSpinner className="animate-spin mr-1 text-xs" />
                    Checking...
                  </span>
                ) : wpStatus.isInstalled ? (
                  <span className="flex items-center text-green-500 text-sm">
                    <FaCheckCircle className="mr-1 text-xs" />
                    Installed
                  </span>
                ) : wpStatus.isSetupScreen ? (
                  <span className="flex items-center text-orange-500 text-sm">
                    <FaExclamationTriangle className="mr-1 text-xs" />
                    Setup Required
                  </span>
                ) : (
                  <span className="flex items-center text-orange-500 text-sm">
                    <FaSpinner className="animate-spin mr-1 text-xs" />
                    Initializing...
                  </span>
                )}
              </div>
            )}
            
            {!site.isResponding && site.statusCheck?.hasDbError && (
              <div className="flex items-center gap-2 mt-1">
                <span className="text-sm">Database:</span>
                <span className="flex items-center text-orange-500 text-sm">
                  <FaSpinner className="animate-spin mr-1 text-xs" />
                  Initializing...
                </span>
              </div>
            )}
            <p className="text-sm mt-2">
              Your site is running at:
            </p>
            <p className="font-mono bg-white dark:bg-gray-700 p-2 rounded mt-1 break-all">
              {site.url}
            </p>
            
            {site.adminUsername && site.adminPassword && (
              <div className="mt-3 border-t pt-3 border-green-300 dark:border-green-700">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Admin Login Credentials:</p>
                  <button 
                    onClick={copyCredentials}
                    className="text-xs flex items-center gap-1 bg-green-100 dark:bg-green-800 text-green-800 dark:text-green-100 px-2 py-1 rounded hover:bg-green-200 dark:hover:bg-green-700 transition-colors"
                    title="Copy credentials to clipboard"
                  >
                    <FaCopy className="text-xs" /> Copy
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1 mt-1">
                  <p className="text-xs">Username:</p>
                  <p className="text-xs font-mono bg-white dark:bg-gray-700 px-2 py-1 rounded">{site.adminUsername}</p>
                  
                  <p className="text-xs">Password:</p>
                  <p className="text-xs font-mono bg-white dark:bg-gray-700 px-2 py-1 rounded">{site.adminPassword}</p>
                  
                  {site.adminEmail && (
                    <>
                      <p className="text-xs">Email:</p>
                      <p className="text-xs font-mono bg-white dark:bg-gray-700 px-2 py-1 rounded">{site.adminEmail}</p>
                    </>
                  )}
                </div>
                <p className="text-xs mt-2 text-gray-600 dark:text-gray-400 flex items-center justify-between">
                  <span>Access WordPress admin at <span className="font-mono">{site.url}/wp-admin</span></span>
                  <button
                    onClick={openAdminLogin}
                    className="text-xs flex items-center gap-1 bg-blue-100 dark:bg-blue-800 text-blue-800 dark:text-blue-100 px-2 py-1 rounded hover:bg-blue-200 dark:hover:bg-blue-700 transition-colors"
                    title="Open WordPress admin"
                  >
                    <FaKey className="text-xs" /> Admin
                  </button>
                </p>
              </div>
            )}
            
            <p className="text-xs mt-2 text-gray-600 dark:text-gray-300">
              {!site.isResponding && site.statusCheck?.hasDbError 
                ? "Database is still initializing. Please wait a moment and refresh the site."
                : !site.isResponding 
                  ? "WordPress is still initializing. Please wait a moment and refresh the site."
                  : wpStatus && !wpStatus.isInstalled
                    ? "WordPress is starting up. It may take a few moments for everything to be ready."
                    : "Your WordPress site is ready to use."}
            </p>
          </div>
          
          <div className="flex gap-2">
            <button
              onClick={openWordPressSite}
              className="flex-1 bg-blue-500 hover:bg-blue-600 text-white font-bold py-3 px-4 rounded-md transition-colors"
            >
              Open WordPress Site
            </button>
            <button
              onClick={openAdminLogin}
              className="flex-1 bg-purple-500 hover:bg-purple-600 text-white font-bold py-3 px-4 rounded-md transition-colors flex items-center justify-center gap-1"
            >
              <FaKey /> Admin
            </button>
            <button
              onClick={refreshSite}
              className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold py-3 px-4 rounded-md transition-colors flex items-center"
              title="Refresh the site in a new tab"
            >
              <FaSync className={checkingStatus ? "animate-spin" : ""} />
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={startSession}
          disabled={loading || !dockerStatus || checkingDocker}
          className={`w-full ${
            loading || !dockerStatus || checkingDocker
              ? 'bg-gray-400 cursor-not-allowed' 
              : 'bg-blue-500 hover:bg-blue-600'
          } text-white font-bold py-3 px-4 rounded-md transition-colors flex items-center justify-center gap-2`}
        >
          {loading ? (
            <>
              <FaSpinner className="animate-spin mr-2" />
              <span>Starting...</span>
            </>
          ) : (
            <span>Start Session</span>
          )}
        </button>
      )}
      
      {loading && (
        <div className="mt-4">
          <div className="w-full bg-gray-200 rounded-full h-2.5 mb-2">
            <div className="bg-blue-600 h-2.5 rounded-full animate-pulse" style={{ width: '100%' }}></div>
          </div>
          <div className="flex items-center justify-center gap-2 text-blue-500">
            <FaSpinner className="animate-spin" />
            <span>Setting up WordPress and MySQL containers...</span>
          </div>
          <p className="text-xs text-gray-500 mt-2 text-center">
            This may take a minute or two as Docker images are being downloaded and containers started.
            If you see &ldquo;Error establishing a database connection&rdquo; when the site opens, 
            please wait a moment and refresh the page as MySQL may still be initializing.
          </p>
        </div>
      )}
      
      {site && site.status === 'creating' && (
        <div className="mt-4 flex items-center justify-center gap-2 text-blue-500">
          <FaSpinner className="animate-spin" />
          <span>Setting up your WordPress site...</span>
        </div>
      )}
      
      {DEBUG && site && (
        <div className="mt-6 p-3 border border-gray-200 dark:border-gray-700 rounded-md">
          <p className="text-xs text-gray-500 mb-2">Debug Information:</p>
          <pre className="text-xs overflow-auto max-h-40 bg-gray-100 dark:bg-gray-900 p-2 rounded">
            {JSON.stringify(site, null, 2)}
          </pre>
          {wpStatus && (
            <>
              <p className="text-xs text-gray-500 mb-2 mt-2">WordPress Installation Status:</p>
              <pre className="text-xs overflow-auto max-h-40 bg-gray-100 dark:bg-gray-900 p-2 rounded">
                {JSON.stringify(wpStatus, null, 2)}
              </pre>
            </>
          )}
        </div>
      )}
    </div>
  );
}
