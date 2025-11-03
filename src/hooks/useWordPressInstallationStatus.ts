import { useState, useEffect, useRef, useCallback } from 'react';

interface WordPressInstallationStatus {
  isInstalled: boolean;
  isSetupScreen: boolean;
  adminUsername?: string;
  adminPassword?: string;
  statusCode: number;
  error?: string;
}

/**
 * Hook to check if WordPress is properly installed
 */
export function useWordPressInstallationStatus(siteId?: string, siteUrl?: string, enabled = false) {
  const [status, setStatus] = useState<WordPressInstallationStatus | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Function to check WordPress installation status
  const checkWordPressInstallation = useCallback(async () => {
    if (!siteId || !enabled) return;
    
    try {
      setIsChecking(true);
      
      const response = await fetch(`/api/wordpress-status?id=${siteId}`);
      const data = await response.json();
      
      if (response.ok) {
        setStatus(data);
        
        // If WordPress is installed, we can stop checking
        if (data.isInstalled) {
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
        }
      } else {
        setStatus({
          isInstalled: false,
          isSetupScreen: false,
          statusCode: response.status,
          error: data.error || 'Failed to check WordPress installation'
        });
      }
    } catch (error) {
      console.error('Error checking WordPress installation:', error);
      setStatus({
        isInstalled: false,
        isSetupScreen: false,
        statusCode: 0,
        error: error instanceof Error ? error.message : 'Unknown error checking WordPress installation'
      });
    } finally {
      setIsChecking(false);
    }
  }, [siteId, enabled]);
  
  // Start checking when enabled and we have a site ID
  useEffect(() => {
    if (!siteId || !enabled) return;
    
    // Initial check
    checkWordPressInstallation();
    
    // Set up interval for checking every 10 seconds
    intervalRef.current = setInterval(checkWordPressInstallation, 10000);
    
    // Clean up on unmount
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [siteId, enabled, checkWordPressInstallation]);
  
  return { status, isChecking, checkWordPressInstallation };
}
