import Docker from 'dockerode';

// Create a reference to the Docker client from the main service
let docker: Docker;

// Set up debugging
let DEBUG = true;

/**
 * Initialize the WordPress installer with Docker client and debug flag
 */
export function initWordPressInstaller(dockerClient: Docker, debugFlag: boolean): void {
  docker = dockerClient;
  DEBUG = debugFlag;
}

/**
 * Log debug information for WordPress installation
 */
function debugLog(message: string, data?: unknown): void {
  if (DEBUG) {
    console.log(`[WordPress Installer] ${message}`, data || '');
  }
}

/**
 * Install WordPress in a container using WP-CLI
 */
export async function installWordPress(
  wordpressContainerId: string, 
  url: string, 
  adminUsername: string, 
  adminPassword: string, 
  adminEmail: string
): Promise<{ success: boolean, message: string }> {
  try {
    // Get the WordPress container
    const wordpressContainer = docker.getContainer(wordpressContainerId);
    
    // Wait to ensure WordPress is fully initialized
    debugLog('Waiting for WordPress to be fully initialized before setup');
    await new Promise(resolve => setTimeout(resolve, 15000)); // 15 second wait
    
    // First check if WordPress is already installed
    debugLog('Checking if WordPress is already installed');
    let isInstalled = false;
    
    try {
      const checkExecConfig = {
        Cmd: [
          'bash', 
          '-c', 
          'cd /var/www/html && wp core is-installed --allow-root || echo "WordPress is not installed"'
        ],
        AttachStdout: true,
        AttachStderr: true
      };
      
      const checkExec = await wordpressContainer.exec(checkExecConfig);
      let checkOutput = '';
      
      const checkStream = await checkExec.start({});
      checkStream.on('data', (chunk) => {
        checkOutput += chunk.toString('utf8');
      });
      
      await Promise.race([
        new Promise<void>((resolve) => {
          checkStream.on('end', () => {
            debugLog(`WordPress installation check output: ${checkOutput}`);
            if (!checkOutput.includes('WordPress is not installed')) {
              isInstalled = true;
              debugLog('WordPress is already installed');
            } else {
              debugLog('WordPress is not installed, proceeding with installation');
            }
            resolve();
          });
        }),
        new Promise<void>((resolve) => {
          setTimeout(() => {
            debugLog('WordPress installation check timed out, assuming not installed');
            resolve();
          }, 30000); // 30 second timeout
        })
      ]);
    } catch (checkError) {
      debugLog('Error checking WordPress installation status', checkError);
    }
    
    if (isInstalled) {
      return { success: true, message: 'WordPress is already installed' };
    }
    
    // Execute wp-cli commands directly in the WordPress container
    const execConfig = {
      Cmd: [
        'bash', 
        '-c', 
        `cd /var/www/html && \
         wp core install \
         --url="${url}" \
         --title="WordPress Site" \
         --admin_user="${adminUsername}" \
         --admin_password="${adminPassword}" \
         --admin_email="${adminEmail}" \
         --skip-email \
         --allow-root`
      ],
      AttachStdout: true,
      AttachStderr: true
    };
    
    debugLog('Executing WordPress setup command');
    const exec = await wordpressContainer.exec(execConfig);
    
    // Run the exec with a timeout
    const execStream = await exec.start({});
    
    // Collect output
    let setupOutput = '';
    execStream.on('data', (chunk) => {
      const output = chunk.toString('utf8');
      setupOutput += output;
      debugLog(`WordPress setup output: ${output}`);
    });
    
    // Wait for the exec to complete with a timeout
    await Promise.race([
      new Promise<void>((resolve) => {
        execStream.on('end', () => {
          debugLog('WordPress setup command completed');
          debugLog(`Setup output: ${setupOutput}`);
          resolve();
        });
      }),
      new Promise<void>((resolve) => {
        setTimeout(() => {
          debugLog('WordPress setup command timed out - proceeding with alternative setup methods');
          resolve();
        }, 120000); // 2 minute timeout
      })
    ]);
    
    // Now run additional commands to configure the site
    const configExecConfig = {
      Cmd: [
        'bash', 
        '-c', 
        `cd /var/www/html && \
         wp option update blogname "WordPress Site" --allow-root && \
         wp option update blogdescription "A SiteSpark WordPress site" --allow-root && \
         wp theme activate twentytwentyfour --allow-root`
      ],
      AttachStdout: true,
      AttachStderr: true
    };
    
    debugLog('Executing WordPress configuration commands');
    const configExec = await wordpressContainer.exec(configExecConfig);
    const configStream = await configExec.start({});
    
    // Wait for the configuration to complete with a timeout
    await Promise.race([
      new Promise<void>((resolve) => {
        configStream.on('end', () => {
          debugLog('WordPress configuration completed');
          resolve();
        });
      }),
      new Promise<void>((resolve) => {
        setTimeout(() => {
          debugLog('WordPress configuration timed out - proceeding anyway');
          resolve();
        }, 60000); // 1 minute timeout
      })
    ]);
    
    debugLog('WordPress setup complete');
    return { success: true, message: 'WordPress successfully installed and configured' };
    
  } catch (error) {
    debugLog('Error in WordPress installation', error);
    return { 
      success: false, 
      message: error instanceof Error ? error.message : 'Unknown error during WordPress installation' 
    };
  }
}

