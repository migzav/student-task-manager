require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Change this origin if VS Code Live Server uses a different port (or 127.0.0.1)
const FRONTEND_ORIGIN = 'http://localhost:5500';

// 1. Allow requests from the frontend (with cookies/credentials)
app.use(cors({
  origin: FRONTEND_ORIGIN,
  credentials: true
}));

// 2. Parse incoming JSON request bodies
app.use(express.json());

// 3. Set up session cookies for authentication
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: false
  }
}));

// Health-check route to confirm the backend is running
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    message: 'Student Task Manager backend is running.'
  });
});

// Register a new user
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    // Check that all required fields were sent as strings
    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        message: 'Name, email, and password are required.'
      });
    }

    // Remove extra spaces and normalize email to lowercase
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !password) {
      return res.status(400).json({
        message: 'Name, email, and password are required.'
      });
    }

    // Validate email format
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(cleanEmail)) {
      return res.status(400).json({
        message: 'Please enter a valid email address.'
      });
    }

    // Require a password of at least 8 characters
    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters long.'
      });
    }

    // Check if the email is already registered
    const existingUser = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(cleanEmail);

    if (existingUser) {
      return res.status(409).json({
        message: 'This email is already registered.'
      });
    }

    // Hash the password before saving it to the database
    const passwordHash = await bcrypt.hash(password, 10);

    // Insert the new user using a parameterized SQL query
    const result = db
      .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run(cleanName, cleanEmail, passwordHash);

    return res.status(201).json({
      message: 'User registered successfully.',
      user: {
        id: result.lastInsertRowid,
        name: cleanName,
        email: cleanEmail
      }
    });
  } catch (error) {
    console.error('Error registering user:', error);
    return res.status(500).json({
      message: 'Server error while registering user.'
    });
  }
});

// Log in an existing user
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};

    // Check that email and password were sent as strings
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        message: 'Email and password are required.'
      });
    }

    // Remove extra spaces and normalize email to lowercase
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      return res.status(400).json({
        message: 'Email and password are required.'
      });
    }

    // Look up the user by email using a parameterized SQL query
    const user = db
      .prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?')
      .get(cleanEmail);

    if (!user) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    // Compare the entered password with the stored hash
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    // Regenerate the session ID, then store the user's ID in the session
    req.session.regenerate((err) => {
      if (err) {
        console.error('Error regenerating session:', err);
        return res.status(500).json({
          message: 'Server error while logging in.'
        });
      }

      req.session.userId = user.id;

      // Save the session before sending the response
      req.session.save((saveErr) => {
        if (saveErr) {
          console.error('Error saving session:', saveErr);
          return res.status(500).json({
            message: 'Server error while logging in.'
          });
        }

        return res.status(200).json({
          message: 'Login successful.',
          user: {
            id: user.id,
            name: user.name,
            email: user.email
          }
        });
      });
    });
  } catch (error) {
    console.error('Error logging in user:', error);
    return res.status(500).json({
      message: 'Server error while logging in.'
    });
  }
});

// Get the currently logged-in user
app.get('/api/me', (req, res) => {
  try {
    // Check if the user has an active session
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.'
      });
    }

    // Look up the user by session userId using a parameterized SQL query
    const user = db
      .prepare('SELECT id, name, email FROM users WHERE id = ?')
      .get(req.session.userId);

    // If the user no longer exists, destroy the invalid session
    if (!user) {
      return req.session.destroy((destroyErr) => {
        if (destroyErr) {
          console.error('Error destroying invalid session:', destroyErr);
        }

        return res.status(401).json({
          message: 'Not authenticated. Please log in.'
        });
      });
    }

    // Return the safe user details (never password or password_hash)
    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Error getting current user:', error);
    return res.status(500).json({
      message: 'Server error while checking session.'
    });
  }
});

// Log out the current user
app.post('/api/logout', (req, res) => {
  // Destroy the session on the server
  req.session.destroy((err) => {
    if (err) {
      console.error('Error destroying session:', err);
      return res.status(500).json({
        message: 'Server error while logging out.'
      });
    }

    // Clear the session cookie in the browser using matching options
    res.clearCookie('connect.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: false
    });

    return res.status(200).json({
      message: 'Logout successful.'
    });
  });
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
