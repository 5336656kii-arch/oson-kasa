class QueryBuilder {
  constructor(table, client) {
    this.table = table;
    this.client = client;
    this.modifiers = [];
  }

  select(fields = '*') {
    this.action = 'select';
    return this;
  }
  
  insert(data) {
    this.action = 'insert';
    this.data = Array.isArray(data) ? data[0] : data;
    return this;
  }

  update(data) {
    this.action = 'update';
    this.data = data;
    return this;
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  eq(column, value) {
    this.modifiers.push({ type: 'eq', column, value });
    return this;
  }

  order(column, options) {
    return this;
  }

  then(onFulfilled, onRejected) {
    return this.execute().then(onFulfilled, onRejected);
  }

  async execute() {
    try {
      this.client.loadSession();
      const headers = { 'Content-Type': 'application/json' };
      if (this.client.token) {
        headers['Authorization'] = `Bearer ${this.client.token}`;
      }

      let res, data;
      const baseUrl = 'http://localhost:5000/api';
      
      if (this.action === 'select') {
        res = await fetch(`${baseUrl}/${this.table}`, { headers });
        data = await res.json();
        if (!res.ok) throw new Error(data.error);
        return { data, error: null };
      } else if (this.action === 'insert') {
        res = await fetch(`${baseUrl}/${this.table}`, {
          method: 'POST',
          headers,
          body: JSON.stringify(this.data)
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error);
        return { data: [data], error: null };
      } else if (this.action === 'update') {
        const idFilter = this.modifiers.find(m => m.type === 'eq' && m.column === 'id');
        if (!idFilter) throw new Error("ID kiritilmadi (Update)");
        res = await fetch(`${baseUrl}/${this.table}/${idFilter.value}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(this.data)
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error);
        return { data, error: null };
      } else if (this.action === 'delete') {
        const idFilter = this.modifiers.find(m => m.type === 'eq' && m.column === 'id');
        if (!idFilter) throw new Error("ID kiritilmadi (Delete)");
        res = await fetch(`${baseUrl}/${this.table}/${idFilter.value}`, {
          method: 'DELETE',
          headers
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error);
        return { data, error: null };
      }
    } catch (e) {
      return { data: null, error: { message: e.message } };
    }
  }
}

class MockSupabase {
  constructor() {
    this.token = null;
    this.user = null;
    this.listeners = [];
  }

  loadSession() {
    if (typeof localStorage !== 'undefined') {
       this.token = localStorage.getItem('sb-access_token');
       const u = localStorage.getItem('sb-user_data');
       if (u) {
         try { this.user = JSON.parse(u); } catch(e){}
       }
    }
  }

  saveSession(token, user) {
    this.token = token;
    // Ensure user ID is deterministic (tied to email) so local data is never lost across logins
    if (user && user.email) {
      user.id = user.email.toLowerCase();

      if (typeof localStorage !== 'undefined') {
        try {
          const saved = localStorage.getItem('oson_kassa_global_users');
          let globalUsers = saved ? JSON.parse(saved) : [];
          if (!globalUsers.some((u: any) => u.email === user.email.toLowerCase())) {
            globalUsers.push({
              email: user.email.toLowerCase(),
              shop_name: user.user_metadata?.shop_name || 'Noma\'lum',
              created_at: new Date().toISOString()
            });
            localStorage.setItem('oson_kassa_global_users', JSON.stringify(globalUsers));
          }
        } catch (e) {
          console.error("Error saving global users:", e);
        }
      }
    }
    this.user = user;
    if (typeof localStorage !== 'undefined') {
       localStorage.setItem('sb-access_token', token);
       localStorage.setItem('sb-user_data', JSON.stringify(user));
    }
    this.listeners.forEach(cb => cb('SIGNED_IN', { access_token: token, user }));
  }

  clearSession() {
    this.token = null;
    this.user = null;
    if (typeof localStorage !== 'undefined') {
       localStorage.removeItem('sb-access_token');
       localStorage.removeItem('sb-user_data');
    }
    this.listeners.forEach(cb => cb('SIGNED_OUT', null));
  }

  get auth() {
    return {
      getSession: async () => {
        this.loadSession();
        if (this.token && this.user) return { data: { session: { access_token: this.token, user: this.user } } };
        return { data: { session: null } };
      },
      getUser: async () => {
        this.loadSession();
        if (this.token && this.user) return { data: { user: this.user } };
        return { data: { user: null } };
      },
      onAuthStateChange: (cb) => {
        this.listeners.push(cb);
        return { data: { subscription: { unsubscribe: () => { this.listeners = this.listeners.filter(l => l !== cb) } } } };
      },
      signInWithPassword: async ({ email, password }) => {
        try {
          const res = await fetch('http://localhost:5000/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
          });
          const data = await res.json();
          if (res.ok) {
            this.saveSession(data.token, data.user);
            return { data: { session: data.session, user: data.user }, error: null };
          }
          return { data: null, error: { message: data.error } };
        } catch (e) {
          return { data: null, error: { message: 'Tarmoqqa ulanish xatosi (Lokal server o\'chiq bo\'lishi mumkin)' } };
        }
      },
      signUp: async ({ email, password, options }) => {
        try {
          const res = await fetch('http://localhost:5000/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, shop_name: options?.data?.shop_name })
          });
          const data = await res.json();
          if (res.ok) {
            this.saveSession(data.token, data.user);
            return { data: { session: data.session, user: data.user }, error: null };
          }
          return { data: null, error: { message: data.error } };
        } catch (e) {
          return { data: null, error: { message: 'Tarmoqqa ulanish xatosi (Lokal server o\'chiq bo\'lishi mumkin)' } };
        }
      },
      signOut: async () => {
        this.clearSession();
        return { error: null };
      }
    }
  }

  from(table) {
    return new QueryBuilder(table, this);
  }
}

export const supabase = new MockSupabase();
