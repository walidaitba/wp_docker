import Docker from 'dockerode';
import { randomUUID } from 'crypto';
import { 
  initWordPressInstaller, 
  installWordPress, 
  modifyWordPressConfig, 
  createWordPressAdminWithPHP, 
  verifyWordPressSetup 
} from './wordpress-installer';

// Create a Docker client
const docker = new Docker();

// Debug flag
const DEBUG = true;

// Initialize the WordPress installer with our Docker client
initWordPressInstaller(docker, DEBUG);

// Log debug information
function debugLog(message: string, data?: unknown): void {
  if (DEBUG) {
    console.log(`[Docker Service] ${message}`, data || '');
  }
}

interface DockerProgressEvent {
  status?: string;
  progress?: string;
  id?: string;
  progressDetail?: {
    current?: number;
    total?: number;
  };
}

/**
 * Pull a Docker image
 */
async function pullImage(imageName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    docker.pull(imageName, (err: Error | null, stream: NodeJS.ReadableStream) => {
      if (err) {
        reject(err);
        return;
      }

      // Track the pull progress
      docker.modem.followProgress(stream, onFinished, onProgress);

      function onFinished(err: Error | null): void {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      }

      function onProgress(event: DockerProgressEvent): void {
        if (DEBUG) {
          if (event.status && event.progress) {
            debugLog(`Pulling image ${imageName}: ${event.status} ${event.progress}`);
          } else if (event.status) {
            debugLog(`Pulling image ${imageName}: ${event.status}`);
          }
        }
      }
    });
  });
}

interface WordPressSite {
  id: string;
  containerId: string;
  port: number;
  url: string;
  status: 'creating' | 'running' | 'error';
  error?: string;
  mysqlContainerId?: string;
  networkId?: string;
  adminUsername?: string;
  adminPassword?: string;
  adminEmail?: string;
}

// Function to generate a random password
function generateRandomPassword(length = 12): string {
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+';
  let password = '';
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * charset.length);
    password += charset[randomIndex];
  }
  return password;
}

// Map to store active WordPress sites
const activeSites = new Map<string, WordPressSite>();

/**
 * Creates a new WordPress container with a random port
 */
