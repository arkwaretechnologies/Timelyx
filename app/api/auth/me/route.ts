import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUserById } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const cookieStore = await cookies()
    const userId = cookieStore.get('user_id')?.value

    if (!userId) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { user, error } = await getUserById(userId)

    if (error || !user) {
      return NextResponse.json(
        { error: error || 'User not found' },
        { status: 404 }
      )
    }

    // Get can_edit_time permission
    const { supabaseServer } = await import('@/lib/supabase-server-client')
    let canEditTime = true // Default to true
    
    if (supabaseServer) {
      const { data: userData } = await supabaseServer
        .from('users')
        .select('can_edit_time')
        .eq('id', userId)
        .single()
      
      canEditTime = userData?.can_edit_time ?? true
    }

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role_id: user.role_id,
        can_edit_time: canEditTime,
      },
    })
  } catch (error: any) {
    console.error('Get user error:', error)
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

