async function checkSupabase() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) {
        throw new Error('Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY in .env');
    }

    const response = await fetch(new URL('/auth/v1/settings', url), {
        headers: { apikey: key },
    });

    if (!response.ok) {
        throw new Error(`Supabase returned HTTP ${response.status}`);
    }

    console.log('Connected to Supabase!');
}

checkSupabase().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});