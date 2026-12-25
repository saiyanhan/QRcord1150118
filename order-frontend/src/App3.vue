<script setup>
import { onMounted, onUnmounted, watch, ref, computed } from 'vue'
import { useMenu } from './js/useMenu.js'
import { useCart } from './js/useCart.js'
import { useAdmin } from './js/useAdmin.js'
import { useBanner } from './js/useBanner.js'
import { useHistory } from './js/useHistory.js'
import { useOrders } from './js/useOrders.js'

// --- 頁面切換 ---
const currentView = ref('menu') // 'menu' 或 'admin' 或 'orders'

// --- 菜單 ---
const { menuData, activeCategory, fetchMenu, scrollToCategory } = useMenu()

// --- 購物車 ---
const {
  cart, isModalOpen, isCartModalOpen, selectedDish, orderQuantity, tempSelections,
  totalAmount, cartCount,
  addToCart, closeModal, openCartModal, closeCartModal, confirmOrder, removeFromCart, increaseQuantity, submitOrder, initCart
} = useCart()

// --- 管理後台 ---
const {
  newDish, categoryList, isUploading, fetchCategories, uploadImage, addDish, updateDish, toggleDishAvailability, deleteDish,
  addOptionGroup, removeOptionGroup, addOptionValue, removeOptionValue,
  reorderCategories, reorderDishes
} = useAdmin()

// --- 橫幅公告／留言板 ---
const {
  shopInfo, editShopInfo, resetEditShopInfo,
  addMessage, removeMessage, saveShopInfo, handleBannerImageUpload
} = useBanner(uploadImage)

// --- 歷史紀錄（上一步 / 下一步 / 一鍵儲存） ---
const {
  modifiedDishIds, historyStack, historyIndex, hasUnsavedChanges, isSavingAll,
  initHistory, recordHistory, checkDirty, undo, redo, saveAllChanges, markDishSaved
} = useHistory({
  currentView,
  shopInfo,
  editShopInfo,
  menuData,
  updateDish,
  saveShopInfo
})

// --- 即時訂單（接單系統用） ---
const {
  orders, orderSteps, deleteSteps, editingDrafts, isLoadingOrders, fetchOrders,
  soundEnabled, toggleSound,
  historyOrders, isLoadingHistory, historyDate, historyStatus, fetchHistoryOrders, restoreOrder,
  startPreparing, askConfirm, cancelConfirm, acceptOrder,
  toggleEditMenu, askDelete, cancelDelete, deleteOrder,
  updateDraftItemQty, removeDraftItem, applyDraftItem, saveOrderEdit,
  startPolling, stopPolling
} = useOrders()

// 接單系統分頁：'active'（待處理/製作中） | 'today'（當日已完成） | 'history'（歷史訂單）
const orderTab = ref('active')

const switchOrderTab = (tab) => {
  orderTab.value = tab
  if (tab === 'active') {
    fetchOrders()
  } else if (tab === 'today') {
    const now = new Date()
    const today = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
    historyDate.value = today
    historyStatus.value = 'accepted'
    fetchHistoryOrders(today, 'accepted')
  } else if (tab === 'history') {
    fetchHistoryOrders(historyDate.value, historyStatus.value)
  }
}

// 計算目前顯示的歷史/當日清單總營業額（只加總已完成 accepted 的單）
const historyTotalAmount = computed(() =>
  historyOrders.value
    .filter(o => o.status === 'accepted')
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
)

// --- 匯出營業額 / 熱銷統計 / 訂單明細 CSV ---
const exportOrdersCSV = () => {
  const list = historyOrders.value || []
  if (list.length === 0) {
    alert('目前沒有可匯出的訂單資料喔！')
    return
  }

  // 只統計「已完成 (accepted)」的訂單作為營收與熱銷依據
  const acceptedOrders = list.filter(o => o.status === 'accepted')
  const totalSales = acceptedOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
  const orderCount = acceptedOrders.length
  const avgPrice = orderCount > 0 ? Math.round(totalSales / orderCount) : 0

  // 計算熱銷排行
  const dishStats = {}
  acceptedOrders.forEach(order => {
    (order.items || []).forEach(item => {
      if (!dishStats[item.name]) {
        dishStats[item.name] = { qty: 0, revenue: 0 }
      }
      dishStats[item.name].qty += Number(item.quantity || 0)
      dishStats[item.name].revenue += Number(item.totalPrice || 0)
    })
  })
  const ranking = Object.entries(dishStats)
    .map(([name, info]) => ({ name, ...info }))
    .sort((a, b) => b.qty - a.qty)

  // 安全處理 CSV 特殊字元（逗號、雙引號、換行）
  const escapeCSV = (val) => {
    const str = String(val ?? '')
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const rows = []
  const reportDate = historyDate.value || '未指定日期'

  // 區塊 1：營收摘要
  rows.push(['【喵子食堂 營收統計報表】'])
  rows.push(['統計日期', reportDate])
  rows.push(['已完成單數', orderCount])
  rows.push(['總營業額', totalSales])
  rows.push(['平均客單價', avgPrice])
  rows.push([])

  // 區塊 2：熱銷排行
  rows.push(['【熱銷餐點排行】'])
  rows.push(['排名', '餐點名稱', '售出份數', '銷售額'])
  ranking.forEach((item, idx) => {
    rows.push([idx + 1, item.name, item.qty, item.revenue])
  })
  rows.push([])

  // 區塊 3：訂單明細
  rows.push(['【訂單明細】'])
  rows.push(['時間', '桌號', '狀態', '餐點內容', '訂單金額'])
  list.forEach(order => {
    const timeStr = new Date(order.created_at).toLocaleTimeString('zh-TW', {
      hour: '2-digit',
      minute: '2-digit'
    })
    const statusText = order.status === 'accepted' ? '已完成' : (order.status === 'delete' ? '已刪除' : order.status)
    const itemsText = (order.items || [])
      .map(i => {
        const opts = i.options && Object.keys(i.options).length
          ? `[${Object.values(i.options).filter(Boolean).join('/')}]`
          : ''
        return `${i.name} x${i.quantity}${opts}`
      })
      .join('；')
    rows.push([timeStr, order.table_num, statusText, itemsText, order.total_amount])
  })

  // 加上 UTF-8 BOM (\uFEFF) 避免 Excel 開啟中文亂碼
  const csvContent = '\uFEFF' + rows.map(r => r.map(escapeCSV).join(',')).join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = `喵子食堂_營收報表_${reportDate}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// 只有在進入「接單系統」畫面時才開始每 5 秒抓一次新訂單，切回其他頁或離開時停止
watch(currentView, (view) => {
  if (view === 'orders') {
    orderTab.value = 'active'
    startPolling(5000)
  } else {
    stopPolling()
  }
})

// --- 訂單編輯：加新餐點 / 換菜 / 改客製化 ---
// 記錄目前彈窗是在編輯哪一筆訂單的哪一項：{ orderId, itemIndex }（itemIndex 為 null 代表加新菜）
const editingOrderTarget = ref(null)
// 控制「挑選要加入/更換的餐點」小彈窗
const isDishPickerOpen = ref(false)

// 1. 按下「＋ 加新餐點」
const openOrderAddDish = (orderId) => {
  editingOrderTarget.value = { orderId, itemIndex: null }
  isDishPickerOpen.value = true
}

// 2. 按下單一品項的「換菜 / 客製」
const openOrderEditItem = (orderId, itemIndex, currentItem) => {
  editingOrderTarget.value = { orderId, itemIndex }
  const allDishes = menuData.value.flatMap(g => g.dishes)
  const foundDish = allDishes.find(d => d.name === currentItem.name)

  if (foundDish) {
    openOrderDishModal(foundDish, currentItem)
  } else {
    isDishPickerOpen.value = true
  }
}

// 從挑菜清單選好某道菜後 → 開啟客製化彈窗
const pickDishForOrder = (dish) => {
  isDishPickerOpen.value = false
  openOrderDishModal(dish, null)
}

// 開啟你原本的「點餐客製化彈窗」並預填資料
const openOrderDishModal = (dish, existingItem = null) => {
  selectedDish.value = dish
  orderQuantity.value = existingItem ? existingItem.quantity : 1

  const preset = {}
  if (dish.options && dish.options.length > 0) {
    dish.options.forEach(group => {
      const oldLabel = existingItem?.options?.[group.title]
      const matched = group.values.find(v => v.label === oldLabel)
      preset[group.title] = matched || group.values[0]
    })
  }
  tempSelections.value = preset
  isModalOpen.value = true
}

// 攔截原本彈窗的「確認」按鈕
const handleModalConfirm = () => {
  if (!editingOrderTarget.value) {
    confirmOrder()
    return
  }

  const dish = selectedDish.value
  const optionsObj = {}
  let extraSum = 0

  if (dish.options && dish.options.length > 0) {
    dish.options.forEach(group => {
      const picked = tempSelections.value[group.title]
      if (picked) {
        optionsObj[group.title] = picked.label
        extraSum += Number(picked.extraPrice || 0)
      }
    })
  }

  const unitPrice = Number(dish.price) + extraSum
  const newItem = {
    id: Date.now(),
    name: dish.name,
    price: dish.price,
    quantity: orderQuantity.value,
    options: optionsObj,
    totalPrice: unitPrice * orderQuantity.value
  }

  applyDraftItem(
    editingOrderTarget.value.orderId,
    editingOrderTarget.value.itemIndex,
    newItem
  )

  editingOrderTarget.value = null
  isModalOpen.value = false
}

// 關閉客製化彈窗時順便清掉編輯目標
const handleModalClose = () => {
  editingOrderTarget.value = null
  closeModal()
}

// --- 分類內嵌新增表單 ---
const expandedCategoryId = ref(null)
const toggleAddForm = (categoryId) => {
  if (expandedCategoryId.value === categoryId) {
    expandedCategoryId.value = null
  } else {
    expandedCategoryId.value = categoryId
    newDish.value = { name: '', price: '', category_id: categoryId, note: '', image_url: '', options: [], is_available: true }
  }
}

// --- 登入彈窗 ---
const isLoginModalOpen = ref(false)
const loginEmail = ref('')
const loginPassword = ref('')
const loginError = ref('')

const handleLoginClick = (e) => {
  e.preventDefault()
  isLoginModalOpen.value = true
}

const closeLoginModal = () => {
  isLoginModalOpen.value = false
  loginError.value = ''
}

const handleLogin = async () => {
  try {
    const axios = (await import('axios')).default
    const API_BASE = `http://${window.location.hostname}:3000`
    const res = await axios.post(`${API_BASE}/api/login`, {
      email: loginEmail.value,
      password: loginPassword.value
    })
    if (res.data?.data?.token) {
      localStorage.setItem('nya_token', res.data.data.token)
      closeLoginModal()
      currentView.value = 'admin'
      resetEditShopInfo()
      fetchMenu().then(() => {
        initHistory()
      })
      fetchCategories()
    }
  } catch (err) {
    loginError.value = '帳號或密碼錯誤，請再試一次。'
  }
}

