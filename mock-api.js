(function () {
  const STORAGE_KEY = 'makerspacehub_demo_state_v1';
  const AUTH_KEY = 'makerspacehub_auth_v1';

  function ensureInitialState() {
    const defaultState = {
      users: {
        student1: { id: 1, username: 'student1', password: 'pass123', name: 'Joseph Resto', role: 'student' },
        staff1: { id: 2, username: 'staff1', password: 'admin456', name: 'Luis Vazquez', role: 'staff' }
      },
      equipment: [
        { id: 1, name: 'Bambu Labs P1S', category: '3D Printer', status: 'Available' },
        { id: 2, name: 'Laser Cutter', category: 'Laser Cutter', status: 'Reserved' },
        { id: 3, name: 'Oscilloscope', category: 'Electronics', status: 'Available' },
        { id: 4, name: 'Soldering Station', category: 'Electronics', status: 'Maintenance' },
        { id: 5, name: 'Bambu Labs H2S', category: '3D Printer', status: 'Available' }
      ],
      reservations: [
        {
          id: 1,
          equipment_id: 2,
          equipment_name: 'Laser Cutter',
          user_id: 1,
          user_name: 'Joseph Resto',
          start_time: '2026-08-16T09:00',
          end_time: '2026-08-16T11:00',
          notes: 'Course project',
          status: 'Active'
        }
      ],
      tickets: [
        {
          id: 1,
          equipment_id: 4,
          equipment_name: 'Soldering Station',
          reported_by_id: 1,
          reported_by_name: 'Joseph Resto',
          description: 'Power switch is intermittently failing.',
          priority: 'High',
          status: 'Open',
          created_at: '2026-08-14T13:20:00'
        }
      ]
    };

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultState));
      return defaultState;
    }

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.equipment || !parsed.users) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultState));
        return defaultState;
      }
      return parsed;
    } catch (error) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultState));
      return defaultState;
    }
  }

  function readState() {
    return ensureInitialState();
  }

  function writeState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function readAuth() {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (error) { return null; }
  }

  function writeAuth(user) {
    if (user) localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    else localStorage.removeItem(AUTH_KEY);
  }

  function jsonResponse(body, status = 200) {
    return Promise.resolve(new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' }
    }));
  }

  function parseBody(body) {
    if (!body) return {};
    if (typeof body === 'string') {
      try { return JSON.parse(body); } catch (error) { return {}; }
    }
    return body;
  }

  function getAuthUser() {
    const auth = readAuth();
    if (!auth || !auth.username) return null;
    const state = readState();
    return state.users[auth.username] ? { ...state.users[auth.username] } : null;
  }

  function normalizeEquipment(eq) {
    return {
      id: eq.id,
      name: eq.name,
      category: eq.category,
      status: eq.status
    };
  }

  function normalizeReservation(r) {
    return {
      id: r.id,
      equipment_id: r.equipment_id,
      equipment_name: r.equipment_name,
      user_id: r.user_id,
      user_name: r.user_name,
      start_time: r.start_time,
      end_time: r.end_time,
      notes: r.notes || '',
      status: r.status
    };
  }

  function normalizeTicket(t) {
    return {
      id: t.id,
      equipment_id: t.equipment_id,
      equipment_name: t.equipment_name,
      reported_by_id: t.reported_by_id,
      reported_by_name: t.reported_by_name,
      description: t.description,
      priority: t.priority,
      status: t.status,
      created_at: t.created_at
    };
  }

  const originalFetch = window.fetch.bind(window);

  window.fetch = function patchedFetch(input, init = {}) {
    const requestUrl = typeof input === 'string' ? input : input && input.url ? input.url : '';
    const url = new URL(requestUrl || '/', window.location.href);
    const method = (init.method || 'GET').toUpperCase();
    const path = url.pathname;

    if (!path.startsWith('/api/')) {
      return originalFetch(input, init);
    }

    const state = readState();

    if (path === '/api/login' && method === 'POST') {
      const payload = parseBody(init.body);
      const username = String(payload.username || '').trim();
      const password = String(payload.password || '');
      const user = state.users[username];

      if (!user || user.password !== password) {
        return jsonResponse({ success: false, message: 'Invalid username or password.' }, 401);
      }

      writeAuth({ username: user.username, role: user.role, name: user.name });
      return jsonResponse({
        success: true,
        message: 'Login successful.',
        user: { id: user.id, username: user.username, name: user.name, role: user.role }
      }, 200);
    }

    if (path === '/api/me') {
      const authUser = getAuthUser();
      if (!authUser) {
        return jsonResponse({ success: false, message: 'Not authenticated' }, 401);
      }
      return jsonResponse({ success: true, user: authUser }, 200);
    }

    if (path === '/api/logout') {
      writeAuth(null);
      return jsonResponse({ success: true, message: 'Logged out' }, 200);
    }

    if (path === '/api/equipment' && method === 'GET') {
      return jsonResponse({ success: true, equipment: state.equipment.map(normalizeEquipment) }, 200);
    }

    if (path === '/api/equipment/available' && method === 'GET') {
      const available = state.equipment.filter(eq => eq.status === 'Available').map(normalizeEquipment);
      return jsonResponse({ success: true, equipment: available }, 200);
    }

    if (path === '/api/stats' && method === 'GET') {
      const stats = {
        available: state.equipment.filter(eq => eq.status === 'Available').length,
        reserved: state.equipment.filter(eq => eq.status === 'Reserved').length,
        maintenance: state.equipment.filter(eq => eq.status === 'Maintenance').length,
        open_tickets: state.tickets.filter(ticket => ticket.status !== 'Resolved' && ticket.status !== 'Closed').length
      };
      return jsonResponse({ success: true, stats }, 200);
    }

    if (path === '/api/reservations' && method === 'GET') {
      return jsonResponse({ success: true, reservations: state.reservations.map(normalizeReservation) }, 200);
    }

    if (path === '/api/reservations' && method === 'POST') {
      const authUser = getAuthUser();
      if (!authUser) {
        return jsonResponse({ success: false, message: 'Please log in first.' }, 401);
      }

      const payload = parseBody(init.body);
      const equipmentId = Number(payload.equipment_id);
      const equipment = state.equipment.find(eq => eq.id === equipmentId);

      if (!equipment || equipment.status !== 'Available') {
        return jsonResponse({ success: false, message: 'That equipment is not available.' }, 400);
      }

      const startTime = String(payload.start_time || '').trim();
      const endTime = String(payload.end_time || '').trim();
      if (!startTime || !endTime) {
        return jsonResponse({ success: false, message: 'Start and end times are required.' }, 400);
      }

      const newReservation = {
        id: Date.now(),
        equipment_id: equipment.id,
        equipment_name: equipment.name,
        user_id: authUser.id,
        user_name: authUser.name,
        start_time: startTime,
        end_time: endTime,
        notes: String(payload.notes || ''),
        status: 'Active'
      };

      equipment.status = 'Reserved';
      state.reservations.unshift(newReservation);
      writeState(state);
      return jsonResponse({ success: true, reservation: normalizeReservation(newReservation) }, 201);
    }

    if (path === '/api/tickets' && method === 'GET') {
      const authUser = getAuthUser();
      if (!authUser) {
        return jsonResponse({ success: false, message: 'Please log in first.' }, 401);
      }

      const filtered = authUser.role === 'staff'
        ? state.tickets
        : state.tickets.filter(ticket => ticket.reported_by_id === authUser.id);

      return jsonResponse({ success: true, tickets: filtered.map(normalizeTicket) }, 200);
    }

    if (path === '/api/tickets' && method === 'POST') {
      const authUser = getAuthUser();
      if (!authUser) {
        return jsonResponse({ success: false, message: 'Please log in first.' }, 401);
      }

      const payload = parseBody(init.body);
      const equipmentId = Number(payload.equipment_id);
      const equipment = state.equipment.find(eq => eq.id === equipmentId);
      if (!equipment) {
        return jsonResponse({ success: false, message: 'Choose a valid equipment item.' }, 400);
      }

      const description = String(payload.description || '').trim();
      if (!description) {
        return jsonResponse({ success: false, message: 'Please describe the issue.' }, 400);
      }

      const priority = String(payload.priority || 'Medium');
      const newTicket = {
        id: Date.now(),
        equipment_id: equipment.id,
        equipment_name: equipment.name,
        reported_by_id: authUser.id,
        reported_by_name: authUser.name,
        description,
        priority,
        status: 'Open',
        created_at: new Date().toISOString()
      };

      equipment.status = 'Maintenance';
      state.tickets.unshift(newTicket);
      writeState(state);
      return jsonResponse({ success: true, ticket: normalizeTicket(newTicket) }, 201);
    }

    if (path.startsWith('/api/tickets/') && method === 'PATCH') {
      const authUser = getAuthUser();
      if (!authUser || authUser.role !== 'staff') {
        return jsonResponse({ success: false, message: 'Only staff can update tickets.' }, 403);
      }

      const ticketId = Number(path.split('/').pop());
      const ticket = state.tickets.find(item => item.id === ticketId);
      if (!ticket) {
        return jsonResponse({ success: false, message: 'Ticket not found.' }, 404);
      }

      const payload = parseBody(init.body);
      ticket.status = String(payload.status || ticket.status);
      writeState(state);
      return jsonResponse({ success: true, ticket: normalizeTicket(ticket) }, 200);
    }

    return jsonResponse({ success: false, message: 'Endpoint not found' }, 404);
  };
})();
