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

