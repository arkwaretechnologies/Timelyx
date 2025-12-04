import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server-client'

// Get all roles
export async function GET() {
  try {
    if (!supabaseServer) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 })
    }

    const { data: roles, error: rolesError } = await supabaseServer
      .from('roles')
      .select('*')
      .order('name', { ascending: true })

    if (rolesError) {
      return NextResponse.json({ error: rolesError.message }, { status: 500 })
    }

    return NextResponse.json({ roles: roles || [] })
  } catch (error: any) {
    console.error('Get roles error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}




