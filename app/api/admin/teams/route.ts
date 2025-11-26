import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUserById } from '@/lib/auth'
import { supabaseServer } from '@/lib/supabase-server-client'

// Helper to check admin access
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

// Get all teams
export async function GET() {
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

    const { data: teams, error: teamsError } = await supabaseServer
      .from('teams')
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
      .order('created_at', { ascending: false })

    if (teamsError) {
      return NextResponse.json({ error: teamsError.message }, { status: 500 })
    }

    // Get member counts for each team
    const teamsWithMembers = await Promise.all(
      (teams || []).map(async (team) => {
        const { count } = await supabaseServer!
          .from('user_teams')
          .select('*', { count: 'exact', head: true })
          .eq('team_id', team.id)

        return {
          ...team,
          member_count: count || 0,
        }
      })
    )

    return NextResponse.json({ teams: teamsWithMembers })
  } catch (error: any) {
    console.error('Get teams error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Create a new team
export async function POST(request: NextRequest) {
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

    const { name, shift_id } = await request.json()

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: 'Team name is required' },
        { status: 400 }
      )
    }

    const { data: newTeam, error: createError } = await supabaseServer
      .from('teams')
      .insert({
        name: name.trim(),
        shift_id: shift_id || null,
      })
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

    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 500 })
    }

    return NextResponse.json({ team: { ...newTeam, member_count: 0 } }, { status: 201 })
  } catch (error: any) {
    console.error('Create team error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}