export async function createWordPressSite(): Promise<WordPressSite> {
  try {
    const siteId = randomUUID();
    // Generate a random port between 10000 and 20000
    const port = Math.floor(Math.random() * 10000) + 10000;
    
    // Generate random admin credentials
    const adminUsername = 'admin';
    const adminPassword = generateRandomPassword(12);
    const adminEmail = `admin-${siteId.substring(0, 8)}@example.com`;
    
    debugLog(`Creating WordPress site with ID: ${siteId} on port: ${port}`);
    debugLog(`Admin credentials - Username: ${adminUsername}, Password: ${adminPassword}, Email: ${adminEmail}`);
    
    // Create a site record with initial status
    const site: WordPressSite = {
      id: siteId,
      containerId: '',
      port,
      url: `http://localhost:${port}`,
      status: 'creating',
      adminUsername,
      adminPassword,
      adminEmail
    };
    
    // Store the site in our map
    activeSites.set(siteId, site);
    
    // Pull the required images if they don't exist
    try {
      debugLog('Pulling WordPress image if needed');
      await pullImage('wordpress:latest');
      debugLog('WordPress image pulled or already exists');
      
      debugLog('Pulling MySQL image if needed');
      await pullImage('mysql:5.7');
      debugLog('MySQL image pulled or already exists');
      
      // Pull WordPress CLI image as a fallback
      debugLog('Pulling WordPress CLI image if needed');
      await pullImage('wordpress:cli');
      debugLog('WordPress CLI image pulled or already exists');
    } catch (pullError) {
      debugLog('Error pulling Docker images', pullError);
      throw new Error('Failed to pull required Docker images. Please check your internet connection.');
    }
    
    // Create a network for this WordPress instance
    const networkName = `wordpress-network-${siteId}`;
    debugLog(`Creating Docker network: ${networkName}`);
    
    const network = await docker.createNetwork({
      Name: networkName,
      Driver: 'bridge'
    });
    
    // Create MySQL container
    debugLog('Creating MySQL container');
    const mysqlContainerName = `mysql-${siteId}`;
    const mysqlContainer = await docker.createContainer({
      Image: 'mysql:5.7',
      name: mysqlContainerName,
      Env: [
        'MYSQL_ROOT_PASSWORD=wordpress',
        'MYSQL_DATABASE=wordpress',
        'MYSQL_USER=wordpress',
        'MYSQL_PASSWORD=wordpress',
        // Add configuration to improve stability
        'MYSQL_INNODB_BUFFER_POOL_SIZE=20M',
        'MYSQL_INNODB_LOG_BUFFER_SIZE=10M',
        'MYSQL_MAX_CONNECTIONS=50'
      ],
      HostConfig: {
        RestartPolicy: {
          Name: 'always'
        },
        // Add some resource constraints to improve stability
        Memory: 512 * 1024 * 1024, // 512MB
        MemorySwap: 1024 * 1024 * 1024 // 1GB
      }
    });
    
    debugLog(`MySQL container created with ID: ${mysqlContainer.id}`);
    
    // Start MySQL container
    await mysqlContainer.start();
    debugLog('MySQL container started');
    
    // Connect MySQL container to the network
    await network.connect({
      Container: mysqlContainer.id
    });
    debugLog('MySQL container connected to network');
    
    // Wait for MySQL to initialize (typically takes a few seconds)
    debugLog('Waiting for MySQL to initialize...');
    await new Promise(resolve => setTimeout(resolve, 20000)); // 20 second delay
    debugLog('Delay completed, proceeding with WordPress container creation');
    
    // Create WordPress container
    debugLog('Creating WordPress container');
    const wordpressContainer = await docker.createContainer({
      Image: 'wordpress:latest',
      ExposedPorts: {
        '80/tcp': {}
      },
      HostConfig: {
        PortBindings: {
          '80/tcp': [
            {
              HostPort: `${port}`
            }
          ]
        },
        RestartPolicy: {
          Name: 'always'
        }
      },
      Env: [
        `WORDPRESS_DB_HOST=${mysqlContainerName}`,
        'WORDPRESS_DB_USER=wordpress',
        'WORDPRESS_DB_PASSWORD=wordpress',
        'WORDPRESS_DB_NAME=wordpress',
        // Add this to allow WordPress to wait for MySQL to be ready
        'WORDPRESS_DB_MAX_RETRIES=30',
        'WORDPRESS_DB_RETRY_INTERVAL=5',
        // Add some additional configuration to improve stability
        'PHP_MAX_EXECUTION_TIME=120',
        'PHP_MEMORY_LIMIT=256M'
      ],
      name: `wordpress-${siteId}`
    });
    
    debugLog(`WordPress container created with ID: ${wordpressContainer.id}`);
    
    // Start WordPress container
    await wordpressContainer.start();
    debugLog('WordPress container started');
    
    // Connect WordPress container to the network
    await network.connect({
      Container: wordpressContainer.id
    });
    debugLog('WordPress container connected to network');
    
    // Install WP-CLI in the WordPress container
    debugLog('Installing WP-CLI in the WordPress container');
    const execConfig = {
      Cmd: [
        'bash', 
        '-c', 
        'curl -O https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar && chmod +x wp-cli.phar && mv wp-cli.phar /usr/local/bin/wp && apt-get update -y && apt-get install -y less'
      ],
      AttachStdout: true,
      AttachStderr: true
    };
    
    const exec = await wordpressContainer.exec(execConfig);
    const stream = await exec.start({});
    
    // Wait for WP-CLI installation to complete with a timeout
    await Promise.race([
      new Promise<void>((resolve) => {
        stream.on('end', () => {
          debugLog('WP-CLI installation completed');
          resolve();
        });
      }),
      new Promise<void>((resolve) => {
        // Set a timeout of 5 minutes for the WP-CLI installation
        setTimeout(() => {
          debugLog('WP-CLI installation timeout - proceeding anyway');
          resolve();
        }, 300000); // 5 minutes in milliseconds
      })
    ]);
    
    // Update the site record
    site.containerId = wordpressContainer.id;
    site.status = 'running';
    // Add additional metadata
    site.mysqlContainerId = mysqlContainer.id;
    site.networkId = network.id;
    activeSites.set(siteId, site);
    
    // Check if the WordPress site is ready
    debugLog('Checking if WordPress site is ready...');
    const isReady = await checkSiteAvailability(site.url, 15, 5000); // More attempts with longer intervals
    
    if (isReady) {
      debugLog('WordPress site is ready and responding');
      
      // Set up WordPress using our dedicated installer
      debugLog('Setting up WordPress with installer module');
      
      try {
        // Install WordPress with WP-CLI
        const installResult = await installWordPress(
          wordpressContainer.id,
          site.url,
          site.adminUsername || 'admin',
          site.adminPassword || 'password',
          site.adminEmail || 'admin@example.com'
        );
        
        if (installResult.success) {
          debugLog(`WordPress installation successful: ${installResult.message}`);
        } else {
          debugLog(`WordPress installation via WP-CLI failed: ${installResult.message}`);
          
          // Try alternative approach - setup using wp-config.php modifications
          debugLog('Trying alternative setup method');
          const configResult = await modifyWordPressConfig(wordpressContainer.id, site.url);
          
          if (configResult.success) {
            debugLog(`WordPress config modified: ${configResult.message}`);
            
            // Create admin user with PHP
            const adminResult = await createWordPressAdminWithPHP(
              wordpressContainer.id,
              site.adminUsername || 'admin',
              site.adminPassword || 'password',
              site.adminEmail || 'admin@example.com'
            );
            
            debugLog(`Admin user creation result: ${adminResult.message}`);
          } else {
            debugLog(`WordPress config modification failed: ${configResult.message}`);
          }
        }
        
        // Final verification
        const verifyResult = await verifyWordPressSetup(
          wordpressContainer.id,
          site.adminUsername || 'admin',
          site.adminPassword || 'password',
          site.adminEmail || 'admin@example.com',
          site.url
        );
        
        debugLog(`WordPress verification result: ${verifyResult.message}`);
      } catch (setupError) {
        debugLog('Error during WordPress setup process', setupError);
        
        // If our modular approach failed, try the WP-CLI container as a last resort
        try {
          debugLog('Trying setup with WP-CLI container as last resort');
          
          // Create and run WP-CLI container to configure WordPress
          const wpCliContainer = await docker.createContainer({
            Image: 'wordpress:cli',
            Cmd: [
              'wp',
              'core',
              'install',
              `--url=${site.url}`,
              '--title=WordPress Site',
              `--admin_user=${site.adminUsername}`,
              `--admin_password=${site.adminPassword}`,
              `--admin_email=${site.adminEmail}`,
              '--skip-email',
              '--path=/var/www/html'
            ],
            Env: [
              `WORDPRESS_DB_HOST=${mysqlContainerName}`,
              'WORDPRESS_DB_USER=wordpress',
              'WORDPRESS_DB_PASSWORD=wordpress',
              'WORDPRESS_DB_NAME=wordpress'
            ],
            HostConfig: {
              NetworkMode: networkName,
              Binds: [`${site.containerId}:/var/www/html`]
            },
            name: `wp-cli-${siteId}`
          });
          
          debugLog('Starting WP-CLI container to configure WordPress');
          await wpCliContainer.start();
          
          // Wait for the container to finish
          await new Promise<void>((resolve) => {
            wpCliContainer.wait((_err, data) => {
              debugLog(`WP-CLI container exited with code ${data?.StatusCode}`);
              resolve();
            });
          });
          
          // Remove the container
          await wpCliContainer.remove();
          debugLog('WP-CLI container removed');
        } catch (cliError) {
          debugLog('Error with WP-CLI container', cliError);
        }
      }
    } else {
      debugLog('WordPress site may not be fully initialized yet, but container is running');
    }
    
    return site;
  } catch (error) {
    debugLog('Error creating WordPress site', error);
    const errorSite: WordPressSite = {
      id: randomUUID(),
      containerId: '',
      port: 0,
      url: '',
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error'
    };
    return errorSite;
  }
}

