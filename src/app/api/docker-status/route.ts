import { NextResponse } from 'next/server';
import { checkDockerAvailability } from '@/services/docker';

export async function GET() {
  try {
    const isAvailable = await checkDockerAvailability();
    return NextResponse.json({ available: isAvailable });
  } catch (error) {
    console.error('Error checking Docker availability:', error);
    return NextResponse.json(
      { 
        available: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    );
  }
}
