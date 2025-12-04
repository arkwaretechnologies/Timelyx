import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { supabaseServer } from '@/lib/supabase-server-client'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies()
    const userId = cookieStore.get('user_id')?.value

    if (!userId) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    if (!supabaseServer) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 })
    }

    const { searchParams } = new URL(request.url)
    const startDate = searchParams.get('start_date')
    const endDate = searchParams.get('end_date')

    if (startDate && endDate) {
      // Include records that either started or ended within the date range
      // This captures cross-day sessions (e.g., 7PM today to 6AM tomorrow)
      // Fetch records where login_time is in range, and also records where logout_time is in range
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
        records: uniqueRecords.sort((a: any, b: any) => 
          new Date(b.login_time).getTime() - new Date(a.login_time).getTime()
        ) 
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
    console.error('Get attendance records error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies()
    const userId = cookieStore.get('user_id')?.value

    if (!userId) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    if (!supabaseServer) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 })
    }

    // Check if user has permission to edit time
    const { data: userData, error: userError } = await supabaseServer
      .from('users')
      .select('can_edit_time')
      .eq('id', userId)
      .single()

    if (userError || !userData) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Default to true if not set (for backward compatibility)
    const canEditTime = userData.can_edit_time ?? true
    
    if (!canEditTime) {
      return NextResponse.json(
        { error: 'You do not have permission to edit time records. Please contact an administrator.' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { login_time, logout_time, break_minutes } = body

    if (!login_time) {
      return NextResponse.json(
        { error: 'login_time is required' },
        { status: 400 }
      )
    }

    // Check if a record already exists for this date/time
    // If logout_time is provided, check for existing record with same login_time
    // If only login_time, check for existing incomplete record for that date
    const loginDate = new Date(login_time)
    const startOfDay = new Date(loginDate)
    startOfDay.setHours(0, 0, 0, 0)
    const endOfDay = new Date(loginDate)
    endOfDay.setHours(23, 59, 59, 999)

    const { data: existingRecords, error: checkError } = await supabaseServer
      .from('attendance')
      .select('id, login_time, logout_time')
      .eq('user_id', userId)
      .gte('login_time', startOfDay.toISOString())
      .lte('login_time', endOfDay.toISOString())
      .order('login_time', { ascending: false })

    if (checkError) {
      return NextResponse.json(
        { error: checkError.message },
        { status: 500 }
      )
    }

    // If logout_time is provided, check if we should update existing or create new
    // For manual entries with both login and logout, create a new record
    // unless there's an exact match
    if (logout_time && existingRecords) {
      const exactMatch = existingRecords.find(
        (r: any) => 
          new Date(r.login_time).toISOString() === new Date(login_time).toISOString() &&
          r.logout_time &&
          new Date(r.logout_time).toISOString() === new Date(logout_time).toISOString()
      )
      
      if (exactMatch) {
        // Update existing record with break_minutes if provided
        if (break_minutes !== undefined) {
          const { data, error } = await supabaseServer
            .from('attendance')
            .update({ break_minutes })
            .eq('id', exactMatch.id)
            .select()
            .single()

          if (error) {
            return NextResponse.json(
              { error: error.message },
              { status: 500 }
            )
          }

          return NextResponse.json({ success: true, data, updated: true })
        }
        
        return NextResponse.json({ success: true, data: exactMatch, updated: false })
      }
    }

    // Create new attendance record
    const insertData: any = {
      user_id: userId,
      login_time: login_time,
    }

    if (logout_time) {
      insertData.logout_time = logout_time
    }

    if (break_minutes !== undefined) {
      insertData.break_minutes = break_minutes
    }

    const { data, error } = await supabaseServer
      .from('attendance')
      .insert(insertData)
      .select()
      .single()

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    console.error('Create attendance record error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

