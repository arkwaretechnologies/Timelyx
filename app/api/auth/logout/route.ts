import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { logLogout } from '@/lib/attendance'

export async function POST() {
  try {
    const cookieStore = await cookies()
    const userId = cookieStore.get('user_id')?.value

    // Log the logout attendance if user is logged in
    if (userId) {
      const { error: attendanceError } = await logLogout(userId)
      if (attendanceError) {
        console.error('Failed to log logout:', attendanceError)
        // Continue anyway - don't block logout if attendance logging fails
      }
    }

    // Clear session cookies
    cookieStore.delete('user_id')
    cookieStore.delete('username')

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Logout error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