/**
 * Get a WordPress site by ID
 */
export function getSite(id: string): WordPressSite | undefined {
  return activeSites.get(id);
}

/**
 * Get all active WordPress sites
 */
export function getAllSites(): WordPressSite[] {
  return Array.from(activeSites.values());
}

/**
 * Stop and remove a WordPress site
 */
export async function removeSite(id: string): Promise<boolean> {
  try {
    const site = activeSites.get(id);
    if (!site) {
      debugLog(`Site with ID ${id} not found`);
      return false;
    }
    
    debugLog(`Removing site with ID: ${id}`);
    
    // Stop and remove WordPress container
    if (site.containerId) {
      const wordpressContainer = docker.getContainer(site.containerId);
      try {
        // Stop the container
        await wordpressContainer.stop();
        debugLog(`WordPress container stopped`);
        
        // Remove the container
        await wordpressContainer.remove();
        debugLog(`WordPress container removed`);
      } catch (error) {
        debugLog('Error removing WordPress container', error);
        // Continue with cleanup of other resources
      }
    }
    
    // Stop and remove MySQL container
    if (site.mysqlContainerId) {
      const mysqlContainer = docker.getContainer(site.mysqlContainerId);
      try {
        // Stop the container
        await mysqlContainer.stop();
        debugLog(`MySQL container stopped`);
        
        // Remove the container
        await mysqlContainer.remove();
        debugLog(`MySQL container removed`);
      } catch (error) {
        debugLog('Error removing MySQL container', error);
        // Continue with cleanup of other resources
      }
    }
    
    // Remove the network
    if (site.networkId) {
      try {
        const network = docker.getNetwork(site.networkId);
        await network.remove();
        debugLog(`Network removed`);
      } catch (error) {
        debugLog('Error removing network', error);
        // Continue with cleanup of other resources
      }
    }
    
    // Remove from our map
    activeSites.delete(id);
    return true;
  } catch (error) {
    debugLog('Error removing WordPress site', error);
    return false;
  }
}

