'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'

interface AttendanceRecord {
  id: number
  user_id: string
  login_time: string
  logout_time: string | null
  break_minutes: number | null
  break_start_time: string | null
}

export default function UserTimesheetPage() {
  const router = useRouter()
  const params = useParams()
  const userId = params.id as string

  const [user, setUser] = useState<any>(null)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [todayLoginTime, setTodayLoginTime] = useState<string | null>(null)
  const [biWeeklyStart, setBiWeeklyStart] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  )

  useEffect(() => {
    loadUserData()
    loadAttendanceRecords()
  }, [userId, biWeeklyStart])

  // Load bi-weekly anchor from API (source of truth)
  // This ensures admin sees the same period calculation as employees
  useEffect(() => {
    const loadBiWeeklyStart = async () => {
      try {
        // Always fetch from API to get the source of truth
        const response = await fetch('/api/admin/pay-period')
        if (response.ok) {
          const data = await response.json()
          const anchorIso = data.settings?.biweekly_start_date || new Date().toISOString().slice(0, 10)

          // Parse date in local timezone to avoid UTC conversion issues
          const [year, month, day] = anchorIso.split('-').map(Number)
          const anchor = new Date(year, month - 1, day)
          const today = new Date()

          anchor.setHours(0, 0, 0, 0)
          today.setHours(0, 0, 0, 0)

          // Calculate which 14-day period contains today (same logic as employee dashboard)
          const diffDays = Math.floor((today.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24))
          const periodOffset = Math.floor(diffDays / 14)

          anchor.setDate(anchor.getDate() + periodOffset * 14)
          // Format as YYYY-MM-DD in local timezone
          const formattedDate = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}-${String(anchor.getDate()).padStart(2, '0')}`
          setBiWeeklyStart(formattedDate)
        } else {
          // Fallback: try localStorage if API fails
          if (typeof window !== 'undefined') {
            const stored = window.localStorage.getItem('timelyx_biweekly_start')
            if (stored) {
              // Parse date in local timezone to avoid UTC conversion issues
              const [year, month, day] = stored.split('-').map(Number)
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
            } else {
              // Final fallback to today
              const today = new Date()
              today.setHours(0, 0, 0, 0)
              const formattedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
              setBiWeeklyStart(formattedDate)
            }
          }
        }
      } catch (err) {
        console.error('Error loading pay period settings:', err)
        // Fallback to today
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        const formattedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
        setBiWeeklyStart(formattedDate)
      }
    }

    loadBiWeeklyStart()
  }, [])

  const loadUserData = async () => {
    try {
      const response = await fetch(`/api/admin/users/${userId}`)
      if (!response.ok) {
        if (response.status === 403) {
          setError('Admin access required')
          return
        }
        throw new Error('Failed to load user data')
      }
      const data = await response.json()
      setUser(data.user)
    } catch (err: any) {
      setError(err.message || 'Failed to load user data')
    }
  }

  const loadAttendanceRecords = async () => {
    try {
      setLoading(true)
      const start = new Date(biWeeklyStart)
      const end = new Date(start)
      end.setDate(end.getDate() + 13) // 14 days total

      const startDate = start.toISOString()
      const endDate = new Date(end)
      endDate.setHours(23, 59, 59, 999)
      const endDateISO = endDate.toISOString()

      const response = await fetch(
        `/api/admin/users/${userId}/attendance?start_date=${startDate}&end_date=${endDateISO}`
      )

      if (!response.ok) {
        throw new Error('Failed to load attendance records')
      }

      const data = await response.json()
      setAttendanceRecords(data.records || [])
      
      // Get today's login time from records
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todayRecords = (data.records || []).filter((r: AttendanceRecord) => {
        const recordDate = new Date(r.login_time)
        recordDate.setHours(0, 0, 0, 0)
        return recordDate.getTime() === today.getTime()
      })
      
      if (todayRecords.length > 0) {
        // Get the most recent login time for today
        const latestRecord = todayRecords.sort((a: AttendanceRecord, b: AttendanceRecord) => 
          new Date(b.login_time).getTime() - new Date(a.login_time).getTime()
        )[0]
        setTodayLoginTime(latestRecord.login_time)
      } else {
        setTodayLoginTime(null)
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load attendance records')
    } finally {
      setLoading(false)
    }
  }

  const formatMinutesAsHours = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return `${hours}:${String(mins).padStart(2, '0')}`
  }

  const formatTime = (timeString: string) => {
    const date = new Date(timeString)
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
  }

  if (loading && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-gray-100">
        <div className="text-center">
          <div className="text-lg text-gray-600">Loading...</div>
        </div>
      </div>
    )
  }

  if (error && error.includes('Admin access required')) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-gray-100">
        <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Access Denied</h1>
          <p className="text-gray-600 mb-6">{error}</p>
          <button
            onClick={() => router.push('/admin')}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            Back to Admin
          </button>
        </div>
      </div>
    )
  }

  const [year, month, day] = biWeeklyStart.split('-').map(Number)
  const start = new Date(year, month - 1, day)
  const end = new Date(start)
  end.setDate(end.getDate() + 13)

  const startLabel = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const endLabel = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-gray-100">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Today's Login Time Display */}
        <div className="mb-6 bg-white rounded-xl shadow-sm border border-gray-200 p-8">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-xs uppercase tracking-wide text-gray-500 mb-3">
                TODAY&apos;S LOGIN TIME
              </p>
              {todayLoginTime ? (
                <p className="text-5xl font-bold text-blue-600">
                  {formatTime(todayLoginTime)}
                </p>
              ) : (
                <p className="text-3xl font-medium text-gray-400">
                  No login today
                </p>
              )}
            </div>
            <div className="text-right ml-8">
              <p className="text-sm font-medium text-gray-700 mb-2">summary</p>
              <div className="text-sm text-gray-600 space-y-1">
                <p>Attendance Records: {attendanceRecords.length}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <button
              onClick={() => router.push('/admin')}
              className="text-blue-600 hover:text-blue-800 mb-2 flex items-center gap-2"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back to Admin
            </button>
            <h1 className="text-2xl font-bold text-gray-900">
              Timesheet: {user?.full_name || 'User'}
            </h1>
            <p className="text-gray-500 text-sm">
              Viewing and editing timesheet for {user?.username || 'user'}
            </p>
            <p className="text-gray-500 text-sm mt-1">
              Period: {startLabel} - {endLabel}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              This is the same bi-weekly view the employee sees
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                const [year, month, day] = biWeeklyStart.split('-').map(Number)
                const newStart = new Date(year, month - 1, day)
                newStart.setDate(newStart.getDate() - 14)
                const formattedDate = `${newStart.getFullYear()}-${String(newStart.getMonth() + 1).padStart(2, '0')}-${String(newStart.getDate()).padStart(2, '0')}`
                setBiWeeklyStart(formattedDate)
              }}
              className="px-3 py-1 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              ← Previous Period
            </button>
            <button
              onClick={() => {
                const [year, month, day] = biWeeklyStart.split('-').map(Number)
                const newStart = new Date(year, month - 1, day)
                newStart.setDate(newStart.getDate() + 14)
                const formattedDate = `${newStart.getFullYear()}-${String(newStart.getMonth() + 1).padStart(2, '0')}-${String(newStart.getDate()).padStart(2, '0')}`
                setBiWeeklyStart(formattedDate)
              }}
              className="px-3 py-1 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Next Period →
            </button>
            <button
              onClick={() => {
                // Reset to current period
                const today = new Date()
                today.setHours(0, 0, 0, 0)
                // Fetch pay period settings and recalculate
                fetch('/api/admin/pay-period')
                  .then(res => res.json())
                  .then(data => {
                    const anchorIso = data.settings?.biweekly_start_date || new Date().toISOString().slice(0, 10)
                    // Parse date in local timezone to avoid UTC conversion issues
                    const [year, month, day] = anchorIso.split('-').map(Number)
                    const anchor = new Date(year, month - 1, day)
                    anchor.setHours(0, 0, 0, 0)
                    const diffDays = Math.floor((today.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24))
                    const periodOffset = Math.floor(diffDays / 14)
                    anchor.setDate(anchor.getDate() + periodOffset * 14)
                    // Format as YYYY-MM-DD in local timezone
                    const formattedDate = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}-${String(anchor.getDate()).padStart(2, '0')}`
                    setBiWeeklyStart(formattedDate)
                  })
                  .catch(() => {
                    const formattedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
                    setBiWeeklyStart(formattedDate)
                  })
              }}
              className="px-3 py-1 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Current Period
            </button>
          </div>
        </div>

        {error && !error.includes('Admin access required') && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
            {error}
          </div>
        )}

        {/* Timesheet Table */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50 text-left border-b border-gray-200">
                  <th className="px-4 py-3 font-medium text-gray-600">Date</th>
                  <th className="px-4 py-3 font-medium text-gray-600">Clock In</th>
                  <th className="px-4 py-3 font-medium text-gray-600">Break (mins)</th>
                  <th className="px-4 py-3 font-medium text-gray-600">Clock Out</th>
                  <th className="px-4 py-3 font-medium text-gray-600">Total Worked</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                      Loading records...
                    </td>
                  </tr>
                ) : attendanceRecords.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                      No attendance records found for this period.
                    </td>
                  </tr>
                ) : (
                  Array.from({ length: 14 }).map((_, index) => {
                    const day = new Date(start)
                    day.setDate(start.getDate() + index)
                    const isoDate = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`

                    const dayRecords = attendanceRecords.filter((r: AttendanceRecord) => {
                      const loginDate = new Date(r.login_time).toISOString().slice(0, 10)
                      const logoutDate = r.logout_time ? new Date(r.logout_time).toISOString().slice(0, 10) : null
                      return loginDate === isoDate || logoutDate === isoDate
                    })

                    const sortedRecords = [...dayRecords].sort(
                      (a, b) => new Date(a.login_time).getTime() - new Date(b.login_time).getTime()
                    )

                    if (sortedRecords.length === 0) {
                      return (
                        <tr key={isoDate} className="border-b border-gray-100">
                          <td className="px-4 py-3 align-middle whitespace-nowrap">
                            {day.toLocaleDateString(undefined, {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </td>
                          <td colSpan={4} className="px-4 py-3 align-middle text-gray-400 text-center">
                            No records
                          </td>
                        </tr>
                      )
                    }

                    return sortedRecords.map((record, recordIndex) => {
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
                        ? Math.floor(
                            (new Date(record.logout_time).getTime() - new Date(record.login_time).getTime()) /
                              60000
                          ) - (record.break_minutes || 0)
                        : 0

                      return (
                        <tr key={`${isoDate}-${record.id || recordIndex}`} className="border-b border-gray-100 hover:bg-gray-50/60">
                          <td className="px-4 py-3 align-middle whitespace-nowrap">
                            {recordIndex === 0 &&
                              day.toLocaleDateString(undefined, {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })}
                            {recordIndex > 0 && <span className="text-xs text-gray-400 italic">(continued)</span>}
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="time"
                              step={60}
                              value={clockIn}
                              onChange={async (e) => {
                                const newTime = e.target.value
                                if (newTime && record.id) {
                                  const loginDate = new Date(record.login_time)
                                  const [hours, minutes] = newTime.split(':')
                                  loginDate.setHours(parseInt(hours), parseInt(minutes), 0, 0)

                                  try {
                                    const response = await fetch(`/api/admin/users/${userId}/attendance/${record.id}`, {
                                      method: 'PATCH',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({ login_time: loginDate.toISOString() }),
                                    })
                                    if (response.ok) {
                                      loadAttendanceRecords()
                                    } else {
                                      const errorData = await response.json()
                                      alert(errorData.error || 'Failed to update login time')
                                    }
                                  } catch (err) {
                                    console.error('Error updating login time:', err)
                                  }
                                }
                              }}
                              className="w-full border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={Math.floor((record.break_minutes || 0) / 60)}
                                onChange={async (e) => {
                                  const hours = parseInt(e.target.value) || 0
                                  const minutes = (record.break_minutes || 0) % 60
                                  const totalMinutes = hours * 60 + minutes

                                  if (record.id) {
                                    try {
                                      const response = await fetch(`/api/admin/users/${userId}/attendance/${record.id}`, {
                                        method: 'PATCH',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ break_minutes: totalMinutes }),
                                      })
                                      if (response.ok) {
                                        loadAttendanceRecords()
                                      } else {
                                        const errorData = await response.json()
                                        alert(errorData.error || 'Failed to update break time')
                                      }
                                    } catch (err) {
                                      console.error('Error updating break time:', err)
                                    }
                                  }
                                }}
                                className="w-16 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                placeholder="h"
                              />
                              <span className="text-gray-400 text-xs">hr</span>
                              <input
                                type="number"
                                min={0}
                                max={59}
                                value={(record.break_minutes || 0) % 60}
                                onChange={async (e) => {
                                  const mins = parseInt(e.target.value) || 0
                                  const hours = Math.floor((record.break_minutes || 0) / 60)
                                  const totalMinutes = hours * 60 + mins

                                  if (record.id) {
                                    try {
                                      const response = await fetch(`/api/admin/users/${userId}/attendance/${record.id}`, {
                                        method: 'PATCH',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ break_minutes: totalMinutes }),
                                      })
                                      if (response.ok) {
                                        loadAttendanceRecords()
                                      } else {
                                        const errorData = await response.json()
                                        alert(errorData.error || 'Failed to update break time')
                                      }
                                    } catch (err) {
                                      console.error('Error updating break time:', err)
                                    }
                                  }
                                }}
                                className="w-16 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                placeholder="min"
                              />
                              <span className="text-gray-400 text-xs">min</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="flex items-center gap-2">
                              <input
                                type="date"
                                value={
                                  record.logout_time
                                    ? new Date(record.logout_time).toISOString().slice(0, 10)
                                    : new Date(record.login_time).toISOString().slice(0, 10)
                                }
                                onChange={async (e) => {
                                  const newDate = e.target.value
                                  if (record.id && newDate) {
                                    const currentTime = record.logout_time
                                      ? new Date(record.logout_time).toTimeString().slice(0, 5)
                                      : '00:00'
                                    const [hours, minutes] = currentTime.split(':')
                                    const dateTime = new Date(`${newDate}T${hours}:${minutes}`)

                                    try {
                                      const response = await fetch(`/api/admin/users/${userId}/attendance/${record.id}`, {
                                        method: 'PATCH',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ logout_time: dateTime.toISOString() }),
                                      })
                                      if (response.ok) {
                                        loadAttendanceRecords()
                                      } else {
                                        const errorData = await response.json()
                                        alert(errorData.error || 'Failed to update logout time')
                                      }
                                    } catch (err) {
                                      console.error('Error updating logout date:', err)
                                    }
                                  }
                                }}
                                className="w-32 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 text-sm"
                              />
                              <input
                                type="time"
                                step={60}
                                value={clockOut || ''}
                                onChange={async (e) => {
                                  const newTime = e.target.value
                                  if (record.id) {
                                    let logoutTime: string | null = null
                                    if (newTime) {
                                      const baseDate = record.logout_time
                                        ? new Date(record.logout_time)
                                        : new Date(record.login_time)
                                      const [hours, minutes] = newTime.split(':')
                                      baseDate.setHours(parseInt(hours), parseInt(minutes), 0, 0)
                                      logoutTime = baseDate.toISOString()
                                    }

                                    try {
                                      const response = await fetch(`/api/admin/users/${userId}/attendance/${record.id}`, {
                                        method: 'PATCH',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ logout_time: logoutTime }),
                                      })
                                      if (response.ok) {
                                        loadAttendanceRecords()
                                      } else {
                                        const errorData = await response.json()
                                        alert(errorData.error || 'Failed to update logout time')
                                      }
                                    } catch (err) {
                                      console.error('Error updating logout time:', err)
                                    }
                                  }
                                }}
                                className="flex-1 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle font-medium text-gray-900">
                            {totalMinutes > 0
                              ? formatMinutesAsHours(totalMinutes)
                              : record.logout_time
                              ? '—'
                              : <span className="text-blue-600 text-xs">Active</span>}
                          </td>
                        </tr>
                      )
                    })
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

