require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

const DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const db = require('./db');

// Users
const insertUser = db.prepare(
  'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
);
const getUserById = db.prepare(
  'SELECT id, name, email FROM users WHERE id = ?',
);
const getUserByEmail = db.prepare(
  'SELECT id, name, email, password_hash FROM users WHERE email = ?',
);
const getUserIdByEmail = db.prepare('SELECT id FROM users WHERE email = ?');

// Tasks
const insertTask = db.prepare(
  'INSERT INTO tasks (user_id, title, description, priority, due_date) VALUES (?, ?, ?, ?, ?)',
);
const getTaskById = db.prepare(
  'SELECT id, user_id, title, description, status, priority, due_date, created_at FROM tasks WHERE id = ?',
);
const getTasksByUserId = db.prepare(
  'SELECT id, user_id, title, description, status, priority, due_date, created_at FROM tasks WHERE user_id = ? ORDER BY created_at DESC, id DESC',
);
const updateTask = db.prepare(
  'UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ? WHERE id = ? AND user_id = ?',
);
const deleteTask = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?');

// Bulk insert for creating many tasks at once (all-or-nothing transaction).
// userId is passed in per call so the transaction can be prepared once.
const insertManyTasks = db.transaction((userId, taskList) => {
  const createdTasks = [];
  for (const task of taskList) {
    const info = insertTask.run(
      userId,
      task.title,
      task.description,
      task.priority,
      task.due_date,
    );
    createdTasks.push(getTaskById.get(info.lastInsertRowid));
  }

  return createdTasks;
});

// Hide the "X-Powered-By: Express" response header
app.disable('x-powered-by');

// Allow requests from the local Live Server: localhost, 127.0.0.1 or a
// private LAN IP (192.168.x.x, 10.x.x.x, 172.16-31.x.x) on any http port.
// The Live Server port and address can differ between computers, so do not
// hardcode a single frontend origin.
app.use(
  cors({
    origin: (origin, callback) => {
      // Non-browser clients (curl, Postman) send no Origin header
      if (!origin) {
        return callback(null, true);
      }

      let url;
      try {
        url = new URL(origin);
      } catch (error) {
        return callback(null, false);
      }

      // localhost, 127.0.0.1 or a private-network IP address
      const localHost =
        /^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

      if (url.protocol === 'http:' && localHost.test(url.hostname)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    credentials: true,
  }),
);

// 2. Parse incoming JSON request bodies
app.use(express.json());

// 3. Set up session cookies for authentication
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
    },
  }),
);

// Health-check route to confirm the backend is running
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    message: 'Student Task Manager backend is running.',
  });
});

// Register a new user
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    // Check that all required fields were sent as strings
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        message: 'Name, email, and password are required.',
      });
    }

    // Remove extra spaces and normalize email to lowercase
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !password) {
      return res.status(400).json({
        message: 'Name, email, and password are required.',
      });
    }

    // Validate email format
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(cleanEmail)) {
      return res.status(400).json({
        message: 'Please enter a valid email address.',
      });
    }

    // Require a password of at least 8 characters
    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters long.',
      });
    }

    // Check if the email is already registered
    const existingUser = getUserIdByEmail.get(cleanEmail);

    if (existingUser) {
      return res.status(409).json({
        message: 'This email is already registered.',
      });
    }

    // Hash the password before saving it to the database
    const passwordHash = await bcrypt.hash(password, 10);

    // Insert the new user using a parameterized SQL query
    const result = insertUser.run(cleanName, cleanEmail, passwordHash);

    return res.status(201).json({
      message: 'User registered successfully.',
      user: {
        id: result.lastInsertRowid,
        name: cleanName,
        email: cleanEmail,
      },
    });
  } catch (error) {
    console.error('Error registering user:', error);
    return res.status(500).json({
      message: 'Server error while registering user.',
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
        message: 'Email and password are required.',
      });
    }

    // Remove extra spaces and normalize email to lowercase
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      return res.status(400).json({
        message: 'Email and password are required.',
      });
    }

    // Look up the user by email using a parameterized SQL query
    const user = getUserByEmail.get(cleanEmail);

    if (!user) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    // Compare the entered password with the stored hash
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    // Regenerate the session ID, then store the user's ID in the session
    req.session.regenerate((err) => {
      if (err) {
        console.error('Error regenerating session:', err);
        return res.status(500).json({
          message: 'Server error while logging in.',
        });
      }

      req.session.userId = user.id;

      // Save the session before sending the response
      req.session.save((saveErr) => {
        if (saveErr) {
          console.error('Error saving session:', saveErr);
          return res.status(500).json({
            message: 'Server error while logging in.',
          });
        }

        return res.status(200).json({
          message: 'Login successful.',
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
          },
        });
      });
    });
  } catch (error) {
    console.error('Error logging in user:', error);
    return res.status(500).json({
      message: 'Server error while logging in.',
    });
  }
});