const handleLogout = () => {
  localStorage.removeItem('nya_token')
  currentView.value = 'menu'
}

// --- 後台餐點操作轉接 ---
const handleImageUpload = (e, targetDish = null) => {
  const file = e.target.files[0]
  if (file) uploadImage(file, targetDish)
}

const handleAdd = async () => {
  await addDish(() => {
    fetchMenu().then(() => {
      initHistory()
    })
    expandedCategoryId.value = null
  })
}

const handleUpdate = async (dish) => {
  const ok = await updateDish(dish)
  if (ok) markDishSaved(dish)
}

const handleDelete = async (dishId) => {
  await deleteDish(dishId, () => {
    fetchMenu().then(() => {
      initHistory()
    })
  })
}

// --- 分類拖曳排序（管理後台 nav）---
const draggedCatIndex = ref(null)
const dragOverCatIndex = ref(null)

const onCatDragStart = (index) => {
  draggedCatIndex.value = index
}
const onCatDragEnter = (index) => {
  dragOverCatIndex.value = index
}
const onCatDragEnd = () => {
  draggedCatIndex.value = null
  dragOverCatIndex.value = null
}
const onCatDrop = async (index) => {
  if (draggedCatIndex.value === null || draggedCatIndex.value === index) {
    onCatDragEnd()
    return
  }
  const newData = [...menuData.value]
  const [moved] = newData.splice(draggedCatIndex.value, 1)
  newData.splice(index, 0, moved)
  menuData.value = newData
  onCatDragEnd()
  recordHistory()

  const orderIds = newData.map(g => g.dishes[0]?.category_id).filter(Boolean)
  if (orderIds.length > 0) await reorderCategories(orderIds)
}

// --- 餐點拖曳排序（同分類內）---
const draggedDish = ref({ groupIndex: null, dishIndex: null })
const dragOverDish = ref({ groupIndex: null, dishIndex: null })

const onDishDragStart = (groupIndex, dishIndex) => {
  draggedDish.value = { groupIndex, dishIndex }
}
const onDishDragEnter = (groupIndex, dishIndex) => {
  if (draggedDish.value.groupIndex === groupIndex) {
    dragOverDish.value = { groupIndex, dishIndex }
  }
}
const onDishDragEnd = () => {
  draggedDish.value = { groupIndex: null, dishIndex: null }
  dragOverDish.value = { groupIndex: null, dishIndex: null }
}
const onDishDrop = async (groupIndex, dishIndex) => {
  if (draggedDish.value.groupIndex !== groupIndex || draggedDish.value.dishIndex === null) {
    onDishDragEnd()
    return
  }
  if (draggedDish.value.dishIndex === dishIndex) {
    onDishDragEnd()
    return
  }

  const group = menuData.value[groupIndex]
  const dishes = [...group.dishes]
  const [moved] = dishes.splice(draggedDish.value.dishIndex, 1)
  dishes.splice(dishIndex, 0, moved)
  group.dishes = dishes
  onDishDragEnd()
  recordHistory()

  const orderIds = dishes.map(d => d.id)
  await reorderDishes(orderIds)
}

let oldCatName = ''

const saveCategoryName = async (group) => {
  const newName = group.name.trim()
  if (!newName || newName === oldCatName) {
    group.name = oldCatName
    return
  }
  const catId = group.dishes[0]?.category_id
  if (!catId) return

  const ok = await updateCategoryName(catId, newName)
  if (ok) {
    if (activeCategory.value === oldCatName) activeCategory.value = newName
    oldCatName = newName
  } else {
    group.name = oldCatName
  }
}

const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  })
}

const scrollToQR = () => {
  const el = document.getElementById('qr-code-section')
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

// --- 桌號 QR Code 產生器 ---
// --- 桌號 QR Code 產生器 ---
const qrTableNum = ref('1')
const qrBaseUrl = ref(window.location.origin) // 預設抓目前網址，也可手動改成 http://192.168.x.x:5173

const qrUrl = computed(() => {
  const base = (qrBaseUrl.value || window.location.origin).trim().replace(/\/+$/, '')
  const table = encodeURIComponent(qrTableNum.value.trim() || '1')
  return `${base}/?shop=meowzi&table=${table}`
})
const qrImageUrl = computed(() => {
  return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(qrUrl.value)}`
})

const downloadQRCode = async () => {
  try {
    const res = await fetch(qrImageUrl.value)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `喵子食堂_桌號${qrTableNum.value.trim() || '1'}_QRCode.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  } catch (err) {
    window.open(qrImageUrl.value, '_blank')
  }
}

const copyQRUrl = async () => {
  try {
    await navigator.clipboard.writeText(qrUrl.value)
    alert('已複製點餐連結！')
  } catch {
    prompt('請手動複製連結：', qrUrl.value)
  }
}

