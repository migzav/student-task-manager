// Match localhost or 127.0.0.1 with the page's hostname so session cookies stay same-site
const API_HOST = window.location.hostname || 'localhost';
const PORT = 3333;
const API_BASE_URL = `http://${API_HOST}:${PORT}`;

// Grab elements from public/dashboard.html using their exact IDs
const userNameEl = document.getElementById('user-name');
const logoutBtn = document.getElementById('logout-btn');
const dashboardMessage = document.getElementById('dashboard-message');

const totalCountEl = document.getElementById('total-count');
const pendingCountEl = document.getElementById('pending-count');
const inProgressCountEl = document.getElementById('in-progress-count');
const completedCountEl = document.getElementById('completed-count');

const addTaskForm = document.getElementById('add-task-form');
const taskTitleInput = document.getElementById('task-title');
const taskDescriptionInput = document.getElementById('task-description');

const searchInput = document.getElementById('search-input');
const statusFilter = document.getElementById('status-filter');
const emptyState = document.getElementById('empty-state');
const taskList = document.getElementById('task-list');

const editModal = document.getElementById('edit-modal');
const editTaskForm = document.getElementById('edit-task-form');
const editTaskIdInput = document.getElementById('edit-task-id');
const editTaskTitleInput = document.getElementById('edit-task-title');
const editTaskDescriptionInput = document.getElementById(
  'edit-task-description',
);
const editTaskStatusSelect = document.getElementById('edit-task-status');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

let lastFocusedElement = null;

// Store the logged-in user's tasks in memory for search and filtering
let allTasks = [];

// Show a success or error banner inside #dashboard-message
function showMessage(text, type) {
  dashboardMessage.textContent = text;
  dashboardMessage.className = `message ${type === 'success' ? 'message-success' : 'message-error'}`;
}

function clearMessage() {
  dashboardMessage.textContent = '';
  dashboardMessage.className = 'message hidden';
}

// Return the matching CSS classes for each valid task status
function getStatusClasses(status) {
  if (status === 'In Progress') {
    return { card: 'task-in-progress', badge: 'status-in-progress' };
  }
  if (status === 'Completed') {
    return { card: 'task-completed', badge: 'status-completed' };
  }
  return { card: '', badge: 'status-pending' };
}

// Format SQLite's created_at timestamp into a readable date string
function formatDate(dateString) {
  if (!dateString) return '';
  const parsed = new Date(dateString.replace(' ', 'T') + 'Z');
  if (Number.isNaN(parsed.getTime())) {
    return dateString;
  }
  return parsed.toLocaleString();
}

// Update the four summary count cards from allTasks
function updateSummaryCounts() {
  const total = allTasks.length;
  const pending = allTasks.filter((task) => task.status === 'Pending').length;
  const inProgress = allTasks.filter(
    (task) => task.status === 'In Progress',
  ).length;
  const completed = allTasks.filter(
    (task) => task.status === 'Completed',
  ).length;

  totalCountEl.textContent = String(total);
  pendingCountEl.textContent = String(pending);
  inProgressCountEl.textContent = String(inProgress);
  completedCountEl.textContent = String(completed);
}

// Render tasks using safe DOM methods (createElement + textContent)
function renderTasks() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const selectedStatus = statusFilter.value;

  const filteredTasks = allTasks.filter((task) => {
    const matchesStatus =
      selectedStatus === 'All' || task.status === selectedStatus;
    const titleText = (task.title || '').toLowerCase();
    const descText = (task.description || '').toLowerCase();
    const matchesSearch =
      !searchTerm ||
      titleText.includes(searchTerm) ||
      descText.includes(searchTerm);

    return matchesStatus && matchesSearch;
  });

  taskList.replaceChildren();

  if (filteredTasks.length === 0) {
    emptyState.textContent =
      allTasks.length === 0
        ? 'No tasks to show yet. Add your first task!'
        : 'No tasks match your search or filter.';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  for (const task of filteredTasks) {
    const statusClasses = getStatusClasses(task.status);

    const card = document.createElement('article');
    card.className = `task-card ${statusClasses.card}`.trim();

    // Header: Title + Status Badge
    const header = document.createElement('div');
    header.className = 'task-card-header';

    const titleEl = document.createElement('h3');
    titleEl.className = 'task-title';
    titleEl.textContent = task.title;

    const badgeEl = document.createElement('span');
    badgeEl.className = `status-badge ${statusClasses.badge}`;
    badgeEl.textContent = task.status;

    header.append(titleEl, badgeEl);
    card.appendChild(header);

    // Description (only shown if non-empty)
    if (task.description) {
      const descEl = document.createElement('p');
      descEl.className = 'task-description';
      descEl.textContent = task.description;
      card.appendChild(descEl);
    }

    // Footer: Created Date + Edit/Delete Buttons
    const footer = document.createElement('div');
    footer.className = 'task-footer';

    const dateEl = document.createElement('span');
    dateEl.className = 'task-date';
    dateEl.textContent = task.created_at
      ? `Created: ${formatDate(task.created_at)}`
      : '';

    const actionsEl = document.createElement('div');
    actionsEl.className = 'task-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-outline btn-sm';
    editBtn.textContent = 'Edit';
    // Tag the button so focus can be restored to it after the list re-renders
    editBtn.dataset.taskId = task.id;
    editBtn.addEventListener('click', () => openEditModal(task));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn btn-danger btn-sm';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => handleDeleteTask(task));

    actionsEl.append(editBtn, deleteBtn);
    footer.append(dateEl, actionsEl);
    card.appendChild(footer);

    taskList.appendChild(card);
  }
}