// Get the currently logged-in user
app.get('/api/me', (req, res) => {
  try {
    // Check if the user has an active session
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.',
      });
    }

    // Look up the user by session userId
    const user = getUserById.get(req.session.userId);

    // If the user no longer exists, destroy the invalid session
    if (!user) {
      return req.session.destroy((destroyErr) => {
        if (destroyErr) {
          console.error('Error destroying invalid session:', destroyErr);
        }

        return res.status(401).json({
          message: 'Not authenticated. Please log in.',
        });
      });
    }

    // Return the safe user details (never password or password_hash)
    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error('Error getting current user:', error);
    return res.status(500).json({
      message: 'Server error while checking session.',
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
        message: 'Server error while logging out.',
      });
    }

    // Clear the session cookie in the browser using matching options
    res.clearCookie('connect.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
    });

    return res.status(200).json({
      message: 'Logout successful.',
    });
  });
});

// Helper to validate and clean one task object
function validateTaskInput(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return { error: 'Each task must be an object with a title.' };
  }

  const { title, description, priority, dueDate } = item;

  if (typeof title !== 'string' || !title.trim()) {
    return { error: 'Task title is required.' };
  }

  if (
    description !== undefined &&
    description !== null &&
    typeof description !== 'string'
  ) {
    return { error: 'Task description must be text.' };
  }

  const priorities = ['Low', 'Medium', 'High'];
  const emptyValues = [undefined, null, ''];
  const priorityClean = emptyValues.includes(priority) ? 'Medium' : priority;
  if (!priorities.includes(priorityClean)) {
    return { error: `Priority must be one of: ${priorities.join(', ')}` };
  }

  const doesDueDateExist = !emptyValues.includes(dueDate);
  if (doesDueDateExist) {
    if (!isValidDate(dueDate)) {
      return { error: 'Due date must be in YYYY-MM-DD format' };
    }
  }

  return {
    task: {
      title: title.trim(),
      description: typeof description === 'string' ? description.trim() : '',
      priority: priorityClean,
      due_date: dueDate || null,
    },
  };
}

function isValidDate(dateString) {
  if (!DATE_REGEX.test(dateString)) return false;

  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

// Add one or multiple tasks for the logged-in user
app.post('/api/tasks', (req, res) => {
  try {
    // Check if the user is logged in
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.',
      });
    }

    // Always use the session userId as the task owner (never from req.body)
    const userId = req.session.userId;
    const body = req.body || {};

    // Case 1: Multiple tasks sent as { tasks: [...] }
    if (body.tasks !== undefined) {
      if (!Array.isArray(body.tasks) || body.tasks.length === 0) {
        return res.status(400).json({
          message: 'Please provide a non-empty tasks array.',
        });
      }

      // Validate and clean all tasks before inserting any
      const cleanTasks = [];
      for (const item of body.tasks) {
        const result = validateTaskInput(item);
        if (result.error) {
          return res.status(400).json({ message: result.error });
        }
        cleanTasks.push(result.task);
      }

      // Use a database transaction so either all tasks save or none save
      const createdTasks = insertManyTasks(userId, cleanTasks);

      return res.status(201).json({
        message: 'Tasks created successfully.',
        tasks: createdTasks,
      });
    }

    // Case 2: Single task sent as { title, description }
    const validation = validateTaskInput(body);
    if (validation.error) {
      return res.status(400).json({ message: validation.error });
    }

    const result = insertTask.run(
      userId,
      validation.task.title,
      validation.task.description,
      validation.task.priority,
      validation.task.due_date,
    );
    const newTask = getTaskById.get(result.lastInsertRowid);

    return res.status(201).json({
      message: 'Task created successfully.',
      task: newTask,
    });
  } catch (error) {
    console.error('Error creating task:', error);
    return res.status(500).json({
      message: 'Server error while creating task.',
    });
  }
});

