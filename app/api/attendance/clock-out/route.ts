import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { logLogout } from '@/lib/attendance'

export async function POST() {
  try {
    const cookieStore = await cookies()
    const userId = cookieStore.get('user_id')?.value

    if (!userId) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { data, error } = await logLogout(userId)

    if (error) {
      return NextResponse.json(
        { error: error.message || 'Failed to log clock out' },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    console.error('Clock out error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




