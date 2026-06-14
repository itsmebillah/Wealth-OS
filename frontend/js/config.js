(function () {
  var globalConfig = window.WEALTH_OS_CONFIG || {};
  var runtimeSupabaseUrl = typeof window.WEALTH_OS_SUPABASE_URL === "string" ? window.WEALTH_OS_SUPABASE_URL : "";
  var runtimeSupabaseAnonKey = typeof window.WEALTH_OS_SUPABASE_ANON_KEY === "string" ? window.WEALTH_OS_SUPABASE_ANON_KEY : "";

  window.WEALTH_OS_CONFIG = {
    supabaseUrl: typeof globalConfig.supabaseUrl === "string" && globalConfig.supabaseUrl
      ? globalConfig.supabaseUrl
      : (runtimeSupabaseUrl || "https://sxprvxdvsaoywhafhuum.supabase.co"),
    supabaseAnonKey: typeof globalConfig.supabaseAnonKey === "string" && globalConfig.supabaseAnonKey
      ? globalConfig.supabaseAnonKey
      : runtimeSupabaseAnonKey
  };
})();