// --- 生命週期 ---
onMounted(() => {
  fetchMenu()
  initCart()
})

onUnmounted(() => {
  stopPolling()
})

watch([isModalOpen, isCartModalOpen, isLoginModalOpen, isDishPickerOpen], ([m1, m2, m3, m4]) => {
  document.body.style.overflow = (m1 || m2 || m3 || m4) ? 'hidden' : ''
})
</script>

<template>
  <div class="nya-app">

    <!-- Header -->
    <header class="main-header">
      <div class="header-flex">
        <a class="header-brand" href="#">
          <img src="/images/logo.png" alt="Logo" class="header-logo">
          <span class="brand-text">喵子食堂1215</span>
        </a>
        <nav class="header-menu">
          <ul class="header-nav">
            <li v-if="currentView === 'menu'">
              <a href="#" class="header-link" @click="handleLoginClick">登入</a>
            </li>
            <template v-else>
              <li>
                <a
                  href="#"
                  class="header-link"
                  @click.prevent="currentView = currentView === 'orders' ? 'admin' : 'orders'"
                >
                  {{ currentView === 'orders' ? '管理後台' : '接單系統' }}
                </a>
              </li>
              <li>
                <a href="#" class="header-link" @click="handleLogout">登出</a>
              </li>
            </template>
          </ul>
        </nav>
      </div>
    </header>

    <!-- 顧客點餐頁 -->
    <main v-if="currentView === 'menu'" class="main-content">
      <section
        class="shop-banner"
        :style="{ backgroundImage: 'url(' + (shopInfo.banner_url || '/images/banner.jpg') + ')' }"
      >
        <div class="banner-overlay">
          <div class="banner-info">
            <h1
              v-if="shopInfo.title?.trim()"
              class="shop-title"
              :style="{ color: shopInfo.titleColor || '#ffffff', fontSize: (shopInfo.titleSize || 32) + 'px' }"
            >
              {{ shopInfo.title }}
            </h1>
            <p
              v-for="msg in shopInfo.messages"
              :key="msg.id"
              class="shop-desc"
              :style="{ color: msg.color, fontSize: msg.size + 'px' }"
            >
              {{ msg.text?.trim() ? msg.text : '\u00A0' }}
            </p>
          </div>
        </div>
      </section>

      <nav class="category-nav">
        <div class="container nav-scroll-wrapper">
          <button
            v-for="group in menuData" :key="group.name"
            :class="['nav-item', { active: activeCategory === group.name }]"
            @click="scrollToCategory(group.name)"
          >
            {{ group.name }}
          </button>
        </div>
      </nav>

      <div class="container">
        <section v-for="group in menuData" :key="group.name" :id="'cat-' + group.name" class="menu-group">
          <h2 class="category-title">{{ group.name }}</h2>
          <div class="dishes-grid">
            <div
              v-for="dish in group.dishes"
              :key="dish.id"
              class="dish-card"
              :style="dish.is_available === false ? { opacity: 0.55, filter: 'grayscale(0.8)' } : {}"
            >
              <div class="dish-detail">
                <h4 class="dish-name" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <span>{{ dish.name }}</span>
                  <span
                    v-if="dish.is_available === false"
                    style="display: inline-flex; align-items: center; font-size: 11px; line-height: 1; background: #e57373; color: #fff; padding: 3px 6px; border-radius: 4px;"
                  >
                    已售完
                  </span>
                </h4>
                <p class="dish-note">{{ dish.note || '日式職人手作料理' }}</p>
                <div class="dish-footer">
                  <span class="dish-price">${{ dish.price }}</span>
                  <button
                    class="add-btn"
                    :disabled="dish.is_available === false"
                    :style="dish.is_available === false ? { background: '#bdbdbd', cursor: 'not-allowed' } : {}"
                    @click.stop="dish.is_available !== false && addToCart(dish)"
                  >
                    <span class="plus-icon">{{ dish.is_available === false ? '—' : '✚' }}</span>
                  </button>
                </div>
              </div>
              <div class="dish-image-box">
                <img v-if="dish.image_url" :src="dish.image_url" class="dish-img" />
                <div v-else class="no-img">Nya</div>
              </div>
            </div>
          </div>
        </section>
        <section class="spacer">餐點到底囉~</section>
      </div>
    </main>

    <!-- 店家管理後台 -->
    <main v-else-if="currentView === 'admin'" class="main-content">
      <!-- 後台橫幅即時預覽（支援自訂背景照片） -->
      <section
        class="shop-banner"
        :style="{ backgroundImage: 'url(' + (editShopInfo.banner_url || '/images/banner.jpg') + ')' }"
      >
        <div class="banner-overlay">
          <div class="banner-info">
            <h1
              v-if="editShopInfo.title?.trim()"
              class="shop-title"
              :style="{ color: editShopInfo.titleColor || '#ffffff', fontSize: (editShopInfo.titleSize || 32) + 'px' }"
            >
              {{ editShopInfo.title }}
            </h1>
            <p
              v-for="msg in editShopInfo.messages"
              :key="msg.id"
              class="shop-desc"
              :style="{ color: msg.color, fontSize: msg.size + 'px' }"
            >
              {{ msg.text?.trim() ? msg.text : '\u00A0' }}
            </p>
          </div>
        </div>
      </section>

      <!-- 統一吸頂容器：包含分類導覽列與操作工具列 -->
      <div class="admin-sticky-header">
        <!-- 管理後台 nav：可拖曳排序分類 -->
        <nav class="category-nav" style="position: static;">
          <div class="container nav-scroll-wrapper">
            <button
              v-for="(group, index) in menuData" :key="group.name"
              :class="['nav-item', 'nav-item-draggable', {
                active: activeCategory === group.name,
                'drag-over': dragOverCatIndex === index && draggedCatIndex !== index
              }]"
              draggable="true"
              @click="scrollToCategory(group.name, true)"
              @dragstart="onCatDragStart(index)"
              @dragenter.prevent="onCatDragEnter(index)"
              @dragover.prevent
              @drop="onCatDrop(index)"
              @dragend="onCatDragEnd"
              title="拖曳調整分類順序"
            >
              <span class="drag-dots">⠿</span>{{ group.name }}
            </button>
          </div>
        </nav>

        <!-- 後台編輯控制工具列 Nav（回到上一步 / 下一步 / 回頂端 / QR Code 區 / 一鍵儲存） -->
        <nav class="admin-action-nav">
          <div class="container admin-action-wrapper">
            <div class="history-btn-group">
              <button
                type="button"
                class="btn-history"
                :disabled="historyIndex <= 0"
                @click="undo"
                title="回到上一步"
              >
                ↶ 上一步
              </button>
              <button
                type="button"
                class="btn-history"
                :disabled="historyIndex >= historyStack.length - 1"
                @click="redo"
                title="重做下一步"
              >
                ↷ 下一步
              </button>
              <button
                type="button"
                class="btn-history"
                @click="scrollToTop"
                title="回到頁面頂端"
              >
                ↑ 回頂端
              </button>
              <button
                type="button"
                class="btn-history"
                @click="scrollToQR"
                title="前往 QR Code 產生器"
              >
                📱 QR Code 區
              </button>
            </div>

            <div class="save-status-group">
              <span v-if="hasUnsavedChanges" class="unsaved-hint">
                ● 尚有未儲存變更
              </span>
              <span v-else class="saved-hint">
                ✓ 所有變更已同步
              </span>
              <button
                type="button"
                class="btn-save-all"
                :class="{ 'has-changes': hasUnsavedChanges }"
                :disabled="!hasUnsavedChanges || isSavingAll"
                @click="saveAllChanges"
              >
                {{ isSavingAll ? '儲存中...' : '💾 儲存全部變更' }}
              </button>
            </div>
          </div>
        </nav>
      </div>

      <div class="container admin-panel">
        <h2 style="margin-top: 20px; color: #5d4037;">🐾 店家管理後台</h2>
        <p style="color:#8d6e63; font-size:13px; margin-top:-8px;">小提示：上方分類可以直接拖曳調整順序，下方每個分類內的餐點也可以拖曳卡片左上角的「⠿」調整順序喔！</p>

        <!-- 橫幅留言板與圖片設定表單 -->
        <div class="admin-add-form">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
            <h3 style="color: #5d4037; margin: 0;">頂部公告與橫幅圖片設定</h3>
            <button type="button" @click="addMessage" class="btn-add-option">＋ 新增公告行</button>
          </div>

          <!-- 橫幅照片更換與預覽 -->
          <div style="margin-bottom: 16px;">
            <label class="admin-label">橫幅背景圖片</label>
            <div class="banner-image-upload-box">
              <div class="banner-img-preview-box">
                <img :src="editShopInfo.banner_url || '/images/banner.jpg'" class="banner-img-preview" />
              </div>
              <div style="display: flex; gap: 8px; align-items: center;">
                <label class="btn-upload" :class="{ uploading: isUploading }">
                  {{ isUploading ? '上傳中...' : '更換橫幅圖片' }}
                  <input type="file" accept="image/*" @change="handleBannerImageUpload" style="display:none;" />
                </label>
                <button
                  v-if="editShopInfo.banner_url"
                  type="button"
                  @click="editShopInfo.banner_url = ''"
                  class="btn-reset-banner"
                  title="恢復成系統預設橫幅"
                >
                  恢復預設圖片
                </button>
              </div>
            </div>
          </div>

          <div style="margin-bottom: 14px;">
            <label class="admin-label">主店名 / 主標題 *</label>
            <div class="banner-msg-editor">
              <input
                v-model="editShopInfo.title"
                class="admin-input"
                placeholder="例：日式家庭料理・洋食"
                style="margin: 0; flex: 1;"
              />
              <!-- 顏色選擇器 -->
              <div class="banner-ctrl-box" title="調整標題顏色">
                <span class="ctrl-label">色</span>
                <input type="color" v-model="editShopInfo.titleColor" class="color-picker-input" />
              </div>
              <!-- 字體大小調節 (px) -->
              <div class="banner-ctrl-box" title="調整標題大小 (px)">
                <span class="ctrl-label">字級</span>
                <input
                  type="number"
                  v-model.number="editShopInfo.titleSize"
                  class="admin-input size-input"
                  min="16"
                  max="60"
                />
                <span class="ctrl-unit">px</span>
              </div>
            </div>
          </div>

          <label class="admin-label">公告留言清單（可分別設定顏色與大小）</label>
          <div
            v-for="(msg, idx) in editShopInfo.messages"
            :key="msg.id"
            class="banner-msg-editor"
          >
            <input
              v-model="msg.text"
              class="admin-input"
              placeholder="輸入公告或營業資訊..."
              style="margin: 0; flex: 1;"
            />
            <div class="banner-ctrl-box" title="調整字體顏色">
              <span class="ctrl-label">色</span>
              <input type="color" v-model="msg.color" class="color-picker-input" />
            </div>
            <div class="banner-ctrl-box" title="調整字體大小 (px)">
              <span class="ctrl-label">字級</span>
              <input
                type="number"
                v-model.number="msg.size"
                class="admin-input size-input"
                min="10"
                max="28"
              />
              <span class="ctrl-unit">px</span>
            </div>
            <button type="button" @click="removeMessage(idx)" class="btn-remove">✕</button>
          </div>

          <button @click="saveShopInfo" class="btn-confirm" style="margin-top: 14px; max-width: 160px;">儲存橫幅設定</button>
        </div>

        <!-- 新增餐點表單 -->
        <div class="admin-add-form">
          <h3 style="color: #5d4037; margin-bottom: 16px;">✚ 新增餐點</h3>
          <div class="admin-form-grid">
            <div>
              <label class="admin-label">餐點名稱 *</label>
              <input v-model="newDish.name" class="admin-input" placeholder="例：日式唐揚雞" />
            </div>
            <div>
              <label class="admin-label">價格 *</label>
              <input type="number" v-model="newDish.price" class="admin-input" placeholder="例：180" />
            </div>
            <div>
              <label class="admin-label">分類 *</label>
              <select v-model="newDish.category_id" class="admin-input">
                <option value="" disabled>請選擇分類</option>
                <option v-for="cat in categoryList" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
              </select>
            </div>
            <div>
              <label class="admin-label">圖片</label>
              <div class="img-upload-box">
                <img v-if="newDish.image_url" :src="newDish.image_url" class="img-preview" />
                <div v-else class="img-placeholder">尚未上傳</div>
                <label class="btn-upload" :class="{ uploading: isUploading }">
                  {{ isUploading ? '上傳中...' : '選擇圖片' }}
                  <input type="file" accept="image/*" @change="handleImageUpload" style="display:none;" />
                </label>
              </div>
            </div>
          </div>
          <div style="margin-top: 12px;">
            <label class="admin-label">備註（選填）</label>
            <textarea v-model="newDish.note" class="admin-input" placeholder="例：招牌料理，每日現做" style="height: 60px; resize: none;"></textarea>
          </div>

          <!-- 客製化選項 -->
          <div style="margin-top: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
              <label class="admin-label" style="margin: 0;">客製化選項（選填）</label>
              <button @click="addOptionGroup(newDish.options)" class="btn-add-option">＋ 新增選項群組</button>
            </div>
            <div v-for="(group, gIdx) in newDish.options" :key="gIdx" class="option-group-editor">
              <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
                <input v-model="group.title" class="admin-input" placeholder="選項名稱（例：客製化）" style="margin: 0; flex: 1;" />
                <button @click="removeOptionGroup(newDish.options, gIdx)" class="btn-remove">✕</button>
              </div>
              <div
                v-for="(val, vIdx) in group.values" :key="vIdx"
                style="display: flex; gap: 8px; align-items: center; margin-bottom: 6px; padding-left: 12px;"
              >
                <input
                  v-model="group.values[vIdx].label"
                  class="admin-input"
                  placeholder="選項值（例：加蛋）"
                  style="margin: 0; flex: 1;"
                />
                <div class="extra-price-box">
                  <span class="extra-price-prefix">+$</span>
                  <input
                    type="number"
                    v-model.number="group.values[vIdx].extraPrice"
                    class="admin-input extra-price-input"
                    placeholder="0"
                    min="0"
                  />
                </div>
                <button @click="removeOptionValue(group, vIdx)" class="btn-remove">✕</button>
              </div>
              <button @click="addOptionValue(group)" class="btn-add-value">＋ 新增選項值</button>
            </div>
          </div>

          <button @click="handleAdd" class="btn-confirm" style="margin-top: 14px; max-width: 160px;">新增餐點</button>
        </div>

        <!-- 現有餐點列表 -->
        <div v-for="(group, groupIndex) in menuData"
          :key="group.name"
          :id="'cat-' + group.name"
          class="menu-group">
          <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px; margin-top: 40px; flex-wrap: wrap;">
            <input
              v-model="group.name"
              class="category-title-input"
              :size="Math.max((group.name || '').length * 2 + 1, 6)"
              style="width: auto; max-width: 100%;"
              @focus="oldCatName = group.name"
              @blur="saveCategoryName(group)"
              @keyup.enter="$event.target.blur()"
              title="點擊即可修改分類名稱"
            />
            <button
              @click="toggleAddForm(group.dishes[0]?.category_id || group.name)"
              class="btn-add-option"
              style="flex-shrink: 0; white-space: nowrap;"
              :style="expandedCategoryId === (group.dishes[0]?.category_id || group.name) ? 'background:#e57373;' : ''"
            >
              {{ expandedCategoryId === (group.dishes[0]?.category_id || group.name) ? '✕ 收起' : '＋ 新增餐點' }}
            </button>
          </div>

          <!-- 分類內嵌新增表單 -->
          <div v-if="expandedCategoryId === (group.dishes[0]?.category_id || group.name)" class="admin-add-form" style="margin-bottom: 16px;">
            <div class="admin-form-grid">
              <div>
                <label class="admin-label">餐點名稱 *</label>
                <input v-model="newDish.name" class="admin-input" placeholder="例：日式唐揚雞" />
              </div>
              <div>
                <label class="admin-label">價格 *</label>
                <input type="number" v-model="newDish.price" class="admin-input" placeholder="例：180" />
              </div>
              <div>
                <label class="admin-label">圖片</label>
                <div class="img-upload-box">
                  <img v-if="newDish.image_url" :src="newDish.image_url" class="img-preview" />
                  <div v-else class="img-placeholder">尚未上傳</div>
                  <label class="btn-upload" :class="{ uploading: isUploading }">
                    {{ isUploading ? '上傳中...' : '選擇圖片' }}
                    <input type="file" accept="image/*" @change="handleImageUpload" style="display:none;" />
                  </label>
                </div>
              </div>
            </div>
            <div style="margin-top: 12px;">
              <label class="admin-label">備註（選填）</label>
              <textarea v-model="newDish.note" class="admin-input" placeholder="例：招牌料理，每日現做" style="height:60px; resize:none;"></textarea>
            </div>
            <div style="margin-top: 16px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                <label class="admin-label" style="margin:0;">客製化選項（選填）</label>
                <button @click="addOptionGroup(newDish.options)" class="btn-add-option">＋ 新增選項群組</button>
              </div>
              <div v-for="(optGroup, gIdx) in newDish.options" :key="gIdx" class="option-group-editor">
                <div style="display:flex; gap:8px; align-items:center; margin-bottom:8px;">
                  <input v-model="optGroup.title" class="admin-input" placeholder="選項名稱（例：客製化）" style="margin:0; flex:1;" />
                  <button @click="removeOptionGroup(newDish.options, gIdx)" class="btn-remove">✕</button>
                </div>
                <div v-for="(val, vIdx) in optGroup.values" :key="vIdx"
                  style="display:flex; gap:8px; align-items:center; margin-bottom:6px; padding-left:12px;">
                  <input v-model="optGroup.values[vIdx].label" class="admin-input" placeholder="選項值（例：加蛋）" style="margin:0; flex:1;" />
                  <div class="extra-price-box">
                    <span class="extra-price-prefix">+$</span>
                    <input type="number" v-model.number="optGroup.values[vIdx].extraPrice" class="admin-input extra-price-input" placeholder="0" min="0" />
                  </div>
                  <button @click="removeOptionValue(optGroup, vIdx)" class="btn-remove">✕</button>
                </div>
                <button @click="addOptionValue(optGroup)" class="btn-add-value">＋ 新增選項值</button>
              </div>
            </div>
            <button @click="handleAdd" class="btn-confirm" style="margin-top:14px; max-width:160px;">新增餐點</button>
          </div>

          <div class="dishes-grid">
            <div
              v-for="(dish, dishIndex) in group.dishes" :key="dish.id"
              class="dish-card"
              :class="{ 'drag-over': dragOverDish.groupIndex === groupIndex && dragOverDish.dishIndex === dishIndex && draggedDish.dishIndex !== dishIndex }"
              @dragenter.prevent="onDishDragEnter(groupIndex, dishIndex)"
              @dragover.prevent
              @drop="onDishDrop(groupIndex, dishIndex)"
            >
              <div class="dish-detail" style="width: 100%;">
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span
                      class="dish-drag-handle"
                      draggable="true"
                      @dragstart="onDishDragStart(groupIndex, dishIndex)"
                      @dragend="onDishDragEnd"
                      title="拖曳調整此分類內的順序"
                    >⠿</span>
                    <span style="font-size:12px; color:#bcaaa4;">拖曳調整順序</span>
                  </div>
                  <button
                    type="button"
                    @click="toggleDishAvailability(dish)"
                    :style="{
                      padding: '3px 10px',
                      borderRadius: '12px',
                      border: 'none',
                      fontSize: '12px',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      color: '#fff',
                      background: dish.is_available === false ? '#e57373' : '#2e7d32'
                    }"
                  >
                    {{ dish.is_available === false ? '已售完 / 點擊恢復' : '供應中' }}
                  </button>
                </div>
                <div class="img-upload-box" style="margin-bottom: 8px;">
                  <img v-if="dish.image_url" :src="dish.image_url" class="img-preview" />
                  <div v-else class="img-placeholder">無圖片</div>
                  <label class="btn-upload" :class="{ uploading: isUploading }">
                    {{ isUploading ? '上傳中...' : '換圖片' }}
                    <input type="file" accept="image/*" @change="(e) => handleImageUpload(e, dish)" style="display:none;" />
                  </label>
                </div>

                <input v-model="dish.name" class="admin-input dish-name-input" placeholder="餐點名稱" @input="checkDirty(dish)" />

                <div style="display: flex; align-items: center; gap: 8px; margin: 8px 0;">
                  <span style="color: #8d6e63; font-size: 14px;">價格 $</span>
                  <input type="number" v-model="dish.price" class="admin-input" style="width: 80px;" @input="checkDirty(dish)" />
                </div>
                <textarea v-model="dish.note" class="admin-input" placeholder="餐點備註" style="height: 60px; resize: none;" @input="checkDirty(dish)"></textarea>

                <!-- 現有餐點的客製化選項編輯 -->
                <div style="margin-top: 12px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <label class="admin-label" style="margin: 0;">客製化選項</label>
                    <button @click="addOptionGroup(dish.options || (dish.options = []))" class="btn-add-option">＋ 新增群組</button>
                  </div>
                  <div v-for="(group, gIdx) in (dish.options || [])" :key="gIdx" class="option-group-editor">
                    <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 6px;">
                      <input v-model="group.title" class="admin-input" placeholder="選項名稱" style="margin: 0; flex: 1;" @input="checkDirty(dish)" />
                      <button @click="removeOptionGroup(dish.options, gIdx)" class="btn-remove">✕</button>
                    </div>
                    <div
                      v-for="(val, vIdx) in group.values" :key="vIdx"
                      style="display: flex; gap: 8px; align-items: center; margin-bottom: 4px; padding-left: 12px;"
                    >
                      <input
                        v-model="group.values[vIdx].label"
                        class="admin-input"
                        placeholder="選項值（例：加蛋）"
                        style="margin: 0; flex: 1;"
                        @input="checkDirty(dish)"
                      />
                      <div class="extra-price-box">
                        <span class="extra-price-prefix">+$</span>
                        <input
                          type="number"
                          v-model.number="group.values[vIdx].extraPrice"
                          class="admin-input extra-price-input"
                          placeholder="0"
                          min="0"
                          @input="checkDirty(dish)"
                        />
                      </div>
                      <button @click="removeOptionValue(group, vIdx)" class="btn-remove">✕</button>
                    </div>
                    <button @click="addOptionValue(group)" class="btn-add-value">＋ 新增值</button>
                  </div>
                </div>

                <div style="display: flex; gap: 10px; margin-top: 10px;">
                  <button
                    @click="handleUpdate(dish)"
                    class="btn-confirm"
                    :style="{
                      flex: '1',
                      padding: '8px',
                      background: modifiedDishIds.has(dish.id) ? '#e65100' : '#5d4037',
                      transition: 'background 0.3s'
                    }"
                  >
                    {{ modifiedDishIds.has(dish.id) ? '⚠️ 未儲存，點我存檔！' : '儲存' }}
                  </button>
                  <button @click="handleDelete(dish.id)" style="background: #e57373; color: white; border: none; border-radius: 8px; padding: 8px 14px; cursor: pointer; font-weight: bold;">刪除</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 桌號 QR Code 產生器（最底部） -->
        <div
          id="qr-code-section"
          class="admin-add-form"
          style="margin-top: 40px; scroll-margin-top: 160px;"
        >
          <h3 style="color: #5d4037; margin: 0 0 12px 0;">📱 桌號 QR Code 產生器</h3>
          <div style="display: flex; gap: 20px; align-items: center; flex-wrap: wrap;">
            <div style="background: #fff; padding: 10px; border: 1px solid #d7ccc8; border-radius: 10px; text-align: center;">
              <img :src="qrImageUrl" alt="QR Code" style="width: 160px; height: 160px; display: block;" />
              <div style="font-size: 12px; color: #5d4037; font-weight: bold; margin-top: 4px;">
                桌號：{{ qrTableNum || '1' }}
              </div>
            </div>

            <div style="flex: 1; min-width: 220px;">

              <label class="admin-label">點餐網址 / 目前 IP（換 Wi-Fi 或開 Tunnel 可直接改這裡）</label>
              <input
                v-model="qrBaseUrl"
                class="admin-input"
                placeholder="例：http://192.168.1.106:5173"
                style="max-width: 320px; margin-bottom: 10px;"
              />
              
              <label class="admin-label">輸入桌號（例：1、2、A1、外帶）</label>
              <input
                v-model="qrTableNum"
                class="admin-input"
                placeholder="請輸入桌號"
                style="max-width: 200px;"
              />
              <div style="font-size: 12px; color: #8d6e63; margin: 8px 0; word-break: break-all;">
                對應連結：{{ qrUrl }}
              </div>
              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                <button type="button" class="btn-confirm" style="width: auto; padding: 6px 14px; margin: 0;" @click="downloadQRCode">
                  📥 下載 QR Code
                </button>
                <button type="button" class="btn-add-option" style="padding: 6px 14px; margin: 0;" @click="copyQRUrl">
                  📋 複製連結
                </button>
              </div>
            </div>
          </div>
        </div>

        <section class="spacer">餐點到底囉~</section>
      </div>
    </main>

    <!-- 接單系統頁面（僅保留 Header，無 Banner 與 Nav） -->
    <main v-else-if="currentView === 'orders'" class="main-content">
      <div class="container admin-panel">
        <!-- 接單系統頂部分頁列 -->
        <div style="display: flex; gap: 10px; margin-top: 20px; flex-wrap: wrap;">
          <button
            type="button"
            class="btn-confirm"
            :style="{
              width: 'auto', padding: '8px 18px', margin: 0,
              background: orderTab === 'active' ? '#5d4037' : '#d7ccc8',
              color: orderTab === 'active' ? '#fff' : '#5d4037'
            }"
            @click="switchOrderTab('active')"
          >
            🔔 待處理 / 製作中（{{ orders.length }}）
          </button>
          <button
            type="button"
            class="btn-confirm"
            :style="{
              width: 'auto', padding: '8px 18px', margin: 0,
              background: orderTab === 'today' ? '#2e7d32' : '#d7ccc8',
              color: orderTab === 'today' ? '#fff' : '#5d4037'
            }"
            @click="switchOrderTab('today')"
          >
            ✓ 當日已完成
          </button>
          <button
            type="button"
            class="btn-confirm"
            :style="{
              width: 'auto', padding: '8px 18px', margin: 0,
              background: orderTab === 'history' ? '#6d4c41' : '#d7ccc8',
              color: orderTab === 'history' ? '#fff' : '#5d4037'
            }"
            @click="switchOrderTab('history')"
          >
            📜 歷史訂單
          </button>
        </div>

        <!-- 分頁 1：待處理 / 製作中 -->
        <div v-if="orderTab === 'active'" class="admin-add-form" style="margin-top: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px;">
            <h3 style="color: #5d4037; margin: 0;">🔔 待處理訂單（{{ orders.length }}）</h3>
            <div style="display: flex; gap: 8px; align-items: center;">
              <button
                type="button"
                class="btn-add-option"
                :style="{
                  background: soundEnabled ? '#e8f5e9' : '#f5f5f5',
                  color: soundEnabled ? '#2e7d32' : '#9e9e9e',
                  borderColor: soundEnabled ? '#a5d6a7' : '#d7ccc8'
                }"
                @click="toggleSound"
              >
                {{ soundEnabled ? '🔊 提示音：開' : '🔇 提示音：關' }}
              </button>
              <button type="button" class="btn-add-option" @click="fetchOrders" :disabled="isLoadingOrders">
                {{ isLoadingOrders ? '更新中...' : '↻ 重新整理' }}
              </button>
            </div>
          </div>

          <div v-if="orders.length === 0" style="color: #8d6e63; font-size: 14px; padding: 12px 0;">
            目前沒有待處理的訂單喔～
          </div>

          <div v-else style="display: flex; flex-direction: column; gap: 12px;">
            <div
              v-for="order in orders"
              :key="order.id"
              style="border: 1px solid #d7ccc8; border-radius: 10px; padding: 12px; background: #fffaf5;"
            >
              <!-- 第一排：桌號 與 進單時間 -->
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <div v-if="deleteSteps[order.id] === 'menu' && editingDrafts[order.id]" style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #5d4037; font-size: 14px;">桌號：</strong>
                  <input
                    v-model="editingDrafts[order.id].table_num"
                    class="admin-input"
                    style="width: 90px; padding: 2px 8px; margin: 0; font-size: 14px !important;"
                  />
                </div>
                <strong v-else style="color: #5d4037; font-size: 15px;">桌號：{{ order.table_num }}</strong>

                <span style="font-size: 12px; color: #8d6e63;">
                  {{ new Date(order.created_at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }) }}
                </span>
              </div>

              <!-- 第二排：餐點明細 與 編輯/刪除按鈕 -->
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 8px;">
                <!-- 編輯模式：可增減數量、換菜/客製、加新餐點或刪除單項 -->
                <div v-if="deleteSteps[order.id] === 'menu' && editingDrafts[order.id]" style="font-size: 14px; color: #4e342e; flex: 1; display: flex; flex-direction: column; gap: 6px;">
                  <div
                    v-for="(item, idx) in editingDrafts[order.id].items"
                    :key="idx"
                    style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #fff; padding: 4px 8px; border-radius: 6px; border: 1px solid #efebe9; flex-wrap: wrap;"
                  >
                    <div>
                      <span>• {{ item.name }}（${{ item.totalPrice }}）</span>
                      <span v-if="item.options && Object.keys(item.options).length" style="font-size: 12px; color: #8d6e63;">
                        [{{ Object.values(item.options).filter(Boolean).join(' / ') }}]
                      </span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                      <button
                        type="button"
                        class="btn-add-option"
                        style="padding: 1px 8px; font-size: 12px; margin: 0; background: #8d6e63;"
                        @click="openOrderEditItem(order.id, idx, item)"
                      >
                        換菜/客製
                      </button>
                      <button type="button" class="btn-add-option" style="padding: 1px 8px; margin: 0;" @click="updateDraftItemQty(order.id, idx, -1)">−</button>
                      <span style="min-width: 18px; text-align: center; font-weight: bold;">{{ item.quantity }}</span>
                      <button type="button" class="btn-add-option" style="padding: 1px 8px; margin: 0;" @click="updateDraftItemQty(order.id, idx, 1)">+</button>
                      <button type="button" class="btn-remove" style="padding: 1px 6px; font-size: 12px;" @click="removeDraftItem(order.id, idx)" title="移除此品項">✕</button>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="btn-add-option"
                    style="align-self: flex-start; padding: 3px 10px; font-size: 12px; margin-top: 2px;"
                    @click="openOrderAddDish(order.id)"
                  >
                    ＋ 加新餐點
                  </button>
                  <div v-if="editingDrafts[order.id].items.length === 0" style="font-size: 12px; color: #c62828;">
                    已清空品項，請按「取消」還原、按「＋ 加新餐點」或直接「刪除訂單」。
                  </div>
                </div>

                <!-- 一般模式：顯示餐點明細 -->
                <div v-else style="font-size: 14px; color: #4e342e; flex: 1;">
                  <div v-for="(item, idx) in order.items" :key="idx" style="margin-bottom: 4px;">
                    • {{ item.name }} x {{ item.quantity }}（${{ item.totalPrice }}）
                    <span v-if="item.options && Object.keys(item.options).length" style="font-size: 12px; color: #8d6e63;">
                      [{{ Object.values(item.options).filter(Boolean).join(' / ') }}]
                    </span>
                  </div>
                </div>

                <!-- 編輯 / 刪除 操作區 -->
                <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                  <!-- 3. 確定要刪除嗎？ 是 / 否 -->
                  <template v-if="deleteSteps[order.id] === 'confirm'">
                    <span style="font-size: 12px; color: #c62828; font-weight: bold;">確定要刪除嗎？</span>
                    <button type="button" class="btn-confirm" style="width: auto; padding: 2px 10px; font-size: 12px; margin: 0; background: #c62828;" @click="deleteOrder(order.id)">是</button>
                    <button type="button" class="btn-confirm" style="width: auto; padding: 2px 10px; font-size: 12px; margin: 0; background: #8d6e63;" @click="cancelDelete(order.id)">否</button>
                  </template>

                  <!-- 2. 編輯模式操作鈕：儲存 / 刪除訂單 / 取消 -->
                  <template v-else-if="deleteSteps[order.id] === 'menu'">
                    <button type="button" class="btn-confirm" style="width: auto; padding: 2px 10px; font-size: 12px; margin: 0; background: #2e7d32;" @click="saveOrderEdit(order.id)">儲存</button>
                    <button type="button" class="btn-confirm" style="width: auto; padding: 2px 10px; font-size: 12px; margin: 0; background: #e57373;" @click="askDelete(order.id)">刪除</button>
                    <button type="button" class="btn-add-option" style="padding: 2px 10px; font-size: 12px; margin: 0;" @click="toggleEditMenu(order.id)">取消</button>
                  </template>

                  <!-- 1. 預設狀態：編輯 -->
                  <button v-else type="button" class="btn-add-option" style="padding: 2px 10px; font-size: 12px; margin: 0;" @click="toggleEditMenu(order.id)">編輯</button>
                </div>
              </div>

              <!-- 第三排：總計 與 接單/製作中按鈕 -->
              <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px dashed #d7ccc8; padding-top: 8px;">
                <strong style="color: #e65100;">
                  總計 ${{ deleteSteps[order.id] === 'menu' && editingDrafts[order.id] ? editingDrafts[order.id].total_amount : order.total_amount }}
                </strong>

                <!-- 3. 確定完成嗎？ 是 / 否 -->
                <div v-if="orderSteps[order.id] === 'confirming'" style="display: flex; align-items: center; gap: 8px;">
                  <span style="font-size: 13px; color: #5d4037; font-weight: bold;">確定完成嗎？</span>
                  <button
                    type="button"
                    class="btn-confirm"
                    style="width: auto; padding: 6px 12px; margin: 0; background: #2e7d32;"
                    @click="acceptOrder(order.id)"
                  >
                    是
                  </button>
                  <button
                    type="button"
                    class="btn-confirm"
                    style="width: auto; padding: 6px 12px; margin: 0; background: #8d6e63;"
                    @click="cancelConfirm(order.id)"
                  >
                    否
                  </button>
                </div>

                <!-- 2. 製作中（來自資料庫 status === 'preparing'） -->
                <button
                  v-else-if="order.status === 'preparing'"
                  type="button"
                  class="btn-confirm"
                  style="width: auto; padding: 6px 16px; margin: 0; background: #e65100;"
                  @click="askConfirm(order.id)"
                >
                  製作中
                </button>

                <!-- 1. 初始狀態：接單 -->
                <button
                  v-else
                  type="button"
                  class="btn-confirm"
                  style="width: auto; padding: 6px 16px; margin: 0;"
                  @click="startPreparing(order.id)"
                >
                  ✓ 接單
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 分頁 2 & 3：當日已完成 / 歷史訂單 -->
        <div v-else class="admin-add-form" style="margin-top: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
            <div>
              <h3 style="color: #5d4037; margin: 0;">
                {{ orderTab === 'today' ? '✓ 當日已完成訂單' : '📜 歷史訂單查詢' }}（{{ historyOrders.length }} 筆）
              </h3>
              <p style="color: #5d4037; font-size: 14px; margin: 4px 0 0;">
                已完成營業額總計：<strong style="color: #e65100;">${{ historyTotalAmount }}</strong>
              </p>
            </div>

            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <!-- 歷史訂單分頁才顯示日期與狀態篩選 -->
              <template v-if="orderTab === 'history'">
                <input
                  type="date"
                  v-model="historyDate"
                  class="admin-input"
                  style="width: auto; margin: 0; padding: 4px 8px;"
                  @change="fetchHistoryOrders(historyDate, historyStatus)"
                />
                <select
                  v-model="historyStatus"
                  class="admin-input"
                  style="width: auto; margin: 0; padding: 4px 8px;"
                  @change="fetchHistoryOrders(historyDate, historyStatus)"
                >
                  <option value="accepted">已完成</option>
                  <option value="delete">已刪除</option>
                  <option value="all">全部（已完成+已刪除）</option>
                </select>
              </template>
              <button
                type="button"
                class="btn-add-option"
                style="background: #e8f5e9; color: #2e7d32; border-color: #a5d6a7; font-weight: bold;"
                :disabled="historyOrders.length === 0"
                @click="exportOrdersCSV"
              >
                📥 匯出報表
              </button>
              <button
                type="button"
                class="btn-add-option"
                @click="fetchHistoryOrders(historyDate, historyStatus)"
                :disabled="isLoadingHistory"
              >
                {{ isLoadingHistory ? '讀取中...' : '↻ 重新整理' }}
              </button>
            </div>
          </div>

          <div v-if="historyOrders.length === 0" style="color: #8d6e63; font-size: 14px; padding: 12px 0;">
            這個日期沒有符合條件的訂單紀錄喔～
          </div>

          <div v-else style="display: flex; flex-direction: column; gap: 12px;">
            <div
              v-for="order in historyOrders"
              :key="order.id"
              :style="{
                border: order.status === 'delete' ? '1px solid #ef9a9a' : '1px solid #c8e6c9',
                borderRadius: '10px',
                padding: '12px',
                background: order.status === 'delete' ? '#fff5f5' : '#f9fdf9'
              }"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <strong :style="{ color: order.status === 'delete' ? '#c62828' : '#2e7d32', fontSize: '15px' }">
                  桌號：{{ order.table_num }}
                </strong>
                <span style="font-size: 12px; color: #8d6e63;">
                  {{ new Date(order.created_at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }) }}
                </span>
              </div>

              <div style="font-size: 14px; color: #4e342e; margin-bottom: 8px;">
                <div v-for="(item, idx) in order.items" :key="idx" style="margin-bottom: 4px;">
                  • {{ item.name }} x {{ item.quantity }}（${{ item.totalPrice }}）
                  <span v-if="item.options && Object.keys(item.options).length" style="font-size: 12px; color: #8d6e63;">
                    [{{ Object.values(item.options).filter(Boolean).join(' / ') }}]
                  </span>
                </div>
              </div>

              <div
                :style="{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  borderTop: order.status === 'delete' ? '1px dashed #ef9a9a' : '1px dashed #c8e6c9',
                  paddingTop: '8px'
                }"
              >
                <strong :style="{ color: order.status === 'delete' ? '#c62828' : '#2e7d32' }">
                  總計 ${{ order.total_amount }}
                </strong>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span
                    :style="{
                      fontSize: '12px', fontWeight: 'bold',
                      color: order.status === 'delete' ? '#c62828' : '#2e7d32'
                    }"
                  >
                    {{ order.status === 'delete' ? '已刪除' : '已完成出餐' }}
                  </span>
                  <button
                    v-if="order.status === 'delete'"
                    type="button"
                    class="btn-add-option"
                    style="padding: 2px 10px; font-size: 12px; margin: 0;"
                    @click="restoreOrder(order.id)"
                  >
                    ↩ 還原訂單
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- 購物車浮動按鈕（只在顧客頁顯示） -->
    <div v-if="cartCount > 0 && currentView === 'menu'" class="cart-fab" @click="openCartModal" style="cursor: pointer;">
      <div class="cart-info">
        <span class="cart-badge">{{ cartCount }}</span>
        <span class="cart-total">總計 ${{ totalAmount }}</span>
      </div>
      <button class="btn-checkout">查看訂單</button>
    </div>

    <!-- 登入彈窗 -->
    <div v-if="isLoginModalOpen" class="modal-overlay" @click="closeLoginModal">
      <div class="modal-container" @click.stop style="min-height: auto;">
        <div class="modal-header">
          <h3>店家登入</h3>
          <button class="close-x" @click="closeLoginModal">×</button>
        </div>
        <div class="modal-body">
          <div class="setting-item">
            <label>帳號（Email）</label>
            <input v-model="loginEmail" type="email" placeholder="請輸入帳號" style="width: 100%; padding: 10px; border: 1px solid #d7ccc8; border-radius: 8px; box-sizing: border-box;" />
          </div>
          <div class="setting-item">
            <label>密碼</label>
            <input v-model="loginPassword" type="password" placeholder="請輸入密碼" style="width: 100%; padding: 10px; border: 1px solid #d7ccc8; border-radius: 8px; box-sizing: border-box;" />
          </div>
          <p v-if="loginError" style="color: #e57373; font-size: 14px; margin-top: 8px;">{{ loginError }}</p>
        </div>
        <div class="modal-footer">
          <button class="btn-confirm" @click="handleLogin">登入</button>
        </div>
      </div>
    </div>

    <!-- 點餐客製化彈窗（顧客點餐 / 商家編輯訂單共用） -->
    <div v-if="isModalOpen" class="modal-overlay" @click="handleModalClose">
      <div class="modal-container" @click.stop>
        <div class="modal-header">
          <h3>{{ selectedDish?.name }}</h3>
          <div style="display: flex; align-items: center; gap: 8px;">
            <button
              v-if="editingOrderTarget"
              type="button"
              class="btn-add-option"
              style="padding: 4px 10px; font-size: 12px; margin: 0;"
              @click="isModalOpen = false; isDishPickerOpen = true"
            >
              換別道菜
            </button>
            <button class="close-x" @click="handleModalClose">×</button>
          </div>
        </div>
        <div class="modal-body">
          <div class="modal-dish-info">
            <img :src="selectedDish?.image_url" class="modal-img" v-if="selectedDish?.image_url">
            <p class="modal-price">${{ selectedDish?.price }}</p>
          </div>
          <div v-if="selectedDish?.options && selectedDish.options.length > 0">
            <div v-for="(group, idx) in selectedDish.options" :key="idx" class="setting-item">
              <label>{{ group.title }}</label>
              <div class="option-group">
                <button
                  v-for="val in group.values" :key="val.label"
                  :class="['option-btn', { active: tempSelections[group.title]?.label === val.label }]"
                  @click="tempSelections[group.title] = val"
                >
                  {{ val.label }}{{ val.extraPrice > 0 ? ` +$${val.extraPrice}` : '' }}
                </button>
              </div>
            </div>
          </div>
          <div class="setting-item">
            <label>點餐數量</label>
            <div class="qty-control">
              <button class="qty-btn" @click="orderQuantity > 1 ? orderQuantity-- : null">-</button>
              <span class="qty-num">{{ orderQuantity }}</span>
              <button class="qty-btn" @click="orderQuantity++"><span class="plus-icon">+</span></button>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-confirm" @click="handleModalConfirm">
            {{ editingOrderTarget ? (editingOrderTarget.itemIndex === null ? '確認加入此訂單' : '確認更新此品項') : '確認加入購物車' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 商家編輯訂單：挑選餐點彈窗 -->
    <div v-if="isDishPickerOpen" class="modal-overlay" @click="isDishPickerOpen = false; editingOrderTarget = null">
      <div class="modal-container" @click.stop style="max-height: 80vh; overflow-y: auto;">
        <div class="modal-header">
          <h3>{{ editingOrderTarget?.itemIndex === null ? '選擇要加點的餐點' : '選擇要更換的餐點' }}</h3>
          <button class="close-x" @click="isDishPickerOpen = false; editingOrderTarget = null">×</button>
        </div>
        <div class="modal-body">
          <div v-for="group in menuData" :key="group.name" style="margin-bottom: 14px;">
            <div style="font-weight: bold; color: #5d4037; margin-bottom: 6px; border-bottom: 1px solid #efebe9; padding-bottom: 4px;">
              {{ group.name }}
            </div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <button
                v-for="dish in group.dishes"
                :key="dish.id"
                type="button"
                class="option-btn"
                :disabled="dish.is_available === false"
                :style="{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  textAlign: 'left',
                  padding: '8px 12px',
                  opacity: dish.is_available === false ? 0.5 : 1,
                  cursor: dish.is_available === false ? 'not-allowed' : 'pointer'
                }"
                @click="dish.is_available !== false && pickDishForOrder(dish)"
              >
                <span>
                  {{ dish.name }}
                  <span v-if="dish.is_available === false" style="font-size: 11px; color: #e57373; margin-left: 4px;">(已售完)</span>
                </span>
                <span style="color: #e65100; font-weight: bold;">${{ dish.price }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 訂單明細彈窗 -->
    <div v-if="isCartModalOpen" class="modal-overlay" @click="closeCartModal">
      <div class="modal-container cart-detail-modal" @click.stop>
        <div class="modal-header">
          <h3>我的餐點明細</h3>
          <button class="close-x" @click="closeCartModal">×</button>
        </div>
        <div class="modal-body">
          <div v-if="cart.length === 0" class="empty-cart-msg">購物車目前是空的喔 🐾</div>
          <div v-for="(item, index) in cart" :key="item.id" class="cart-list-item">
            <div class="item-info">
              <div class="item-title">
                <span class="name">{{ item.name }}</span>
                <span class="qty">x {{ item.quantity }}</span>
              </div>
              <div class="item-options-summary">
                <span v-for="(val, key) in item.options" :key="key">
                  {{ key }}: {{ val }} /
                </span>
              </div>
            </div>
            <div class="item-price-action">
              <span class="price">${{ item.totalPrice }}</span>
              <div class="qty-editor" style="display: flex; align-items: center; gap: 8px; margin-top: 5px;">
                <button
                  @click.stop="removeFromCart(index)"
                  style="width: 26px; height: 26px; border-radius: 50%; border: 1px solid #ccc; background: white; cursor: pointer; display: flex; align-items: center; justify-content: center;"
                >
                  {{ item.quantity > 1 ? '−' : '🗑️' }}
                </button>
                <span style="font-weight: bold; min-width: 15px; text-align: center;">{{ item.quantity }}</span>
                <button
                  @click.stop="increaseQuantity(index)"
                  style="width: 26px; height: 26px; border-radius: 50%; border: 1px solid #ccc; background: white; cursor: pointer; display: flex; align-items: center; justify-content: center;"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-footer flex-column">
          <div class="cart-total-bar">
            <span>共 {{ cartCount }} 份餐點</span>
            <span class="total-price">總計 ${{ totalAmount }}</span>
          </div>
          <button class="btn-send-api" @click="submitOrder" :disabled="cart.length === 0">
            確認送出訂單
          </button>
        </div>
      </div>
    </div>

  </div>
</template>

<style>
body {
  margin: 0; padding: 0;
  font-family: "PingFang TC", "Microsoft JhengHei", sans-serif;
  background-color: #fdfcfb;
  background-image: url('/images/background.jpg');
  background-repeat: repeat;
  background-attachment: fixed;
  background-size: 300px;
}
input, textarea, select { font-size: 16px !important; }
.spacer { height: 100px; display: flex; align-items: center; justify-content: center; color: #8d6e63; font-size: 14px; }
</style>