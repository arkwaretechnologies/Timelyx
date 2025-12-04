'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getTodayLoginTime } from '@/lib/attendance'
import { getUserById } from '@/lib/auth'

interface User {
  id: string
  username: string
  full_name: string
  role_id: number | null
  can_edit_time?: boolean
}

type ShiftStatus = 'idle' | 'working' | 'onBreak' | 'ended'
type View = 'dashboard' | 'timesheet' | 'records'

const BIWEEKLY_START_STORAGE_KEY = 'timelyx_biweekly_start'

export default function DashboardPage() {
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)
  const [loginTime, setLoginTime] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [logoutLoading, setLogoutLoading] = useState(false)
  const [activeView, setActiveView] = useState<View>('dashboard')
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [showUserMenu, setShowUserMenu] = useState(false)

  // Close user menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (!target.closest('.user-menu-container')) {
        setShowUserMenu(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  // Local shift / break tracking (client-side, demo-friendly)
  const [shiftStatus, setShiftStatus] = useState<ShiftStatus>('idle')
  const [shiftStartIso, setShiftStartIso] = useState<string | null>(null)
  const [clockOutIso, setClockOutIso] = useState<string | null>(null)
  const [totalWorkMs, setTotalWorkMs] = useState(0)
  const [currentSegmentStart, setCurrentSegmentStart] = useState<number | null>(null)
  const [breakCount, setBreakCount] = useState(0)
  const [breakStartTime, setBreakStartTime] = useState<number | null>(null)
  const [totalBreakMs, setTotalBreakMs] = useState(0)
  const [now, setNow] = useState<number>(Date.now())

  // Manual timesheet entry (for backfilling previous days)
  interface ManualEntry {
    date: string // ISO date (yyyy-mm-dd)
    clockIn: string
    breakHours: number
    breakMinutes: number
    clockOut: string
    clockOutDate?: string // ISO date for clock out (for overnight shifts)
    totalMinutes: number
  }

  const [biWeeklyStart, setBiWeeklyStart] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [manualEntries, setManualEntries] = useState<Record<string, ManualEntry>>({})
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([])
  const [loadingRecords, setLoadingRecords] = useState(false)
  const [savingEntries, setSavingEntries] = useState<Record<string, boolean>>({})

  useEffect(() => {
    checkUser()
  }, [])

  useEffect(() => {
    if (user) {
      if (activeView === 'records') {
        // Load records for the bi-weekly period
        const [year, month, day] = biWeeklyStart.split('-').map(Number)
        const start = new Date(year, month - 1, day)
        const end = new Date(start)
        end.setDate(end.getDate() + 13) // 14 days total
        const endFormatted = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`
        loadAttendanceRecords(biWeeklyStart, endFormatted)
      } else {
        // Load today's records for dashboard view (and yesterday's active sessions)
        loadAttendanceRecords()
      }
    }
  }, [user, activeView, biWeeklyStart])

  // Reload attendance records periodically to catch midnight transitions
  useEffect(() => {
    if (!user || activeView !== 'dashboard') return

    // Reload every minute to catch midnight transitions
    const interval = setInterval(() => {
      loadAttendanceRecords()
    }, 60000) // 60 seconds

    return () => clearInterval(interval)
  }, [user, activeView])

  // Load stored bi-weekly anchor (if admin has configured it) and
  // compute the 14-day range that contains today's date.
  // Sync with API to ensure consistency with admin view
  useEffect(() => {
    if (typeof window === 'undefined') return

    const loadBiWeeklyStart = async () => {
      try {
        // Try to fetch from API first (source of truth)
        const response = await fetch('/api/admin/pay-period')
        let anchorIso: string

        if (response.ok) {
          const data = await response.json()
          anchorIso = data.settings?.biweekly_start_date || new Date().toISOString().slice(0, 10)
          // Sync localStorage with API value
          window.localStorage.setItem(BIWEEKLY_START_STORAGE_KEY, anchorIso)
        } else {
          // Fallback to localStorage if API fails
          const stored = window.localStorage.getItem(BIWEEKLY_START_STORAGE_KEY)
          anchorIso = stored || new Date().toISOString().slice(0, 10)
        }

        // Parse date in local timezone to avoid UTC conversion issues
        const [year, month, day] = anchorIso.split('-').map(Number)
        const anchor = new Date(year, month - 1, day)
        const today = new Date()

        anchor.setHours(0, 0, 0, 0)
        today.setHours(0, 0, 0, 0)

        const diffDays = Math.floor((today.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24))
        const periodOffset = Math.floor(diffDays / 14)

        anchor.setDate(anchor.getDate() + periodOffset * 14)
        // Format as YYYY-MM-DD in local timezone
        const formattedDate = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}-${String(anchor.getDate()).padStart(2, '0')}`
        setBiWeeklyStart(formattedDate)
      } catch (err) {
        // Fallback to localStorage on error
        const stored = window.localStorage.getItem(BIWEEKLY_START_STORAGE_KEY)
        const anchorIso = stored || new Date().toISOString().slice(0, 10)

        // Parse date in local timezone to avoid UTC conversion issues
        const [year, month, day] = anchorIso.split('-').map(Number)
        const anchor = new Date(year, month - 1, day)
        const today = new Date()

        anchor.setHours(0, 0, 0, 0)
        today.setHours(0, 0, 0, 0)

        const diffDays = Math.floor((today.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24))
        const periodOffset = Math.floor(diffDays / 14)

        anchor.setDate(anchor.getDate() + periodOffset * 14)
        // Format as YYYY-MM-DD in local timezone
        const formattedDate = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}-${String(anchor.getDate()).padStart(2, '0')}`
        setBiWeeklyStart(formattedDate)
      }
    }

    loadBiWeeklyStart()
  }, [])

  // Simple ticking clock so worked time updates live
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const checkUser = async () => {
    try {
      // Get user ID from cookie (set by login API)
      const response = await fetch('/api/auth/me')
      
      if (!response.ok) {
        router.push('/login')
        return
      }

      const data = await response.json()
      if (!data.user) {
        router.push('/login')
        return
      }

      setUser(data.user)

      // Get today's login time
      const { loginTime, error: timeError } = await getTodayLoginTime(data.user.id)
      if (!timeError && loginTime) {
        setLoginTime(loginTime)
      }
    } catch (err) {
      console.error('Error checking user:', err)
      router.push('/login')
    } finally {
      setLoading(false)
    }
  }

  const loadAttendanceRecords = async (periodStart?: string, periodEnd?: string) => {
    if (!user) return

    try {
      setLoadingRecords(true)
      
      // If no period specified, load today's records
      let startDate: string
      let endDate: string
      
      if (periodStart && periodEnd) {
        startDate = new Date(periodStart).toISOString()
        const end = new Date(periodEnd)
        end.setHours(23, 59, 59, 999)
        endDate = end.toISOString()
      } else {
        // Load records from yesterday to tomorrow to catch overnight shifts
        const yesterday = new Date()
        yesterday.setDate(yesterday.getDate() - 1)
        yesterday.setHours(0, 0, 0, 0)
        startDate = yesterday.toISOString()
        
        const tomorrow = new Date()
        tomorrow.setDate(tomorrow.getDate() + 1)
        tomorrow.setHours(23, 59, 59, 999)
        endDate = tomorrow.toISOString()
      }

      const response = await fetch(
        `/api/attendance/records?start_date=${startDate}&end_date=${endDate}`
      )

      if (!response.ok) {
        throw new Error('Failed to load attendance records')
      }

      const data = await response.json()
      setAttendanceRecords(data.records || [])

      // Convert attendance records to manual entries format
      if (data.records && data.records.length > 0) {
        const entries: Record<string, ManualEntry> = {}
        
        data.records.forEach((record: any) => {
          if (!record.logout_time) return // Skip incomplete records for manual entries
          
          const loginDate = new Date(record.login_time)
          const logoutDate = new Date(record.logout_time)
          const loginDateKey = loginDate.toISOString().slice(0, 10)
          const logoutDateKey = logoutDate.toISOString().slice(0, 10)
          
          // Use login date as the key
          const clockIn = loginDate.toTimeString().slice(0, 5)
          const clockOut = logoutDate.toTimeString().slice(0, 5)
          
          const breakMinutes = record.break_minutes || 0
          const breakHours = Math.floor(breakMinutes / 60)
          const breakMins = breakMinutes % 60
          
          // If record already exists for this date, merge or use the most recent
          if (!entries[loginDateKey] || new Date(record.login_time) > new Date(entries[loginDateKey].date + 'T' + entries[loginDateKey].clockIn)) {
            entries[loginDateKey] = {
              date: loginDateKey,
              clockIn: clockIn,
              breakHours: breakHours,
              breakMinutes: breakMins,
              clockOut: clockOut,
              clockOutDate: loginDateKey !== logoutDateKey ? logoutDateKey : undefined,
              totalMinutes: 0, // Will be computed
            }
          }
        })
        
        // Compute totals for all entries
        Object.keys(entries).forEach((key) => {
          const total = computeManualTotalMinutes(entries[key])
          entries[key].totalMinutes = total ?? 0
        })
        
        // Merge with existing manual entries (don't overwrite user's current edits)
        setManualEntries((prev) => {
          const merged = { ...prev }
          Object.keys(entries).forEach((key) => {
            // Only set if the entry doesn't exist or is empty
            if (!merged[key] || (!merged[key].clockIn && !merged[key].clockOut)) {
              merged[key] = entries[key]
            }
          })
          return merged
        })
      }

      // Update shift display if we have today's records (only if loading today)
      if (!periodStart && data.records && data.records.length > 0) {
        const today = new Date()
        const todayDateString = today.toDateString()
        const yesterdayDateString = new Date(today.getTime() - 24 * 60 * 60 * 1000).toDateString()
        
        // Include: records from today, OR active sessions from yesterday (for overnight shifts)
        const todayRecords = data.records.filter((r: any) => {
          const recordDate = new Date(r.login_time).toDateString()
          // Include if: record is from today, OR it's an active session from yesterday
          return recordDate === todayDateString || (!r.logout_time && recordDate === yesterdayDateString)
        })

        // Also check for any active sessions in the full dataset (in case they're not in todayRecords)
        const activeSessions = data.records.filter((r: any) => !r.logout_time)
        const allRelevantRecords = todayRecords.length > 0 
          ? todayRecords 
          : activeSessions.length > 0 
            ? activeSessions 
            : []

        if (allRelevantRecords.length > 0) {
          // Get the most recent record (active or completed)
          const latestRecord = allRelevantRecords.sort((a: any, b: any) => 
            new Date(b.login_time).getTime() - new Date(a.login_time).getTime()
          )[0]

            if (latestRecord) {
              if (latestRecord.login_time) {
                setShiftStartIso(latestRecord.login_time)
              }
              if (latestRecord.logout_time) {
                setClockOutIso(latestRecord.logout_time)
                setShiftStatus('ended')
                
              // Calculate total work time from all completed sessions today (subtract break time)
              const totalMs = allRelevantRecords
                .filter((r: any) => r.logout_time)
                .reduce((sum: number, r: any) => {
                  const sessionTime = new Date(r.logout_time).getTime() - new Date(r.login_time).getTime()
                  const breakTime = (r.break_minutes || 0) * 60 * 1000 // Convert minutes to milliseconds
                  return sum + (sessionTime - breakTime)
                }, 0)
              setTotalWorkMs(totalMs)
              } else {
                // There's an active session (clocked in but not clocked out)
                // Check if on break
                if (latestRecord.break_start_time) {
                  // User is on break - restore break state
                  const breakStart = new Date(latestRecord.break_start_time).getTime()
                  setBreakStartTime(breakStart)
                  setShiftStatus('onBreak')
                  setCurrentSegmentStart(null)
                  
                  // Calculate total from completed sessions (excluding current active one, subtract break time)
                  const completedMs = allRelevantRecords
                    .filter((r: any) => r.logout_time && r.id !== latestRecord.id)
                    .reduce((sum: number, r: any) => {
                      const sessionTime = new Date(r.logout_time).getTime() - new Date(r.login_time).getTime()
                      const breakTime = (r.break_minutes || 0) * 60 * 1000 // Convert minutes to milliseconds
                      return sum + (sessionTime - breakTime)
                    }, 0)
                  
                  setTotalWorkMs(completedMs)
                  
                  // Calculate break time from database
                  if (latestRecord.break_minutes) {
                    setTotalBreakMs(latestRecord.break_minutes * 60 * 1000)
                  }
                } else {
                  // User is working - restore working state
                  const startTime = new Date(latestRecord.login_time).getTime()
                  
                  // Only resume if we're not already in a working state (to avoid resetting during active use)
                  if (shiftStatus === 'idle' || shiftStatus === 'ended') {
                    // Resume the active session
                    setShiftStatus('working')
                    setCurrentSegmentStart(startTime)
                    
                    // Calculate total from completed sessions (excluding current active one, subtract break time)
                    const completedMs = allRelevantRecords
                      .filter((r: any) => r.logout_time && r.id !== latestRecord.id)
                      .reduce((sum: number, r: any) => {
                        const sessionTime = new Date(r.logout_time).getTime() - new Date(r.login_time).getTime()
                        const breakTime = (r.break_minutes || 0) * 60 * 1000 // Convert minutes to milliseconds
                        return sum + (sessionTime - breakTime)
                      }, 0)
                    
                    setTotalWorkMs(completedMs)
                  } else {
                    // User is actively working - update session info but keep status as 'working' or 'onBreak'
                    // Sum completed sessions (excluding current active one, subtract break time)
                    const completedMs = allRelevantRecords
                      .filter((r: any) => r.logout_time && r.id !== latestRecord.id)
                      .reduce((sum: number, r: any) => {
                        const sessionTime = new Date(r.logout_time).getTime() - new Date(r.login_time).getTime()
                        const breakTime = (r.break_minutes || 0) * 60 * 1000 // Convert minutes to milliseconds
                        return sum + (sessionTime - breakTime)
                      }, 0)
                    
                    setTotalWorkMs(completedMs)
                    // Only update currentSegmentStart if we're working (not on break)
                    if (shiftStatus === 'working') {
                      setCurrentSegmentStart(startTime)
                    }
                  }
                }
                
                // Store the active session info so user can see it
                if (latestRecord.login_time) {
                  setShiftStartIso(latestRecord.login_time)
                }
              }
            }
        }
      }
    } catch (err) {
      console.error('Error loading attendance records:', err)
    } finally {
      setLoadingRecords(false)
    }
  }

  const handleClockIn = async () => {
    if (!user) return
    if (shiftStatus === 'working' || shiftStatus === 'onBreak') return

    const ts = Date.now()
    const clockInTime = new Date(ts).toISOString()
    
    // Reset break tracking for the new session
    setBreakCount(0)
    setBreakStartTime(null)
    setTotalBreakMs(0)
    
    // Don't reset totalWorkMs - we want to accumulate across all sessions for the day
    // Only reset if this is the first session of the day
    const hasAnySessionToday = attendanceRecords.some((r: any) => {
      const recordDate = new Date(r.login_time).toDateString()
      const today = new Date().toDateString()
      return recordDate === today
    })
    
    if (!hasAnySessionToday) {
      setTotalWorkMs(0)
    }
    
    setShiftStatus('working')
    setShiftStartIso(clockInTime)
    setClockOutIso(null)
    setCurrentSegmentStart(ts)

    // Log to database
    try {
      const response = await fetch('/api/attendance/clock-in', {
        method: 'POST',
      })
      if (!response.ok) {
        const errorData = await response.json()
        console.error('Failed to log clock in:', errorData.error)
        // Continue anyway - don't block the UI
      } else {
        const responseData = await response.json()
        // Add the new record to local state immediately instead of reloading
        // This prevents the status from being reset
        const newRecord = {
          id: responseData.data?.id || Date.now(),
          user_id: user.id,
          login_time: clockInTime,
          logout_time: null,
        }
        setAttendanceRecords((prev) => [...prev, newRecord])
      }
    } catch (err) {
      console.error('Error logging clock in:', err)
    }
  }

  const handleStartBreak = async () => {
    if (shiftStatus !== 'working' || currentSegmentStart == null) return

    const ts = Date.now()
    setTotalWorkMs((prev) => prev + (ts - currentSegmentStart))
    setCurrentSegmentStart(null)
    setBreakStartTime(ts)
    setShiftStatus('onBreak')
    setBreakCount((prev) => prev + 1)

    // Update database
    try {
      const response = await fetch('/api/attendance/break-start', {
        method: 'POST',
      })
      if (!response.ok) {
        const errorData = await response.json()
        console.error('Failed to log break start:', errorData.error)
        // Continue anyway - don't block the UI
      }
    } catch (err) {
      console.error('Error logging break start:', err)
    }
  }

  const handleEndBreak = async () => {
    if (shiftStatus !== 'onBreak' || breakStartTime == null) return

    const ts = Date.now()
    setTotalBreakMs((prev) => prev + (ts - breakStartTime))
    setBreakStartTime(null)
    setCurrentSegmentStart(ts)
    setShiftStatus('working')

    // Update database
    try {
      const response = await fetch('/api/attendance/break-end', {
        method: 'POST',
      })
      if (!response.ok) {
        const errorData = await response.json()
        console.error('Failed to log break end:', errorData.error)
        // Continue anyway - don't block the UI
      }
    } catch (err) {
      console.error('Error logging break end:', err)
    }
  }

  const handleClockOut = async () => {
    if (!user) return
    
    // Check if there's an active session in the database (even if local status is idle)
    const hasActiveSession = attendanceRecords.some((r: any) => {
      const recordDate = new Date(r.login_time).toDateString()
      const today = new Date().toDateString()
      return recordDate === today && !r.logout_time
    })
    
    // Allow clock out if working, on break, or if there's an active database session
    if (shiftStatus !== 'working' && shiftStatus !== 'onBreak' && !hasActiveSession) {
      // No active session to clock out from
      return
    }

    const ts = Date.now()

    // Add current segment to total if working
    if (shiftStatus === 'working' && currentSegmentStart != null) {
      setTotalWorkMs((prev) => prev + (ts - currentSegmentStart))
    }
    
    // If clocking out while on break, add the current break time
    if (shiftStatus === 'onBreak' && breakStartTime != null) {
      setTotalBreakMs((prev) => prev + (ts - breakStartTime))
      setBreakStartTime(null)
    }

    setCurrentSegmentStart(null)
    const clockOutTime = new Date(ts).toISOString()
    setClockOutIso(clockOutTime)
    
    // After clocking out, set status to 'idle' so user can clock in again for another session
    setShiftStatus('idle')

    // Log to database
    try {
      const response = await fetch('/api/attendance/clock-out', {
        method: 'POST',
      })
      if (!response.ok) {
        const errorData = await response.json()
        console.error('Failed to log clock out:', errorData.error)
        // Continue anyway - don't block the UI
      } else {
        // Reload attendance records to show the clock-out
        loadAttendanceRecords()
      }
    } catch (err) {
      console.error('Error logging clock out:', err)
    }
  }

  const handleLogout = async () => {
    setLogoutLoading(true)

    try {
      // Check if there are unsaved manual entries
      const unsavedEntries = Object.values(manualEntries).filter(
        (entry) => entry.clockIn && entry.clockOut
      )
      
      if (unsavedEntries.length > 0) {
        const confirmLogout = confirm(
          `You have ${unsavedEntries.length} unsaved time entry/entries. Do you want to save them before logging out?`
        )
        
        if (confirmLogout) {
          // Save all entries
          for (const entry of unsavedEntries) {
            await saveManualEntryToDatabase(entry)
          }
        }
      }

      const response = await fetch('/api/auth/logout', {
        method: 'POST',
      })

      if (!response.ok) {
        console.error('Logout failed')
      }

      // Redirect to login
      router.push('/login')
      router.refresh()
    } catch (err) {
      console.error('Error during logout:', err)
    } finally {
      setLogoutLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return null
  }

  const formatTime = (isoString: string) => {
    const date = new Date(isoString)
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
  }

  const formatDuration = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000)
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60

    const pad = (n: number) => n.toString().padStart(2, '0')
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
  }

  const effectiveWorkMs =
    shiftStatus === 'working' && currentSegmentStart != null
      ? totalWorkMs + (now - currentSegmentStart)
      : totalWorkMs

  const computeManualTotalMinutes = (entry: ManualEntry) => {
    if (!entry.date || !entry.clockIn || !entry.clockOut) return 0

    const start = new Date(`${entry.date}T${entry.clockIn}`)
    // Use clockOutDate if provided (for overnight shifts), otherwise use entry.date
    const endDate = entry.clockOutDate || entry.date
    const end = new Date(`${endDate}T${entry.clockOut}`)
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) return null

    const diffMinutes = (end.getTime() - start.getTime()) / 60000
    const breakMinutesNumber =
      Number(entry.breakMinutes || 0) + Number(entry.breakHours || 0) * 60
    const total = diffMinutes - (isNaN(breakMinutesNumber) ? 0 : breakMinutesNumber)
    return total > 0 ? total : 0
  }

  // Save manual entry to database (explicit save)
  const saveManualEntryToDatabase = async (entry: ManualEntry) => {
    if (!user || !entry.clockIn || !entry.clockOut) {
      alert('Please fill in both clock in and clock out times before saving.')
      return false
    }

    const dateKey = entry.date
    setSavingEntries((prev) => ({ ...prev, [dateKey]: true }))

    try {
      const loginDateTime = `${entry.date}T${entry.clockIn}`
      const logoutDate = entry.clockOutDate || entry.date
      const logoutDateTime = `${logoutDate}T${entry.clockOut}`
      
      const breakMinutes = (entry.breakHours || 0) * 60 + (entry.breakMinutes || 0)

      const response = await fetch('/api/attendance/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          login_time: new Date(loginDateTime).toISOString(),
          logout_time: new Date(logoutDateTime).toISOString(),
          break_minutes: breakMinutes,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        alert(`Failed to save: ${errorData.error || 'Unknown error'}`)
        setSavingEntries((prev) => ({ ...prev, [dateKey]: false }))
        return false
      }

      // Reload attendance records to show the saved entry
      const [year, month, day] = biWeeklyStart.split('-').map(Number)
      const start = new Date(year, month - 1, day)
      const end = new Date(start)
      end.setDate(start.getDate() + 13)
      const periodStart = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
      const periodEnd = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`
      await loadAttendanceRecords(periodStart, periodEnd)

      setSavingEntries((prev) => ({ ...prev, [dateKey]: false }))
      return true
    } catch (err) {
      console.error('Error saving manual entry:', err)
      alert('An error occurred while saving. Please try again.')
      setSavingEntries((prev) => ({ ...prev, [dateKey]: false }))
      return false
    }
  }

  const handleUpdateManualEntry = (
    dateKey: string,
    field: keyof Omit<ManualEntry, 'date' | 'totalMinutes'>,
    value: string
  ) => {
    setManualEntries((prev) => {
      const existing =
        prev[dateKey] ??
        ({
          date: dateKey,
          clockIn: '',
          breakHours: 0,
          breakMinutes: 0,
          clockOut: '',
          clockOutDate: undefined,
          totalMinutes: 0,
        } as ManualEntry)

      const updated: ManualEntry = {
        ...existing,
        [field]:
          field === 'breakMinutes' || field === 'breakHours'
            ? Number(value || 0)
            : value,
      } as ManualEntry

      const total = computeManualTotalMinutes(updated)

      return {
        ...prev,
        [dateKey]: {
          ...updated,
          totalMinutes: total ?? 0,
        },
      }
    })
  }

  const handleChangePeriod = (direction: 'prev' | 'next') => {
    const [year, month, day] = biWeeklyStart.split('-').map(Number)
    const start = new Date(year, month - 1, day)
    start.setDate(start.getDate() + (direction === 'next' ? 14 : -14))
    const formattedDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
    setBiWeeklyStart(formattedDate)
  }

  const formatMinutesAsHours = (minutes: number) => {
    const hrs = Math.floor(minutes / 60)
    const mins = Math.round(minutes % 60)
    if (hrs === 0) return `${mins}m`
    if (mins === 0) return `${hrs}h`
    return `${hrs}h ${mins}m`
  }

  const handleExportTimesheet = () => {
    if (typeof window === 'undefined') return

    const [year, month, day] = biWeeklyStart.split('-').map(Number)
    const start = new Date(year, month - 1, day)
    const days: {
      iso: string
      label: string
      entry: ManualEntry
    }[] = Array.from({ length: 14 }).map((_, index) => {
      const day = new Date(start)
      day.setDate(start.getDate() + index)
      const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
      const entry = manualEntries[iso] ?? {
        date: iso,
        clockIn: '',
        breakMinutes: 0,
        clockOut: '',
        totalMinutes: 0,
      }

      return {
        iso,
        label: day.toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        entry,
      }
    })

    const startLabel = days[0]?.iso ?? biWeeklyStart
    const endDate = new Date(start)
    endDate.setDate(start.getDate() + 13)
    const endLabel = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`

    const header = [
      'Date',
      'Clock In',
      'Break Minutes',
      'Clock Out',
      'Total Worked (hours)',
    ]

    const rows = days.map(({ label, entry }) => {
      const totalBreakMinutes =
        Number(entry.breakMinutes || 0) + Number(entry.breakHours || 0) * 60

      return [
      label,
      entry.clockIn || '',
      totalBreakMinutes ? totalBreakMinutes.toString() : '',
      entry.clockOut || '',
      entry.totalMinutes > 0 ? formatMinutesAsHours(entry.totalMinutes) : '',
    ]
    })

    const csvData = [header, ...rows]
      .map((cols) =>
        cols
          .map((value) => {
            const safe = (value ?? '').toString().replace(/"/g, '""')
            return `"${safe}"`
          })
          .join(',')
      )
      .join('\r\n')

    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `timesheet_${startLabel}_to_${endLabel}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-gray-100 flex flex-col lg:flex-row relative">
      {/* Mobile menu overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Profile icon - absolute top right corner (like Google) */}
      <div className="absolute top-4 right-4 z-[100] hidden lg:block user-menu-container">
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition shadow-lg hover:shadow-xl cursor-pointer"
            title="User Menu"
            aria-label="User Menu"
          >
            {user ? (
              <span className="text-base sm:text-lg font-semibold">
                {user.full_name?.charAt(0).toUpperCase() || user.username?.charAt(0).toUpperCase() || 'U'}
              </span>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6 sm:h-7 sm:w-7"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            )}
          </button>

          {/* Desktop Dropdown Menu */}
          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none overflow-hidden z-50 origin-top-right transition-all transform">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
                <p className="text-sm font-medium text-gray-900 truncate">{user?.full_name || user?.username}</p>
                <p className="text-xs text-gray-500 truncate">{user?.username}</p>
              </div>
              <div className="py-1">
                <button
                  onClick={() => {
                    setShowUserMenu(false)
                    setShowProfileModal(true)
                  }}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 hover:text-blue-600 flex items-center gap-2"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  Profile & Settings
                </button>
                <button
                  onClick={handleLogout}
                  disabled={logoutLoading}
                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  {logoutLoading ? 'Logging out...' : 'Logout'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile menu button */}
      <div className="flex items-center justify-between lg:hidden px-4 py-4 user-menu-container">
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="z-50 w-10 h-10 rounded-lg bg-white text-gray-700 flex items-center justify-center hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition shadow-lg"
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-6 w-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-6 w-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>

        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition shadow-lg"
          >
            {user ? (
              <span className="text-sm font-semibold">
                {user.full_name?.charAt(0).toUpperCase() || user.username?.charAt(0).toUpperCase() || 'U'}
              </span>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            )}
          </button>

          {/* Mobile Dropdown Menu */}
          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none overflow-hidden z-50 origin-top-right transition-all transform">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
                <p className="text-sm font-medium text-gray-900 truncate">{user?.full_name || user?.username}</p>
                <p className="text-xs text-gray-500 truncate">{user?.username}</p>
              </div>
              <div className="py-1">
                <button
                  onClick={() => {
                    setShowUserMenu(false)
                    setShowProfileModal(true)
                  }}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 hover:text-blue-600 flex items-center gap-2"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  Profile & Settings
                </button>
                <button
                  onClick={handleLogout}
                  disabled={logoutLoading}
                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  {logoutLoading ? 'Logging out...' : 'Logout'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white/95 lg:bg-white/80 backdrop-blur border-r border-gray-200 flex flex-col transform transition-transform duration-300 ease-in-out ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-6 py-6 border-b border-gray-200">
          <h1 className="text-2xl font-bold text-gray-900">Timelyx</h1>
          <p className="text-sm text-gray-500 mt-1">Time &amp; Attendance</p>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-2">
          <button
            onClick={() => {
              setActiveView('dashboard')
              setMobileMenuOpen(false)
            }}
            className={`w-full flex items-center px-3 py-2 rounded-lg font-medium ${
              activeView === 'dashboard'
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            Dashboard
          </button>
          <button
            onClick={() => {
              setActiveView('records')
              setMobileMenuOpen(false)
            }}
            className={`w-full flex items-center px-3 py-2 rounded-lg font-medium ${
              activeView === 'records'
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            Timesheet records
          </button>
          <button
            onClick={() => {
              setActiveView('timesheet')
              setMobileMenuOpen(false)
            }}
            className={`w-full flex items-center px-3 py-2 rounded-lg font-medium ${
              activeView === 'timesheet'
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            Reports
          </button>
        </nav>
        <div className="px-6 py-4 border-t border-gray-200">
          <p className="text-xs text-gray-500 mb-2">Signed in as</p>
          <p className="text-sm font-medium text-gray-800 truncate">{user.full_name || user.username}</p>
          <button
            onClick={handleLogout}
            disabled={logoutLoading}
            className="mt-3 w-full bg-red-600 text-white py-2 px-3 rounded-lg text-sm font-medium hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {logoutLoading ? 'Logging out...' : 'Logout'}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 px-4 sm:px-6 py-6 sm:py-10 w-full lg:w-auto">
        <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6">
          {activeView === 'dashboard' && (
            <>
              <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900">Welcome to Timelyx</h2>
                  <p className="text-sm sm:text-base text-gray-500">
                    Track your shift, breaks, and total hours in real time.
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs uppercase tracking-wide text-gray-500">
                    Today&apos;s Login Time
                  </p>
                  {loginTime && (
                    <p className="text-base sm:text-lg font-semibold text-blue-600">
                      {formatTime(loginTime)}
                    </p>
                  )}
                </div>
              </header>

              <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Shift status & controls */}
                <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">Current Shift</h3>
                      <p className="text-sm text-gray-500">
                        {shiftStatus === 'idle' && (
                          attendanceRecords.some((r: any) => {
                            const recordDate = new Date(r.login_time).toDateString()
                            const today = new Date().toDateString()
                            return recordDate === today && !r.logout_time
                          })
                            ? 'You have an active session. Click "Clock Out" to close it.'
                            : 'You are currently off shift. Click "Clock In" to start tracking time.'
                        )}
                        {shiftStatus === 'working' && 'You are clocked in and working.'}
                        {shiftStatus === 'onBreak' && 'You are currently on a break.'}
                        {shiftStatus === 'ended' && 'Shift ended. You can review your hours.'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                        shiftStatus === 'working'
                          ? 'bg-green-100 text-green-800'
                          : shiftStatus === 'onBreak'
                          ? 'bg-yellow-100 text-yellow-800'
                          : shiftStatus === 'ended'
                          ? 'bg-gray-100 text-gray-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {shiftStatus === 'idle' && 'Off shift'}
                      {shiftStatus === 'working' && 'Working'}
                      {shiftStatus === 'onBreak' && 'On break'}
                      {shiftStatus === 'ended' && 'Shift ended'}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-4 mb-6 text-sm">
                    <div>
                      <dt className="text-gray-500">Time in</dt>
                      <dd className="text-gray-900 font-medium">
                        {shiftStartIso ? formatTime(shiftStartIso) : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Time out</dt>
                      <dd className="text-gray-900 font-medium">
                        {clockOutIso ? formatTime(clockOutIso) : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Total worked</dt>
                      <dd className="text-gray-900 font-semibold text-lg">
                        {(() => {
                          // Calculate total from all completed database records (subtract break time)
                          const dbTotal = attendanceRecords
                            .filter(r => r.logout_time)
                            .reduce((sum, r) => {
                              const sessionTime = new Date(r.logout_time).getTime() - new Date(r.login_time).getTime()
                              const breakTime = (r.break_minutes || 0) * 60 * 1000 // Convert minutes to milliseconds
                              return sum + (sessionTime - breakTime)
                            }, 0)
                          
                          // For current active session, calculate work time (excluding breaks)
                          // totalWorkMs already contains accumulated work segments from current session (breaks excluded)
                          // Add current active segment if working
                          const currentSession = (shiftStatus === 'working' && currentSegmentStart) 
                            ? (Date.now() - currentSegmentStart)
                            : 0
                          
                          // totalWorkMs already excludes breaks, so we just add currentSession
                          return formatDuration(dbTotal + totalWorkMs + currentSession)
                        })()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Breaks taken</dt>
                      <dd className="text-gray-900 font-medium">{breakCount}</dd>
                    </div>
                    {shiftStatus === 'onBreak' && breakStartTime != null && (
                      <div className="col-span-2">
                        <dt className="text-gray-500">Current break</dt>
                        <dd className="text-gray-900 font-semibold text-lg text-yellow-600">
                          {formatDuration(now - breakStartTime)}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={handleClockIn}
                      disabled={
                        shiftStatus === 'working' || 
                        shiftStatus === 'onBreak' ||
                        attendanceRecords.some((r: any) => {
                          const recordDate = new Date(r.login_time).toDateString()
                          const today = new Date().toDateString()
                          return recordDate === today && !r.logout_time
                        })
                      }
                      className="bg-green-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      Clock in
                    </button>
                    <button
                      onClick={handleStartBreak}
                      disabled={shiftStatus !== 'working'}
                      className="bg-yellow-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      Start break
                    </button>
                    <button
                      onClick={handleEndBreak}
                      disabled={shiftStatus !== 'onBreak'}
                      className="bg-blue-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      End break
                    </button>
                    <button
                      onClick={handleClockOut}
                      disabled={
                        shiftStatus !== 'working' && 
                        shiftStatus !== 'onBreak' && 
                        !attendanceRecords.some((r: any) => {
                          const recordDate = new Date(r.login_time).toDateString()
                          const today = new Date().toDateString()
                          return recordDate === today && !r.logout_time
                        })
                      }
                      className="bg-red-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      Clock out
                    </button>
                  </div>
                </div>

                {/* Summary card */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      Today&apos;s Summary
                    </h3>
                    {attendanceRecords.length > 0 && (
                      <div className="mb-4 space-y-2">
                        <p className="text-xs font-medium text-gray-700">Today&apos;s Attendance Records:</p>
                        {attendanceRecords.map((record) => (
                          <div key={record.id} className="text-xs text-gray-600 bg-gray-50 p-2 rounded">
                            <div className="flex justify-between">
                              <span>Clock In: {formatTime(record.login_time)}</span>
                              {record.logout_time && (
                                <span>Clock Out: {formatTime(record.logout_time)}</span>
                              )}
                            </div>
                            {record.logout_time && (
                              <div className="mt-1 text-gray-500">
                                Duration: {formatDuration(
                                  new Date(record.logout_time).getTime() - new Date(record.login_time).getTime()
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="text-sm text-gray-500 mb-4">
                      {attendanceRecords.length === 0 
                        ? "No attendance records for today. Clock in to start tracking."
                        : "Your attendance records are stored in the database."}
                    </p>
                  </div>
                  <dl className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-gray-500">Status</dt>
                      <dd className="text-gray-900 capitalize">{shiftStatus}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-500">Total hours</dt>
                      <dd className="text-gray-900 font-medium">
                        {(() => {
                          // Calculate total from all completed database records (subtract break time)
                          const dbTotal = attendanceRecords
                            .filter(r => r.logout_time)
                            .reduce((sum, r) => {
                              const sessionTime = new Date(r.logout_time).getTime() - new Date(r.login_time).getTime()
                              const breakTime = (r.break_minutes || 0) * 60 * 1000 // Convert minutes to milliseconds
                              return sum + (sessionTime - breakTime)
                            }, 0)
                          
                          // For current active session, calculate work time (excluding breaks)
                          // totalWorkMs already contains accumulated work segments from current session (breaks excluded)
                          // Add current active segment if working
                          const currentSession = (shiftStatus === 'working' && currentSegmentStart) 
                            ? (Date.now() - currentSegmentStart)
                            : 0
                          
                          // totalWorkMs already excludes breaks, so we just add currentSession
                          return formatDuration(dbTotal + totalWorkMs + currentSession)
                        })()}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-500">Break punches</dt>
                      <dd className="text-gray-900 font-medium">{breakCount}</dd>
                    </div>
                  </dl>
                </div>
              </section>
            </>
          )}

          {activeView === 'timesheet' && (
            <>
              <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900">Reports</h2>
                  <p className="text-sm sm:text-base text-gray-500">
                    Preview and export your current bi-weekly timesheet as an Excel-friendly file.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <button
                    onClick={() => handleChangePeriod('prev')}
                    className="px-3 py-1 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Previous 2 weeks
                  </button>
                  <button
                    onClick={() => handleChangePeriod('next')}
                    className="px-3 py-1 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Next 2 weeks
                  </button>
                  <button
                    onClick={handleExportTimesheet}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                  >
                    Export to Excel
                  </button>
                </div>
              </header>

              <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">Bi-weekly summary</h3>
                <p className="text-xs text-gray-500">
                  This is a read-only summary for the selected 14-day period. Totals are based on the
                  hours you entered in Timesheet records.
                </p>

                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-gray-50 text-left border-b border-gray-200">
                        <th className="px-3 py-2 font-medium text-gray-600">Date</th>
                        <th className="px-3 py-2 font-medium text-gray-600">Clock in</th>
                        <th className="px-3 py-2 font-medium text-gray-600">Break (mins)</th>
                        <th className="px-3 py-2 font-medium text-gray-600">Clock out</th>
                        <th className="px-3 py-2 font-medium text-gray-600">Total worked</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const [year, month, day] = biWeeklyStart.split('-').map(Number)
                        const start = new Date(year, month - 1, day)
                        return Array.from({ length: 14 }).map((_, index) => {
                          const day = new Date(start)
                          day.setDate(start.getDate() + index)
                          const isoDate = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
                          const entry = manualEntries[isoDate] ?? {
                            date: isoDate,
                            clockIn: '',
                            breakHours: 0,
                            breakMinutes: 0,
                            clockOut: '',
                            totalMinutes: 0,
                          }

                          return (
                            <tr
                              key={isoDate}
                              className="border-b border-gray-100"
                            >
                              <td className="px-3 py-2 align-middle whitespace-nowrap">
                                {day.toLocaleDateString(undefined, {
                                  weekday: 'short',
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </td>
                              <td className="px-3 py-2 align-middle text-gray-800">
                                {entry.clockIn || '—'}
                              </td>
                              <td className="px-3 py-2 align-middle text-gray-800">
                                {entry.breakHours || entry.breakMinutes
                                  ? `${entry.breakHours || 0}h ${entry.breakMinutes || 0}m`
                                  : '—'}
                              </td>
                              <td className="px-3 py-2 align-middle text-gray-800">
                                {entry.clockOut || '—'}
                              </td>
                              <td className="px-3 py-2 align-middle font-medium text-gray-900">
                                {entry.totalMinutes > 0
                                  ? formatMinutesAsHours(entry.totalMinutes)
                                  : '—'}
                              </td>
                            </tr>
                          )
                        })
                      })()}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {activeView === 'records' && (
            <>
              <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900">Timesheet records</h2>
                  <p className="text-sm sm:text-base text-gray-500">
                    Backfill previous days by editing your hours directly in the bi-weekly
                    calendar table.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <button
                    onClick={() => handleChangePeriod('prev')}
                    className="px-3 py-1 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Previous 2 weeks
                  </button>
                  <button
                    onClick={() => handleChangePeriod('next')}
                    className="px-3 py-1 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Next 2 weeks
                  </button>
                </div>
              </header>

              <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">Bi-weekly view</h3>
                <p className="text-xs text-gray-500">
                  Each row is a calendar day in the current 2‑week period. Total hours are
                  calculated as clock‑out − clock‑in − break minutes. Click "Save" to save your entries to the database.
                </p>

                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-gray-50 text-left border-b border-gray-200">
                        <th className="px-3 py-2 font-medium text-gray-600">Date</th>
                        <th className="px-3 py-2 font-medium text-gray-600">
                          Clock in
                        </th>
                        <th className="px-3 py-2 font-medium text-gray-600">
                          Break (mins)
                        </th>
                        <th className="px-3 py-2 font-medium text-gray-600">
                          Clock out
                        </th>
                        <th className="px-3 py-2 font-medium text-gray-600">
                          Total worked
                        </th>
                        <th className="px-3 py-2 font-medium text-gray-600 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const [year, month, day] = biWeeklyStart.split('-').map(Number)
                        const start = new Date(year, month - 1, day)
                        const end = new Date(start)
                        end.setDate(start.getDate() + 13)
                        const periodStart = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
                        const periodEnd = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`
                        const rows: JSX.Element[] = []
                        
                        // Process each day in the bi-weekly period
                        Array.from({ length: 14 }).forEach((_, index) => {
                          const day = new Date(start)
                          day.setDate(start.getDate() + index)
                          const isoDate = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
                          
                          // Find all database records for this date
                          // Include records that started on this date OR ended on this date (for cross-day sessions)
                          const dbRecords = attendanceRecords.filter((r: any) => {
                            const loginDate = new Date(r.login_time).toISOString().slice(0, 10)
                            const logoutDate = r.logout_time ? new Date(r.logout_time).toISOString().slice(0, 10) : null
                            // Show on the day it started, or on the day it ended (for overnight shifts)
                            return loginDate === isoDate || logoutDate === isoDate
                          })
                          
                          // Sort records by login_time
                          const sortedRecords = [...dbRecords].sort((a, b) => 
                            new Date(a.login_time).getTime() - new Date(b.login_time).getTime()
                          )
                          
                          // If we have database records, show each session as a separate row
                          if (sortedRecords.length > 0) {
                            sortedRecords.forEach((record, recordIndex) => {
                              // Use local date strings to avoid timezone issues
                              const loginDateObj = new Date(record.login_time)
                              const loginDate = loginDateObj.getFullYear() + '-' + 
                                String(loginDateObj.getMonth() + 1).padStart(2, '0') + '-' + 
                                String(loginDateObj.getDate()).padStart(2, '0')
                              
                              const logoutDateObj = record.logout_time ? new Date(record.logout_time) : null
                              const logoutDate = logoutDateObj 
                                ? (logoutDateObj.getFullYear() + '-' + 
                                   String(logoutDateObj.getMonth() + 1).padStart(2, '0') + '-' + 
                                   String(logoutDateObj.getDate()).padStart(2, '0'))
                                : null
                              
                              const isStartDay = loginDate === isoDate
                              const isEndDay = logoutDate === isoDate && logoutDate !== loginDate
                              const isCrossDay = logoutDate && logoutDate !== loginDate
                              
                              const clockIn = new Date(record.login_time).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                              }).slice(0, 5)
                              
                              const clockOut = record.logout_time 
                                ? new Date(record.logout_time).toLocaleTimeString('en-US', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false,
                                  }).slice(0, 5)
                                : ''
                              
                              const totalMinutes = record.logout_time
                                ? Math.floor((new Date(record.logout_time).getTime() - new Date(record.login_time).getTime()) / 60000)
                                : 0
                              
                              // On the start day, show the full session
                              if (isStartDay) {
                                rows.push(
                                  <tr
                                    key={`${isoDate}-${record.id || recordIndex}`}
                                    className="border-b border-gray-100 hover:bg-gray-50/60"
                                  >
                                    <td className="px-3 py-2 align-middle whitespace-nowrap">
                                      {recordIndex === 0 && day.toLocaleDateString(undefined, {
                                        weekday: 'short',
                                        month: 'short',
                                        day: 'numeric',
                                      })}
                                      {recordIndex > 0 && (
                                        <span className="text-xs text-gray-400 italic">(continued)</span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      <input
                                        type="time"
                                        step={60}
                                        value={clockIn}
                                        disabled={!(user?.can_edit_time ?? true)}
                                        onChange={async (e) => {
                                          const newTime = e.target.value
                                          if (newTime && record.id && (user?.can_edit_time ?? true)) {
                                            // Update login_time in database
                                            const loginDate = new Date(record.login_time)
                                            const [hours, minutes] = newTime.split(':')
                                            loginDate.setHours(parseInt(hours), parseInt(minutes), 0, 0)
                                            
                                            try {
                                              const response = await fetch(`/api/attendance/records/${record.id}`, {
                                                method: 'PATCH',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ login_time: loginDate.toISOString() })
                                              })
                                              if (response.ok) {
                                                loadAttendanceRecords(periodStart, periodEnd)
                                              } else {
                                                const errorData = await response.json()
                                                alert(errorData.error || 'Failed to update login time')
                                              }
                                            } catch (err) {
                                              console.error('Error updating login time:', err)
                                            }
                                          }
                                        }}
                                        className={`w-full border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                          !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                        }`}
                                        title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                      />
                                      {isCrossDay && (
                                        <span className="text-xs text-gray-500 ml-1">(overnight)</span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      <div className="flex items-center gap-1">
                                        <input
                                          type="number"
                                          min={0}
                                          value={Math.floor((record.break_minutes || 0) / 60)}
                                          disabled={!(user?.can_edit_time ?? true)}
                                          onChange={async (e) => {
                                            const hours = parseInt(e.target.value) || 0
                                            const minutes = (record.break_minutes || 0) % 60
                                            const totalMinutes = hours * 60 + minutes
                                            
                                            if (record.id && (user?.can_edit_time ?? true)) {
                                              try {
                                                const response = await fetch(`/api/attendance/records/${record.id}`, {
                                                  method: 'PATCH',
                                                  headers: { 'Content-Type': 'application/json' },
                                                  body: JSON.stringify({ break_minutes: totalMinutes })
                                                })
                                                if (response.ok) {
                                                  loadAttendanceRecords(periodStart, periodEnd)
                                                } else {
                                                  const errorData = await response.json()
                                                  alert(errorData.error || 'Failed to update break time')
                                                }
                                              } catch (err) {
                                                console.error('Error updating break time:', err)
                                              }
                                            }
                                          }}
                                          className={`w-16 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                            !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                          }`}
                                          placeholder="h"
                                          title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                        />
                                        <span className="text-gray-400 text-xs">hr</span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={59}
                                          value={(record.break_minutes || 0) % 60}
                                          disabled={!(user?.can_edit_time ?? true)}
                                          onChange={async (e) => {
                                            const mins = parseInt(e.target.value) || 0
                                            const hours = Math.floor((record.break_minutes || 0) / 60)
                                            const totalMinutes = hours * 60 + mins
                                            
                                            if (record.id && (user?.can_edit_time ?? true)) {
                                              try {
                                                const response = await fetch(`/api/attendance/records/${record.id}`, {
                                                  method: 'PATCH',
                                                  headers: { 'Content-Type': 'application/json' },
                                                  body: JSON.stringify({ break_minutes: totalMinutes })
                                                })
                                                if (response.ok) {
                                                  loadAttendanceRecords(periodStart, periodEnd)
                                                } else {
                                                  const errorData = await response.json()
                                                  alert(errorData.error || 'Failed to update break time')
                                                }
                                              } catch (err) {
                                                console.error('Error updating break time:', err)
                                              }
                                            }
                                          }}
                                          className={`w-16 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                            !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                          }`}
                                          placeholder="min"
                                          title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                        />
                                        <span className="text-gray-400 text-xs">min</span>
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      <div className="flex items-center gap-2">
                                        <input
                                          type="date"
                                          value={record.logout_time 
                                            ? new Date(record.logout_time).toISOString().slice(0, 10)
                                            : new Date(record.login_time).toISOString().slice(0, 10)
                                          }
                                          disabled={!(user?.can_edit_time ?? true)}
                                          onChange={async (e) => {
                                            const newDate = e.target.value
                                            if (record.id && newDate && (user?.can_edit_time ?? true)) {
                                              const currentTime = record.logout_time 
                                                ? new Date(record.logout_time).toTimeString().slice(0, 5)
                                                : '00:00'
                                              const [hours, minutes] = currentTime.split(':')
                                              const dateTime = new Date(`${newDate}T${hours}:${minutes}`)
                                              
                                              try {
                                                const response = await fetch(`/api/attendance/records/${record.id}`, {
                                                  method: 'PATCH',
                                                  headers: { 'Content-Type': 'application/json' },
                                                  body: JSON.stringify({ logout_time: dateTime.toISOString() })
                                                })
                                                if (response.ok) {
                                                  loadAttendanceRecords(periodStart, periodEnd)
                                                } else {
                                                  const errorData = await response.json()
                                                  alert(errorData.error || 'Failed to update logout time')
                                                }
                                              } catch (err) {
                                                console.error('Error updating logout date:', err)
                                              }
                                            }
                                          }}
                                          className={`w-32 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 text-sm ${
                                            !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                          }`}
                                          title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                        />
                                        <input
                                          type="time"
                                          step={60}
                                          value={clockOut || ''}
                                          disabled={!(user?.can_edit_time ?? true)}
                                          onChange={async (e) => {
                                            const newTime = e.target.value
                                            if (record.id && (user?.can_edit_time ?? true)) {
                                              let logoutTime: string | null = null
                                              if (newTime) {
                                                // Use the date from logout_time if it exists, otherwise use login_time's date
                                                const baseDate = record.logout_time 
                                                  ? new Date(record.logout_time)
                                                  : new Date(record.login_time)
                                                const [hours, minutes] = newTime.split(':')
                                                baseDate.setHours(parseInt(hours), parseInt(minutes), 0, 0)
                                                logoutTime = baseDate.toISOString()
                                              }
                                              
                                              try {
                                                const response = await fetch(`/api/attendance/records/${record.id}`, {
                                                  method: 'PATCH',
                                                  headers: { 'Content-Type': 'application/json' },
                                                  body: JSON.stringify({ logout_time: logoutTime })
                                                })
                                                if (response.ok) {
                                                  loadAttendanceRecords(periodStart, periodEnd)
                                                } else {
                                                  const errorData = await response.json()
                                                  alert(errorData.error || 'Failed to update logout time')
                                                }
                                              } catch (err) {
                                                console.error('Error updating logout time:', err)
                                              }
                                            }
                                          }}
                                          className={`flex-1 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                            !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                          }`}
                                          title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                        />
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 align-middle font-medium text-gray-900">
                                      {totalMinutes > 0
                                        ? formatMinutesAsHours(totalMinutes)
                                        : record.logout_time ? '—' : <span className="text-blue-600 text-xs">Active</span>}
                                    </td>
                                  </tr>
                                )
                              } else if (isEndDay) {
                                // On the end day, show a continuation row
                                rows.push(
                                  <tr
                                    key={`${isoDate}-${record.id || recordIndex}-end`}
                                    className="border-b border-gray-100 hover:bg-gray-50/60 bg-blue-50/30"
                                  >
                                    <td className="px-3 py-2 align-middle whitespace-nowrap">
                                      {day.toLocaleDateString(undefined, {
                                        weekday: 'short',
                                        month: 'short',
                                        day: 'numeric',
                                      })}
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      <span className="text-xs text-gray-500 italic">(continued from previous day)</span>
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      <span className="text-gray-500 text-xs">—</span>
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      <span className="text-gray-800">{clockOut}</span>
                                    </td>
                                    <td className="px-3 py-2 align-middle font-medium text-gray-900">
                                      <span className="text-xs text-gray-500">Session ended</span>
                                    </td>
                                  </tr>
                                )
                              }
                            })
                          } else {
                            // No database records, show manual entry row
                            const entry = manualEntries[isoDate] ?? {
                              date: isoDate,
                              clockIn: '',
                              breakHours: 0,
                              breakMinutes: 0,
                              clockOut: '',
                              clockOutDate: undefined,
                              totalMinutes: 0,
                            }
                            
                            rows.push(
                              <tr
                                key={isoDate}
                                className="border-b border-gray-100 hover:bg-gray-50/60"
                              >
                                <td className="px-3 py-2 align-middle whitespace-nowrap">
                                  {day.toLocaleDateString(undefined, {
                                    weekday: 'short',
                                    month: 'short',
                                    day: 'numeric',
                                  })}
                                </td>
                                <td className="px-3 py-2 align-middle">
                                  <input
                                    type="time"
                                    step={60}
                                    value={entry.clockIn}
                                    disabled={!(user?.can_edit_time ?? true)}
                                    onChange={(e) =>
                                      handleUpdateManualEntry(
                                        isoDate,
                                        'clockIn',
                                        e.target.value
                                      )
                                    }
                                    className={`w-full border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                      !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                    }`}
                                    title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                  />
                                </td>
                                <td className="px-3 py-2 align-middle">
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      value={entry.breakHours}
                                      disabled={!(user?.can_edit_time ?? true)}
                                      onChange={(e) =>
                                        handleUpdateManualEntry(
                                          isoDate,
                                          'breakHours',
                                          e.target.value
                                        )
                                      }
                                      className={`w-16 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                        !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                      }`}
                                      placeholder="h"
                                      title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                    />
                                    <span className="text-gray-400 text-xs">hr</span>
                                    <input
                                      type="number"
                                      min={0}
                                      value={entry.breakMinutes}
                                      disabled={!(user?.can_edit_time ?? true)}
                                      onChange={(e) =>
                                        handleUpdateManualEntry(
                                          isoDate,
                                          'breakMinutes',
                                          e.target.value
                                        )
                                      }
                                      className={`w-16 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                        !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                      }`}
                                      placeholder="min"
                                      title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                    />
                                    <span className="text-gray-400 text-xs">min</span>
                                  </div>
                                </td>
                                <td className="px-3 py-2 align-middle">
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="date"
                                      value={entry.clockOutDate || isoDate}
                                      disabled={!(user?.can_edit_time ?? true)}
                                      onChange={(e) =>
                                        handleUpdateManualEntry(
                                          isoDate,
                                          'clockOutDate',
                                          e.target.value
                                        )
                                      }
                                      className={`w-32 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 text-sm ${
                                        !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                      }`}
                                      title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                    />
                                    <input
                                      type="time"
                                      step={60}
                                      value={entry.clockOut}
                                      disabled={!(user?.can_edit_time ?? true)}
                                      onChange={(e) =>
                                        handleUpdateManualEntry(
                                          isoDate,
                                          'clockOut',
                                          e.target.value
                                        )
                                      }
                                      className={`flex-1 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                        !(user?.can_edit_time ?? true) ? 'bg-gray-100 cursor-not-allowed' : ''
                                      }`}
                                      title={!(user?.can_edit_time ?? true) ? 'You do not have permission to edit time records' : ''}
                                    />
                                  </div>
                                </td>
                                <td className="px-3 py-2 align-middle font-medium text-gray-900">
                                  {entry.totalMinutes > 0
                                    ? formatMinutesAsHours(entry.totalMinutes)
                                    : '—'}
                                </td>
                                <td className="px-3 py-2 align-middle text-right">
                                  <button
                                    onClick={() => saveManualEntryToDatabase(entry)}
                                    disabled={savingEntries[isoDate] || !entry.clockIn || !entry.clockOut || !(user?.can_edit_time ?? true)}
                                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                      savingEntries[isoDate]
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                        : entry.clockIn && entry.clockOut
                                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                                        : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                    }`}
                                    title={
                                      !(user?.can_edit_time ?? true)
                                        ? 'You do not have permission to edit time records'
                                        : !entry.clockIn || !entry.clockOut
                                        ? 'Please fill in clock in and clock out times'
                                        : 'Save this entry to the database'
                                    }
                                  >
                                    {savingEntries[isoDate] ? 'Saving...' : 'Save'}
                                  </button>
                                </td>
                              </tr>
                            )
                          }
                        })
                        
                        return rows
                      })()}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      {/* Profile & Settings Modal */}
      {showProfileModal && (
        <ProfileModal
          user={user}
          onClose={() => setShowProfileModal(false)}
        />
      )}
    </div>
  )
}

// Profile Modal Component
function ProfileModal({ user, onClose }: { user: User | null; onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('All fields are required')
      return
    }

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match')
      return
    }

    setLoading(true)

    try {
      const response = await fetch('/api/user/password', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || 'Failed to update password')
        setLoading(false)
        return
      }

      setSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')

      // Clear success message after 3 seconds
      setTimeout(() => {
        setSuccess(false)
      }, 3000)
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">Profile & Settings</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 focus:outline-none"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-4">
          <div className="mb-6">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-16 h-16 rounded-full bg-blue-600 text-white flex items-center justify-center text-2xl font-semibold">
                {user?.full_name?.charAt(0).toUpperCase() || user?.username?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{user?.full_name || user?.username}</h3>
                <p className="text-sm text-gray-500">{user?.username}</p>
              </div>
            </div>
          </div>

          <div className="border-t border-gray-200 pt-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Change Password</h3>
            
            {error && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            {success && (
              <div className="mb-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
                Password updated successfully!
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700 mb-1">
                  Current Password
                </label>
                <input
                  id="currentPassword"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
                  placeholder="Enter current password"
                />
              </div>

              <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700 mb-1">
                  New Password
                </label>
                <input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
                  placeholder="Enter new password (min. 6 characters)"
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
                  placeholder="Confirm new password"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {loading ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}