// Retrieve all tasks belonging to the logged-in user (newest first)
app.get('/api/tasks', (req, res) => {
  try {
    // Check if the user is logged in
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.',
      });
    }

    // Fetch only tasks owned by the logged-in user, sorted newest first
    const tasks = getTasksByUserId.all(req.session.userId);

    // Returns [] automatically if the user has no tasks
    return res.status(200).json(tasks);
  } catch (error) {
    console.error('Error retrieving tasks:', error);
    return res.status(500).json({
      message: 'Server error while retrieving tasks.',
    });
  }
});

// Update one task belonging to the logged-in user
app.put('/api/tasks/:id', (req, res) => {
  try {
    // Check if the user is logged in
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.',
      });
    }

    // Validate that :id from the URL is a positive integer
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({
        message: 'Task ID must be a valid positive integer.',
      });
    }

    const body = req.body || {};

    // Reuse our helper to validate and trim title and description
    const validation = validateTaskInput(body);
    if (validation.error) {
      return res.status(400).json({ message: validation.error });
    }

    // Validate that status is one of the three allowed values
    const allowedStatuses = ['Pending', 'In Progress', 'Completed'];
    const rawStatus = body.status;
    if (
      typeof rawStatus !== 'string' ||
      !allowedStatuses.includes(rawStatus.trim())
    ) {
      return res.status(400).json({
        message: "Status must be 'Pending', 'In Progress', or 'Completed'.",
      });
    }

    // Update only if both the task ID and owner user_id match
    const result = updateTask.run(
      validation.task.title,
      validation.task.description,
      rawStatus.trim(),
      validation.task.priority,
      validation.task.due_date,
      taskId,
      req.session.userId,
    );

    // If no row was updated, the task does not exist or belongs to another user
    if (result.changes === 0) {
      return res.status(404).json({
        message: 'Task not found.',
      });
    }

    // Fetch and return the updated task
    const updatedTask = getTaskById.get(taskId);

    return res.status(200).json({
      message: 'Task updated successfully.',
      task: updatedTask,
    });
  } catch (error) {
    console.error('Error updating task:', error);
    return res.status(500).json({
      message: 'Server error while updating task.',
    });
  }
});

// Delete one task belonging to the logged-in user
app.delete('/api/tasks/:id', (req, res) => {
  try {
    // Check if the user is logged in
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.',
      });
    }

    // Validate that :id from the URL is a positive integer
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({
        message: 'Task ID must be a valid positive integer.',
      });
    }

    // Delete only if both the task ID and owner user_id match
    const result = deleteTask.run(taskId, req.session.userId);

    // If no row was deleted, the task does not exist or belongs to another user
    if (result.changes === 0) {
      return res.status(404).json({
        message: 'Task not found.',
      });
    }

    return res.status(200).json({
      message: 'Task deleted successfully.',
    });
  } catch (error) {
    console.error('Error deleting task:', error);
    return res.status(500).json({
      message: 'Server error while deleting task.',
    });
  }
});

// Return a JSON 404 for any /api/* route that didn't match above
app.use('/api', (req, res) => {
  return res.status(404).json({
    message: 'Not found.',
  });
});

// Start the server
const server = app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});

// Handle startup failures (e.g. the port is already in use)
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `Port ${PORT} is already in use. Set a different PORT in .env or free up ${PORT}.`,
    );
    process.exit(1);
  }
  throw err;
});
