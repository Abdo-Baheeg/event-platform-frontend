const API = 'https://event-platform-backend-production-e178.up.railway.app/api';

let currentView = 'dashboard';
let currentEventId = null;
let editMode = false;
let deleteCallback = null;

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function formatDateShort(iso) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric'
  });
}

function toDateTimeLocal(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Toast
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  $('#toast-container').appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

// Modal
function showModal(title, message, onConfirm) {
  $('#modal-title').textContent = title;
  $('#modal-message').textContent = message;
  $('#modal-overlay').classList.add('active');
  deleteCallback = onConfirm;
}

$('#modal-cancel').addEventListener('click', () => {
  $('#modal-overlay').classList.remove('active');
  deleteCallback = null;
});

$('#modal-confirm').addEventListener('click', async () => {
  if (deleteCallback) {
    await deleteCallback();
    deleteCallback = null;
  }
  $('#modal-overlay').classList.remove('active');
});

$('#modal-overlay').addEventListener('click', (e) => {
  if (e.target === $('#modal-overlay')) {
    $('#modal-overlay').classList.remove('active');
    deleteCallback = null;
  }
});

// Router
function navigateTo(view, options = {}) {
  currentView = view;
  $$('.view').forEach(v => v.classList.remove('active'));
  $(`#view-${view}`).classList.add('active');

  $$('.navbar__link').forEach(l => l.classList.remove('active'));
  const navLink = $(`.navbar__link[data-view="${view}"]`);
  if (navLink) navLink.classList.add('active');

  $('#nav-links').classList.remove('open');

  switch (view) {
    case 'dashboard': loadDashboard(); break;
    case 'events': loadEvents(); break;
    case 'detail': loadEventDetail(options.id); break;
    case 'create': setupEventForm(options); break;
  }

  window.scrollTo({ top: 0 });
}

$$('.navbar__link').forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo(link.dataset.view);
  });
});

$('#brand-link').addEventListener('click', (e) => {
  e.preventDefault();
  navigateTo('dashboard');
});

$('#hamburger').addEventListener('click', () => {
  $('#nav-links').classList.toggle('open');
});

