import { supabaseServer } from './supabase-server-client'

export interface AttendanceRecord {
  id: number
  user_id: string
  login_time: string
  logout_time: string | null
}

/**
 * Logs a user's login by creating a new attendance record
 */
export async function logLogin(userId: string): Promise<{ data: AttendanceRecord | null; error: any }> {
  if (!supabaseServer) {
    return { data: null, error: new Error('Supabase not configured') }
  }

  const { data, error } = await supabaseServer
    .from('attendance')
    .insert({
      user_id: userId,
      login_time: new Date().toISOString(),
      logout_time: null,
    })
    .select()
    .single()

  return { data, error }
}

/**
 * Logs a user's logout by updating the latest attendance record
 */
export async function logLogout(userId: string): Promise<{ data: AttendanceRecord | null; error: any }> {
  if (!supabaseServer) {
    return { data: null, error: new Error('Supabase not configured') }
  }

  // Find the latest attendance record with no logout_time
  const { data: latestRecord, error: findError } = await supabaseServer
    .from('attendance')
    .select('id, break_start_time, break_minutes')
    .eq('user_id', userId)
    .is('logout_time', null)
    .order('login_time', { ascending: false })
    .limit(1)
    .single()

  if (findError || !latestRecord) {
    return { data: null, error: findError || new Error('No active login record found') }
  }

  // If on break, calculate and add break time before clocking out
  let updateData: any = { logout_time: new Date().toISOString() }
  
  if (latestRecord.break_start_time) {
    const breakStart = new Date(latestRecord.break_start_time)
    const breakEnd = new Date()
    const breakDurationMs = breakEnd.getTime() - breakStart.getTime()
    const breakDurationMinutes = Math.floor(breakDurationMs / (1000 * 60))
    const existingBreakMinutes = latestRecord.break_minutes || 0
    const totalBreakMinutes = existingBreakMinutes + breakDurationMinutes
    
    updateData.break_start_time = null
    updateData.break_minutes = totalBreakMinutes
  }

  // Update the logout time (and clear break if on break)
  const { data, error } = await supabaseServer
    .from('attendance')
    .update(updateData)
    .eq('id', latestRecord.id)
    .select()
    .single()

  return { data, error }
}

/**
 * Gets the current user's session
 */
export async function getCurrentUser() {
  if (!supabaseServer) {
    return { user: null, error: new Error('Supabase not configured') }
  }
  const { data: { user }, error } = await supabaseServer.auth.getUser()
  return { user, error }
}

/**
 * Gets today's login time for the current user
 */
export async function getTodayLoginTime(userId: string): Promise<{ loginTime: string | null; error: any }> {
  if (!supabaseServer) {
    return { loginTime: null, error: new Error('Supabase not configured') }
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayStart = today.toISOString()

  const { data, error } = await supabaseServer
    .from('attendance')
    .select('login_time')
    .eq('user_id', userId)
    .gte('login_time', todayStart)
    .order('login_time', { ascending: false })
    .limit(1)
    .single()

  return { loginTime: data?.login_time || null, error }
}


