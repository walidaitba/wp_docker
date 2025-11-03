import { NextResponse } from 'next/server';
import { createWordPressSite, getSite, removeSite, checkDockerAvailability } from '@/services/docker';

// Debug flag
const DEBUG = true;

// Log debug information
function debugLog(message: string, data?: unknown): void {
  if (DEBUG) {
    console.log(`[API] ${message}`, data || '');
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  
  debugLog(`GET request received, id: ${id}`);
  
  try {
    // Check if Docker is available
    const dockerAvailable = await checkDockerAvailability();
    if (!dockerAvailable) {
      debugLog('Docker is not available');
      return NextResponse.json(
        { error: 'Docker is not available or not running' },
        { status: 500 }
      );
    }
    
    if (id) {
      // Get a specific site
      const site = getSite(id);
      if (!site) {
        debugLog(`Site with id ${id} not found`);
        return NextResponse.json(
          { error: 'WordPress site not found' },
          { status: 404 }
        );
      }
      debugLog(`Returning site info for id: ${id}`, site);
      return NextResponse.json(site);
    }
    
    // Bad request if no id is provided
    debugLog('Bad request: No ID provided');
    return NextResponse.json(
      { error: 'ID parameter is required' },
      { status: 400 }
    );
  } catch (error) {
    debugLog('Error in GET handler', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST() {
  debugLog('POST request received to create a new WordPress site');
  
  try {
    // Check if Docker is available
    const dockerAvailable = await checkDockerAvailability();
    if (!dockerAvailable) {
      debugLog('Docker is not available');
      return NextResponse.json(
        { error: 'Docker is not available or not running' },
        { status: 500 }
      );
    }
    
    // Create a new WordPress site
    const site = await createWordPressSite();
    
    if (site.status === 'error') {
      debugLog('Error creating WordPress site', site.error);
      return NextResponse.json(
        { error: site.error || 'Failed to create WordPress site' },
        { status: 500 }
      );
    }
    
    debugLog('WordPress site created successfully', site);
    return NextResponse.json(site);
  } catch (error) {
    debugLog('Error in POST handler', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  
  debugLog(`DELETE request received, id: ${id}`);
  
  if (!id) {
    debugLog('Bad request: No ID provided');
    return NextResponse.json(
      { error: 'ID parameter is required' },
      { status: 400 }
    );
  }
  
  try {
    // Check if Docker is available
    const dockerAvailable = await checkDockerAvailability();
    if (!dockerAvailable) {
      debugLog('Docker is not available');
      return NextResponse.json(
        { error: 'Docker is not available or not running' },
        { status: 500 }
      );
    }
    
    // Remove the WordPress site
    const success = await removeSite(id);
    
    if (!success) {
      debugLog(`Failed to remove site with id: ${id}`);
      return NextResponse.json(
        { error: 'Failed to remove WordPress site' },
        { status: 500 }
      );
    }
    
    debugLog(`Site with id: ${id} removed successfully`);
    return NextResponse.json({ success: true });
  } catch (error) {
    debugLog('Error in DELETE handler', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