// API helper
async function apiFetch(endpoint, options = {}) {
  const res = await fetch(`${API}${endpoint}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Something went wrong');
  }
  return data.data;
}

// Dashboard
async function loadDashboard() {
  const grid = $('#stats-grid');
  grid.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  $('#breakdown-section').style.display = 'none';

  try {
    const stats = await apiFetch('/dashboard');

    grid.innerHTML = `
      <div class="stat-card">
        <div class="stat-card__icon"><i class="bi bi-calendar3"></i></div>
        <div class="stat-card__value">${stats.totalEvents}</div>
        <div class="stat-card__label">Total Events</div>
      </div>
      <div class="stat-card">
        <div class="stat-card__icon"><i class="bi bi-calendar-check"></i></div>
        <div class="stat-card__value">${stats.upcomingEvents}</div>
        <div class="stat-card__label">Upcoming Events</div>
      </div>
      <div class="stat-card">
        <div class="stat-card__icon"><i class="bi bi-ticket-perforated"></i></div>
        <div class="stat-card__value">${stats.totalRegistrations}</div>
        <div class="stat-card__label">Total Registrations</div>
      </div>
      <div class="stat-card">
        <div class="stat-card__icon"><i class="bi bi-people"></i></div>
        <div class="stat-card__value">${stats.totalCapacity.toLocaleString()}</div>
        <div class="stat-card__label">Total Capacity</div>
      </div>`;

    if (stats.categoryBreakdown && stats.categoryBreakdown.length) {
      $('#breakdown-section').style.display = 'block';
      $('#breakdown-grid').innerHTML = stats.categoryBreakdown.map(c => `
        <div class="breakdown__item">
          <span class="breakdown__cat">${c._id}</span>
          <div class="breakdown__nums">
            <strong>${c.eventCount}</strong>
            ${c.totalRegistrations} reg.
          </div>
        </div>`).join('');
    }
  } catch (err) {
    showToast(err.message, 'error');
    grid.innerHTML = '<p style="color:#888;padding:20px">Failed to load dashboard.</p>';
  }
}

// Events List
let searchTimeout;
$('#filter-search').addEventListener('input', () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(loadEvents, 400);
});
$('#filter-category').addEventListener('change', loadEvents);
$('#filter-start-date').addEventListener('change', loadEvents);
$('#filter-end-date').addEventListener('change', loadEvents);

$('#btn-clear-filters').addEventListener('click', () => {
  $('#filter-search').value = '';
  $('#filter-category').value = '';
  $('#filter-start-date').value = '';
  $('#filter-end-date').value = '';
  loadEvents();
});

$('#btn-new-event').addEventListener('click', () => navigateTo('create'));

async function loadEvents() {
  const grid = $('#events-grid');
  const empty = $('#events-empty');
  grid.innerHTML = '<div class="skeleton" style="min-height:160px"></div><div class="skeleton" style="min-height:160px"></div><div class="skeleton" style="min-height:160px"></div>';
  empty.style.display = 'none';

  const params = new URLSearchParams();
  const search = $('#filter-search').value.trim();
  const category = $('#filter-category').value;
  const startDate = $('#filter-start-date').value;
  const endDate = $('#filter-end-date').value;
  if (search) params.set('search', search);
  if (category) params.set('category', category);
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  const qs = params.toString();

  try {
    const events = await apiFetch(`/events${qs ? '?' + qs : ''}`);

    if (!events.length) {
      grid.innerHTML = '';
      empty.style.display = 'block';
      return;
    }

    const eventsWithCounts = await Promise.all(events.map(async (ev) => {
      try {
        const detail = await apiFetch(`/events/${ev._id}`);
        return { ...ev, registrationsCount: detail.registrationsCount || 0 };
      } catch {
        return { ...ev, registrationsCount: 0 };
      }
    }));

    grid.innerHTML = eventsWithCounts.map(ev => `
      <div class="event-card" data-id="${ev._id}">
        <span class="event-card__category">${ev.category}</span>
        <div class="event-card__title">${ev.title}</div>
        <div class="event-card__meta">
          <div class="event-card__meta-item">
            <i class="bi bi-geo-alt"></i> ${ev.location}
          </div>
          <div class="event-card__meta-item">
            <i class="bi bi-calendar-event"></i> ${formatDateShort(ev.date)}
          </div>
          <div class="event-card__meta-item">
            <i class="bi bi-people"></i> Capacity: ${ev.capacity}
          </div>
        </div>
        <div class="event-card__footer">
          <div class="event-card__registrations"><strong>${ev.registrationsCount ?? 0}</strong> registered</div>
          <div class="event-card__actions">
            <button class="btn btn-ghost btn-sm btn-edit-card" data-id="${ev._id}" title="Edit">
              <i class="bi bi-pencil"></i>
            </button>
            <button class="btn btn-ghost btn-sm btn-delete-card" data-id="${ev._id}" data-title="${ev.title}" title="Delete" style="color:#dc2626">
              <i class="bi bi-trash"></i>
            </button>
          </div>
        </div>
      </div>`).join('');

    grid.querySelectorAll('.event-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-edit-card') || e.target.closest('.btn-delete-card')) return;
        navigateTo('detail', { id: card.dataset.id });
      });
    });

    grid.querySelectorAll('.btn-edit-card').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        navigateTo('create', { editId: btn.dataset.id });
      });
    });

    grid.querySelectorAll('.btn-delete-card').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        showModal(
          'Delete Event',
          `Are you sure you want to delete "${btn.dataset.title}"? This will also remove all registrations.`,
          async () => {
            try {
              await apiFetch(`/events/${btn.dataset.id}`, { method: 'DELETE' });
              showToast('Event deleted successfully');
              loadEvents();
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        );
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
    grid.innerHTML = '<p style="color:#888;padding:20px">Failed to load events.</p>';
  }
}

// Event Detail
$('#btn-back-events').addEventListener('click', (e) => {
  e.preventDefault();
  navigateTo('events');
});

$('#btn-edit-event').addEventListener('click', () => {
  navigateTo('create', { editId: currentEventId });
});

$('#btn-delete-event-detail').addEventListener('click', () => {
  showModal(
    'Delete Event',
    'Are you sure you want to delete this event? This cannot be undone.',
    async () => {
      try {
        await apiFetch(`/events/${currentEventId}`, { method: 'DELETE' });
        showToast('Event deleted successfully');
        navigateTo('events');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  );
});

async function loadEventDetail(id) {
  if (!id) return navigateTo('events');
  currentEventId = id;

  try {
    const [event, attendees] = await Promise.all([
      apiFetch(`/events/${id}`),
      apiFetch(`/events/${id}/attendees`)
    ]);

    $('#detail-category').textContent = event.category;
    $('#detail-title').textContent = event.title;
    $('#detail-location').textContent = event.location;
    $('#detail-date').textContent = formatDate(event.date);
    $('#detail-capacity').textContent = `${event.capacity} spots total`;
    $('#detail-description').textContent = event.description || 'No description provided.';

    const remaining = event.capacity - (event.registrationsCount || 0);
    const spotsEl = $('#detail-spots');
    if (remaining > 0) {
      spotsEl.innerHTML = `<span class="spots-badge available">${remaining} spots remaining</span>`;
    } else {
      spotsEl.innerHTML = `<span class="spots-badge full">Event is full</span>`;
    }

    const form = $('#register-form');
    const fullMsg = $('#register-full-msg');
    if (remaining <= 0) {
      form.style.display = 'none';
      fullMsg.style.display = 'block';
    } else {
      form.style.display = 'block';
      fullMsg.style.display = 'none';
    }
    form.reset();
    $('#reg-name-error').textContent = '';
    $('#reg-email-error').textContent = '';

    renderAttendees(attendees);
  } catch (err) {
    showToast(err.message, 'error');
    navigateTo('events');
  }
}

function renderAttendees(attendees) {
  $('#attendees-count').textContent = attendees.length;
  const list = $('#attendees-list');

  if (!attendees.length) {
    list.innerHTML = '<div class="attendees__empty">No attendees yet.</div>';
    return;
  }

  list.innerHTML = attendees.map(a => `
    <div class="attendee-row">
      <div class="attendee-info">
        <span class="attendee-info__name">${a.name}</span>
        <span class="attendee-info__email">${a.email}</span>
      </div>
      <button class="btn btn-ghost btn-sm btn-cancel-reg" data-id="${a._id}" title="Cancel registration" style="color:#dc2626">
        <i class="bi bi-x-lg"></i>
      </button>
    </div>`).join('');

  list.querySelectorAll('.btn-cancel-reg').forEach(btn => {
    btn.addEventListener('click', () => {
      showModal(
        'Cancel Registration',
        'Are you sure you want to cancel this registration?',
        async () => {
          try {
            await apiFetch(`/events/${currentEventId}/registrations/${btn.dataset.id}`, { method: 'DELETE' });
            showToast('Registration cancelled');
            loadEventDetail(currentEventId);
          } catch (err) {
            showToast(err.message, 'error');
          }
        }
      );
    });
  });
}

$('#register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#reg-name').value.trim();
  const email = $('#reg-email').value.trim();

  $('#reg-name-error').textContent = '';
  $('#reg-email-error').textContent = '';
  $('#reg-name').parentElement.classList.remove('has-error');
  $('#reg-email').parentElement.classList.remove('has-error');

  let valid = true;
  if (!name) {
    $('#reg-name-error').textContent = 'Name is required';
    $('#reg-name').parentElement.classList.add('has-error');
    valid = false;
  }
  if (!email) {
    $('#reg-email-error').textContent = 'Email is required';
    $('#reg-email').parentElement.classList.add('has-error');
    valid = false;
  }
  if (!valid) return;

  try {
    await apiFetch(`/events/${currentEventId}/register`, {
      method: 'POST',
      body: JSON.stringify({ name, email })
    });
    showToast('Successfully registered!');
    loadEventDetail(currentEventId);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Create / Edit Event
$('#btn-cancel-form').addEventListener('click', () => navigateTo('events'));

async function setupEventForm(options = {}) {
  const form = $('#event-form');
  form.reset();
  clearFormErrors();
  editMode = !!options.editId;

  if (editMode) {
    $('#form-title').textContent = 'Edit Event';
    $('#form-subtitle').textContent = 'Update the event details below.';
    $('#btn-submit-event').textContent = 'Update Event';

    try {
      const event = await apiFetch(`/events/${options.editId}`);
      currentEventId = event._id;
      $('#event-title').value = event.title;
      $('#event-category').value = event.category;
      $('#event-location').value = event.location;
      $('#event-date').value = toDateTimeLocal(event.date);
      $('#event-capacity').value = event.capacity;
      $('#event-description').value = event.description || '';
    } catch (err) {
      showToast(err.message, 'error');
      navigateTo('events');
    }
  } else {
    $('#form-title').textContent = 'Create New Event';
    $('#form-subtitle').textContent = 'Fill in the details below.';
    $('#btn-submit-event').textContent = 'Create Event';
    currentEventId = null;
  }
}

function clearFormErrors() {
  ['title', 'category', 'location', 'date', 'capacity', 'description'].forEach(f => {
    $(`#event-${f}-error`).textContent = '';
    $(`#event-${f}`).parentElement.classList.remove('has-error');
  });
}

