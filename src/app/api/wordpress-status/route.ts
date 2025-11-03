import { NextRequest, NextResponse } from 'next/server';
import { getSite } from '@/services/docker';

/**
 * API endpoint to check if a WordPress site has completed installation
 */
export async function GET(request: NextRequest) {
  // Get the site ID from the query parameters
  const id = request.nextUrl.searchParams.get('id');
  
  if (!id) {
    return NextResponse.json({ error: 'Site ID is required' }, { status: 400 });
  }
  
  try {
    // Get the site from our service
    const site = getSite(id);
    
    if (!site) {
      return NextResponse.json({ error: 'Site not found' }, { status: 404 });
    }
    
    // Try to fetch the wp-login.php page to check if WordPress is installed
    const loginUrl = `${site.url}/wp-login.php`;
    const response = await fetch(loginUrl, { method: 'GET', signal: AbortSignal.timeout(5000) });
    
    // If we get a 200 status code and the response contains login form, WordPress is installed
    const html = await response.text();
    const isInstalled = 
      response.ok && 
      (html.includes('loginform') || html.includes('login_form') || html.includes('user_login'));
    
    // Check if we see the setup screen instead
    const isSetupScreen = html.includes('install.php') || html.includes('setup-config.php');
    
    return NextResponse.json({
      id: site.id,
      url: site.url,
      isInstalled,
      isSetupScreen,
      adminUsername: site.adminUsername,
      adminPassword: site.adminPassword,
      statusCode: response.status
    });
  } catch (error) {
    console.error('Error checking WordPress installation:', error);
    return NextResponse.json(
      { 
        error: error instanceof Error ? error.message : 'Failed to check WordPress installation',
        isInstalled: false 
      },
      { status: 500 }
    );
  }
}
