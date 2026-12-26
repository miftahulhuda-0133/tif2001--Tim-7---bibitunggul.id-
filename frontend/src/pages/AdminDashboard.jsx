import { useState, useEffect, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  getCategories,
  getProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  uploadProductImage,
  getDashboardStats,
  fetchOrders,
  getTestimonials,
  deleteTestimonial,
} from '../services/api'
import { useAuth } from '../context/AuthContext'
import AddTestimonialModal from '../components/AddTestimonialModal'

const rupiah = v => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(v) || 0)

const EMPTY_FORM = { name: '', description: '', price: '', stock: '', category: 'Sayuran', image_url: '' }

const CS_PHONE = '085171189558'
const CS_PHONE_INT = '6285171189558'

const CS_TEMPLATES = [
  {
    title: 'Konfirmasi Stok & Kualitas Bibit',
    desc: 'Untuk pembeli yang tanya kesiapan bibit sebelum order',
    text: 'Halo Kak! Bibit tanaman pilihan kami dalam kondisi segar, berakar sehat dalam polybag, dan siap kami kemas dengan pengaman khusus agar tiba dengan aman. Stok saat ini ready ya Kak, silakan bisa langsung diorder!'
  },
  {
    title: 'Konfirmasi Pembayaran COD (Bayar di Tempat)',
    desc: 'Untuk pembeli yang memilih sistem COD',
    text: 'Halo Kak! Pesanan sistem COD (Bayar di Tempat) sudah kami terima. Paket akan segera dikirim oleh kurir. Mohon siapkan uang tunai pas saat kurir tiba di alamat ya Kak. Terima kasih banyak!'
  },
  {
    title: 'Konfirmasi Rekening Resmi Transfer Bank',
    desc: 'Untuk pembeli yang konfirmasi nomor rekening transfer',
    text: 'Halo Kak! Rekening resmi kami adalah BCA: 827-0192-881 a.n PT Bibit Unggul Indonesia. Setelah transfer berhasil, mohon kirimkan bukti transfer di sini agar pesanan Kakak langsung kami proses packing. Terima kasih!'
  },
  {
    title: 'Konsultasi Cara Tanam & Perawatan',
    desc: 'Tips berkebun untuk pemula',
    text: 'Halo Kak! Saat bibit baru tiba, letakkan di tempat teduh selama 1-2 hari agar beradaptasi, lalu siram secukupnya di pagi hari. Setelah segar, bisa dipindahkan ke pot besar atau pekarangan dengan sinar matahari cukup.'
  }
]

