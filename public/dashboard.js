// Match localhost or 127.0.0.1 with the page's hostname so session cookies stay same-site
const API_HOST = window.location.hostname || 'localhost';
const PORT = 3333;
const API_BASE_URL = `http://${API_HOST}:${PORT}`;

let lastFocusedElement = null;

// Store the logged-in user's tasks in memory for search and filtering
let allTasks = [];

const elements = {
  topbar: {
    username: getElementById('user-name'),
    logoutButton: getElementById('logout-btn'),
  },
  dashboardMessage: getElementById('dashboard-message'),

  summary: {
    totalCount: getElementById('total-count'),
    pendingCount: getElementById('pending-count'),
    inProgressCount: getElementById('in-progress-count'),
    completedCount: getElementById('completed-count'),
    overdueCount: getElementById('overdue-count'),
    highPriorityCount: getElementById('high-priority-count'),
  },

  addTask: {
    form: getElementById('add-task-form'),
    titleInput: getElementById('task-title'),
    descriptionInput: getElementById('task-description'),
    priorityDropdown: getElementById('task-priority'),
    dueDateInput: getElementById('task-due-date'),
  },

  tasksHeader: {
    searchInput: getElementById('search-input'),
    statusDropdown: getElementById('status-filter'),
    priorityDropdown: getElementById('priority-filter'),
    sortDropdown: getElementById('sort-select'),
  },

  taskList: getElementById('task-list'),
  shownCount: getElementById('shown-count'),
  taskListEmptyState: getElementById('empty-state'),

  editTask: {
    modal: getElementById('edit-modal'),
    form: getElementById('edit-task-form'),
    idInput: getElementById('edit-task-id'),
    titleInput: getElementById('edit-task-title'),
    descriptionInput: getElementById('edit-task-description'),
    statusDropdown: getElementById('edit-task-status'),
    priorityDropdown: getElementById('edit-task-priority'),
    dueDateInput: getElementById('edit-task-due-date'),
    cancelButton: getElementById('cancel-edit-btn'),
  },
};

function getElementById(elementId) {
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error(`Element with ID ${elementId} not found.`);
  }
  return element;
}

// Show a success or error banner inside #dashboard-message
function showMessage(text, type) {
  elements.dashboardMessage.textContent = text;
  elements.dashboardMessage.className = `message ${type === 'success' ? 'message-success' : 'message-error'}`;
}

