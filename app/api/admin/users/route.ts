import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUserById } from '@/lib/auth'
import { supabaseServer } from '@/lib/supabase-server-client'
import bcrypt from 'bcryptjs'

// Get all users (admin only)
export async function GET() {
  try {
    const cookieStore = await cookies()
    const userId = cookieStore.get('user_id')?.value

    if (!userId) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if user is admin
    const { user: currentUser, error: userError } = await getUserById(userId)
    if (userError || !currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Get user's role name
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

    // Fetch all users with their roles
    const { data: users, error: usersError } = await supabaseServer
      .from('users')
      .select(`
        id,
        username,
        full_name,
        role_id,
        is_active,
        can_edit_time,
        created_at,
        roles:role_id (
          id,
          name,
          description
        )
      `)
      .order('created_at', { ascending: false })

    if (usersError) {
      return NextResponse.json({ error: usersError.message }, { status: 500 })
    }

    return NextResponse.json({ users: users || [] })
  } catch (error: any) {
    console.error('Get users error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Create a new user (admin only)
export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies()
    const userId = cookieStore.get('user_id')?.value

    if (!userId) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if user is admin
    const { user: currentUser, error: userError } = await getUserById(userId)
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

    const { username, full_name, password, role_id } = await request.json()

    if (!username || !full_name || !password || !role_id) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // Check if username already exists
    const { data: existingUser } = await supabaseServer
      .from('users')
      .select('id')
      .eq('username', username)
      .single()

    if (existingUser) {
      return NextResponse.json(
        { error: 'Username already exists' },
        { status: 400 }
      )
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10)

    // Create user
    const { data: newUser, error: createError } = await supabaseServer
      .from('users')
      .insert({
        username,
        full_name,
        password_hash: passwordHash,
        role_id,
        is_active: true,
        can_edit_time: true, // Default to allowing time edits
      })
      .select(`
        id,
        username,
        full_name,
        role_id,
        is_active,
        can_edit_time,
        created_at,
        roles:role_id (
          id,
          name,
          description
        )
      `)
      .single()

    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 500 })
    }

    return NextResponse.json({ user: newUser }, { status: 201 })
  } catch (error: any) {
    console.error('Create user error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