$('#event-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFormErrors();

  const title = $('#event-title').value.trim();
  const category = $('#event-category').value;
  const location = $('#event-location').value.trim();
  const date = $('#event-date').value;
  const capacity = parseInt($('#event-capacity').value, 10);
  const description = $('#event-description').value.trim();

  let valid = true;
  if (!title) { setFieldError('title', 'Title is required'); valid = false; }
  if (!category) { setFieldError('category', 'Category is required'); valid = false; }
  if (!location) { setFieldError('location', 'Location is required'); valid = false; }
  if (!date) { setFieldError('date', 'Date is required'); valid = false; }
  if (!capacity || capacity < 1) { setFieldError('capacity', 'Capacity must be at least 1'); valid = false; }
  if (!valid) return;

  const body = { title, category, location, date: new Date(date).toISOString(), capacity, description };

  try {
    if (editMode && currentEventId) {
      await apiFetch(`/events/${currentEventId}`, { method: 'PUT', body: JSON.stringify(body) });
      showToast('Event updated successfully');
    } else {
      await apiFetch('/events', { method: 'POST', body: JSON.stringify(body) });
      showToast('Event created successfully');
    }
    navigateTo('events');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

function setFieldError(field, msg) {
  $(`#event-${field}-error`).textContent = msg;
  $(`#event-${field}`).parentElement.classList.add('has-error');
}

document.addEventListener('DOMContentLoaded', () => {
  loadDashboard();
});
