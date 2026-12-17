require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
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

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