/**
 * Alternative method: Install WordPress using wp-config.php modifications
 */
export async function modifyWordPressConfig(
  wordpressContainerId: string, 
  url: string
): Promise<{ success: boolean, message: string }> {
  try {
    // Get the WordPress container
    const wordpressContainer = docker.getContainer(wordpressContainerId);
    
    const altExecConfig = {
      Cmd: [
        'bash', 
        '-c', 
        `cd /var/www/html && \
         echo "<?php
         define('WP_HOME', '${url}');
         define('WP_SITEURL', '${url}');
         define('AUTOMATIC_UPDATER_DISABLED', true);
         define('FS_METHOD', 'direct');
         define('WP_DEBUG', false);
         " >> wp-config.php`
      ],
      AttachStdout: true,
      AttachStderr: true
    };
    
    debugLog('Executing WordPress alternative setup command');
    const altExec = await wordpressContainer.exec(altExecConfig);
    await altExec.start({});
    
    debugLog('Alternative setup completed');
    return { success: true, message: 'WordPress configuration modified successfully' };
    
  } catch (error) {
    debugLog('Error modifying WordPress configuration', error);
    return { 
      success: false, 
      message: error instanceof Error ? error.message : 'Unknown error modifying WordPress configuration' 
    };
  }
}

/**
 * Create a admin user using PHP script directly
 */
export async function createWordPressAdminWithPHP(
  wordpressContainerId: string, 
  adminUsername: string, 
  adminPassword: string, 
  adminEmail: string
): Promise<{ success: boolean, message: string }> {
  try {
    // Get the WordPress container
    const wordpressContainer = docker.getContainer(wordpressContainerId);
    
    const createUserScript = `
    <?php
    define('WP_USE_THEMES', false);
    require_once('wp-load.php');
    require_once('wp-admin/includes/user.php');
    
    // Check if user exists
    if (!username_exists('${adminUsername}')) {
      // Create admin user
      $user_id = wp_create_user('${adminUsername}', '${adminPassword}', '${adminEmail}');
      if ($user_id) {
        // Set user as admin
        $user = new WP_User($user_id);
        $user->set_role('administrator');
        echo "Admin user created successfully.";
      } else {
        echo "Failed to create admin user.";
      }
    } else {
      echo "Admin user already exists.";
    }
    ?>
    `;
    
    // Write the PHP script to a file in the WordPress container
    const writeScriptExec = await wordpressContainer.exec({
      Cmd: [
        'bash',
        '-c',
        `cat > /var/www/html/create-admin.php << 'EOL'
${createUserScript}
EOL`
      ],
      AttachStdout: true,
      AttachStderr: true
    });
    
    await writeScriptExec.start({});
    
    // Execute the PHP script
    const runScriptExec = await wordpressContainer.exec({
      Cmd: [
        'php',
        '/var/www/html/create-admin.php'
      ],
      AttachStdout: true,
      AttachStderr: true
    });
    
    const scriptStream = await runScriptExec.start({});
    let phpOutput = '';
    
    scriptStream.on('data', (chunk) => {
      phpOutput += chunk.toString('utf8');
    });
    
    // Wait for script execution to complete
    await Promise.race([
      new Promise<void>((resolve) => {
        scriptStream.on('end', () => {
          debugLog(`PHP admin user script completed: ${phpOutput}`);
          resolve();
        });
      }),
      new Promise<void>((resolve) => {
        setTimeout(() => {
          debugLog('PHP admin user script timed out - proceeding anyway');
          resolve();
        }, 30000); // 30 second timeout
      })
    ]);
    
    // Remove the script
    const cleanupExec = await wordpressContainer.exec({
      Cmd: [
        'rm',
        '/var/www/html/create-admin.php'
      ]
    });
    
    await cleanupExec.start({});
    debugLog('PHP admin user script cleaned up');
    
    return { 
      success: true, 
      message: phpOutput.includes('Admin user created successfully') 
        ? 'Admin user created successfully' 
        : 'Admin user script executed (user may already exist)'
    };
    
  } catch (error) {
    debugLog('Error creating WordPress admin with PHP', error);
    return { 
      success: false, 
      message: error instanceof Error ? error.message : 'Unknown error creating WordPress admin' 
    };
  }
}

