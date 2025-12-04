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

// Get team members
export async function GET(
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

    const { data: members, error: membersError } = await supabaseServer
      .from('user_teams')
      .select(`
        id,
        user_id,
        created_at,
        users:user_id (
          id,
          username,
          full_name,
          role_id,
          is_active
        )
      `)
      .eq('team_id', params.id)

    if (membersError) {
      return NextResponse.json({ error: membersError.message }, { status: 500 })
    }

    return NextResponse.json({ members: members || [] })
  } catch (error: any) {
    console.error('Get team members error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Add member to team
export async function POST(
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

    const { user_id } = await request.json()

    if (!user_id) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      )
    }

    const { data: newMember, error: createError } = await supabaseServer
      .from('user_teams')
      .insert({
        user_id,
        team_id: Number(params.id),
      })
      .select(`
        id,
        user_id,
        created_at,
        users:user_id (
          id,
          username,
          full_name,
          role_id,
          is_active
        )
      `)
      .single()

    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 500 })
    }

    return NextResponse.json({ member: newMember }, { status: 201 })
  } catch (error: any) {
    console.error('Add team member error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Remove member from team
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

    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('user_id')

    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      )
    }

    const { error: deleteError } = await supabaseServer
      .from('user_teams')
      .delete()
      .eq('team_id', params.id)
      .eq('user_id', userId)

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Remove team member error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




