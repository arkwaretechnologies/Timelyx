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
      .select('id, break_start_time')
      .eq('user_id', userId)
      .is('logout_time', null)
      .order('login_time', { ascending: false })
      .limit(1)
      .single()

    if (findError || !latestRecord) {
      return NextResponse.json(
        { error: 'No active session found. Please clock in first.' },
        { status: 400 }
      )
    }

    // Check if already on break
    if (latestRecord.break_start_time) {
      return NextResponse.json(
        { error: 'Already on break' },
        { status: 400 }
      )
    }

    // Update the attendance record with break start time
    const { data, error } = await supabaseServer
      .from('attendance')
      .update({
        break_start_time: new Date().toISOString(),
      })
      .eq('id', latestRecord.id)
      .select()
      .single()

    if (error) {
      return NextResponse.json(
        { error: error.message || 'Failed to start break' },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    console.error('Break start error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




