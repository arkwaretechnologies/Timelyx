import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUserById } from '@/lib/auth'
import { supabaseServer } from '@/lib/supabase-server-client'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const cookieStore = await cookies()
    const userId = cookieStore.get('user_id')?.value

    if (!userId) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if user is admin or manager
    const { user: currentUser, error: userError } = await getUserById(userId)
    if (userError || !currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    if (!supabaseServer) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 })
    }

    // Get user's role name
    const { data: roleData } = await supabaseServer
      .from('roles')
      .select('name')
      .eq('id', currentUser.role_id)
      .single()

    const roleName = roleData?.name || ''
    
    // Only allow admin and manager roles
    if (roleName !== 'admin' && roleName !== 'manager') {
      return NextResponse.json({ error: 'Admin or manager access required' }, { status: 403 })
    }

    // Get today's date range (start of day to end of day)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const startOfDay = today.toISOString()
    
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const endOfDay = tomorrow.toISOString()

    // Fetch all active users (employees)
    const { data: users, error: usersError } = await supabaseServer
      .from('users')
      .select(`
        id,
        username,
        full_name,
        role_id,
        is_active,
        roles:role_id (
          id,
          name,
          description
        )
      `)
      .eq('is_active', true)
      .order('full_name', { ascending: true })

    if (usersError) {
      return NextResponse.json({ error: usersError.message }, { status: 500 })
    }

    // For each user, get their current day attendance status
    const employeeStatuses = await Promise.all(
      (users || []).map(async (user: any) => {
        // Get today's attendance records for this user
        const { data: attendanceRecords, error: attendanceError } = await supabaseServer!
          .from('attendance')
          .select('id, login_time, logout_time, break_minutes, break_start_time')
          .eq('user_id', user.id)
          .gte('login_time', startOfDay)
          .lt('login_time', endOfDay)
          .order('login_time', { ascending: false })
          .limit(1)

        if (attendanceError) {
          console.error(`Error fetching attendance for user ${user.id}:`, attendanceError)
          return {
            user: {
              id: user.id,
              username: user.username,
              full_name: user.full_name,
              role: user.roles?.name || 'No role',
            },
            status: 'Clocked Out',
            login_time: null,
            logout_time: null,
          }
        }

        const latestRecord = attendanceRecords && attendanceRecords.length > 0 ? attendanceRecords[0] : null

        let status: 'Working' | 'On Break' | 'Clocked Out' = 'Clocked Out'
        let loginTime: string | null = null
        let logoutTime: string | null = null

        if (latestRecord) {
          loginTime = latestRecord.login_time
          logoutTime = latestRecord.logout_time

          if (logoutTime) {
            // User has clocked out
            status = 'Clocked Out'
          } else if (latestRecord.break_start_time) {
            // User is on break (has break_start_time and no logout_time)
            status = 'On Break'
          } else {
            // User is clocked in and working
            status = 'Working'
          }
        }

        return {
          user: {
            id: user.id,
            username: user.username,
            full_name: user.full_name,
            role: user.roles?.name || 'No role',
          },
          status,
          login_time: loginTime,
          logout_time: logoutTime,
        }
      })
    )

    return NextResponse.json({ 
      employees: employeeStatuses,
      date: today.toISOString().split('T')[0] // Return today's date
    })
  } catch (error: any) {
    console.error('Get monitoring data error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