/**
 * Check if a website is up and responding
 * @param url The URL to check
 * @param maxRetries Maximum number of retries
 * @param retryInterval Interval between retries in milliseconds
 */
async function checkSiteAvailability(url: string, maxRetries = 5, retryInterval = 2000): Promise<boolean> {
  debugLog(`Checking if site is available at: ${url}`);
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      debugLog(`Attempt ${i + 1} of ${maxRetries}`);
      
      const response = await fetch(url, { 
        method: 'GET',
        // Set a timeout so we don't wait too long for each attempt
        signal: AbortSignal.timeout(10000) // Increase timeout to 10 seconds
      });
      
      if (response.ok) {
        debugLog(`Site is available at ${url}`);
        return true;
      }
      
      debugLog(`Site responded with status: ${response.status}`);
    } catch (error) {
      debugLog(`Error checking site availability: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    
    // Wait before trying again
    debugLog(`Waiting ${retryInterval}ms before next attempt`);
    await new Promise(resolve => setTimeout(resolve, retryInterval));
  }
  
  debugLog(`Site not available after ${maxRetries} attempts`);
  return false;
}

/**
 * Check if Docker is available
 */
export async function checkDockerAvailability(): Promise<boolean> {
  try {
    const info = await docker.info();
    debugLog('Docker is available', info);
    return true;
  } catch (error) {
    debugLog('Docker is not available', error);
    return false;
  }
}
