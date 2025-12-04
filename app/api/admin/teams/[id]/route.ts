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

// Update team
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
    if (body.shift_id !== undefined) updateData.shift_id = body.shift_id || null

    const { data: updatedTeam, error: updateError } = await supabaseServer
      .from('teams')
      .update(updateData)
      .eq('id', params.id)
      .select(`
        id,
        name,
        shift_id,
        created_at,
        updated_at,
        shifts:shift_id (
          id,
          name,
          start_time,
          end_time
        )
      `)
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    // Get member count
    const { count } = await supabaseServer
      .from('user_teams')
      .select('*', { count: 'exact', head: true })
      .eq('team_id', params.id)

    return NextResponse.json({ team: { ...updatedTeam, member_count: count || 0 } })
  } catch (error: any) {
    console.error('Update team error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Delete team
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
      .from('teams')
      .delete()
      .eq('id', params.id)

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Delete team error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




