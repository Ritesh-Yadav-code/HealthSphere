const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://phnjegscruolgtyefwui.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBobmplZ3NjcnVvbGd0eWVmd3VpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY2MzYxNDQsImV4cCI6MjEwMjIxMjE0NH0.UsDvudAZ0Mg5-m7J4eK3uLSsJ3SXKYFLqDehvytPf1U';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function check() {
  try {
    const { data: docs, error: docErr } = await supabase.from('doctors').select('*');
    console.log('Doctors count:', docs ? docs.length : 'none', 'Error:', docErr);
    if (docs && docs.length > 0) {
      console.log('Sample doctor:', docs.slice(0, 2));
    }

    const { data: appts, error: apptErr } = await supabase.from('appointments').select('*').limit(2);
    console.log('Appointments query result:', appts ? appts.length : 'none', 'Error:', apptErr);
  } catch (e) {
    console.error('Check error:', e);
  }
}

check();
