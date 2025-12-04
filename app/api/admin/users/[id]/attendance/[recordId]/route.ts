import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUserById } from '@/lib/auth'
import { supabaseServer } from '@/lib/supabase-server-client'

// Update user's attendance record (admin only)
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; recordId: string } }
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
    const recordId = params.recordId
    const body = await request.json()
    const { login_time, logout_time, break_minutes } = body

    // Verify the record belongs to the user
    const { data: existingRecord, error: fetchError } = await supabaseServer
      .from('attendance')
      .select('user_id')
      .eq('id', recordId)
      .single()

    if (fetchError || !existingRecord) {
      return NextResponse.json({ error: 'Record not found' }, { status: 404 })
    }

    if (existingRecord.user_id !== userId) {
      return NextResponse.json({ error: 'Record does not belong to this user' }, { status: 403 })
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
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    console.error('Update user attendance record error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