// 1. Check login session on page load
async function checkSession() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/me`, {
      method: 'GET',
      credentials: 'include',
    });

    if (response.status === 401 || !response.ok) {
      window.location.href = 'index.html';
      return false;
    }

    const data = await response.json();
    userNameEl.textContent = data.user.name;
    return true;
  } catch (error) {
    console.error('Session check error:', error);
    showMessage('Unable to verify your session with the server.', 'error');
    return false;
  }
}

// 2. Load tasks from GET /api/tasks
async function loadTasks() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks`, {
      method: 'GET',
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.message || 'Failed to load tasks.', 'error');
      return;
    }

    allTasks = data;
    updateSummaryCounts();
    renderTasks();
  } catch (error) {
    console.error('Error loading tasks:', error);
    showMessage('Unable to load tasks from the server.', 'error');
  }
}

// 3. Add a new task via POST /api/tasks
addTaskForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const title = taskTitleInput.value.trim();
  const description = taskDescriptionInput.value.trim();

  if (!title) {
    showMessage('Please enter a task title.', 'error');
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ title, description }),
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.message || 'Failed to create task.', 'error');
      return;
    }

    addTaskForm.reset();
    showMessage(data.message || 'Task added successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Error adding task:', error);
    showMessage(
      'Unable to connect to the server while adding the task.',
      'error',
    );
  }
});

// 4. Open, close, and submit Edit Task modal via PUT /api/tasks/:id
function openEditModal(task) {
  lastFocusedElement = document.activeElement;

  editTaskIdInput.value = task.id;
  editTaskTitleInput.value = task.title;
  editTaskDescriptionInput.value = task.description || '';
  editTaskStatusSelect.value = task.status;
  editModal.classList.remove('hidden');

  editTaskTitleInput.focus();
}

function closeEditModal() {
  // Capture the edited task ID before reset() clears the hidden input
  const editedTaskId = editTaskIdInput.value;

  editModal.classList.add('hidden');
  editTaskForm.reset();

  // Restore focus to the element that opened the modal, but only if it is
  // still in the document (a successful save re-renders the task list, which
  // detaches the original Edit button and makes .focus() a silent no-op).
  if (lastFocusedElement && document.contains(lastFocusedElement)) {
    lastFocusedElement.focus();
    lastFocusedElement = null;
    return;
  }

  lastFocusedElement = null;

  // The stored element was detached: re-focus the Edit button of the task
  // that was just edited, or the search input as a stable fallback.
  if (editedTaskId) {
    const refreshedEditBtn = taskList.querySelector(
      `button[data-task-id="${editedTaskId}"]`,
    );
    if (refreshedEditBtn) {
      refreshedEditBtn.focus();
      return;
    }
  }

  searchInput.focus();
}

cancelEditBtn.addEventListener('click', closeEditModal);

editModal.addEventListener('click', (event) => {
  if (event.target === editModal) {
    closeEditModal();
  }
});

editModal.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeEditModal();
    return;
  }

  const focusable = editModal.querySelectorAll(
    'button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])',
  );
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (!editModal.contains(document.activeElement)) {
    event.preventDefault();
    first.focus();
    return;
  }

  if (event.key === 'Tab') {
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

editTaskForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const taskId = editTaskIdInput.value;
  const title = editTaskTitleInput.value.trim();
  const description = editTaskDescriptionInput.value.trim();
  const status = editTaskStatusSelect.value;

  if (!title) {
    showMessage('Task title cannot be empty.', 'error');
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ title, description, status }),
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.message || 'Failed to update task.', 'error');
      return;
    }

    showMessage(data.message || 'Task updated successfully.', 'success');
    await loadTasks();
    closeEditModal();
  } catch (error) {
    console.error('Error updating task:', error);
    showMessage(
      'Unable to connect to the server while updating the task.',
      'error',
    );
  }
});

// 5. Delete a task via DELETE /api/tasks/:id
async function handleDeleteTask(task) {
  const confirmed = window.confirm(
    `Are you sure you want to delete "${task.title}"?`,
  );
  if (!confirmed) {
    return;
  }

  clearMessage();

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks/${task.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.message || 'Failed to delete task.', 'error');
      return;
    }

    showMessage(data.message || 'Task deleted successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Error deleting task:', error);
    showMessage(
      'Unable to connect to the server while deleting the task.',
      'error',
    );
  }
}

// 6. Search and status filter listeners
searchInput.addEventListener('input', renderTasks);
statusFilter.addEventListener('change', renderTasks);

// 7. Logout via POST /api/logout
logoutBtn.addEventListener('click', async () => {
  clearMessage();

  try {
    const response = await fetch(`${API_BASE_URL}/api/logout`, {
      method: 'POST',
      credentials: 'include',
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.message || 'Failed to log out.', 'error');
      return;
    }

    window.location.href = 'index.html';
  } catch (error) {
    console.error('Logout error:', error);
    showMessage('Unable to connect to the server while logging out.', 'error');
  }
});

// Initialize the dashboard when the page loads
async function initDashboard() {
  const isLoggedIn = await checkSession();
  if (isLoggedIn) {
    await loadTasks();
  }
}

initDashboard();
