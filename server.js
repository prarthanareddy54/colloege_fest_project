const path = require('node:path');
const express = require('express');
const dotenv = require('dotenv');
const { createClient } = require('@supabase/supabase-js');

dotenv.config();

const app = express();
const port = Number(process.env.PORT) || 5500;
const requiredFields = ['studentName', 'college', 'email', 'phone', 'course', 'event'];
const eventSlots = {
  'Hack the Loop': 80,
  'Frame of Mind': 40,
  'Rhythm & Riot': 120,
  'Logic Bomb': 60,
  'Poster Child': 40,
  'Campus After Dark': 200
};
const hasSupabaseConfig = Boolean(
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_ANON_KEY &&
  !process.env.SUPABASE_URL.includes('your-project') &&
  !process.env.SUPABASE_ANON_KEY.includes('your-supabase')
);
const supabase = hasSupabaseConfig
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY)
  : null;

app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname)));

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateRegistration(body) {
  const registration = Object.fromEntries(
    Object.entries(body).map(([key, value]) => [key, clean(value)])
  );
  const missing = requiredFields.filter(field => !registration[field]);
  if (missing.length) return { error: `Please complete: ${missing.join(', ')}.` };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registration.email)) return { error: 'Please enter a valid email address.' };
  if (!/^\d{10}$/.test(registration.phone)) return { error: 'Phone number must contain exactly 10 digits.' };
  return { registration };
}

app.get('/api/health', (request, response) => {
  response.json({ ok: true, databaseConfigured: hasSupabaseConfig });
});

app.get('/api/events', async (request, response) => {
  if (!supabase) return response.json(Object.entries(eventSlots).map(([event, slots]) => ({ event, registered: 0, slots })));
  try {
    const counts = await Promise.all(Object.entries(eventSlots).map(async ([event, slots]) => {
      const { count, error } = await supabase.from('registrations').select('id', { count: 'exact', head: true }).eq('event', event);
      if (error) throw error;
      return { event, registered: count || 0, slots };
    }));
    return response.json(counts);
  } catch (error) {
    console.error('Event counts failed:', error.message);
    return response.status(500).json({ error: 'Event counts are temporarily unavailable.' });
  }
});

app.post('/api/registrations', async (request, response) => {
  const validation = validateRegistration(request.body || {});
  if (validation.error) return response.status(400).json(validation);
  if (!supabase) {
    return response.status(503).json({ error: 'Registration service is not configured yet. Add Supabase credentials to .env.' });
  }

  const registration = validation.registration;
  try {
    const { error: insertError } = await supabase.from('registrations').insert({
      student_name: registration.studentName,
      college: registration.college,
      email: registration.email.toLowerCase(),
      phone: registration.phone,
      course: registration.course,
      event: registration.event,
      team: registration.team || null
    });
    if (insertError) {
      if (insertError.code === '23505') return response.status(409).json({ error: 'This email is already registered for that event.' });
      throw insertError;
    }
    return response.status(201).json({ message: 'You are on the list. Check your inbox for the next signal.' });
  } catch (error) {
    console.error('Registration failed:', error.message);
    return response.status(500).json({ error: 'We could not save your registration. Please try again.' });
  }
});

app.get('/api/vouchers', async (request, response) => {
  const email = clean(request.query.email).toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response.status(400).json({ error: 'Enter a valid registered email address.' });
  if (!supabase) return response.status(503).json({ error: 'Voucher service is not configured yet.' });
  try {
    const { data, error } = await supabase.from('registrations').select('student_name, college, email, event, created_at').eq('email', email);
    if (error) throw error;
    if (!data.length) return response.status(404).json({ error: 'No registration was found for that email.' });
    return response.json({ registrations: data });
  } catch (error) {
    console.error('Voucher lookup failed:', error.message);
    return response.status(500).json({ error: 'We could not fetch your voucher. Please try again.' });
  }
});

app.use((error, request, response, next) => {
  if (error instanceof SyntaxError && error.status === 400 && error.body) return response.status(400).json({ error: 'Please send valid form data.' });
  return next(error);
});

app.listen(port, () => console.log(`NEXUS fest running at http://localhost:${port}`));
