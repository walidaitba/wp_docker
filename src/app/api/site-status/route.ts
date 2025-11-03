import { NextResponse } from 'next/server';
import { getSite } from '@/services/docker';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  
  if (!id) {
    return NextResponse.json(
      { error: 'ID parameter is required' },
      { status: 400 }
    );
  }
  
  try {
    // Get the site
    const site = getSite(id);
    
    if (!site) {
      return NextResponse.json(
        { error: 'Site not found' },
        { status: 404 }
      );
    }
    
    // Check if the site is responding
    let isResponding = false;
    let statusCode = 0;
    let responseText = '';
    
    try {
      console.log(`[API] Checking site status for: ${site.url}`);
      const response = await fetch(site.url, {
        method: 'GET',
        signal: AbortSignal.timeout(10000) // 10 second timeout
      });
      
      statusCode = response.status;
      isResponding = response.ok;
      
      // Get some of the response text to check for database errors
      const text = await response.text();
      responseText = text.substring(0, 1000); // Just get the first 1000 chars
      
      // If we see "Error establishing a database connection" in the response,
      // it means WordPress is running but the database isn't ready yet
      if (responseText.includes('Error establishing a database connection')) {
        console.log(`[API] Database connection error detected for site: ${site.id}`);
        isResponding = false;
      }
    } catch (error) {
      console.log(`[API] Error checking site status: ${error instanceof Error ? error.message : 'Unknown error'}`);
      isResponding = false;
    }
    
    return NextResponse.json({
      ...site,
      isResponding,
      statusCheck: {
        statusCode,
        hasDbError: responseText.includes('Error establishing a database connection'),
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error checking site status:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
