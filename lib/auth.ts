import bcrypt from 'bcryptjs'
import { supabaseServer } from './supabase-server-client'

export interface User {
  id: string
  username: string
  full_name: string
  role_id: number | null
  is_active: boolean
}

/**
 * Authenticate user with username and password
 */
export async function authenticateUser(
  username: string,
  password: string
): Promise<{ user: User | null; error: string | null }> {
  try {
    if (!supabaseServer) {
      return { user: null, error: 'Supabase is not configured' }
    }

    // Find user by username
    const { data: userData, error: userError } = await supabaseServer
      .from('users')
      .select('id, username, full_name, password_hash, role_id, is_active')
      .eq('username', username)
      .eq('is_active', true)
      .single()

    if (userError || !userData) {
      return { user: null, error: 'Invalid username or password' }
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, userData.password_hash)
    if (!isValidPassword) {
      return { user: null, error: 'Invalid username or password' }
    }

    // Return user without password_hash
    const { password_hash, ...user } = userData
    return { user: user as User, error: null }
  } catch (error: any) {
    console.error('Authentication error:', error)
    return { user: null, error: error.message || 'Authentication failed' }
  }
}

/**
 * Get user by ID
 */
export async function getUserById(userId: string): Promise<{ user: User | null; error: string | null }> {
  try {
    if (!supabaseServer) {
      return { user: null, error: 'Supabase is not configured' }
    }

    const { data: userData, error: userError } = await supabaseServer
      .from('users')
      .select('id, username, full_name, role_id, is_active')
      .eq('id', userId)
      .eq('is_active', true)
      .single()

    if (userError || !userData) {
      return { user: null, error: 'User not found' }
    }

    return { user: userData as User, error: null }
  } catch (error: any) {
    console.error('Get user error:', error)
    return { user: null, error: error.message || 'Failed to get user' }
  }
}

