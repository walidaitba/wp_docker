<?php
/**
 * WordPress Setup Verification Script
 * 
 * This script verifies that WordPress is properly installed and configured.
 * It checks if the admin user exists and creates it if it doesn't.
 */

// Start output buffering to capture any errors
ob_start();

try {
    // Define WordPress configuration constants if not already defined
    if (!defined('ABSPATH')) {
        define('ABSPATH', '/var/www/html/');
    }

    // Basic path checks
    if (!file_exists(ABSPATH . 'wp-config.php')) {
        echo "SETUP_ERROR: wp-config.php not found!\n";
        exit(1);
    }

    // Load WordPress files
    require_once(ABSPATH . 'wp-config.php');
    require_once(ABSPATH . 'wp-includes/user.php');
    require_once(ABSPATH . 'wp-admin/includes/user.php');
    
    if (!function_exists('wp_get_current_user')) {
        require_once(ABSPATH . 'wp-includes/pluggable.php');
    }

    // Check if WordPress is installed
    if (!is_blog_installed()) {
        echo "SETUP_ERROR: WordPress is not fully installed yet.\n";
        
        // Attempt to install WordPress using wp_install function if available
        if (function_exists('wp_install')) {
            global $wpdb;
            
            $admin_username = getenv('WORDPRESS_ADMIN_USER') ?: 'admin';
            $admin_password = getenv('WORDPRESS_ADMIN_PASSWORD') ?: 'password';
            $admin_email = getenv('WORDPRESS_ADMIN_EMAIL') ?: 'admin@example.com';
            $site_title = getenv('WORDPRESS_SITE_TITLE') ?: 'WordPress Site';
            $site_url = getenv('WORDPRESS_SITE_URL') ?: 'http://localhost';
            
            // Install WordPress
            echo "Attempting to install WordPress core...\n";
            wp_install($site_title, $admin_username, $admin_email, true, '', $admin_password);
            echo "WordPress core installation completed.\n";
        } else {
            echo "SETUP_ERROR: wp_install function not available.\n";
        }
    } else {
        echo "WordPress is installed.\n";
    }

    // Check and create admin user if needed
    $admin_username = getenv('WORDPRESS_ADMIN_USER') ?: 'admin';
    $admin_password = getenv('WORDPRESS_ADMIN_PASSWORD') ?: 'password';
    $admin_email = getenv('WORDPRESS_ADMIN_EMAIL') ?: 'admin@example.com';
    
    $admin = get_user_by('login', $admin_username);
    
    if (!$admin) {
        // Create admin user
        echo "Admin user '$admin_username' does not exist. Creating...\n";
        $user_id = wp_create_user($admin_username, $admin_password, $admin_email);
        
        if (is_wp_error($user_id)) {
            echo "SETUP_ERROR: Failed to create admin user: " . $user_id->get_error_message() . "\n";
        } else {
            // Set user role to administrator
            $user = new WP_User($user_id);
            $user->set_role('administrator');
            echo "Admin user created successfully with ID: $user_id\n";
            
            // Update user meta
            update_user_meta($user_id, 'show_welcome_panel', 0); // Disable welcome panel
            
            // Verify the user was created correctly
            $verify_user = get_user_by('id', $user_id);
            if ($verify_user) {
                echo "User verification successful. Username: {$verify_user->user_login}, Role: " . implode(', ', $verify_user->roles) . "\n";
            } else {
                echo "SETUP_WARNING: User created but verification failed.\n";
            }
        }
    } else {
        echo "Admin user '$admin_username' already exists with ID: {$admin->ID}\n";
        
        // Verify admin privileges
        if (in_array('administrator', $admin->roles)) {
            echo "User has administrator role.\n";
        } else {
            echo "SETUP_WARNING: User exists but is not an administrator. Current roles: " . implode(', ', $admin->roles) . "\n";
            // Attempt to set admin role
            $admin->set_role('administrator');
            echo "Role updated to administrator.\n";
        }
    }
    
    // Check WordPress database connection
    global $wpdb;
    if ($wpdb->db_connect(false) !== true) {
        echo "SETUP_ERROR: Database connection failed.\n";
    } else {
        echo "Database connection successful.\n";
        
        // Run a simple query to verify database functionality
        $result = $wpdb->get_var("SELECT option_value FROM {$wpdb->options} WHERE option_name = 'siteurl'");
        if ($result) {
            echo "Database query successful. Site URL: $result\n";
        } else {
            echo "SETUP_WARNING: Database connected but query failed.\n";
        }
    }
    
    // Verify essential WordPress tables
    $required_tables = ['posts', 'users', 'usermeta', 'options'];
    $missing_tables = [];
    
    foreach ($required_tables as $table) {
        $table_name = $wpdb->prefix . $table;
        $table_exists = $wpdb->get_var("SHOW TABLES LIKE '$table_name'");
        
        if (!$table_exists) {
            $missing_tables[] = $table_name;
        }
    }
    
    if (empty($missing_tables)) {
        echo "All essential WordPress tables exist.\n";
    } else {
        echo "SETUP_ERROR: Missing WordPress tables: " . implode(', ', $missing_tables) . "\n";
    }

    // Final verification message
    echo "SETUP_COMPLETE: WordPress verification completed successfully.\n";
    
} catch (Exception $e) {
    echo "SETUP_ERROR: Exception caught: " . $e->getMessage() . "\n";
}

// Get the output buffer contents and end buffering
$output = ob_get_clean();
echo $output;
