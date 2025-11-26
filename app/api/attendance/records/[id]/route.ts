import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { supabaseServer } from '@/lib/supabase-server-client'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    const recordId = params.id
    const body = await request.json()
    const { login_time, logout_time, break_minutes } = body

    // Verify the record belongs to the user
    const { data: existingRecord, error: fetchError } = await supabaseServer
      .from('attendance')
      .select('user_id')
      .eq('id', recordId)
      .single()

    if (fetchError || !existingRecord) {
      return NextResponse.json(
        { error: 'Record not found' },
        { status: 404 }
      )
    }

    if (existingRecord.user_id !== userId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 403 }
      )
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

    // Build update object
    const updateData: any = {}
    if (login_time !== undefined) {
      updateData.login_time = login_time
    }
    if (logout_time !== undefined) {
      updateData.logout_time = logout_time
    }
    if (break_minutes !== undefined) {
      updateData.break_minutes = break_minutes
    }

    // Update the record
    const { data, error } = await supabaseServer
      .from('attendance')
      .update(updateData)
      .eq('id', recordId)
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
    console.error('Update attendance record error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

