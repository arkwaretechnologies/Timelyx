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

// Get all shifts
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

    const { data: shifts, error: shiftsError } = await supabaseServer
      .from('shifts')
      .select('*')
      .order('created_at', { ascending: false })

    if (shiftsError) {
      return NextResponse.json({ error: shiftsError.message }, { status: 500 })
    }

    return NextResponse.json({ shifts: shifts || [] })
  } catch (error: any) {
    console.error('Get shifts error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Create a new shift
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

    const { name, start_time, end_time } = await request.json()

    if (!name || !name.trim() || !start_time || !end_time) {
      return NextResponse.json(
        { error: 'Name, start time, and end time are required' },
        { status: 400 }
      )
    }

    const { data: newShift, error: createError } = await supabaseServer
      .from('shifts')
      .insert({
        name: name.trim(),
        start_time,
        end_time,
      })
      .select('*')
      .single()

    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 500 })
    }

    return NextResponse.json({ shift: newShift }, { status: 201 })
  } catch (error: any) {
    console.error('Create shift error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




