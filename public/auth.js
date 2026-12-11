// Login / sign-up page behavior.
let mode = 'login'; // or 'register'

const form = document.getElementById('auth-form');
const title = document.getElementById('form-title');
const submit = document.getElementById('submit');
const toggle = document.getElementById('toggle');
const errorBox = document.getElementById('error');
const passwordInput = document.getElementById('password');

function setMode(newMode) {
  mode = newMode;
  const isLogin = mode === 'login';
  title.textContent = isLogin ? 'Log in' : 'Create account';
  submit.textContent = isLogin ? 'Log in' : 'Create account';
  toggle.textContent = isLogin ? 'New here? Create an account' : 'Have an account? Log in';
  passwordInput.autocomplete = isLogin ? 'current-password' : 'new-password';
  errorBox.textContent = '';
}

toggle.addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.textContent = '';
  submit.disabled = true;
  try {
    const response = await fetch(`/api/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: form.email.value,
        password: form.password.value,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      errorBox.textContent = data.error || 'Something went wrong.';
      return;
    }
    window.location.href = '/dashboard';
  } catch (error) {
    errorBox.textContent = 'Could not reach the server. Please try again.';
  } finally {
    submit.disabled = false;
  }
});

// Already logged in? Skip straight to the dashboard.
fetch('/api/me').then((response) => {
  if (response.ok) window.location.href = '/dashboard';
});