export default function AdminDashboard() {
  const { user, logout, isAdmin } = useAuth()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState('products')

  // Live categories, products, pagination, and dashboard stats
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPrevPage: false })
  const [dashboardStats, setDashboardStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [productImgPreview, setProductImgPreview] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleteId, setDeleteId] = useState(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [page, setPage] = useState(1)

  // Orders state (live from Supabase)
  const [orders, setOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(false)

  // Testimonials state
  const [testimonials, setTestimonials] = useState(() => getTestimonials())
  const [showAddTestiModal, setShowAddTestiModal] = useState(false)
  const [zoomImg, setZoomImg] = useState(null)

  // CS Quick Messenger State
  const [csTargetPhone, setCsTargetPhone] = useState('')
  const [csCustomMsg, setCsCustomMsg] = useState(CS_TEMPLATES[0].text)
  const [copiedIdx, setCopiedIdx] = useState(null)

  const showToastMsg = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 4000)
  }

  // Debounce admin table search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const loadDashboardStats = useCallback(async () => {
    try {
      const res = await getDashboardStats()
      if (res?.data) setDashboardStats(res.data)
    } catch (e) {
      console.warn('Gagal memuat statistik dasbor:', e.message)
    }
  }, [])

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true)
    try {
      const rows = await fetchOrders({ limit: 50 })
      setOrders(rows)
    } catch (e) {
      setError('Gagal memuat pesanan: ' + e.message)
    } finally {
      setOrdersLoading(false)
    }
  }, [])

  const fetchProducts = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await getProducts({
        search: debouncedSearch,
        category: categoryFilter,
        page,
        limit: 10,
      })
      const list = Array.isArray(res?.data) ? res.data : []
      setProducts(list)
      if (res?.pagination) setPagination(res.pagination)
    } catch (e) {
      setError('Gagal memuat produk dari Supabase: ' + e.message)
      setProducts([])
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, categoryFilter, page])

  const loadTestimonials = () => {
    setTestimonials(getTestimonials())
  }

  useEffect(() => {
    if (!isAdmin()) {
      navigate('/admin/login')
      return
    }
    let active = true
    getCategories()
      .then(res => { if (active && Array.isArray(res?.data)) setCategories(res.data) })
      .catch(e => { console.warn('Gagal memuat kategori:', e.message) })

    getDashboardStats()
      .then(res => { if (active && res?.data) setDashboardStats(res.data) })
      .catch(e => { console.warn('Gagal memuat statistik dasbor:', e.message) })

    fetchOrders({ limit: 50 })
      .then(rows => { if (active) setOrders(rows) })
      .catch(e => { if (active) setError('Gagal memuat pesanan: ' + e.message) })

    return () => { active = false }
  }, [isAdmin, navigate])

  useEffect(() => {
    if (!isAdmin()) return
    let active = true
    getProducts({
      search: debouncedSearch,
      category: categoryFilter,
      page,
      limit: 10,
    })
      .then(res => {
        if (!active) return
        const list = Array.isArray(res?.data) ? res.data : []
        setProducts(list)
        setError('')
        if (res?.pagination) setPagination(res.pagination)
      })
      .catch(e => {
        if (!active) return
        setError('Gagal memuat produk dari Supabase: ' + e.message)
        setProducts([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [isAdmin, debouncedSearch, categoryFilter, page])

  const handleLogout = () => {
    logout()
    navigate('/admin/login')
  }

  const openCreate = () => {
    const defaultCategory = categories[0]?.name || 'Sayuran'
    setForm({ ...EMPTY_FORM, category: defaultCategory })
    setProductImgPreview('')
    setEditId(null)
    setFormError('')
    setShowForm(true)
  }

  const openEdit = (p) => {
    setForm({
      name: p.name || '',
      description: p.description || '',
      price: p.price ?? '',
      stock: p.stock ?? '',
      category: p.category || categories[0]?.name || 'Sayuran',
      image_url: p.image_url || ''
    })
    setProductImgPreview(p.image_url || '')
    setEditId(p.id)
    setFormError('')
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditId(null)
    setProductImgPreview('')
    setForm(EMPTY_FORM)
    setFormError('')
  }

  const handleChange = e => setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))

  // Upload Foto Produk ke Supabase Storage melalui REST API (multer memory buffer)
  const handleProductImageUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    if (!allowed.includes(file.type)) {
      setFormError('Hanya berkas JPEG, PNG, atau WebP yang diizinkan')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setFormError('Ukuran berkas maksimal 5MB')
      return
    }

    setUploadingImage(true)
    setFormError('')
    try {
      const res = await uploadProductImage(file)
      const cloudUrl = res?.data?.publicUrl || res?.data?.image_url
      if (!cloudUrl) throw new Error('Server tidak mengembalikan URL gambar cloud')
      setProductImgPreview(cloudUrl)
      setForm(prev => ({ ...prev, image_url: cloudUrl }))
      showToastMsg('✓ Foto berhasil diunggah ke Supabase Storage!')
    } catch (err) {
      setFormError(err.message || 'Gagal mengunggah gambar ke Supabase Storage')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!form.name.trim()) return setFormError('Nama bibit tanaman wajib diisi')
    if (form.price === '' || Number.isNaN(Number(form.price)) || Number(form.price) <= 0) {
      return setFormError('Harga harus berupa angka lebih dari 0')
    }

    setFormLoading(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description,
        category: form.category,
        image_url: form.image_url || productImgPreview || '',
        price: Number(form.price),
        stock: Number(form.stock) || 0,
      }

      if (editId) {
        await updateProduct(editId, payload)
        showToastMsg(`✓ Berhasil memperbarui data di Supabase: ${payload.name}`)
      } else {
        await createProduct(payload)
        showToastMsg(`✓ Berhasil menambahkan produk baru ke Supabase: ${payload.name}`)
      }

      await Promise.all([fetchProducts(), loadDashboardStats()])
      closeForm()
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan produk')
    } finally {
      setFormLoading(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      const target = products.find(p => p.id === id)
      await deleteProduct(id)
      setDeleteId(null)
      showToastMsg(`✓ Produk "${target?.name || ''}" berhasil dihapus dari Supabase`)
      await Promise.all([fetchProducts(), loadDashboardStats()])
    } catch (err) {
      setError('Gagal menghapus: ' + err.message)
    }
  }

  const handleDeleteTestimonial = (id) => {
    if (!window.confirm('Hapus testimoni ini?')) return
    deleteTestimonial(id)
    loadTestimonials()
    showToastMsg('✓ Testimoni berhasil dihapus')
  }

  const handleCopyTemplate = (text, idx) => {
    navigator.clipboard?.writeText(text)
    setCopiedIdx(idx)
    setTimeout(() => setCopiedIdx(null), 2500)
  }

  const handleSendDirectWA = (e) => {
    e.preventDefault()
    if (!csTargetPhone) return alert('Silakan masukkan nomor WhatsApp pembeli!')
    let cleanPhone = csTargetPhone.replace(/\D/g, '')
    if (cleanPhone.startsWith('0')) cleanPhone = '62' + cleanPhone.slice(1)
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(csCustomMsg)}`
    window.open(url, '_blank')
  }

  const handleChatCustomerOrder = (order) => {
    const isCod = order.paymentMethod === 'cod'
    let phone = (order.customer?.phone || '').replace(/\D/g, '')
    if (phone.startsWith('0')) phone = '62' + phone.slice(1)
    if (!phone) phone = CS_PHONE_INT

    const msg = encodeURIComponent(
      `Halo Kak ${order.customer?.name}! Ini CS Admin BibitUnggul mengenai pesanan #${order.id} (${order.product?.name}).\n\n` +
      `Metode pembayaran: ${isCod ? 'COD (Bayar di Tempat)' : 'Transfer Bank ' + (order.bankDetails?.bank || '')}.\n` +
      `Total: ${rupiah(order.grandTotal)}.\n` +
      `Alamat: ${order.customer?.address}, ${order.customer?.city}.\n\n` +
      `Apakah ada yang perlu kami konfirmasi kembali sebelum paket dikirim? Terima kasih! 🌱`
    )
    window.open(`https://wa.me/${phone}?text=${msg}`, '_blank')
  }

  const summary = dashboardStats?.summary

  return (
    <div className="min-h-screen bg-[#f4f7f0] text-[#1d3b29] font-sans">
      {/* Top Admin Navbar */}
      <header className="bg-[#14291c] px-6 py-3.5 flex items-center justify-between border-b border-[#24422e] sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🌱</span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-white font-extrabold tracking-tight text-lg">Bibit<span className="text-[#79a94b]">Unggul</span></span>
              <span className="bg-[#79a94b30] text-[#9bcf6b] text-[10px] font-bold px-2 py-0.5 rounded border border-[#79a94b50]">
                ADMIN · CLOUD LIVE
              </span>
            </div>
            <p className="text-[11px] text-[#719379]">CRUD Supabase PostgreSQL, Upload Cloud Storage &amp; Statistik COUNT/SUM</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:block text-right">
            <span className="block text-xs font-semibold text-white">{user?.user_metadata?.name || 'Administrator'}</span>
            <span className="text-[11px] text-[#719379]">{user?.email}</span>
          </div>
          <Link
            to="/"
            className="text-xs text-[#a3d98b] hover:text-white px-3 py-1.5 rounded-lg border border-[#2b5137] bg-[#1a3524] transition-colors"
          >
            Lihat Web Utama ↗
          </Link>
          <button
            onClick={handleLogout}
            className="text-xs font-bold text-red-300 hover:text-white px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 border border-red-800/40 transition-colors cursor-pointer"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        {toast && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl font-medium text-sm flex items-center justify-between shadow-sm">
            <span>{toast}</span>
            <button onClick={() => setToast('')} className="text-emerald-600 font-bold ml-4 cursor-pointer">✕</button>
          </div>
        )}

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-300 text-red-800 rounded-xl text-sm flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-red-600 font-bold ml-4 cursor-pointer">✕</button>
          </div>
        )}

        {/* Admin Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 mb-6 p-1.5 bg-[#e5eee0] rounded-2xl border border-[#d6e3cf] max-w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`py-2 px-4 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'products' ? 'bg-[#315f38] text-white shadow-sm' : 'text-[#355b38] hover:bg-[#d8e6d1]'
            }`}
          >
            <span>📦</span> Manajemen Produk ({summary?.totalProducts ?? pagination.total})
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('orders'); loadOrders() }}
            className={`py-2 px-4 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'orders' ? 'bg-[#315f38] text-white shadow-sm' : 'text-[#355b38] hover:bg-[#d8e6d1]'
            }`}
          >
            <span>📋</span> Pesanan Masuk ({summary?.totalOrders ?? orders.length})
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('testimonials'); loadTestimonials() }}
            className={`py-2 px-4 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'testimonials' ? 'bg-[#315f38] text-white shadow-sm' : 'text-[#355b38] hover:bg-[#d8e6d1]'
            }`}
          >
            <span>💬</span> Kata Mereka / Testimoni ({testimonials.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('cs')}
            className={`py-2 px-4 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'cs' ? 'bg-[#315f38] text-white shadow-sm' : 'text-[#355b38] hover:bg-[#d8e6d1]'
            }`}
          >
            <span>📱</span> Pusat CS Admin
          </button>
        </div>

        {/* ===================== TAB 1: CRUD PRODUK & STATISTIK ===================== */}
        {activeTab === 'products' && (
          <div>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl font-extrabold text-[#183d29]">Dasbor Ringkasan &amp; Manajemen Bibit</h1>
                <p className="text-sm text-[#5f7462]">Statistik real-time dari endpoint <code>GET /api/dashboard/stats</code> (COUNT/SUM) &amp; Supabase Storage</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={openCreate}
                  className="px-4 py-2.5 bg-[#315f38] hover:bg-[#254b2b] text-white font-bold text-sm rounded-xl flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <span>+</span> Tambah Bibit Baru (Cloud Upload)
                </button>
              </div>
            </div>

            {/* Live Stats Grid from GET /api/dashboard/stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <div className="bg-white p-5 rounded-2xl border border-[#e1e9dc] shadow-xs flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#eff5e9] flex items-center justify-center text-2xl">📦</div>
                <div>
                  <div className="text-2xl font-extrabold text-[#1d3b29]">{summary?.totalProducts ?? '—'}</div>
                  <div className="text-xs text-[#758474]">Total Bibit (COUNT)</div>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-[#e1e9dc] shadow-xs flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#eef7ee] flex items-center justify-center text-2xl">🌱</div>
                <div>
                  <div className="text-2xl font-extrabold text-[#315f38]">{summary?.totalStock ?? '—'}</div>
                  <div className="text-xs text-[#758474]">Total Stok Unit (SUM)</div>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-[#e1e9dc] shadow-xs flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#f5faef] flex items-center justify-center text-2xl">🧾</div>
                <div>
                  <div className="text-2xl font-extrabold text-[#2b5e36]">{summary?.totalOrders ?? '—'}</div>
                  <div className="text-xs text-[#758474]">Total Pesanan ({summary?.totalItemsSold ?? 0} terjual)</div>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-[#e1e9dc] shadow-xs flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#f0f9f1] flex items-center justify-center text-2xl">💰</div>
                <div>
                  <div className="text-lg font-extrabold text-[#1e5c2b]">{summary ? rupiah(summary.totalRevenue) : '—'}</div>
                  <div className="text-xs text-[#758474]">Omzet Aktif · Nilai Stok {dashboardStats?.products ? rupiah(dashboardStats.products.totalInventoryValue) : '—'}</div>
                </div>
              </div>
            </div>

            {/* Category Breakdown Strip */}
            {dashboardStats?.products?.byCategory?.length > 0 && (
              <div className="mb-6 bg-white rounded-2xl border border-[#e3ebd9] p-4 flex flex-wrap items-center gap-3">
                <span className="text-xs font-extrabold text-[#2f5b34] uppercase tracking-wider mr-2">Agregasi Kategori:</span>
                {dashboardStats.products.byCategory.map(cat => (
                  <div key={cat.category} className="px-3 py-1.5 rounded-xl bg-[#f4f9f1] border border-[#d7e6cf] text-xs font-semibold text-[#234a28]">
                    {cat.category}: <strong>{cat.count}</strong> produk · {cat.totalStock} stok · {rupiah(cat.inventoryValue)}
                  </div>
                ))}
              </div>
            )}

            {/* Data Table Card */}
            <div className="bg-white rounded-2xl border border-[#e3ebd9] shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#e8eee4] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#fafcfa]">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm">⌕</span>
                    <input
                      type="text"
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Cari nama bibit (ILIKE)..."
                      className="w-full pl-9 pr-4 py-2 border border-[#dce5d6] rounded-xl text-xs sm:text-sm outline-none focus:border-[#79a94b] bg-white"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={e => { setCategoryFilter(e.target.value); setPage(1) }}
                    className="border border-[#dce5d6] rounded-xl px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#79a94b] bg-white font-medium"
                  >
                    <option value="">Semua Kategori</option>
                    {categories.map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <button
                  onClick={() => { fetchProducts(); loadDashboardStats() }}
                  className="text-xs text-[#52744b] font-semibold hover:underline flex items-center gap-1 self-end sm:self-center cursor-pointer"
                >
                  🔄 Refresh Cloud Data
                </button>
              </div>

              {loading ? (
                <div className="p-12 text-center text-gray-500 text-sm">Memuat data produk dari Supabase...</div>
              ) : products.length === 0 ? (
                <div className="p-12 text-center text-gray-500">
                  <p className="text-base font-semibold text-[#1d3b29]">Tidak ada data bibit</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {debouncedSearch ? `Tidak ada bibit yang cocok dengan "${debouncedSearch}"` : 'Belum ada produk di database cloud.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="bg-[#f5f8f2] text-[#4d6350] text-[11px] font-bold uppercase tracking-wider border-b border-[#e6eee0]">
                          <th className="py-3.5 px-4 w-16">ID</th>
                          <th className="py-3.5 px-4">Foto Cloud &amp; Nama Bibit</th>
                          <th className="py-3.5 px-4">Kategori (FK)</th>
                          <th className="py-3.5 px-4">Harga</th>
                          <th className="py-3.5 px-4">Stok</th>
                          <th className="py-3.5 px-4 text-center">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#edf3e8]">
                        {products.map((item) => (
                          <tr key={item.id} className="hover:bg-[#fcfdfa] transition-colors">
                            <td className="py-4 px-4 text-xs text-[#7b917c] font-mono font-bold">#{item.id}</td>
                            <td className="py-4 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-xl bg-[#eff5e9] border border-[#d6e5cd] flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                                  {item.image_url ? (
                                    <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="text-2xl">🌱</span>
                                  )}
                                </div>
                                <div>
                                  <div className="font-bold text-[#1d3b29] text-sm">{item.name}</div>
                                  {item.description && (
                                    <div className="text-xs text-[#718572] line-clamp-1 max-w-xs">{item.description}</div>
                                  )}
                                  {item.image_url && item.image_url.includes('supabase.co/storage') && (
                                    <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">☁ Supabase Storage</div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <span className="inline-block bg-[#eff6ea] text-[#3e6837] text-xs font-semibold px-2.5 py-1 rounded-full border border-[#d7e8cb]">
                                {item.category || 'Lainnya'}
                              </span>
                            </td>
                            <td className="py-4 px-4 font-bold text-[#2e5d34]">{rupiah(item.price)}</td>
                            <td className="py-4 px-4">
                              <span className={`font-semibold ${Number(item.stock) === 0 ? 'text-red-600' : 'text-[#1d3b29]'}`}>
                                {item.stock} unit
                              </span>
                              {Number(item.stock) === 0 && <span className="ml-1 text-xs text-red-500 font-bold">(Habis)</span>}
                            </td>
                            <td className="py-4 px-4 text-center">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEdit(item)}
                                  className="px-2.5 py-1.5 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors cursor-pointer"
                                >
                                  ✏️ Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteId(item.id)}
                                  className="px-2.5 py-1.5 text-xs font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                                >
                                  🗑️ Hapus
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="px-5 py-3 border-t border-[#e8eee4] bg-[#fafcfa] flex items-center justify-between text-xs text-[#557058]">
                    <span>Halaman {pagination.page} / {Math.max(1, pagination.totalPages)} · Total {pagination.total} produk</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!pagination.hasPrevPage}
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                        className="px-3 py-1 rounded-lg border border-[#d6e3cf] bg-white disabled:opacity-40 cursor-pointer"
                      >
                        ← Prev
                      </button>
                      <button
                        type="button"
                        disabled={!pagination.hasNextPage}
                        onClick={() => setPage(p => p + 1)}
                        className="px-3 py-1 rounded-lg border border-[#d6e3cf] bg-white disabled:opacity-40 cursor-pointer"
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 2: PESANAN MASUK ===================== */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-[#183d29]">Daftar Pesanan Masuk</h1>
                <p className="text-sm text-[#5f7462]">Data pesanan asli dari tabel <code>orders</code> &amp; <code>order_items</code> di Supabase</p>
              </div>
              <button
                type="button"
                onClick={loadOrders}
                className="text-xs text-[#315f38] font-bold px-3.5 py-2 bg-white border border-[#cbe0c3] rounded-xl hover:bg-[#eff6ea] self-start cursor-pointer"
              >
                🔄 Refresh Pesanan
              </button>
            </div>

            {ordersLoading ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-[#e3ebd9] text-sm text-gray-500">Memuat pesanan dari Supabase...</div>
            ) : orders.length === 0 ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-[#e3ebd9]">
                <span className="text-4xl block mb-2">🌿</span>
                <p className="font-bold text-[#1d3b29]">Belum ada pesanan masuk</p>
                <p className="text-xs text-gray-400 mt-1">Ketika pembeli melakukan checkout, pesanan akan tersimpan di database Supabase.</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#e3ebd9] shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="bg-[#f5f8f2] text-[#4d6350] text-[11px] font-bold uppercase tracking-wider border-b border-[#e6eee0]">
                        <th className="py-3 px-4">No. Order</th>
                        <th className="py-3 px-4">Pembeli</th>
                        <th className="py-3 px-4">Bibit Dipesan</th>
                        <th className="py-3 px-4">Metode Bayar</th>
                        <th className="py-3 px-4">Total</th>
                        <th className="py-3 px-4 text-center">Konfirmasi WA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf3e8]">
                      {orders.map((ord) => {
                        const isCod = ord.paymentMethod === 'cod'
                        return (
                          <tr key={ord.id} className="hover:bg-[#fcfdfa] transition-colors">
                            <td className="py-4 px-4 font-mono font-bold text-xs text-[#2c5b32]">{ord.id}</td>
                            <td className="py-4 px-4">
                              <div className="font-bold text-[#1d3b29] text-xs">{ord.customer?.name}</div>
                              <div className="text-[11px] text-[#6b856f]">{ord.customer?.phone}</div>
                              <div className="text-[10px] text-gray-400 line-clamp-1 max-w-xs">{ord.customer?.address}, {ord.customer?.city}</div>
                            </td>
                            <td className="py-4 px-4">
                              <div className="font-semibold text-xs text-[#1d3b29]">{ord.product?.name}</div>
                              <div className="text-[11px] text-gray-400">{ord.quantity} polybag</div>
                            </td>
                            <td className="py-4 px-4">
                              <span className={`inline-block text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase ${
                                isCod ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                              }`}>
                                {isCod ? '📦 COD' : `💳 ${ord.paymentMethod || 'Transfer'}`}
                              </span>
                            </td>
                            <td className="py-4 px-4 font-black text-xs text-[#2a6633]">{rupiah(ord.grandTotal)}</td>
                            <td className="py-4 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => handleChatCustomerOrder(ord)}
                                className="px-3 py-1.5 bg-[#25D366] hover:bg-[#1eb856] text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <span>💬</span> Chat Pembeli
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 3: KELOLA TESTIMONI ===================== */}
        {activeTab === 'testimonials' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-[#183d29]">Kelola Testimoni ("Kata Mereka")</h1>
                <p className="text-sm text-[#5f7462]">Kelola ulasan teks dan foto screenshot chat WhatsApp pembeli yang ditampilkan di beranda.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTestiModal(true)}
                className="px-4 py-2.5 bg-[#315f38] hover:bg-[#254b2b] text-white font-bold text-xs sm:text-sm rounded-xl flex items-center gap-2 shadow-sm transition-all cursor-pointer self-start"
              >
                <span>+</span> Tambah Testimoni &amp; SS WA
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {testimonials.map(t => (
                <div key={t.id} className="bg-white rounded-2xl border border-[#e1ebd8] shadow-xs p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-extrabold text-sm text-[#183d29]">{t.name}</h4>
                        <span className="text-[11px] text-gray-500">{t.city}</span>
                      </div>
                      <span className="text-amber-500 font-bold text-xs">{'★'.repeat(t.rating || 5)}</span>
                    </div>
                    {t.product && (
                      <span className="inline-block text-[10px] font-bold text-[#2d5b32] bg-[#f0f7ec] px-2 py-0.5 rounded border border-[#d3e5cd]">
                        🌱 {t.product}
                      </span>
                    )}
                    <div className="p-3 bg-[#fafcf9] border border-[#eef4ea] rounded-xl text-xs text-[#314a34] italic leading-relaxed">
                      "{t.reviewText}"
                    </div>
                  </div>
                  <div className="space-y-2">
                    {t.ssWa && (
                      <div onClick={() => setZoomImg(t.ssWa)} className="relative rounded-xl overflow-hidden border border-[#d3e2cd] max-h-36 bg-black/5 cursor-zoom-in group">
                        <img src={t.ssWa} alt={`SS WA ${t.name}`} className="w-full h-32 object-cover" />
                      </div>
                    )}
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleDeleteTestimonial(t.id)}
                        className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                      >
                        🗑️ Hapus Testimoni
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== TAB 4: PUSAT CS ADMIN ===================== */}
        {activeTab === 'cs' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-extrabold text-[#183d29]">Pusat Layanan CS &amp; WhatsApp</h1>
              <p className="text-sm text-[#5f7462]">Fitur komunikasi pembeli sebelum transaksi COD / Transfer.</p>
            </div>
            <div className="p-6 bg-linear-to-r from-[#173e27] to-[#255e39] text-white rounded-3xl shadow-lg border border-[#34704b] flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-xs flex items-center justify-center text-3xl">📱</div>
                <div>
                  <span className="text-xs uppercase tracking-wider font-extrabold text-[#9bcf6b]">Customer Service Resmi</span>
                  <h3 className="text-2xl font-black tracking-tight mt-0.5 font-mono">{CS_PHONE}</h3>
                </div>
              </div>
              <a
                href={`https://wa.me/${CS_PHONE_INT}?text=Halo%20Admin%20BibitUnggul`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2.5 bg-[#25D366] hover:bg-[#1faa53] text-white font-extrabold text-xs rounded-xl shadow-md flex items-center gap-2"
              >
                <span>💬</span> Buka WhatsApp Web ↗
              </a>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-[#e2ebd8] shadow-sm">
                <h3 className="font-extrabold text-[#1d3b29] text-base mb-4">Kirim Pesan Cepat</h3>
                <form onSubmit={handleSendDirectWA} className="space-y-4">
                  <input
                    type="tel"
                    value={csTargetPhone}
                    onChange={e => setCsTargetPhone(e.target.value)}
                    placeholder="Contoh: 08123456789"
                    className="w-full border border-[#dce5d6] rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-[#79a94b]"
                  />
                  <textarea
                    rows="4"
                    value={csCustomMsg}
                    onChange={e => setCsCustomMsg(e.target.value)}
                    className="w-full border border-[#dce5d6] rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#79a94b] resize-none"
                  />
                  <button type="submit" className="w-full py-3 bg-[#315f38] text-white font-extrabold text-xs rounded-xl cursor-pointer">
                    📱 Kirim Pesan via WhatsApp
                  </button>
                </form>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-[#e2ebd8] shadow-sm space-y-2.5">
                <h3 className="font-extrabold text-[#1d3b29] text-base mb-2">Template Balasan</h3>
                {CS_TEMPLATES.map((tmpl, idx) => (
                  <div key={tmpl.title} className="p-3 rounded-xl border border-[#e4eedb] bg-[#fafcf9]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-[#1e4425]">{tmpl.title}</span>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => setCsCustomMsg(tmpl.text)} className="text-[10px] text-[#305934] font-bold px-2 py-1 rounded bg-[#e8f2e4] cursor-pointer">Pakai</button>
                        <button type="button" onClick={() => handleCopyTemplate(tmpl.text, idx)} className="text-[10px] text-emerald-800 font-bold px-2 py-1 rounded bg-emerald-100 cursor-pointer">
                          {copiedIdx === idx ? '✓ Tersalin' : 'Salin'}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#5e7762] line-clamp-2">{tmpl.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ===================== MODAL FORM: CREATE / EDIT PRODUCT (CLOUD UPLOAD) ===================== */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-[#e1e9dc] overflow-hidden my-auto max-h-[95vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#e8eee4] flex items-center justify-between bg-[#fbfcf9]">
              <div>
                <h3 className="font-extrabold text-[#1d3b29] text-base">
                  {editId ? '✏️ Edit Data Bibit' : '🌱 Tambah Bibit Tanaman Baru'}
                </h3>
                <p className="text-[11px] text-[#6a836e]">Foto diunggah melalui multipart memory buffer ke Supabase Storage</p>
              </div>
              <button onClick={closeForm} className="text-gray-400 hover:text-gray-700 font-bold text-lg cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#2c5b32] mb-1">Nama Bibit Tanaman *</label>
                <input
                  name="name"
                  type="text"
                  value={form.name}
                  onChange={handleChange}
                  required
                  placeholder="Contoh: Bibit Jahe Merah Unggul"
                  className="w-full border border-[#dce5d6] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm outline-none focus:border-[#79a94b]"
                />
              </div>

              <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#dbe7d4] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-black text-[#1e4425]">
                    ☁️ Foto Produk Bibit (Upload ke Supabase Storage)
                  </label>
                  {productImgPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setProductImgPreview('')
                        setForm(prev => ({ ...prev, image_url: '' }))
                      }}
                      className="text-[10px] text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                    >
                      ✕ Hapus Foto
                    </button>
                  )}
                </div>

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleProductImageUpload}
                  disabled={uploadingImage}
                  className="w-full text-xs text-gray-600 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#315f38] file:text-white hover:file:bg-[#244c2b] file:cursor-pointer shadow-xs"
                />

                {uploadingImage && (
                  <p className="text-xs text-emerald-700 font-semibold">Mengunggah gambar ke Supabase Storage...</p>
                )}

                {productImgPreview && !uploadingImage && (
                  <div className="flex items-center gap-4 p-3 bg-white rounded-xl border border-[#cfe0c7] shadow-xs">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 shrink-0">
                      <img src={productImgPreview} alt="Pratinjau Foto Cloud" className="w-full h-full object-cover" />
                    </div>
                    <div className="text-xs min-w-0">
                      <span className="font-bold text-[#1d3b29] block">✓ Tersimpan di Cloud Storage</span>
                      <p className="text-[10px] text-gray-500 mt-0.5 break-all">{productImgPreview}</p>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-gray-500">
                  Format didukung: JPEG, PNG, WebP (validasi MIME &amp; magic bytes, maks. 5MB).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#2c5b32] mb-1">Kategori</label>
                  <select
                    name="category"
                    value={form.category}
                    onChange={handleChange}
                    className="w-full border border-[#dce5d6] rounded-xl px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#79a94b] bg-white font-medium"
                  >
                    {categories.length > 0 ? (
                      categories.map(c => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))
                    ) : (
                      <>
                        <option value="Buah">Buah</option>
                        <option value="Sayuran">Sayuran</option>
                        <option value="Tanaman Hias">Tanaman Hias</option>
                        <option value="Rempah">Rempah</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#2c5b32] mb-1">Stok Tersedia (Unit)</label>
                  <input
                    name="stock"
                    type="number"
                    min="0"
                    value={form.stock}
                    onChange={handleChange}
                    placeholder="25"
                    className="w-full border border-[#dce5d6] rounded-xl px-3.5 py-2 text-xs sm:text-sm outline-none focus:border-[#79a94b]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2c5b32] mb-1">Harga Satuan (Rupiah) *</label>
                <input
                  name="price"
                  type="number"
                  min="500"
                  value={form.price}
                  onChange={handleChange}
                  required
                  placeholder="15000"
                  className="w-full border border-[#dce5d6] rounded-xl px-3.5 py-2 text-xs sm:text-sm outline-none focus:border-[#79a94b]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2c5b32] mb-1">Deskripsi &amp; Keunggulan</label>
                <textarea
                  name="description"
                  rows="3"
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Bibit pilihan siap tanam dalam polybag..."
                  className="w-full border border-[#dce5d6] rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#79a94b] resize-none"
                />
              </div>

              <div className="pt-3 border-t border-[#edf2ea] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeForm}
                  className="px-4 py-2 text-xs font-bold text-[#627765] hover:bg-[#eff4ec] rounded-xl transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formLoading || uploadingImage}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-[#315f38] hover:bg-[#23482a] rounded-xl shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {formLoading ? 'Menyimpan...' : editId ? 'Simpan Perubahan' : 'Tambahkan Bibit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddTestiModal && (
        <AddTestimonialModal
          onClose={() => setShowAddTestiModal(false)}
          onSuccess={(newTesti) => {
            setShowAddTestiModal(false)
            setTestimonials(prev => [newTesti, ...prev])
            showToastMsg('✓ Testimoni baru berhasil ditambahkan!')
          }}
        />
      )}

      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6 text-center shadow-2xl border border-red-100">
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto text-2xl mb-4">🗑️</div>
            <h4 className="text-base font-extrabold text-[#1d3b29] mb-1">Hapus Bibit Tanaman?</h4>
            <p className="text-xs text-[#718572] mb-6">Item akan dihapus permanen dari database Supabase.</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteId(null)}
                className="px-4 py-2 text-xs font-bold text-[#627765] bg-gray-100 hover:bg-gray-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteId)}
                className="px-5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomImg && (
        <div onClick={() => setZoomImg(null)} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs cursor-zoom-out">
          <div className="max-w-md w-full text-center">
            <img src={zoomImg} alt="Preview Foto SS WA" className="max-h-[85vh] w-auto mx-auto rounded-2xl shadow-2xl" />
            <p className="text-white text-xs mt-3 font-semibold">Klik di mana saja untuk menutup ✕</p>
          </div>
        </div>
      )}
    </div>
  )
}
