import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { supabaseServer } from '@/lib/supabase-server-client'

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

    if (!supabaseServer) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 })
    }

    // Find the latest attendance record with no logout_time (active session)
    const { data: latestRecord, error: findError } = await supabaseServer
      .from('attendance')
      .select('id, break_start_time, break_minutes')
      .eq('user_id', userId)
      .is('logout_time', null)
      .order('login_time', { ascending: false })
      .limit(1)
      .single()

    if (findError || !latestRecord) {
      return NextResponse.json(
        { error: 'No active session found' },
        { status: 400 }
      )
    }

    // Check if actually on break
    if (!latestRecord.break_start_time) {
      return NextResponse.json(
        { error: 'Not currently on break' },
        { status: 400 }
      )
    }

    // Calculate break duration in minutes
    const breakStart = new Date(latestRecord.break_start_time)
    const breakEnd = new Date()
    const breakDurationMs = breakEnd.getTime() - breakStart.getTime()
    const breakDurationMinutes = Math.floor(breakDurationMs / (1000 * 60))

    // Add to existing break_minutes and clear break_start_time
    const existingBreakMinutes = latestRecord.break_minutes || 0
    const totalBreakMinutes = existingBreakMinutes + breakDurationMinutes

    // Update the attendance record
    const { data, error } = await supabaseServer
      .from('attendance')
      .update({
        break_start_time: null,
        break_minutes: totalBreakMinutes,
      })
      .eq('id', latestRecord.id)
      .select()
      .single()

    if (error) {
      return NextResponse.json(
        { error: error.message || 'Failed to end break' },
        { status: 500 }
      )
    }

    return NextResponse.json({ 
      success: true, 
      data,
      break_duration_minutes: breakDurationMinutes 
    })
  } catch (error: any) {
    console.error('Break end error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




