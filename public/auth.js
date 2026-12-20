const API_HOST = window.location.hostname || 'localhost';
const API_PORT = 3333;
const API_BASE_URL = `http://${API_HOST}:${API_PORT}`;

// Grab elements from public/index.html using their exact IDs
const showLoginBtn = document.getElementById('show-login-btn');
const showRegisterBtn = document.getElementById('show-register-btn');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const authMessage = document.getElementById('auth-message');

const loginEmailInput = document.getElementById('login-email');
const loginPasswordInput = document.getElementById('login-password');

const registerNameInput = document.getElementById('register-name');
const registerEmailInput = document.getElementById('register-email');
const registerPasswordInput = document.getElementById('register-password');

// Show a success or error message inside #auth-message
function showMessage(text, type) {
  authMessage.textContent = text;
  authMessage.className = `message ${type === 'success' ? 'message-success' : 'message-error'}`;
}

function clearMessage() {
  authMessage.textContent = '';
  authMessage.className = 'message hidden';
}

// Switch between Login and Register forms
function switchToLogin(keepMessage = false) {
  loginForm.classList.remove('hidden');
  registerForm.classList.add('hidden');

  showLoginBtn.classList.add('active');
  showRegisterBtn.classList.remove('active');
  showLoginBtn.setAttribute('aria-selected', 'true');
  showRegisterBtn.setAttribute('aria-selected', 'false');

  if (!keepMessage) {
    clearMessage();
  }
}

function switchToRegister() {
  registerForm.classList.remove('hidden');
  loginForm.classList.add('hidden');

  showRegisterBtn.classList.add('active');
  showLoginBtn.classList.remove('active');
  showRegisterBtn.setAttribute('aria-selected', 'true');
  showLoginBtn.setAttribute('aria-selected', 'false');

  clearMessage();
}

showLoginBtn.addEventListener('click', () => switchToLogin(false));
showRegisterBtn.addEventListener('click', switchToRegister);

// Handle user registration
registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const name = registerNameInput.value.trim();
  const email = registerEmailInput.value.trim();
  const password = registerPasswordInput.value;

  if (!name || !email || !password) {
    showMessage('Please fill in your name, email, and password.', 'error');
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify({ name, email, password })
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.message || 'Registration failed.', 'error');
      return;
    }

    registerForm.reset();
    showMessage(data.message || 'Registration successful. Please log in.', 'success');
    switchToLogin(true);
  } catch (error) {
    console.error('Registration network error:', error);
    showMessage('Unable to connect to the server. Please try again.', 'error');
  }
});

// Handle user login
loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const email = loginEmailInput.value.trim();
  const password = loginPasswordInput.value;

  if (!email || !password) {
    showMessage('Please enter your email and password.', 'error');
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.message || 'Login failed.', 'error');
      return;
    }

    window.location.href = 'dashboard.html';
  } catch (error) {
    console.error('Login network error:', error);
    showMessage('Unable to connect to the server. Please try again.', 'error');
  }
});