function clearMessage() {
  elements.dashboardMessage.textContent = '';
  elements.dashboardMessage.className = 'message hidden';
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

// Return the matching CSS classes for each valid task status
function getPriorityClasses(priority) {
  if (priority === 'High') {
    return { card: 'priority-high', badge: 'priority-high' };
  }
  if (priority === 'Medium') {
    return { card: 'priority-medium,', badge: 'piority-medium' };
  }
  return { card: '', badge: 'piority-low' };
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

// Update the summary count cards from allTasks
function updateSummaryCounts() {
  const total = allTasks.length;
  const pending = allTasks.filter((task) => task.status === 'Pending').length;
  const inProgress = allTasks.filter(
    (task) => task.status === 'In Progress',
  ).length;
  const completed = allTasks.filter(
    (task) => task.status === 'Completed',
  ).length;
  const overdue = allTasks.filter(isOverdue).length;
  const highPriority = allTasks.filter(
    (task) => task.priority === 'High',
  ).length;

  const taskCounters = elements.summary;
  taskCounters.totalCount.textContent = String(total);
  taskCounters.pendingCount.textContent = String(pending);
  taskCounters.inProgressCount.textContent = String(inProgress);
  taskCounters.completedCount.textContent = String(completed);
  taskCounters.overdueCount.textContent = String(overdue);
  taskCounters.highPriorityCount.textContent = String(highPriority);
}

// Render tasks using safe DOM methods (createElement + textContent)
function renderTasks() {
  const searchTerm = elements.tasksHeader.searchInput.value
    .trim()
    .toLowerCase();
  const selectedStatus = elements.tasksHeader.statusDropdown.value;
  const selectedPriority = elements.tasksHeader.priorityDropdown.value;

  const filteredTasks = allTasks.filter((task) => {
    const matchesStatus =
      selectedStatus === 'All' || task.status === selectedStatus;
    const matchesPriority =
      selectedPriority === 'All' || task.priority === selectedPriority;
    const titleText = (task.title || '').toLowerCase();
    const descText = (task.description || '').toLowerCase();
    const matchesSearch =
      !searchTerm ||
      titleText.includes(searchTerm) ||
      descText.includes(searchTerm);

    return matchesStatus && matchesSearch && matchesPriority;
  });

  const sortMode = elements.tasksHeader.sortDropdown.value;

  if (sortMode === 'due-date') {
    filteredTasks.sort((a, b) => {
      // Tasks without a due date always go last
      if (!a.due_date && !b.due_date) return 0;
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      return a.due_date < b.due_date ? -1 : 1; // string compare, same trick as isOverdue
    });
  } else if (sortMode === 'priority') {
    const rank = { High: 0, Medium: 1, Low: 2 };
    filteredTasks.sort((a, b) => rank[a.priority] - rank[b.priority]);
  } else if (sortMode === 'title') {
    filteredTasks.sort((a, b) => a.title.localeCompare(b.title));
  }

  const shown = filteredTasks.length;
  elements.shownCount.textContent = `${shown} ${shown === 1 ? 'task' : 'tasks'}`;

  elements.taskList.replaceChildren();

  if (filteredTasks.length === 0) {
    elements.taskListEmptyState.textContent =
      allTasks.length === 0
        ? 'No tasks to show yet. Add your first task!'
        : 'No tasks match your search or filter.';
    elements.taskListEmptyState.classList.remove('hidden');
    return;
  }

  elements.taskListEmptyState.classList.add('hidden');

  for (const task of filteredTasks) {
    const statusClasses = getStatusClasses(task.status);

    const card = document.createElement('article');
    card.className = `task-card ${statusClasses.card}`.trim();
    if (isOverdue(task)) {
      card.classList.add('task-overdue');
    }

    // Header: Title + Status Badge
    const header = document.createElement('div');
    header.className = 'task-card-header';

    const titleEl = document.createElement('h3');
    titleEl.className = 'task-title';
    titleEl.textContent = task.title;

    const badgesEl = document.createElement('div');
    badgesEl.className = 'task-card-badges';

    const badgeStatusEl = document.createElement('span');
    badgeStatusEl.className = `status-badge ${statusClasses.badge}`;
    badgeStatusEl.textContent = task.status;

    const badgePriorityEl = document.createElement('span');
    badgePriorityEl.className = `priority-badge priority-${task.priority.toLowerCase()}`;
    badgePriorityEl.textContent = task.priority;

    badgesEl.append(badgeStatusEl, badgePriorityEl);
    header.append(titleEl, badgesEl);
    card.appendChild(header);

    // Description (only shown if non-empty)
    if (task.description) {
      const descEl = document.createElement('p');
      descEl.className = 'task-description';
      descEl.textContent = task.description;
      card.appendChild(descEl);
    }

    // Footer: Created + Due dates (left) | Edit/Delete buttons (right)
    const footer = document.createElement('div');
    footer.className = 'task-footer';

    const metaEl = document.createElement('div');
    metaEl.className = 'task-meta';

    const dateCreatedEl = document.createElement('span');
    dateCreatedEl.className = 'task-date';
    dateCreatedEl.textContent = task.created_at
      ? `Created: ${formatDate(task.created_at)}`
      : '';

    // Due dates are plain YYYY-MM-DD strings — never pass them through
    // formatDate()/new Date(): that parses as UTC midnight and shifts
    // the day in western timezones.
    const dateDueEl = document.createElement('span');
    dateDueEl.className = 'task-date task-due';
    dateDueEl.textContent = task.due_date ? `Due: ${task.due_date}` : '';

    metaEl.append(dateCreatedEl, dateDueEl);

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

    footer.append(metaEl, actionsEl);
    card.appendChild(footer);

    elements.taskList.appendChild(card);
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
    elements.topbar.username.textContent = data.user.name;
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

// Build today's date as a YYYY-MM-DD string in the LOCAL timezone
function getTodayString() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

// A task is overdue when it has a due date in the past and isn't completed
function isOverdue(task) {
  if (!task.due_date || task.status === 'Completed') {
    return false;
  }
  return task.due_date < getTodayString();
}

// 3. Add a new task via POST /api/tasks
elements.addTask.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const title = elements.addTask.titleInput.value.trim();
  const description = elements.addTask.descriptionInput.value.trim();
  const priority = elements.addTask.priorityDropdown.value;
  const dueDate = elements.addTask.dueDateInput.value;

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
      body: JSON.stringify({ title, description, priority, dueDate }),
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

    elements.addTask.form.reset();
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

  elements.editTask.idInput.value = task.id;
  elements.editTask.titleInput.value = task.title;
  elements.editTask.descriptionInput.value = task.description || '';
  elements.editTask.statusDropdown.value = task.status;
  elements.editTask.priorityDropdown.value = task.priority;
  elements.editTask.dueDateInput.value = task.due_date || '';
  elements.editTask.modal.classList.remove('hidden');

  elements.editTask.titleInput.focus();
}

function closeEditModal() {
  // Capture the edited task ID before reset() clears the hidden input
  const editedTaskId = elements.editTask.idInput.value;

  elements.editTask.modal.classList.add('hidden');
  elements.editTask.form.reset();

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
    const refreshedEditBtn = elements.taskList.querySelector(
      `button[data-task-id="${editedTaskId}"]`,
    );
    if (refreshedEditBtn) {
      refreshedEditBtn.focus();
      return;
    }
  }

  elements.tasksHeader.searchInput.focus();
}

elements.editTask.cancelButton.addEventListener('click', closeEditModal);

elements.editTask.modal.addEventListener('click', (event) => {
  if (event.target === elements.editTask.modal) {
    closeEditModal();
  }
});

elements.editTask.modal.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeEditModal();
    return;
  }

  const focusable = elements.editTask.modal.querySelectorAll(
    'button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])',
  );
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (!elements.editTask.modal.contains(document.activeElement)) {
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

elements.editTask.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const taskId = elements.editTask.idInput.value;
  const title = elements.editTask.titleInput.value.trim();
  const description = elements.editTask.descriptionInput.value.trim();
  const status = elements.editTask.statusDropdown.value;
  const priority = elements.editTask.priorityDropdown.value;
  const dueDate = elements.editTask.dueDateInput.value;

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
      body: JSON.stringify({ title, description, status, priority, dueDate }),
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

// 6. Search, status filter and sort listeners
elements.tasksHeader.searchInput.addEventListener('input', renderTasks);
elements.tasksHeader.statusDropdown.addEventListener('change', renderTasks);
elements.tasksHeader.priorityDropdown.addEventListener('change', renderTasks);
elements.tasksHeader.sortDropdown.addEventListener('change', renderTasks);

// 7. Logout via POST /api/logout
elements.topbar.logoutButton.addEventListener('click', async () => {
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
