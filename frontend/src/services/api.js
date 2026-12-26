const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/$/, '')

const getToken = () => localStorage.getItem('token')

async function request(path, options = {}) {
  const token = getToken()
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers = {
    Accept: 'application/json',
    ...options.headers,
  }
  if (!isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 15000)

  try {
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers, signal: controller.signal })
    clearTimeout(timeoutId)
    if (res.status === 204) return null
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || `Request gagal: ${res.status}`)
    return json
  } catch (err) {
    clearTimeout(timeoutId)
    throw err
  }
}

// Auth
export const loginUser = async (email, password) => {
  return request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
}

export const registerUser = async (email, password, name) => {
  return request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) })
}

export const logoutUser = async () => {
  try {
    await request('/auth/logout', { method: 'POST' })
  } catch (err) {
    void err
  }
  return { success: true }
}

// Categories (Live Supabase DB)
export const getCategories = async () => {
  return request('/categories')
}

// Products CRUD (100% Live REST API -> Supabase PostgreSQL, tanpa mock data)
export const getProducts = async (params = {}) => {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
  )
  const q = new URLSearchParams(cleanParams).toString()
  return request(`/products${q ? '?' + q : ''}`)
}

export const getProductById = async (id) => {
  return request(`/products/${encodeURIComponent(id)}`)
}

export const uploadProductImage = async (file) => {
  const formData = new FormData()
  formData.append('image', file)
  return request('/products/upload-image', {
    method: 'POST',
    body: formData,
  })
}

export const createProduct = async (data) => {
  return request('/products', { method: 'POST', body: JSON.stringify(data) })
}

export const updateProduct = async (id, data) => {
  return request(`/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) })
}

export const deleteProduct = async (id) => {
  return request(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

// Dashboard Stats (Live COUNT / SUM Aggregation from Supabase PostgreSQL)
export const getDashboardStats = async (params = {}) => {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
  )
  const q = new URLSearchParams(cleanParams).toString()
  return request(`/dashboard/stats${q ? '?' + q : ''}`)
}

// Order Management (Live Supabase DB)
export const createOrder = async (orderData) => {
  const res = await request('/orders', { method: 'POST', body: JSON.stringify(orderData) })
  if (res?.data) {
    const existing = getOrders()
    const updated = [res.data, ...existing.filter(o => o.id !== res.data.id)]
    try {
      localStorage.setItem('bibitunggul_orders', JSON.stringify(updated))
    } catch (err) {
      void err
    }
  }
  return res
}

export const fetchOrders = async (params = {}) => {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
  )
  const q = new URLSearchParams(cleanParams).toString()
  const res = await request(`/orders${q ? '?' + q : ''}`)
  const rows = Array.isArray(res?.data) ? res.data : []
  try {
    localStorage.setItem('bibitunggul_orders', JSON.stringify(rows))
  } catch (err) {
    void err
  }
  return rows
}

export const getOrders = () => {
  try {
    const saved = localStorage.getItem('bibitunggul_orders')
    if (saved) return JSON.parse(saved)
  } catch (err) {
    void err
  }
  return []
}

// Testimonials Management ("Kata Mereka") - local feature outside T5 core CRUD tables
const INITIAL_TESTIMONIALS = [
  {
    id: 'testi-1',
    name: 'Ibu Ratna Dewi',
    city: 'Bandung, Jawa Barat',
    product: 'Bibit Cabai Rawit & Tomat Ceri',
    rating: 5,
    date: '2 hari yang lalu',
    reviewText: 'Alhamdulillah bibit cabai rawit dan tomatnya sampai masih sangat segar dan daunnya hijau lebat. Pengemasan dengan polybag aman sekali pakai kardus tebal. Seller juga sangat ramah diajarin cara tanam awal lewat WA. Sangat memuaskan!',
    ssWa: 'https://images.unsplash.com/photo-1556742049-0a67c5574f73?w=500&auto=format&fit=crop&q=80',
    waSender: '+62 813-8821-xxxx',
    waMessage: 'Paket bibit cabai dan tomat sudah sampai min! Seger bgt ga ada yg layu, makasih bonus pupuknya yaa 🙏'
  },
  {
    id: 'testi-2',
    name: 'Bpk. Hendra Wijaya',
    city: 'Surabaya, Jawa Timur',
    product: 'Bibit Jeruk Santang Madu',
    rating: 5,
    date: '4 hari yang lalu',
    reviewText: 'Awalnya ragu pesan tanaman jarak jauh, tapi coba sistem COD ternyata aman banget! Kurir sampai, saya cek dulu polybagnya masih lembab dan pohonnya kokoh. Terima kasih BibitUnggul, pelayanan CS ramah dan responsif!',
    ssWa: 'https://images.unsplash.com/photo-1556740758-90de374c12ad?w=500&auto=format&fit=crop&q=80',
    waSender: '+62 852-1923-xxxx',
    waMessage: 'Min barang sudah saya bayar ke kurir COD tadi ya. Tanaman jeruknya mantap seger pol! Nanti order lagi 👍'
  },
  {
    id: 'testi-3',
    name: 'Ibu Siti Aminah',
    city: 'Yogyakarta',
    product: 'Bibit Melon Madu Cantaloupe',
    rating: 5,
    date: '1 minggu yang lalu',
    reviewText: 'Sudah 3 minggu setelah tanam, pertumbuhannya cepat sekali dan daunnya lebar-lebar. CS adminnya baik banget waktu saya tanya-tanya takaran pupuk dan jadwal siram sebelum beli via WA 0851-7118-9558. Sukses selalu!',
    ssWa: 'https://images.unsplash.com/photo-1516253593875-bd7ba052fbc5?w=500&auto=format&fit=crop&q=80',
    waSender: '+62 878-3921-xxxx',
    waMessage: 'Halo admin, mau lapor bibit melonnya udah mulai merambat sehat bgt nih. Makasih tips perawatannya min!'
  }
]

export const getTestimonials = () => {
  try {
    const saved = localStorage.getItem('bibitunggul_testimonials')
    if (saved) return JSON.parse(saved)
  } catch (err) {
    void err
  }
  try {
    localStorage.setItem('bibitunggul_testimonials', JSON.stringify(INITIAL_TESTIMONIALS))
  } catch (err) {
    void err
  }
  return INITIAL_TESTIMONIALS
}

export const createTestimonial = (data) => {
  const list = getTestimonials()
  const newTesti = {
    ...data,
    id: 'testi-' + Date.now(),
    date: 'Baru saja',
    rating: Number(data.rating) || 5
  }
  const updated = [newTesti, ...list]
  try {
    localStorage.setItem('bibitunggul_testimonials', JSON.stringify(updated))
  } catch (err) {
    void err
  }
  return { success: true, data: newTesti }
}

export const deleteTestimonial = (id) => {
  const list = getTestimonials()
  const filtered = list.filter(t => t.id !== id)
  try {
    localStorage.setItem('bibitunggul_testimonials', JSON.stringify(filtered))
  } catch (err) {
    void err
  }
  return { success: true }
}
