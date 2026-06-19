(function () {
  var recoveryReady = false;

  function showError(message) {
    var error = document.getElementById("reset-password-error");
    var success = document.getElementById("reset-password-success");
    if (success) success.style.display = "none";
    if (error) {
      error.textContent = message;
      error.style.display = "block";
    }
  }

  function showSuccess(message) {
    var error = document.getElementById("reset-password-error");
    var success = document.getElementById("reset-password-success");
    if (error) error.style.display = "none";
    if (success) {
      success.textContent = message;
      success.style.display = "block";
    }
  }

  function setButtonState(isBusy, busyLabel) {
    var btn = document.getElementById("btn-update-password");
    if (!btn) return;
    btn.disabled = isBusy || !recoveryReady;
    btn.innerHTML = isBusy ? '<span class="spinner"></span>' + (busyLabel || "Updating password...") : "Update Password";
  }

  function validatePassword(password, confirmPassword) {
    if (!password || password.length < 8) {
      return "Password must be at least 8 characters";
    }
    if (password !== confirmPassword) {
      return "Passwords do not match";
    }
    return "";
  }

  function goToLogin(event) {
    if (event) event.preventDefault();
    window.location.href = "index.html";
  }

  async function verifyRecoverySession() {
    setButtonState(true, "Checking reset link...");
    try {
      var session = await window.wealthSupabase.getSession();
      if (session) {
        recoveryReady = true;
        setButtonState(false);
        return;
      }
    } catch (error) {
      // Supabase may still be exchanging the recovery URL; wait for auth state below.
    }

    var settled = false;
    var subscription = null;
    var timeout = window.setTimeout(function () {
      if (settled) return;
      settled = true;
      if (subscription && subscription.unsubscribe) subscription.unsubscribe();
      recoveryReady = false;
      setButtonState(false);
      showError("This password reset link is invalid or expired. Request a new link from the sign in page.");
    }, 2500);

    var authListener = window.wealthSupabase.onAuthStateChange(function (event, session) {
      if (settled) return;
      if ((event === "PASSWORD_RECOVERY" || event === "SIGNED_IN" || event === "INITIAL_SESSION") && session) {
        settled = true;
        window.clearTimeout(timeout);
        if (subscription && subscription.unsubscribe) subscription.unsubscribe();
        recoveryReady = true;
        setButtonState(false);
      }
    });

    subscription = authListener && authListener.data && authListener.data.subscription
      ? authListener.data.subscription
      : null;
  }

  async function updateResetPassword(event) {
    if (event) event.preventDefault();
    var password = document.getElementById("new-password").value;
    var confirmPassword = document.getElementById("confirm-password").value;
    var validationError = validatePassword(password, confirmPassword);

    if (!recoveryReady) {
      showError("This password reset link is invalid or expired. Request a new link from the sign in page.");
      return;
    }
    if (validationError) {
      showError(validationError);
      return;
    }

      setButtonState(true, "Updating password...");
    try {
      await window.wealthSupabase.updatePassword(password);
      showSuccess("Password updated. Redirecting to sign in...");
      try {
        await window.wealthSupabase.signOut();
      } catch (signOutError) {
        // The password is already updated; redirect even if the session is gone.
      }
      window.setTimeout(function () {
        window.location.href = "index.html";
      }, 1200);
    } catch (error) {
      setButtonState(false);
      showError(error && error.message ? error.message : "Unable to update password. Request a new reset link and try again.");
    }
  }

  window.goToLogin = goToLogin;
  window.updateResetPassword = updateResetPassword;

  document.addEventListener("DOMContentLoaded", verifyRecoverySession);
})();
