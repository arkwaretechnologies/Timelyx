'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

interface User {
  id: string
  username: string
  full_name: string
  role_id: number | null
  is_active: boolean
  can_edit_time?: boolean
  created_at: string
  roles?: {
    id: number
    name: string
    description: string | null
  }
}

interface Role {
  id: number
  name: string
  description: string | null
}

type AdminView = 'users' | 'teams' | 'shifts' | 'payperiod' | 'monitoring'

export default function AdminPage() {
  const router = useRouter()
  const [users, setUsers] = useState<User[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<AdminView>('users')

  // Form state for adding new user
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [selectedRoleId, setSelectedRoleId] = useState<number | ''>('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      setLoading(true)
      setError(null)

      // Load users and roles in parallel
      const [usersRes, rolesRes] = await Promise.all([
        fetch('/api/admin/users'),
        fetch('/api/admin/roles'),
      ])

      if (!usersRes.ok) {
        if (usersRes.status === 403) {
          setError('Admin access required. You do not have permission to access this page.')
          return
        }
        const errorData = await usersRes.json()
        throw new Error(errorData.error || 'Failed to load users')
      }

      if (!rolesRes.ok) {
        throw new Error('Failed to load roles')
      }

      const usersData = await usersRes.json()
      const rolesData = await rolesRes.json()

      setUsers(usersData.users || [])
      setRoles(rolesData.roles || [])

      // Set default role to first employee role if available
      if (rolesData.roles && rolesData.roles.length > 0) {
        const employeeRole = rolesData.roles.find((r: Role) => r.name === 'employee')
        if (employeeRole) {
          setSelectedRoleId(employeeRole.id)
        } else {
          setSelectedRoleId(rolesData.roles[0].id)
        }
      }
    } catch (err: any) {
      console.error('Error loading data:', err)
      setError(err.message || 'Failed to load data')
    } finally {
      setLoading(false)
    }
  }

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !fullName.trim() || !password.trim() || !selectedRoleId) {
      setError('Please fill in all fields')
      return
    }

    try {
      setSubmitting(true)
      setError(null)

      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
      username: username.trim(),
          full_name: fullName.trim(),
          password: password,
          role_id: selectedRoleId,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to create user')
      }

      const data = await response.json()
      setUsers([data.user, ...users])
      
      // Reset form
    setUsername('')
      setFullName('')
    setPassword('')
      setSelectedRoleId(roles.find(r => r.name === 'employee')?.id || roles[0]?.id || '')
    } catch (err: any) {
      console.error('Error creating user:', err)
      setError(err.message || 'Failed to create user')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user?')) {
      return
    }

    try {
      const response = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to delete user')
      }

      setUsers(users.filter(u => u.id !== userId))
    } catch (err: any) {
      console.error('Error deleting user:', err)
      setError(err.message || 'Failed to delete user')
    }
  }

  const handleToggleActive = async (user: User) => {
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          is_active: !user.is_active,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update user')
      }

      const data = await response.json()
      setUsers(users.map(u => u.id === user.id ? data.user : u))
    } catch (err: any) {
      console.error('Error updating user:', err)
      setError(err.message || 'Failed to update user')
    }
  }

  const handleToggleCanEditTime = async (user: User) => {
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          can_edit_time: !(user.can_edit_time ?? true),
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update user')
      }

      const data = await response.json()
      setUsers(users.map(u => u.id === user.id ? data.user : u))
    } catch (err: any) {
      console.error('Error updating user:', err)
      setError(err.message || 'Failed to update user')
    }
  }

  if (loading) {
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
            onClick={() => router.push('/dashboard')}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-gray-100 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-white/80 backdrop-blur border-r border-gray-200 flex flex-col">
        <div className="px-6 py-6 border-b border-gray-200">
          <h1 className="text-2xl font-bold text-gray-900">Timelyx Admin</h1>
          <p className="text-sm text-gray-500 mt-1">Manage users &amp; settings</p>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-2 text-sm">
          <button
            onClick={() => setActiveView('users')}
            className={`w-full text-left rounded-lg px-3 py-2 font-medium ${
              activeView === 'users'
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            Users
          </button>
          <button
            onClick={() => setActiveView('teams')}
            className={`w-full text-left rounded-lg px-3 py-2 font-medium ${
              activeView === 'teams'
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            Teams
          </button>
          <button
            onClick={() => setActiveView('shifts')}
            className={`w-full text-left rounded-lg px-3 py-2 font-medium ${
              activeView === 'shifts'
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            Shifts
          </button>
          <button
            onClick={() => setActiveView('payperiod')}
            className={`w-full text-left rounded-lg px-3 py-2 font-medium ${
              activeView === 'payperiod'
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            Pay period
          </button>
          <button
            onClick={() => setActiveView('monitoring')}
            className={`w-full text-left rounded-lg px-3 py-2 font-medium ${
              activeView === 'monitoring'
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            Monitoring
          </button>
        </nav>
        <div className="px-6 py-4 border-t border-gray-200">
          <button
            onClick={() => router.push('/dashboard')}
            className="text-sm text-gray-600 hover:text-gray-900"
          >
            ← Back to Dashboard
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 px-6 py-10 overflow-auto">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* Header */}
          <header className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Admin Dashboard</h2>
              <p className="text-gray-500">Manage users and system settings</p>
            </div>
          </header>

          {error && !error.includes('Admin access required') && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {/* Users section */}
          {activeView === 'users' && (
            <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">Users</h3>
              </div>

              <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
                <div>
                  <label className="block text-gray-600 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="John Doe"
                    required
                  />
                </div>
                <div>
                  <label className="block text-gray-600 mb-1">Username</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="johndoe"
                    required
                  />
                </div>
                <div>
                  <label className="block text-gray-600 mb-1">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="••••••••"
                    required
                  />
                </div>
                <div>
                  <label className="block text-gray-600 mb-1">Role</label>
                  <select
                    value={selectedRoleId}
                    onChange={(e) => setSelectedRoleId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="">Select role</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    {submitting ? 'Adding...' : 'Add User'}
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto text-sm">
                <table className="min-w-full border-collapse">
                  <thead>
                    <tr className="bg-gray-50 text-left border-b border-gray-200">
                      <th className="px-3 py-2 font-medium text-gray-600">Name</th>
                      <th className="px-3 py-2 font-medium text-gray-600">Username</th>
                      <th className="px-3 py-2 font-medium text-gray-600">Role</th>
                      <th className="px-3 py-2 font-medium text-gray-600">Status</th>
                      <th className="px-3 py-2 font-medium text-gray-600">Can Edit Time</th>
                      <th className="px-3 py-2 font-medium text-gray-600">Created</th>
                      <th className="px-3 py-2 font-medium text-gray-600 text-right">Actions</th>
                      <th className="px-3 py-2 font-medium text-gray-600 text-center">View</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-3 py-4 text-center text-gray-500">
                          No users yet. Add your first user above.
                        </td>
                      </tr>
                    ) : (
                      users.map((user) => (
                        <tr
                          key={user.id}
                          className="border-b border-gray-100 hover:bg-gray-50/60"
                        >
                          <td className="px-3 py-2 align-middle font-medium text-gray-900">
                            {user.full_name}
                          </td>
                          <td className="px-3 py-2 align-middle text-gray-700">
                            {user.username}
                          </td>
                          <td className="px-3 py-2 align-middle text-gray-700">
                            <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs">
                              {user.roles?.name || 'No role'}
                            </span>
                          </td>
                          <td className="px-3 py-2 align-middle">
                            <button
                              onClick={() => handleToggleActive(user)}
                              className={`px-2 py-1 rounded text-xs ${
                                user.is_active
                                  ? 'bg-green-50 text-green-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {user.is_active ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="px-3 py-2 align-middle">
                            <button
                              onClick={() => handleToggleCanEditTime(user)}
                              className={`px-2 py-1 rounded text-xs ${
                                (user.can_edit_time ?? true)
                                  ? 'bg-green-50 text-green-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                              title={(user.can_edit_time ?? true) ? 'Click to disable time editing' : 'Click to enable time editing'}
                            >
                              {(user.can_edit_time ?? true) ? 'Yes' : 'No'}
                            </button>
                          </td>
                          <td className="px-3 py-2 align-middle text-gray-700 text-xs">
                            {new Date(user.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-2 align-middle text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(user.id)}
                              className="text-xs text-red-600 hover:text-red-800"
                            >
                              Delete
                            </button>
                          </td>
                          <td className="px-3 py-2 align-middle text-center">
                            <button
                              type="button"
                              onClick={() => router.push(`/admin/users/${user.id}/timesheet`)}
                              className="text-blue-600 hover:text-blue-800 p-1 rounded hover:bg-blue-50"
                              title="View and edit user's timesheet"
                            >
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
                                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                />
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                                />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Teams section */}
          {activeView === 'teams' && <TeamsSection users={users} />}

          {/* Shifts section */}
          {activeView === 'shifts' && <ShiftsSection />}

          {/* Pay Period section */}
          {activeView === 'payperiod' && <PayPeriodSection />}

          {/* Monitoring section */}
          {activeView === 'monitoring' && <MonitoringSection />}
        </div>
      </main>
    </div>
  )
}

// Teams Section Component
function TeamsSection({ users }: { users: User[] }) {
  const [teams, setTeams] = useState<any[]>([])
  const [shifts, setShifts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [teamName, setTeamName] = useState('')
  const [selectedShiftId, setSelectedShiftId] = useState<number | ''>('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    loadTeams()
    loadShifts()
  }, [])

  const loadTeams = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/admin/teams')
      if (!res.ok) throw new Error('Failed to load teams')
      const data = await res.json()
      setTeams(data.teams || [])
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const loadShifts = async () => {
    try {
      const res = await fetch('/api/admin/shifts')
      if (res.ok) {
        const data = await res.json()
        setShifts(data.shifts || [])
      }
    } catch (err) {
      console.error('Error loading shifts:', err)
    }
  }

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!teamName.trim()) return

    try {
      setSubmitting(true)
      const res = await fetch('/api/admin/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: teamName.trim(),
          shift_id: selectedShiftId || null,
        }),
      })

      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(errorData.error || 'Failed to create team')
      }

      const data = await res.json()
      setTeams([data.team, ...teams])
      setTeamName('')
      setSelectedShiftId('')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteTeam = async (id: number) => {
    if (!confirm('Are you sure you want to delete this team?')) return

    try {
      const res = await fetch(`/api/admin/teams/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed to delete team')
      setTeams(teams.filter(t => t.id !== id))
    } catch (err: any) {
      setError(err.message)
    }
  }

  if (loading) {
    return (
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="text-center text-gray-500">Loading teams...</div>
      </section>
    )
  }

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Teams</h3>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleAddTeam} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm items-end">
        <div className="sm:col-span-2">
          <label className="block text-gray-600 mb-1">Team Name</label>
          <input
            type="text"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. Front Desk"
            required
          />
        </div>
        <div className="sm:col-span-1 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Adding...' : 'Add Team'}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto text-sm">
        <table className="min-w-full border-collapse">
          <thead>
            <tr className="bg-gray-50 text-left border-b border-gray-200">
              <th className="px-3 py-2 font-medium text-gray-600">Team</th>
              <th className="px-3 py-2 font-medium text-gray-600">Members</th>
              <th className="px-3 py-2 font-medium text-gray-600">Shift</th>
              <th className="px-3 py-2 font-medium text-gray-600 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {teams.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-4 text-center text-gray-500">
                  No teams yet. Create your first team above.
                </td>
              </tr>
            ) : (
              teams.map((team) => (
                <tr key={team.id} className="border-b border-gray-100 hover:bg-gray-50/60">
                  <td className="px-3 py-2 align-middle font-medium text-gray-900">{team.name}</td>
                  <td className="px-3 py-2 align-middle text-gray-700">{team.member_count || 0}</td>
                  <td className="px-3 py-2 align-middle text-gray-700">
                    {team.shifts ? `${team.shifts.name} (${team.shifts.start_time}–${team.shifts.end_time})` : 'No shift'}
                  </td>
                  <td className="px-3 py-2 align-middle text-right">
                    <button
                      onClick={() => handleDeleteTeam(team.id)}
                      className="text-xs text-red-600 hover:text-red-800"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// Shifts Section Component
function ShiftsSection() {
  const [shifts, setShifts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [shiftName, setShiftName] = useState('')
  const [shiftStart, setShiftStart] = useState('09:00')
  const [shiftEnd, setShiftEnd] = useState('17:00')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    loadShifts()
  }, [])

  const loadShifts = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/admin/shifts')
      if (!res.ok) throw new Error('Failed to load shifts')
      const data = await res.json()
      setShifts(data.shifts || [])
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleAddShift = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!shiftName.trim() || !shiftStart || !shiftEnd) return

    try {
      setSubmitting(true)
      const res = await fetch('/api/admin/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: shiftName.trim(),
          start_time: shiftStart,
          end_time: shiftEnd,
        }),
      })

      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(errorData.error || 'Failed to create shift')
      }

      const data = await res.json()
      setShifts([data.shift, ...shifts])
      setShiftName('')
      setShiftStart('09:00')
      setShiftEnd('17:00')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteShift = async (id: number) => {
    if (!confirm('Are you sure you want to delete this shift?')) return

    try {
      const res = await fetch(`/api/admin/shifts/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed to delete shift')
      setShifts(shifts.filter(s => s.id !== id))
    } catch (err: any) {
      setError(err.message)
    }
  }

  if (loading) {
    return (
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="text-center text-gray-500">Loading shifts...</div>
      </section>
    )
  }

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Shifts</h3>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleAddShift} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm items-end">
        <div className="sm:col-span-2">
          <label className="block text-gray-600 mb-1">Shift Name</label>
          <input
            type="text"
            value={shiftName}
            onChange={(e) => setShiftName(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. Morning Shift"
            required
          />
        </div>
        <div>
          <label className="block text-gray-600 mb-1">Start Time</label>
          <input
            type="time"
            value={shiftStart}
            onChange={(e) => setShiftStart(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-gray-600 mb-1">End Time</label>
          <input
            type="time"
            value={shiftEnd}
            onChange={(e) => setShiftEnd(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>
        <div className="sm:col-span-4 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Adding...' : 'Add Shift'}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto text-sm">
        <table className="min-w-full border-collapse">
          <thead>
            <tr className="bg-gray-50 text-left border-b border-gray-200">
              <th className="px-3 py-2 font-medium text-gray-600">Name</th>
              <th className="px-3 py-2 font-medium text-gray-600">Start</th>
              <th className="px-3 py-2 font-medium text-gray-600">End</th>
              <th className="px-3 py-2 font-medium text-gray-600 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shifts.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-4 text-center text-gray-500">
                  No shifts yet. Create your first shift above.
                </td>
              </tr>
            ) : (
              shifts.map((shift) => (
                <tr key={shift.id} className="border-b border-gray-100 hover:bg-gray-50/60">
                  <td className="px-3 py-2 align-middle font-medium text-gray-900">{shift.name}</td>
                  <td className="px-3 py-2 align-middle text-gray-700">{shift.start_time}</td>
                  <td className="px-3 py-2 align-middle text-gray-700">{shift.end_time}</td>
                  <td className="px-3 py-2 align-middle text-right">
                    <button
                      onClick={() => handleDeleteShift(shift.id)}
                      className="text-xs text-red-600 hover:text-red-800"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// Pay Period Section Component
function PayPeriodSection() {
  const [biweeklyStart, setBiweeklyStart] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    loadPayPeriod()
  }, [])

  const loadPayPeriod = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/admin/pay-period')
      if (!res.ok) throw new Error('Failed to load pay period settings')
      const data = await res.json()
      setBiweeklyStart(data.settings?.biweekly_start_date || new Date().toISOString().split('T')[0])
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    if (!biweeklyStart) return

    try {
      setSaving(true)
      const res = await fetch('/api/admin/pay-period', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ biweekly_start_date: biweeklyStart }),
      })

      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(errorData.error || 'Failed to save pay period settings')
      }

      // Sync localStorage so employee dashboard sees the same value
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('timelyx_biweekly_start', biweeklyStart)
      }

      setError(null)
      alert('Pay period settings saved successfully!')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="text-center text-gray-500">Loading pay period settings...</div>
      </section>
    )
  }

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Bi-weekly Pay Period Start</h3>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm items-end">
        <div className="sm:col-span-2">
          <label className="block text-gray-600 mb-1">First day of your bi-weekly period</label>
          <input
            type="date"
            value={biweeklyStart}
            onChange={(e) => setBiweeklyStart(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-gray-500 mt-1">
            The employee timesheet view will use this as the anchor date and always show 14-day ranges based on it.
          </p>
        </div>
        <div className="sm:col-span-1 flex sm:justify-end">
          <button
            onClick={handleSave}
            disabled={saving || !biweeklyStart}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Pay Period Start'}
          </button>
        </div>
      </div>
    </section>
  )
}

// Monitoring Section Component
function MonitoringSection() {
  const [employees, setEmployees] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentDate, setCurrentDate] = useState<string>('')

  useEffect(() => {
    loadMonitoringData()
    // Auto-refresh every 30 seconds
    const interval = setInterval(loadMonitoringData, 30000)
    return () => clearInterval(interval)
  }, [])

  const loadMonitoringData = async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch('/api/admin/monitoring')
      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(errorData.error || 'Failed to load monitoring data')
      }
      const data = await res.json()
      setEmployees(data.employees || [])
      setCurrentDate(data.date || new Date().toISOString().split('T')[0])
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Working':
        return 'bg-green-50 text-green-700 border-green-200'
      case 'On Break':
        return 'bg-yellow-50 text-yellow-700 border-yellow-200'
      case 'Clocked Out':
        return 'bg-gray-50 text-gray-700 border-gray-200'
      default:
        return 'bg-gray-50 text-gray-700 border-gray-200'
    }
  }

  const formatTime = (timeString: string | null) => {
    if (!timeString) return 'N/A'
    const date = new Date(timeString)
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
  }

  const getTimeElapsed = (loginTime: string | null) => {
    if (!loginTime) return null
    const login = new Date(loginTime)
    const now = new Date()
    const diffMs = now.getTime() - login.getTime()
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60))
    return `${diffHours}h ${diffMinutes}m`
  }

  if (loading && employees.length === 0) {
    return (
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="text-center text-gray-500">Loading employee statuses...</div>
      </section>
    )
  }

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Employee Monitoring</h3>
          <p className="text-sm text-gray-500 mt-1">
            Current status for {currentDate ? new Date(currentDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'today'}
          </p>
        </div>
        <button
          onClick={loadMonitoringData}
          disabled={loading}
          className="text-sm text-blue-600 hover:text-blue-800 disabled:opacity-50"
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr className="bg-gray-50 text-left border-b border-gray-200">
              <th className="px-4 py-3 font-medium text-gray-600">Employee</th>
              <th className="px-4 py-3 font-medium text-gray-600">Role</th>
              <th className="px-4 py-3 font-medium text-gray-600">Status</th>
              <th className="px-4 py-3 font-medium text-gray-600">Clock In</th>
              <th className="px-4 py-3 font-medium text-gray-600">Time Elapsed</th>
              <th className="px-4 py-3 font-medium text-gray-600">Clock Out</th>
            </tr>
          </thead>
          <tbody>
            {employees.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No employees found.
                </td>
              </tr>
            ) : (
              employees.map((employee) => (
                <tr
                  key={employee.user.id}
                  className="border-b border-gray-100 hover:bg-gray-50/60"
                >
                  <td className="px-4 py-3 align-middle">
                    <div className="font-medium text-gray-900">{employee.user.full_name}</div>
                    <div className="text-xs text-gray-500">{employee.user.username}</div>
                  </td>
                  <td className="px-4 py-3 align-middle text-gray-700">
                    <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs">
                      {employee.user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(employee.status)}`}>
                      {employee.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle text-gray-700">
                    {formatTime(employee.login_time)}
                  </td>
                  <td className="px-4 py-3 align-middle text-gray-700">
                    {employee.status === 'Working' && employee.login_time ? (
                      <span className="font-medium">{getTimeElapsed(employee.login_time)}</span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-middle text-gray-700">
                    {formatTime(employee.logout_time)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
