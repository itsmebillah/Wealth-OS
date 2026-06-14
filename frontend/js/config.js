(function () {
  var globalConfig = window.WEALTH_OS_CONFIG || {};
  var legacyApiBase = typeof window.WEALTH_OS_API_BASE === "string" ? window.WEALTH_OS_API_BASE : "";

  window.WEALTH_OS_CONFIG = {
    apiBase: typeof globalConfig.apiBase === "string" && globalConfig.apiBase
      ? globalConfig.apiBase
      : (legacyApiBase || "https://script.google.com/macros/s/AKfycbwCu7w0JOadOcu0ggRopHfTBkIktI65wrwJmtdGA0tfaSRZ_D4aLke4s2DNS54BYFGC/exec")
  };
})();
