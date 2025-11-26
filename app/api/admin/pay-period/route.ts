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

// Get pay period settings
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

    const { data: settings, error: settingsError } = await supabaseServer
      .from('pay_period_settings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (settingsError && settingsError.code !== 'PGRST116') {
      // PGRST116 is "no rows returned", which is fine for first time
      return NextResponse.json({ error: settingsError.message }, { status: 500 })
    }

    // If no settings exist, return default
    if (!settings) {
      const today = new Date()
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      return NextResponse.json({
        settings: {
          biweekly_start_date: todayStr,
        },
      })
    }

    // Ensure the date is formatted as YYYY-MM-DD string (PostgreSQL DATE type should already be in this format)
    const formattedSettings = {
      ...settings,
      biweekly_start_date: settings.biweekly_start_date
        ? (typeof settings.biweekly_start_date === 'string'
            ? settings.biweekly_start_date.split('T')[0] // Remove time component if present
            : settings.biweekly_start_date)
        : settings.biweekly_start_date,
    }

    return NextResponse.json({ settings: formattedSettings })
  } catch (error: any) {
    console.error('Get pay period settings error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

// Update pay period settings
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

    const { biweekly_start_date } = await request.json()

    if (!biweekly_start_date) {
      return NextResponse.json(
        { error: 'Biweekly start date is required' },
        { status: 400 }
      )
    }

    // Check if settings exist
    const { data: existing } = await supabaseServer
      .from('pay_period_settings')
      .select('id')
      .limit(1)
      .single()

    let result
    if (existing) {
      // Update existing
      const { data: updated, error: updateError } = await supabaseServer
        .from('pay_period_settings')
        .update({
          biweekly_start_date,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .select('*')
        .single()

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 })
      }
      result = updated
    } else {
      // Create new
      const { data: created, error: createError } = await supabaseServer
        .from('pay_period_settings')
        .insert({
          biweekly_start_date,
        })
        .select('*')
        .single()

      if (createError) {
        return NextResponse.json({ error: createError.message }, { status: 500 })
      }
      result = created
    }

    return NextResponse.json({ settings: result })
  } catch (error: any) {
    console.error('Update pay period settings error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

