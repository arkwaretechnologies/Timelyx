import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUserById } from '@/lib/auth'
import { supabaseServer } from '@/lib/supabase-server-client'
import bcrypt from 'bcryptjs'

// Get user by ID (admin only)
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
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

    // Fetch user with their role
    const { data: user, error: userFetchError } = await supabaseServer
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
      .eq('id', userId)
      .single()

    if (userFetchError || !user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    return NextResponse.json({ user })
  } catch (error: any) {
    console.error('Get user error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Update user (admin only)
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    const body = await request.json()
    const updateData: any = {}

    if (body.full_name !== undefined) updateData.full_name = body.full_name
    if (body.role_id !== undefined) updateData.role_id = body.role_id
    if (body.is_active !== undefined) updateData.is_active = body.is_active
    if (body.can_edit_time !== undefined) updateData.can_edit_time = body.can_edit_time

    // If password is provided, hash it
    if (body.password) {
      updateData.password_hash = await bcrypt.hash(body.password, 10)
    }

    const { data: updatedUser, error: updateError } = await supabaseServer
      .from('users')
      .update(updateData)
      .eq('id', params.id)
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

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({ user: updatedUser })
  } catch (error: any) {
    console.error('Update user error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Delete user (admin only)
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    // Don't allow deleting yourself
    if (params.id === userId) {
      return NextResponse.json(
        { error: 'Cannot delete your own account' },
        { status: 400 }
      )
    }

    const { error: deleteError } = await supabaseServer
      .from('users')
      .delete()
      .eq('id', params.id)

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Delete user error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

