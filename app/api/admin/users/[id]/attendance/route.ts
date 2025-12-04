import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUserById } from '@/lib/auth'
import { supabaseServer } from '@/lib/supabase-server-client'

// Get user's attendance records (admin only)
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const cookieStore = await cookies()
    const adminId = cookieStore.get('user_id')?.value

    if (!adminId) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if current user is admin
    const { user: currentUser, error: userError } = await getUserById(adminId)
    if (userError || !currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    if (!supabaseServer) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 })
    }

    const { data: roleData } = await supabaseServer
      .from('roles')
      .select('name')
      .eq('id', currentUser.role_id)
      .single()

    if (roleData?.name !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const userId = params.id
    const { searchParams } = new URL(request.url)
    const startDate = searchParams.get('start_date')
    const endDate = searchParams.get('end_date')

    if (startDate && endDate) {
      // Include records that either started or ended within the date range
      const query1 = supabaseServer
        .from('attendance')
        .select('id, user_id, login_time, logout_time, break_minutes, break_start_time')
        .eq('user_id', userId)
        .gte('login_time', startDate)
        .lte('login_time', endDate)

      const query2 = supabaseServer
        .from('attendance')
        .select('id, user_id, login_time, logout_time, break_minutes, break_start_time')
        .eq('user_id', userId)
        .not('logout_time', 'is', null)
        .gte('logout_time', startDate)
        .lte('logout_time', endDate)

      const [result1, result2] = await Promise.all([query1, query2])

      if (result1.error) {
        return NextResponse.json({ error: result1.error.message }, { status: 500 })
      }

      if (result2.error) {
        return NextResponse.json({ error: result2.error.message }, { status: 500 })
      }

      // Combine and deduplicate results
      const allRecords = [...(result1.data || []), ...(result2.data || [])]
      const uniqueRecords = Array.from(
        new Map(allRecords.map((record: any) => [record.id, record])).values()
      )

      return NextResponse.json({
        records: uniqueRecords.sort(
          (a: any, b: any) => new Date(b.login_time).getTime() - new Date(a.login_time).getTime()
        ),
      })
    } else {
      let query = supabaseServer
        .from('attendance')
        .select('id, user_id, login_time, logout_time, break_minutes, break_start_time')
        .eq('user_id', userId)
        .order('login_time', { ascending: false })

      if (startDate) {
        query = query.gte('login_time', startDate)
      }

      if (endDate) {
        query = query.lte('login_time', endDate)
      }

      const { data: records, error: recordsError } = await query

      if (recordsError) {
        return NextResponse.json({ error: recordsError.message }, { status: 500 })
      }

      return NextResponse.json({ records: records || [] })
    }
  } catch (error: any) {
    console.error('Get user attendance records error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




