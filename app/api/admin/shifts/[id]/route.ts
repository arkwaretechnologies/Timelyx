import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUserById } from '@/lib/auth'
import { supabaseServer } from '@/lib/supabase-server-client'

async function checkAdminAccess() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value

  if (!userId) {
    return { authorized: false, error: 'Not authenticated', status: 401 }
  }

  const { user: currentUser, error: userError } = await getUserById(userId)
  if (userError || !currentUser) {
    return { authorized: false, error: 'User not found', status: 404 }
  }

  if (!supabaseServer) {
    return { authorized: false, error: 'Supabase not configured', status: 500 }
  }

  const { data: roleData } = await supabaseServer
    .from('roles')
    .select('name')
    .eq('id', currentUser.role_id)
    .single()

  if (roleData?.name !== 'admin') {
    return { authorized: false, error: 'Admin access required', status: 403 }
  }

  return { authorized: true }
}

// Update shift
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const adminCheck = await checkAdminAccess()
    if (!adminCheck.authorized) {
      return NextResponse.json(
        { error: adminCheck.error },
        { status: adminCheck.status }
      )
    }

    if (!supabaseServer) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 })
    }

    const body = await request.json()
    const updateData: any = {
      updated_at: new Date().toISOString(),
    }

    if (body.name !== undefined) updateData.name = body.name.trim()
    if (body.start_time !== undefined) updateData.start_time = body.start_time
    if (body.end_time !== undefined) updateData.end_time = body.end_time

    const { data: updatedShift, error: updateError } = await supabaseServer
      .from('shifts')
      .update(updateData)
      .eq('id', params.id)
      .select('*')
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({ shift: updatedShift })
  } catch (error: any) {
    console.error('Update shift error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Delete shift
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const adminCheck = await checkAdminAccess()
    if (!adminCheck.authorized) {
      return NextResponse.json(
        { error: adminCheck.error },
        { status: adminCheck.status }
      )
    }

    if (!supabaseServer) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 })
    }

    const { error: deleteError } = await supabaseServer
      .from('shifts')
      .delete()
      .eq('id', params.id)

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Delete shift error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




