import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://phnjegscruolgtyefwui.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBobmplZ3NjcnVvbGd0eWVmd3VpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY2MzYxNDQsImV4cCI6MjEwMjIxMjE0NH0.UsDvudAZ0Mg5-m7J4eK3uLSsJ3SXKYFLqDehvytPf1U'

if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
  console.error('Missing Supabase environment variables! Authentication will not work.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)