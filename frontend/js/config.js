(function () {
  var globalConfig = window.WEALTH_OS_CONFIG || {};
  var defaultSupabaseUrl = "https://sxprvxdvsaoywhafhuum.supabase.co";
  var defaultSupabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN4cHJ2eGR2c2FveXdoYWZodXVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE0MjYwNDEsImV4cCI6MjA5NzAwMjA0MX0.Q1tCiaFeKxmKG9LulEwhzlkdpMSy5XgPLk_nQBQfzUY";
  var runtimeSupabaseUrl = typeof window.WEALTH_OS_SUPABASE_URL === "string" ? window.WEALTH_OS_SUPABASE_URL : "";
  var runtimeSupabaseAnonKey = typeof window.WEALTH_OS_SUPABASE_ANON_KEY === "string" ? window.WEALTH_OS_SUPABASE_ANON_KEY : "";

  window.WEALTH_OS_CONFIG = {
    googleClientId: globalConfig.googleClientId || "44810461893-mj3jtm8a7a5r0f0rtdjv7r7i8tq4ek1g.apps.googleusercontent.com",
    supabaseUrl: typeof globalConfig.supabaseUrl === "string" && globalConfig.supabaseUrl
      ? globalConfig.supabaseUrl
      : (runtimeSupabaseUrl || defaultSupabaseUrl),
    supabaseAnonKey: typeof globalConfig.supabaseAnonKey === "string" && globalConfig.supabaseAnonKey
      ? globalConfig.supabaseAnonKey
      : (runtimeSupabaseAnonKey || defaultSupabaseAnonKey)
  };
})();