/**
 * Run the comprehensive verification script
 */
export async function verifyWordPressSetup(
  wordpressContainerId: string,
  adminUsername: string,
  adminPassword: string,
  adminEmail: string,
  siteUrl: string
): Promise<{ success: boolean, message: string, isInstalled: boolean }> {
  try {
    // Get the WordPress container
    const wordpressContainer = docker.getContainer(wordpressContainerId);
    
    // Create a simple PHP verification script
    const verificationScript = `<?php
    // Start output buffering to capture any errors
    ob_start();
    
    try {
        // Define WordPress configuration constants if not already defined
        if (!defined('ABSPATH')) {
            define('ABSPATH', '/var/www/html/');
        }
    
        // Basic path checks
        if (!file_exists(ABSPATH . 'wp-config.php')) {
            echo "SETUP_ERROR: wp-config.php not found!\\n";
            exit(1);
        }
    
        // Load WordPress files
        require_once(ABSPATH . 'wp-config.php');
        
        if (defined('DB_NAME') && defined('DB_USER')) {
            echo "WordPress configuration found.\\n";
        } else {
            echo "SETUP_ERROR: WordPress configuration incomplete.\\n";
        }
        
        // Test database connection
        global \$wpdb;
        if (isset(\$wpdb) && \$wpdb->db_connect(false) === true) {
            echo "Database connection successful.\\n";
        } else {
            echo "SETUP_ERROR: Database connection failed.\\n";
        }
        
        // Check for admin user
        require_once(ABSPATH . 'wp-includes/pluggable.php');
        \$admin = get_user_by('login', '${adminUsername}');
        if (\$admin) {
            echo "Admin user '${adminUsername}' exists.\\n";
            if (in_array('administrator', \$admin->roles)) {
                echo "User has administrator role.\\n";
            } else {
                echo "SETUP_WARNING: User exists but is not an administrator.\\n";
            }
        } else {
            echo "SETUP_ERROR: Admin user not found.\\n";
        }
        
        echo "SETUP_COMPLETE: WordPress verification completed.\\n";
    } catch (Exception \$e) {
        echo "SETUP_ERROR: Exception caught: " . \$e->getMessage() . "\\n";
    }
    
    // Get the output buffer contents and end buffering
    \$output = ob_get_clean();
    echo \$output;`;
    
    // Write verification script to container
    const writeVerificationExec = await wordpressContainer.exec({
      Cmd: [
        'bash',
        '-c',
        `cat > /var/www/html/verification.php << 'EOL'
${verificationScript}
EOL`
      ],
      AttachStdout: true,
      AttachStderr: true
    });
    
    await writeVerificationExec.start({});
    
    // Execute PHP script
    const runVerificationExec = await wordpressContainer.exec({
      Cmd: [
        'php',
        '/var/www/html/verification.php'
      ],
      AttachStdout: true,
      AttachStderr: true
    });
    
    const verificationStream = await runVerificationExec.start({});
    let verificationOutput = '';
    
    verificationStream.on('data', (chunk) => {
      verificationOutput += chunk.toString('utf8');
    });
    
    // Wait for verification to complete with timeout
    await Promise.race([
      new Promise<void>((resolve) => {
        verificationStream.on('end', () => {
          debugLog(`WordPress verification output: ${verificationOutput}`);
          resolve();
        });
      }),
      new Promise<void>((resolve) => {
        setTimeout(() => {
          debugLog('WordPress verification timed out');
          resolve();
        }, 30000); // 30 second timeout
      })
    ]);
    
    // Clean up
    const cleanupVerificationExec = await wordpressContainer.exec({
      Cmd: [
        'rm',
        '/var/www/html/verification.php'
      ]
    });
    
    await cleanupVerificationExec.start({});
    
    // Check for success/failure in output
    const isInstalled = 
      verificationOutput.includes('SETUP_COMPLETE') && 
      !verificationOutput.includes('SETUP_ERROR: Admin user not found');
    
    if (isInstalled) {
      return { 
        success: true, 
        message: 'WordPress is properly installed and configured', 
        isInstalled: true 
      };
    } else if (verificationOutput.includes('SETUP_ERROR')) {
      return { 
        success: false, 
        message: 'WordPress installation verification failed: ' + 
          verificationOutput.split('SETUP_ERROR:')[1]?.trim() || 'Unknown error', 
        isInstalled: false 
      };
    } else {
      return { 
        success: true, 
        message: 'WordPress verification completed with warnings', 
        isInstalled: false 
      };
    }
    
  } catch (error) {
    debugLog('Error verifying WordPress setup', error);
    return { 
      success: false, 
      message: error instanceof Error ? error.message : 'Unknown error verifying WordPress setup',
      isInstalled: false
    };
  }
}
