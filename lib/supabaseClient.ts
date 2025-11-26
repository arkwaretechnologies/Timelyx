import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const useSupabase = process.env.NEXT_PUBLIC_USE_SUPABASE === 'true'

// When Supabase isn't configured, fall back to a minimal mock client so the UI can run.
// This is only meant for local development without a real backend.
function createMockSupabaseClient() {
  const mockUser = { id: 'mock-user-id', email: 'mock@example.com' }

  return {
    auth: {
      async signInWithPassword(_: any) {
        return { data: { user: mockUser }, error: null }
      },
      async getUser() {
        return { data: { user: mockUser }, error: null }
      },
      async signOut() {
        return { error: null }
      },
    },
    from() {
      // Basic query builder stub that ignores inputs and returns "successful" results.
      // This mock supports chaining multiple .eq() calls
      const createChainable = (): any => ({
        eq: () => createChainable(),
        is: () => createChainable(),
        gte: () => createChainable(),
        order: () => createChainable(),
        limit: () => createChainable(),
        single: async () => ({ data: null, error: null }),
        select: async () => ({ data: null, error: null }),
      })

      return {
        insert: () => ({
          select: () => ({
            single: async () => ({ data: null, error: null }),
          }),
        }),
        update: () => ({
          eq: () => ({
            select: () => ({
              single: async () => ({ data: null, error: null }),
            }),
          }),
        }),
        select: () => createChainable(),
      }
    },
  } as any
}

export const supabase = useSupabase && supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createMockSupabaseClient()

